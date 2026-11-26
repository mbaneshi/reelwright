// Pure core of the read-only data browser (spec §6). No I/O here: identifiers are only ever
// taken from the catalogue (a Map, so "__proto__"-style names can't resolve) and quoted.
export type Column = { name: string; dataType: string };
export type Catalog = Map<string, Map<string, Column[]>>;
export type BrowseParams = { page: number; sort: string | null; dir: "asc" | "desc" | null; q: string };

export const PAGE_SIZE = 50;
const MAX_PAGE = 100_000;
const MAX_Q = 200;
const TEXT_TYPES = new Set(["text", "character varying", "character"]);

export class UnknownColumnError extends Error {}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseBrowseParams(sp: Record<string, string | string[] | undefined>): BrowseParams {
  const raw = first(sp.page);
  const n = /^\d+$/.test(raw) ? Number(raw) : 1;
  const dir = first(sp.dir);
  const sort = first(sp.sort);
  return {
    page: n >= 1 && n <= MAX_PAGE ? n : 1,
    sort: sort || null,
    dir: dir === "asc" || dir === "desc" ? dir : null,
    q: first(sp.q).trim().slice(0, MAX_Q),
  };
}

export function resolveTable(catalog: Catalog, schema: string, table: string): Column[] | null {
  return catalog.get(schema)?.get(table) ?? null;
}

export function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function where(columns: Column[], q: string): { clause: string; params: string[] } {
  const text = columns.filter((c) => TEXT_TYPES.has(c.dataType));
  if (!q || text.length === 0) return { clause: "", params: [] };
  return {
    clause: ` WHERE (${text.map((c) => `${quoteIdent(c.name)} ILIKE $1`).join(" OR ")})`,
    params: [`%${escapeLike(q)}%`],
  };
}

export function buildRowsQuery(schema: string, table: string, columns: Column[], p: BrowseParams) {
  const hasCreated = columns.some((c) => c.name === "created_at");
  const sort = p.sort ?? (hasCreated ? "created_at" : columns[0]?.name);
  if (!sort || !columns.some((c) => c.name === sort)) throw new UnknownColumnError(String(p.sort));
  const dir = p.dir ?? (p.sort === null && hasCreated ? "desc" : "asc");
  const w = where(columns, p.q);
  const text =
    `SELECT * FROM ${quoteIdent(schema)}.${quoteIdent(table)}${w.clause}` +
    ` ORDER BY ${quoteIdent(sort)} ${dir.toUpperCase()} NULLS LAST LIMIT ${PAGE_SIZE} OFFSET ${(p.page - 1) * PAGE_SIZE}`;
  return { text, params: w.params, sort, dir };
}

export function buildCountQuery(schema: string, table: string, columns: Column[], p: BrowseParams) {
  const w = where(columns, p.q);
  return { text: `SELECT count(*)::int AS count FROM ${quoteIdent(schema)}.${quoteIdent(table)}${w.clause}`, params: w.params };
}

export function formatCell(v: unknown): { short: string; full: string } {
  if (v === null || v === undefined) return { short: "NULL", full: "NULL" };
  if (v instanceof Date) return { short: v.toISOString(), full: v.toISOString() };
  if (typeof v === "object") return { short: clip(JSON.stringify(v)), full: JSON.stringify(v, null, 2) };
  const s = String(v);
  return { short: clip(s), full: s };
}

const clip = (s: string) => (s.length > 80 ? `${s.slice(0, 80)}…` : s);
