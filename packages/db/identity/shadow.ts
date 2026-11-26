import type { ExecutionContext } from "../context";
import { credentialSourceOf, presentCredential } from "./credentials";

// P2 shadow mode (G3, #369; spec §8) — TRANSITIONAL. withDb presents the context's credential to
// authz.assume inside a savepoint and compares the verified identity with the P1 claims, which still
// decide. Nothing here can fail a request: every outcome is only logged and counted. G4 deletes this
// file together with the P1 claim binding when R1–R4 flip; there is no table and no flag.
//
// Log lines (stderr, prefix `[p2-shadow]`): `ok` once per actor per process (coverage), every
// `REJECT`/`MISMATCH` (the exit criterion is zero of these), and `NO-CREDENTIAL`/`NO-KEY`/`UNAVAILABLE`
// once per actor per process.

type Identity = { subject: string; acting_principal: string; org: string; actor: string; role: string };
export type ShadowOutcome = "ok" | "reject" | "mismatch" | "no-credential" | "no-key" | "unavailable";

const counts: Record<ShadowOutcome, number> = { ok: 0, reject: 0, mismatch: 0, "no-credential": 0, "no-key": 0, unavailable: 0 };
const logged = new Set<string>();

function note(outcome: ShadowOutcome, actor: string, detail: string) {
  counts[outcome]++;
  const always = outcome === "reject" || outcome === "mismatch";
  const key = `${outcome}|${actor}`;
  if (!always && logged.has(key)) return;
  logged.add(key);
  console.warn(`[p2-shadow] ${outcome.toUpperCase()} actor=${actor} ${detail}`);
}

/** Counts per outcome since process start (tests and the G3 report read this). */
export const shadowStats = () => ({ ...counts });

/**
 * Verify `ctx`'s credential with `assume` (which must run it in a savepoint and return the identity
 * row) and compare it with the P1 claims in `claims`. Never throws.
 */
export async function shadowVerify(ctx: ExecutionContext, claims: ExecutionContext, assume: (token: string) => Promise<Identity | undefined>): Promise<void> {
  const source = credentialSourceOf(ctx);
  if (!source) return note("no-credential", claims.actor, `source=${claims.source}`);
  let token: string;
  try {
    token = await presentCredential(source);
  } catch (e) {
    return note("no-key", claims.actor, (e as Error).message);
  }
  let id: Identity | undefined;
  try {
    id = await assume(token);
  } catch (e) {
    const err = e as { code?: string; message: string; cause?: { code?: string; message?: string } };
    const code = err.code ?? err.cause?.code;
    const msg = err.cause?.message ?? err.message;
    if (code === "28000") return note("reject", claims.actor, `reason=${msg.replace(/^authz: /, "")} org=${claims.orgId}`);
    return note("unavailable", claims.actor, `error=${msg}`);
  }
  if (!id) return note("unavailable", claims.actor, "assume returned nothing");
  const want = { acting_principal: claims.userId, org: claims.orgId, actor: claims.actor };
  const got = { acting_principal: id.acting_principal, org: id.org, actor: id.actor };
  if (JSON.stringify(want) !== JSON.stringify(got)) {
    return note("mismatch", claims.actor, `claims=${JSON.stringify(want)} verified=${JSON.stringify(got)}`);
  }
  note("ok", claims.actor, `verified subject=${id.subject} org=${id.org} role=${id.role}`);
}
