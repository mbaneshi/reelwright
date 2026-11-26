import { withSql, type ExecutionContext } from "@reelwright/db";
import { buildCountQuery, buildRowsQuery, type BrowseParams, type Catalog, type Column } from "./data-browser";

// The read-only data browser (#247), on the enforced boundary since P1.5 (#357): every query runs
// through withSql(ctx) as app_rls under RLS — the catalog lists only what `authenticated` may read,
// and rows are only this caller's org's. Read-only transaction, 5 s statement timeout (spec §6).
const EXACT_COUNT_BELOW = 100_000;

export async function loadCatalog(ctx: ExecutionContext, schemas: string[]): Promise<Catalog> {
  const rows = await withSql(ctx, (tx) => tx<{ table_schema: string; table_name: string; column_name: string; data_type: string }[]>`
    select table_schema, table_name, column_name, data_type
    from information_schema.columns
    where table_schema in ${tx(schemas)}
    order by table_schema, table_name, ordinal_position`, { readOnly: true });
  const catalog: Catalog = new Map();
  for (const r of rows) {
    const tables = catalog.get(r.table_schema) ?? new Map<string, Column[]>();
    catalog.set(r.table_schema, tables);
    const cols = tables.get(r.table_name) ?? [];
    tables.set(r.table_name, cols);
    cols.push({ name: r.column_name, dataType: r.data_type });
  }
  return catalog;
}

export async function fetchRows(ctx: ExecutionContext, schema: string, table: string, columns: Column[], p: BrowseParams) {
  const q = buildRowsQuery(schema, table, columns, p);
  return withSql(ctx, async (tx) => {
    await tx`set local statement_timeout = '5s'`;
    const rows = (await tx.unsafe(q.text, q.params)) as Record<string, unknown>[];
    const [{ reltuples }] = await tx<{ reltuples: number }[]>`
      select c.reltuples::float8 as reltuples from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = ${schema} and c.relname = ${table}`;
    if (reltuples < EXACT_COUNT_BELOW) {
      const c = buildCountQuery(schema, table, columns, p);
      const [{ count }] = (await tx.unsafe(c.text, c.params)) as { count: number }[];
      return { rows, total: { exact: count }, sort: q.sort, dir: q.dir };
    }
    return { rows, total: { estimate: Math.round(reltuples) }, sort: q.sort, dir: q.dir };
  }, { readOnly: true });
}
