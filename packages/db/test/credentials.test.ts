import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExecutionContext } from "../context";
import { attachCredential, credentialSourceOf, mintGrant, presentCredential, resetCredentialCache } from "../identity/credentials";
import { generateSigningKey } from "../identity/jws";
import { keyFileFor } from "../identity/keys";

// P2 G3 (#369): the credential lifecycle of spec §4.1 — no database needed. Keys are generated into a
// temporary MYTODO_KEYS_DIR per run.
const ORG = "00000000-0000-4000-8000-0000000000c1";
const HUMAN = "00000000-0000-4000-8000-00000000c1c1";
const EVE = "00000000-0000-4000-8000-00000000c1e1";
const claims = (tok: string) => JSON.parse(Buffer.from(tok.split(".")[1]!, "base64url").toString());
const ctx = (userId: string, actor = "user"): ExecutionContext =>
  ({ orgId: ORG, userId, actor, role: "member", source: "script", requestId: "credentials-test" });

async function writeKey(slug: string, principalId: string | null) {
  const g = await generateSigningKey(`unit-${slug.replace(":", "-")}`);
  writeFileSync(keyFileFor(slug), JSON.stringify({
    kid: g.kid, slug, principalId, publicKey: Buffer.from(g.publicKey).toString("hex"),
    privateKey: Buffer.from(await crypto.subtle.exportKey("pkcs8", g.privateKey)).toString("base64"),
  }));
}

beforeAll(async () => {
  process.env.MYTODO_KEYS_DIR = mkdtempSync(join(tmpdir(), "mytodo-cred-"));
  await writeKey("mytodo:web", null);
  await writeKey("agent:eve", EVE);
  resetCredentialCache();
});

describe("credentials (P2 G3)", () => {
  test("the source is invisible: not enumerable, not in JSON, but readable by withDb", () => {
    const c = attachCredential(ctx(EVE, "agent:eve"), { kind: "service", slug: "agent:eve", org: ORG });
    expect(Object.keys(c)).toEqual(Object.keys(ctx(EVE)));
    expect(JSON.stringify(c)).not.toContain("agent:eve\",\"org");
    expect(credentialSourceOf(c)).toEqual({ kind: "service", slug: "agent:eve", org: ORG });
    expect(credentialSourceOf(ctx(EVE))).toBeUndefined();
  });

  test("service credential: signed by the service, 120 s, audience mytodo:db", async () => {
    const tok = await presentCredential({ kind: "service", slug: "agent:eve", org: ORG });
    const c = claims(tok);
    expect(c).toMatchObject({ iss: "agent:eve", org: ORG, aud: "mytodo:db" });
    expect(c.exp - c.iat).toBe(120);
    expect(JSON.parse(Buffer.from(tok.split(".")[0]!, "base64url").toString())).toEqual({ alg: "EdDSA", kid: "unit-agent-eve" });
  });

  test("web credential: the verified human, act [web], 10 min", async () => {
    const c = claims(await presentCredential({ kind: "web", subject: HUMAN, org: ORG, act: ["web"] }));
    expect(c).toMatchObject({ iss: "mytodo:web", sub: HUMAN, org: ORG, act: ["web"], aud: "mytodo:db" });
    expect(c.exp - c.iat).toBe(600);
  });

  test("cached, and concurrent callers share one signing", async () => {
    resetCredentialCache();
    const src = { kind: "service", slug: "agent:eve", org: ORG } as const;
    const ps = Array.from({ length: 5 }, () => presentCredential(src));
    expect(new Set(ps).size).toBe(1); // the very same promise
    const toks = await Promise.all(ps);
    expect(new Set(toks).size).toBe(1);
    expect(await presentCredential(src)).toBe(toks[0]!);
  });

  test("refreshed on the call path once less than 60 s remain — no timers", async () => {
    resetCredentialCache();
    const src = { kind: "service", slug: "agent:eve", org: ORG } as const;
    const t0 = 2_000_000_000;
    const a = await presentCredential(src, () => t0);
    expect(await presentCredential(src, () => t0 + 59)).toBe(a); // 61 s left
    const b = await presentCredential(src, () => t0 + 61); // 59 s left → re-signed
    expect(b).not.toBe(a);
    expect(claims(b).iat).toBe(t0 + 61);
  });

  test("a missing key fails with the fix, and isn't cached — it works once the key exists", async () => {
    resetCredentialCache();
    const src = { kind: "service", slug: "worker:preproduction", org: ORG } as const;
    await expect(presentCredential(src)).rejects.toThrow("no identity key for worker:preproduction — run `just keys`");
    await Bun.sleep(0);
    await writeKey("worker:preproduction", "00000000-0000-4000-8000-00000000c1d1");
    expect(claims(await presentCredential(src)).iss).toBe("worker:preproduction");
  });

  test("mintGrant: only a web context can grant; the grant names the action's services and the run", async () => {
    const run = "00000000-0000-4000-8000-0000000000c9";
    const web = attachCredential(ctx(HUMAN), { kind: "web", subject: HUMAN, org: ORG, act: ["web"] });
    const g = claims(await mintGrant(web, "preproduction", run));
    expect(g).toMatchObject({ iss: "mytodo:web", sub: HUMAN, org: ORG, act: ["web", "agent:eve", "worker:preproduction"], run });
    expect(g.exp - g.iat).toBe(3600);
    const svc = attachCredential(ctx(EVE, "agent:eve"), { kind: "service", slug: "agent:eve", org: ORG });
    await expect(mintGrant(svc, "preproduction")).rejects.toThrow("only a verified web context");
    await expect(mintGrant(ctx(HUMAN), "preproduction")).rejects.toThrow("only a verified web context");
  });
});
