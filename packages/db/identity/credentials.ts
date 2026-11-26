import type { ExecutionContext } from "../context";
import { signJws } from "./jws";
import { signingKey } from "./keys";

// Credentials behind withDb (P2 G3, #369; spec §4.1, §5). Infrastructure only: the context builders
// attach a credential *source* to the context they build; withDb turns it into a signed token when it
// opens a transaction. Application code never sees a key, a token, an expiry or an audience.
//
// Lifecycle (§4.1): tokens are signed lazily on the call path and cached; a token with less than 60 s
// left is re-signed before use; concurrent callers share one signing promise; no timers.

export const SERVICE_TTL_S = 120;
export const HUMAN_TTL_S = 600;
export const RUN_GRANT_TTL_S = 3600;
const REFRESH_MARGIN_S = 60;
const AUDIENCE = "mytodo:db";
const WEB = "mytodo:web";

/** Who the context speaks for. web: a verified human, signed with web's key. service: a service, signed with its own key, optionally carrying web's grant for a human (`obo`). */
export type CredentialSource =
  | { kind: "web"; subject: string; org: string; act: readonly string[]; run?: string }
  | { kind: "service"; slug: string; org: string; obo?: string };

// Which services web authorizes to act for the human, per kind of action — the delegation list of a
// human grant (§5.3). Chosen here, by action type, never per call.
const ACTIONS = {
  preproduction: ["web", "agent:eve", "worker:preproduction"],
} as const;
export type GrantAction = keyof typeof ACTIONS;

const SOURCE = Symbol.for("mytodo.credential-source");

/** A copy of `ctx` carrying `source` as a non-enumerable property: invisible to logs, JSON and Zod. */
export function attachCredential<C extends ExecutionContext>(ctx: C, source: CredentialSource): C {
  const out = { ...ctx };
  Object.defineProperty(out, SOURCE, { value: source, enumerable: false });
  return out;
}

export function credentialSourceOf(ctx: ExecutionContext): CredentialSource | undefined {
  return (ctx as unknown as Record<symbol, CredentialSource | undefined>)[SOURCE];
}

type Cached = { token: Promise<string>; exp: number };
const cache = new Map<string, Cached>();
const MAX_CACHED = 256;

const nowS = () => Math.floor(Date.now() / 1000);
const jtiOf = (token: string) => {
  try { return JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()).jti as string; } catch { return "?"; }
};
const keyOf = (s: CredentialSource) =>
  s.kind === "web" ? `web|${s.subject}|${s.org}|${s.act.join(",")}|${s.run ?? ""}` : `svc|${s.slug}|${s.org}|${s.obo ? jtiOf(s.obo) : ""}`;

async function sign(s: CredentialSource, iat: number): Promise<string> {
  if (s.kind === "web") {
    return signJws({ iss: WEB, sub: s.subject, org: s.org, aud: AUDIENCE, act: s.act, ...(s.run ? { run: s.run } : {}), iat, exp: iat + HUMAN_TTL_S, jti: crypto.randomUUID() }, await signingKey(WEB));
  }
  return signJws({ iss: s.slug, org: s.org, aud: AUDIENCE, ...(s.obo ? { obo: s.obo } : {}), iat, exp: iat + SERVICE_TTL_S, jti: crypto.randomUUID() }, await signingKey(s.slug));
}

/** The token to present for `source`: cached, refreshed with ≥ 60 s to spare, one signing in flight. */
export function presentCredential(source: CredentialSource, now: () => number = nowS): Promise<string> {
  const key = keyOf(source);
  const hit = cache.get(key);
  const t = now();
  if (hit && hit.exp - t > REFRESH_MARGIN_S) return hit.token;
  const ttl = source.kind === "web" ? HUMAN_TTL_S : SERVICE_TTL_S;
  const entry: Cached = { token: sign(source, t), exp: t + ttl };
  entry.token.catch(() => { if (cache.get(key) === entry) cache.delete(key); });
  cache.delete(key);
  cache.set(key, entry);
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return entry.token;
}

/**
 * A human grant for a child process (web → worker): signed with web's key, naming the services the
 * action allows, bound to the run. Only a web context has a human to grant for.
 */
export async function mintGrant(ctx: ExecutionContext, action: GrantAction, run?: string): Promise<string> {
  const s = credentialSourceOf(ctx);
  if (s?.kind !== "web") throw new Error("only a verified web context can grant a human's authority");
  const iat = nowS();
  return signJws({ iss: WEB, sub: s.subject, org: s.org, aud: AUDIENCE, act: ACTIONS[action], ...(run ? { run } : {}), iat, exp: iat + RUN_GRANT_TTL_S, jti: crypto.randomUUID() }, await signingKey(WEB));
}

/** Test seam: forget cached tokens. */
export function resetCredentialCache() { cache.clear(); }
