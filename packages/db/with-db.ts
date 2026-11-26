import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import { ExecutionContext } from "./context";
import { shadowVerify } from "./identity/shadow";
import { schema } from "./schema";

// withDb(ctx, fn) — the enforced path to the database (P1.3, #341).
//
// Each call is one transaction that (1) switches to the `authenticated` role, the only role it ever
// assumes, and (2) sets the caller's claims from a validated ExecutionContext, as BOUND parameters —
// nothing from the context is ever spliced into SQL text. Every query in `fn` then runs under the
// 0016 RLS policies for exactly that user and org.
//
// Why this is a boundary, not a convention: withDb connects as `app_rls` (APP_RLS_DATABASE_URL), a role
// with no privileges of its own (NOINHERIT, NOBYPASSRLS). A query that doesn't go through withDb gets
// `permission denied`; switching role without claims gets zero rows and failed writes.
// What the database can't check: whether the process derived ctx honestly — that is guaranteed at
// the entry points (a verified session in Next, configured service principals elsewhere). See the P1
// plan §2 P1.3 "Stated trust boundary".
//
// Both claim settings are written because auth.uid() differs by GoTrue version: a fresh Supabase image
// reads only request.jwt.claim.sub; GoTrue-migrated databases also read request.jwt.claims (#337).
// prepare:false because the Supavisor pooler runs in transaction mode.
//
// P2 G3 (#369): the context builders also attach a signed credential; withDb presents it to
// authz.assume in a savepoint and logs the result (shadow mode, identity/shadow.ts). The P1 claims
// above still decide. G4 replaces the claim binding with assume and deletes the shadow.

const DB_ROLE = "authenticated";

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export function createWithDb(url: string) {
  const client = postgres(url, { prepare: false, onnotice: () => {}, connection: { application_name: "app:withDb" } });
  const orm = drizzle(client, { schema });

  // Refuse to run as a role that would make the policies moot. Checked once per client, before the
  // first query: if this URL logs in as a superuser or a BYPASSRLS role (e.g. `postgres`), withDb
  // fails closed instead of silently skipping RLS.
  let roleChecked: Promise<void> | undefined;
  const assertBoundaryRole = () =>
    (roleChecked ??= client`select rolname, rolsuper, rolbypassrls from pg_roles where rolname = current_user`.then(([r]) => {
      if (!r || r.rolsuper || r.rolbypassrls) {
        throw new Error(`withDb refuses to run as "${r?.rolname}": it bypasses RLS. Connect as app_rls (APP_RLS_DATABASE_URL).`);
      }
    }));

  async function withDb<T>(ctx: ExecutionContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    const c = ExecutionContext.parse(ctx); // refuses a malformed context before touching the DB
    await assertBoundaryRole();
    const claims = JSON.stringify({ sub: c.userId, role: DB_ROLE, org_id: c.orgId, actor: c.actor });
    return orm.transaction(async (tx) => {
      await tx.execute(sql.raw(`set local role ${DB_ROLE}`)); // a constant, never caller input
      await tx.execute(
        sql`select set_config('request.jwt.claims', ${claims}, true), set_config('request.jwt.claim.sub', ${c.userId}, true)`,
      );
      await shadowVerify(ctx, c, async (token) => {
        let id: any;
        await tx.transaction(async (sp) => { id = (await sp.execute(sql`select (authz.assume(${token})).*`))[0]; });
        return id;
      });
      return fn(tx);
    });
  }

  // Which orgs does this (already verified) user belong to, and in what role? Needed before an
  // ExecutionContext exists, so it can't go through withDb. Same boundary all the same: app_rls,
  // role authenticated, claims carrying only sub = userId — so the membership_select policy returns
  // this user's own rows and nothing else. The caller must pass an id taken from a verified session.
  async function membershipsFor(userId: string): Promise<Membership[]> {
    const uid = z.guid().parse(userId);
    await assertBoundaryRole();
    return orm.transaction(async (tx) => {
      await tx.execute(sql.raw(`set local role ${DB_ROLE}`));
      await tx.execute(
        sql`select set_config('request.jwt.claims', ${JSON.stringify({ sub: uid, role: DB_ROLE })}, true), set_config('request.jwt.claim.sub', ${uid}, true)`,
      );
      const rows = await tx.execute(sql`select org_id, role from public.memberships where user_id = ${uid} order by created_at, org_id`);
      return rows.map((r) => ({ orgId: (r as { org_id: string }).org_id, role: (r as { role: Membership["role"] }).role }));
    });
  }

  // withSql(ctx, fn) — the same boundary for code that needs postgres-js directly (dynamic, already
  // parameterised SQL such as the data browser): same role check, same role switch and bound claims,
  // optionally a read-only transaction. Not a way around RLS — fn's queries run as `authenticated`.
  async function withSql<T>(ctx: ExecutionContext, fn: (tx: postgres.TransactionSql) => Promise<T>, opts: { readOnly?: boolean } = {}): Promise<T> {
    const c = ExecutionContext.parse(ctx);
    await assertBoundaryRole();
    const claims = JSON.stringify({ sub: c.userId, role: DB_ROLE, org_id: c.orgId, actor: c.actor });
    const body = async (tx: postgres.TransactionSql) => {
      await tx.unsafe(`set local role ${DB_ROLE}`); // a constant, never caller input
      await tx`select set_config('request.jwt.claims', ${claims}, true), set_config('request.jwt.claim.sub', ${c.userId}, true)`;
      await shadowVerify(ctx, c, async (token) => (await tx.savepoint((sp) => sp`select (authz.assume(${token})).*`))[0] as any);
      return fn(tx);
    };
    return (opts.readOnly ? client.begin("read only", body) : client.begin(body)) as Promise<T>;
  }

  return { withDb, withSql, membershipsFor, end: () => client.end() };
}

export type Membership = { orgId: string; role: "owner" | "admin" | "member" | "viewer" };

let shared: ReturnType<typeof createWithDb> | undefined;

/**
 * Run `fn` as `ctx` under RLS, connected as app_rls via APP_RLS_DATABASE_URL. Deliberately no
 * fallback to DATABASE_URL: during the transition that URL is the BYPASSRLS `postgres` role.
 */
function sharedClient() {
  if (!shared) {
    const url = process.env.APP_RLS_DATABASE_URL;
    if (!url) throw new Error("APP_RLS_DATABASE_URL is not set — withDb connects only as app_rls (see scripts/db-set-app-password)");
    shared = createWithDb(url);
  }
  return shared;
}

export function withDb<T>(ctx: ExecutionContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return sharedClient().withDb(ctx, fn);
}

/** Raw postgres-js access on the same boundary (see createWithDb's withSql). */
export function withSql<T>(ctx: ExecutionContext, fn: (tx: postgres.TransactionSql) => Promise<T>, opts: { readOnly?: boolean } = {}): Promise<T> {
  return sharedClient().withSql(ctx, fn, opts);
}

/** The verified user's memberships, read under RLS as app_rls (see createWithDb). */
export function membershipsFor(userId: string): Promise<Membership[]> {
  return sharedClient().membershipsFor(userId);
}

/** Close the shared withDb pool (test preloads / process shutdown). */
export async function endWithDb(): Promise<void> {
  const s = shared;
  shared = undefined;
  await s?.end();
}
