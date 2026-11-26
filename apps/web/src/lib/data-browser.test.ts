import { test, expect } from "bun:test";
import {
  PAGE_SIZE, UnknownColumnError, buildCountQuery, buildRowsQuery, formatCell,
  parseBrowseParams, quoteIdent, resolveTable, type Catalog, type Column,
} from "./data-browser";

const cols: Column[] = [
  { name: "id", dataType: "uuid" },
  { name: "title", dataType: "text" },
  { name: "notes", dataType: "character varying" },
  { name: "payload", dataType: "jsonb" },
  { name: "created_at", dataType: "timestamp with time zone" },
];
const catalog: Catalog = new Map([["content", new Map([["runs", cols]])]]);
const p = (o: Partial<ReturnType<typeof parseBrowseParams>> = {}) => ({ page: 1, sort: null, dir: null, q: "", ...o });

// Review Focus 1 — hostile names never resolve
test("resolveTable only returns catalogue entries", () => {
  expect(resolveTable(catalog, "content", "runs")).toBe(cols);
  for (const [s, t] of [["content", "__proto__"], ["content", "constructor"], ["__proto__", "runs"], ["content", "runs;drop table x"], ["public", "runs"]]) {
    expect(resolveTable(catalog, s, t)).toBeNull();
  }
});

test("quoteIdent doubles embedded quotes", () => {
  expect(quoteIdent("runs")).toBe('"runs"');
  expect(quoteIdent('we"ird')).toBe('"we""ird"');
});

// Review Focus 3 — garbage paging
test("parseBrowseParams normalises page, dir, sort and q", () => {
  for (const page of ["0", "-3", "abc", "", "1.5"]) expect(parseBrowseParams({ page }).page).toBe(1);
  expect(parseBrowseParams({ page: "1e9" }).page).toBe(1);
  expect(parseBrowseParams({ page: ["2", "5"] }).page).toBe(2);
  expect(parseBrowseParams({ page: "3" }).page).toBe(3);
  expect(parseBrowseParams({ dir: "DROP" }).dir).toBeNull();
  expect(parseBrowseParams({ dir: "desc" }).dir).toBe("desc");
  expect(parseBrowseParams({ sort: "" }).sort).toBeNull();
  expect(parseBrowseParams({ q: "  hi  " }).q).toBe("hi");
  expect(parseBrowseParams({ q: "x".repeat(500) }).q).toHaveLength(200);
});

test("default sort is created_at desc when present, else the first column asc", () => {
  expect(buildRowsQuery("content", "runs", cols, p())).toMatchObject({ sort: "created_at", dir: "desc" });
  const noCreated = cols.filter((c) => c.name !== "created_at");
  expect(buildRowsQuery("content", "runs", noCreated, p())).toMatchObject({ sort: "id", dir: "asc" });
});

test("rows query quotes identifiers, pages by PAGE_SIZE and puts nulls last", () => {
  const q = buildRowsQuery("content", "runs", cols, p({ page: 3, sort: "title", dir: "asc" }));
  expect(q.text).toBe(`SELECT * FROM "content"."runs" ORDER BY "title" ASC NULLS LAST LIMIT ${PAGE_SIZE} OFFSET ${2 * PAGE_SIZE}`);
  expect(q.params).toEqual([]);
});

// Review Focus 4 — stale sort column
test("an unknown sort column throws UnknownColumnError", () => {
  expect(() => buildRowsQuery("content", "runs", cols, p({ sort: "gone" }))).toThrow(UnknownColumnError);
});

// Review Focus 2 — LIKE metacharacters are literal
test("search ILIKEs text columns only, with LIKE metacharacters escaped", () => {
  const q = buildRowsQuery("content", "runs", cols, p({ q: "100%_a\\b" }));
  expect(q.text).toContain(`WHERE ("title" ILIKE $1 OR "notes" ILIKE $1)`);
  expect(q.params).toEqual(["%100\\%\\_a\\\\b%"]);
});

// Review Focus 4 — no text columns
test("search is ignored when the table has no text columns", () => {
  const nonText = cols.filter((c) => !["title", "notes"].includes(c.name));
  const q = buildRowsQuery("content", "runs", nonText, p({ q: "hello" }));
  expect(q.text).not.toContain("WHERE");
  expect(q.params).toEqual([]);
});

test("count query uses the same filter", () => {
  expect(buildCountQuery("content", "runs", cols, p({ q: "x" }))).toEqual({
    text: `SELECT count(*)::int AS count FROM "content"."runs" WHERE ("title" ILIKE $1 OR "notes" ILIKE $1)`,
    params: ["%x%"],
  });
});

test("formatCell renders nulls, dates, json and long text", () => {
  expect(formatCell(null)).toEqual({ short: "NULL", full: "NULL" });
  expect(formatCell(new Date("2026-10-02T00:00:00Z")).short).toBe("2026-10-02T00:00:00.000Z");
  expect(formatCell({ a: 1 })).toEqual({ short: '{"a":1}', full: '{\n  "a": 1\n}' });
  const long = formatCell("y".repeat(200));
  expect(long.short).toHaveLength(81);
  expect(long.short.endsWith("…")).toBe(true);
  expect(long.full).toHaveLength(200);
});
