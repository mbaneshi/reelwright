import { afterAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

// Needs the live DB (`just up`) with migrations 0011 + 0012 applied. Own client, ended here — this
// package has no shared-pool preload. Skips (rather than fails) when there's no DATABASE_URL or the
// registry-kinds migration hasn't been applied yet: migrations are applied by hand after merge.
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1 }) : null;
afterAll(async () => { await sql?.end(); });

const migrated = sql
  ? (await sql`select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'domain_registry' and column_name = 'kind'`
      .catch(() => [])).length > 0
  : false;

describe.skipIf(!migrated)("domain_registry kinds", () => {
  // postgres-js queries are lazy: a PendingQuery is a Promise subclass that only sends the query when
  // its .then() is called. Bun's `expect(x).rejects` waits on the promise natively without calling
  // .then(), so a bare PendingQuery never runs, never settles, and `bun test` hangs silently after
  // its banner — the per-test timeout can't fire either (#292). `.execute()` sends it up front.
  const insert = (row: Record<string, unknown>) =>
    sql!`insert into public.domain_registry ${sql!(row)}`.execute();

  test("an embed row without embed_url is rejected", async () => {
    await expect(insert({ domain_key: "t-embed", label: "x", kind: "embed" })).rejects.toThrow(/domain_registry_embed_url_check/);
  });

  test("a domain row without schema_name is rejected", async () => {
    await expect(insert({ domain_key: "t-domain", label: "x", kind: "domain" })).rejects.toThrow(/domain_registry_schema_name_check/);
  });

  test("an unknown kind is rejected", async () => {
    await expect(insert({ domain_key: "t-kind", label: "x", kind: "widget", schema_name: "x" })).rejects.toThrow(/domain_registry_kind_check/);
  });

  // spend:page was added by 0013_spend-registry (sort_order 105).
  test("the platform rows are seeded", async () => {
    const rows = await sql!`select domain_key, kind from public.domain_registry where kind <> 'domain' order by sort_order`;
    expect(rows.map((r) => `${r.domain_key}:${r.kind}`)).toEqual(["database:page", "spend:page", "studio:embed", "agent:embed", "infra:embed"]);
  });
});
