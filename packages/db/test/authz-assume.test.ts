import { afterAll, describe, expect, test } from "bun:test";
import postgres from "postgres";
import { generateSigningKey, signJws, type SigningKey } from "../identity/jws";

// P2 G2 (#369): the DB verifier (migration 0019) against the adversarial matrix of the P2.0 spec (§7,
// §12). Runs against a migrated test DB (CI: the Supabase Postgres service; locally TEST_DATABASE_URL
// via `just test`). Fixtures (users, orgs, memberships, registered keys) live in a transaction that is
// always rolled back; each check runs as `authenticated` — the role withDb switches to — in a
// savepoint, so an expected 28000 doesn't end the transaction. Keys are generated per run.
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
afterAll(async () => { await sql?.end(); });

const ready = sql
  ? (await sql`select 1 from pg_proc where proname = 'assume' and pronamespace = 'authz'::regnamespace`.catch(() => [])).length > 0
  : false;

const ORG_A = "00000000-0000-4000-8000-0000000000a9";
const ORG_B = "00000000-0000-4000-8000-0000000000b9";
const OWNER = "00000000-0000-4000-8000-00000000a9a1"; // human, owner of A
const VIEWER = "00000000-0000-4000-8000-00000000a9f1"; // human, viewer of A
const B_HUMAN = "00000000-0000-4000-8000-00000000b9b1"; // human, member of B only
const EVE = "00000000-0000-4000-8000-00000000e9e1"; // agent:eve, member of A
const WORKER = "00000000-0000-4000-8000-00000000c9c1"; // worker:preproduction, member of A
const STRAY = "00000000-0000-4000-8000-00000000d9d1"; // watcher:dl, member of nothing
const RUN = "00000000-0000-4000-8000-0000000099a1";

const web = await generateSigningKey("t-web");
const eve = await generateSigningKey("t-eve");
const worker = await generateSigningKey("t-worker");
const stray = await generateSigningKey("t-stray");
const revoked = await generateSigningKey("t-worker-revoked");
const retired = await generateSigningKey("t-worker-retired");
const rogue = await generateSigningKey("t-worker"); // same kid as worker, never registered

const nowS = () => Math.floor(Date.now() / 1000);
const jti = () => crypto.randomUUID();
const grant = (o: Record<string, unknown> = {}, key: SigningKey = web) => {
  const iat = nowS();
  return signJws({ iss: "mytodo:web", sub: OWNER, org: ORG_A, aud: "mytodo:db", act: ["web"], iat, exp: iat + 600, jti: jti(), ...o }, key);
};
const cred = (iss: string, key: SigningKey, o: Record<string, unknown> = {}) => {
  const iat = nowS();
  return signJws({ iss, org: ORG_A, aud: "mytodo:db", iat, exp: iat + 120, jti: jti(), ...o }, key);
};
const tamper = (tok: string, part: 1 | 2) => {
  const p = tok.split(".");
  const b = Buffer.from(p[part]!, "base64url"); b[b.length - 1]! ^= 1; p[part] = b.toString("base64url");
  return p.join(".");
};
const raw = (header: object, claims: object, sig = "AAAA") =>
  `${Buffer.from(JSON.stringify(header)).toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${sig}`;

type Tx = postgres.TransactionSql;
type Identity = { subject: string; acting_principal: string; org: string; actor: string; role: string; run: string | null; grant_jti: string };

async function inFixture(fn: (tx: Tx) => Promise<void>) {
  await sql!.begin(async (tx) => {
    for (const [id, email] of [[OWNER, "o"], [VIEWER, "v"], [B_HUMAN, "b"], [EVE, "e"], [WORKER, "w"], [STRAY, "s"]]) {
      await tx`insert into auth.users (id, email) values (${id!}, ${`${email}-authz-test@test.mytodo`})`;
    }
    await tx`insert into public.organizations (id, name) values (${ORG_A}, 'authz a'), (${ORG_B}, 'authz b')`;
    await tx`insert into public.memberships (org_id, user_id, role) values
      (${ORG_A}, ${OWNER}, 'owner'), (${ORG_A}, ${VIEWER}, 'viewer'), (${ORG_B}, ${B_HUMAN}, 'member'),
      (${ORG_A}, ${EVE}, 'member'), (${ORG_A}, ${WORKER}, 'member')`;
    const key = (k: { kid: string; publicKey: Uint8Array }, slug: string, principal: string | null, status = "active") =>
      tx`insert into authz.principal_keys (kid, principal_slug, kind, principal_id, public_key, status)
         values (${k.kid}, ${slug}, ${principal ? "service" : "human_issuer"}, ${principal}, ${Buffer.from(k.publicKey)}, ${status})`;
    await key(web, "mytodo:web", null);
    await key(eve, "agent:eve", EVE);
    await key(worker, "worker:preproduction", WORKER);
    await key(stray, "watcher:dl", STRAY);
    await key(revoked, "worker:preproduction", WORKER, "revoked");
    await key(retired, "worker:preproduction", WORKER, "retired");
    await fn(tx);
    throw new Error("__rollback__");
  }).catch((e) => { if ((e as Error).message !== "__rollback__") throw e; });
}

// Runs `fn` as `authenticated` in a savepoint; returns its value or the error.
async function asApp<T>(tx: Tx, fn: (s: Tx) => Promise<T>): Promise<T | Error> {
  let out: T | Error = new Error("not run");
  await tx.savepoint(async (sp) => {
    await sp`set local role authenticated`;
    try { out = await fn(sp); } catch (e) { out = e as Error; }
    throw new Error("__rollback_sp__");
  }).catch((e) => { if ((e as Error).message !== "__rollback_sp__") throw e; });
  return out;
}
const assume = (tx: Tx, tok: string) =>
  asApp(tx, async (s) => (await s`select (authz.assume(${tok})).*`)[0] as Identity);
const reason = (r: unknown) => (r instanceof Error ? `${(r as any).code} ${r.message}` : "ACCEPTED");

describe.skipIf(!ready)("authz.assume (P2 G2)", () => {
  test("CI canary: Ed25519 verification is available in Postgres (decision D2a)", async () => {
    const k = await generateSigningKey("canary");
    const msg = new TextEncoder().encode("canary");
    const sig = new Uint8Array(await crypto.subtle.sign("Ed25519", k.privateKey, msg));
    const [{ good, bad }] = await sql!`select
      authz.verify_ed25519(${Buffer.from(msg)}, ${Buffer.from(sig)}, ${Buffer.from(k.publicKey)}) as good,
      authz.verify_ed25519(${Buffer.from("canarz")}, ${Buffer.from(sig)}, ${Buffer.from(k.publicKey)}) as bad`;
    expect({ good, bad }).toEqual({ good: true, bad: false });
  });

  test("web's own request: the human grant itself → the human, actor 'user'", async () => {
    await inFixture(async (tx) => {
      const id = await assume(tx, await grant());
      expect(id).toMatchObject({ subject: OWNER, acting_principal: OWNER, org: ORG_A, actor: "user", role: "owner" });
    });
  });

  test("autonomous service → the service is both subject and actor", async () => {
    await inFixture(async (tx) => {
      const id = await assume(tx, await cred("agent:eve", eve));
      expect(id).toMatchObject({ subject: EVE, acting_principal: EVE, org: ORG_A, actor: "agent:eve", role: "member" });
    });
  });

  test("canonical example (§5.5): worker acting for the owner on one run", async () => {
    await inFixture(async (tx) => {
      const g = await grant({ act: ["web", "worker:preproduction"], run: RUN, exp: nowS() + 3600 });
      const gJti = JSON.parse(Buffer.from(g.split(".")[1]!, "base64url").toString()).jti;
      const id = await assume(tx, await cred("worker:preproduction", worker, { obo: g }));
      expect(id).toEqual({ subject: OWNER, acting_principal: WORKER, org: ORG_A, actor: "worker:preproduction", role: "member", run: RUN, grant_jti: gJti });
    });
  });

  test("effective role is the lower of human and service: eve for a viewer is a viewer", async () => {
    await inFixture(async (tx) => {
      const id = await assume(tx, await cred("agent:eve", eve, { obo: await grant({ sub: VIEWER, act: ["agent:eve"] }) }));
      expect(id).toMatchObject({ subject: VIEWER, actor: "agent:eve", role: "viewer" });
    });
  });

  test("principal(): set by assume for the transaction; absent or forged → NULL", async () => {
    await inFixture(async (tx) => {
      const tok = await cred("agent:eve", eve);
      const seen = await asApp(tx, async (s) => {
        const before = (await s`select authz.subject() as v`)[0]!.v;
        await s`select authz.assume(${tok})`;
        const after = (await s`select authz.subject() as v, authz.actor() as a, authz.org() as o`)[0];
        await s`select set_config('authz.token', ${tamper(tok, 2)}, true)`;
        const forged = (await s`select authz.subject() as v`)[0]!.v;
        return { before, after, forged };
      });
      expect(seen).toEqual({ before: null, after: { v: EVE, a: "agent:eve", o: ORG_A }, forged: null });
    });
  });

  test("the app role can call assume, but can't read keys or reach the internals", async () => {
    await inFixture(async (tx) => {
      expect(reason(await asApp(tx, (s) => s`select count(*) from authz.principal_keys`))).toMatch(/permission denied/);
      expect(reason(await asApp(tx, (s) => s`select authz.verify_jws('a.b.c')`))).toMatch(/permission denied/);
      expect(reason(await asApp(tx, (s) => s`select authz.verify_ed25519('', '', '')`))).toMatch(/permission denied/);
    });
  });

  // ATTACK → expected 28000 reason. Each builds its token inside the fixture so iat is fresh.
  const attacks: [string, () => Promise<string>, string][] = [
    ["A3 forged: unregistered key using a registered kid", () => cred("worker:preproduction", rogue), "bad_signature"],
    ["A3 forged: unknown kid", async () => cred("worker:preproduction", { ...worker, kid: "t-nope" }), "unknown_key"],
    ["A3 alg none", async () => raw({ alg: "none", kid: "t-worker" }, { iss: "worker:preproduction" }), "bad_alg"],
    ["A3 alg HS256 (confusion)", async () => raw({ alg: "HS256", kid: "t-web" }, { iss: "mytodo:web" }), "bad_alg"],
    ["A4 modified payload", async () => tamper(await cred("agent:eve", eve), 1), "malformed|bad_signature"],
    ["A4 modified signature", async () => tamper(await cred("agent:eve", eve), 2), "bad_signature"],
    ["A1/A7 eve impersonating the worker (eve's key, worker's name)", () => cred("worker:preproduction", { ...eve, kid: "t-eve" }), "impersonation"],
    ["A7 a service key claiming to be web", () => grant({}, eve), "impersonation"],
    ["wrong audience", () => cred("agent:eve", eve, { aud: "mytodo:eve" }), "bad_audience"],
    ["A5 expired", () => cred("agent:eve", eve, { iat: nowS() - 200, exp: nowS() - 80 }), "expired"],
    ["A12 issued in the future (skew + 31 s)", () => cred("agent:eve", eve, { iat: nowS() + 31, exp: nowS() + 120 }), "not_yet_valid"],
    ["A12 lifetime cap: a 10-min service credential", () => cred("agent:eve", eve, { exp: nowS() + 600 }), "lifetime_exceeded"],
    ["A12 lifetime cap: a 2-hour human grant", () => grant({ exp: nowS() + 7200 }), "lifetime_exceeded"],
    ["A10 revoked key", () => cred("worker:preproduction", revoked), "key_revoked"],
    ["A11 retired key (after rotation)", () => cred("worker:preproduction", retired), "key_retired"],
    ["A6 cross-org: service not a member of the org it names", () => cred("agent:eve", eve, { org: ORG_B }), "not_member"],
    ["service that is a member of nothing", () => cred("watcher:dl", stray), "not_member"],
    ["A9 web minting for a non-member", () => grant({ sub: B_HUMAN }), "not_member"],
    ["web grant presented directly without 'web' in act", () => grant({ act: ["agent:eve"] }), "delegation_refused"],
    ["S4 unauthorized delegation: grant doesn't name the worker", async () => cred("worker:preproduction", worker, { obo: await grant({ act: ["agent:eve"] }) }), "delegation_refused"],
    ["A6/A8 confused deputy: obo for org B, credential for org A", async () => cred("agent:eve", eve, { obo: await grant({ sub: B_HUMAN, org: ORG_B, act: ["agent:eve"] }) }), "delegation_refused"],
    ["A1 eve minting a 'human grant' for the worker (obo signed by eve)", async () => cred("worker:preproduction", worker, { obo: await cred("agent:eve", eve, { sub: OWNER, act: ["worker:preproduction"] }) }), "impersonation"],
    ["A2 expired human grant inside a fresh credential", async () => cred("agent:eve", eve, { obo: await grant({ act: ["agent:eve"], iat: nowS() - 700, exp: nowS() - 100 }) }), "expired"],
    ["malformed: not a JWS", async () => "not-a-token", "malformed"],
    ["A13 oversize token", async () => `${"a".repeat(3000)}.${"b".repeat(1000)}.${"c".repeat(200)}`, "malformed"],
    ["malformed: org is not a uuid", () => cred("agent:eve", eve, { org: "not-a-uuid" }), "malformed"],
  ];
  for (const [name, make, want] of attacks) {
    test(`rejects — ${name}`, async () => {
      await inFixture(async (tx) => {
        const r = await assume(tx, await make());
        expect(reason(r)).toMatch(new RegExp(`^28000 authz: (${want})$`));
      });
    });
  }
});
