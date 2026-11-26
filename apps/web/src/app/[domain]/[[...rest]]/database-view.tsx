import Link from "next/link";
import { notFound } from "next/navigation";
import type { ExecutionContext } from "@reelwright/db";
import { listDomains } from "@/lib/data/registry";
import { PAGE_SIZE, UnknownColumnError, formatCell, parseBrowseParams, resolveTable } from "@/lib/data-browser";
import { fetchRows, loadCatalog } from "@/lib/data-browser-db";
import { DataTable } from "./data-table";

const STUDIO_EDITOR = "http://studio.mytodo.localhost:8088/project/default/editor";

export async function DatabaseView({
  ctx, rest, searchParams,
}: {
  ctx: ExecutionContext;
  rest: string[];
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const domains = await listDomains(ctx);
  // Domain rows are the ones that own a schema. Filtering on schema_name (not on `kind`) works
  // before PR B (#246) adds `kind`, and after it, where page/embed rows have no schema.
  const schemas = [...new Set(["public", ...domains.flatMap((d) => (d.schemaName ? [d.schemaName] : []))])];
  const catalog = await loadCatalog(ctx, schemas);

  if (rest.length === 0) {
    return (
      <div className="max-w-6xl">
        <span className="brand-pill">Platform</span>
        <h1 className="mt-3 text-4xl font-medium">Database</h1>
        <p className="mt-1 text-sm text-muted-foreground">Read-only. Writes, SQL and auth live in Studio.</p>
        {[...catalog].map(([schema, tables]) => (
          <section key={schema} className="mt-6">
            <h2 className="font-mono text-sm text-muted-foreground">{schema}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...tables.keys()].map((t) => (
                <Link key={t} href={`/database/${schema}/${t}`} className="rounded-md border border-border px-3 py-1.5 text-sm hover:border-primary">
                  {t}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (rest.length !== 2) notFound();
  const [schema, table] = rest; // Next has already decoded params; decoding again would throw on a stray "%"
  const columns = resolveTable(catalog, schema, table);
  if (!columns) notFound();

  const p = parseBrowseParams(searchParams);
  let result: Awaited<ReturnType<typeof fetchRows>>;
  try {
    result = await fetchRows(ctx, schema, table, columns, p);
  } catch (e) {
    if (e instanceof UnknownColumnError) notFound();
    return (
      <div>
        <h1 className="text-4xl font-medium">{schema}.{table}</h1>
        <p className="mt-4 rounded-md border border-destructive px-3 py-2 text-sm text-muted-foreground">
          Query failed: {(e as Error).message}
        </p>
      </div>
    );
  }

  const base = `/database/${schema}/${table}`;
  const qs = (o: Record<string, string | number | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: p.q || null, sort: result.sort, dir: result.dir, ...o })) if (v !== null && v !== "") u.set(k, String(v));
    return `${base}?${u}`;
  };
  const sortHref = Object.fromEntries(columns.map((c) => [c.name, qs({ sort: c.name, dir: c.name === result.sort && result.dir === "asc" ? "desc" : "asc", page: null })]));
  const total = "exact" in result.total ? result.total.exact : result.total.estimate;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-4xl font-medium">
          <Link href="/database" className="text-muted-foreground hover:text-primary">Database</Link> / {schema}.{table}
        </h1>
        <span className="font-mono text-xs text-muted-foreground">
          {"exact" in result.total ? `${total} rows` : `~${total} rows`}
        </span>
      </div>
      <form action={base} className="flex gap-2">
        <input name="q" defaultValue={p.q} placeholder="Search text columns…" className="w-full max-w-sm rounded-md border border-input bg-transparent px-3 py-1.5 text-sm" />
      </form>
      <DataTable
        columns={columns.map((c) => c.name)}
        rows={result.rows.map((r) => columns.map((c) => formatCell(r[c.name])))}
        sortHref={sortHref}
        sort={result.sort}
        dir={result.dir}
        studioUrl={STUDIO_EDITOR}
      />
      <div className="flex items-center gap-4 text-sm">
        {p.page > 1 && <Link href={qs({ page: p.page - 1 })} className="text-primary hover:underline">← Prev</Link>}
        <span className="text-muted-foreground">Page {p.page} of {"exact" in result.total ? lastPage : `~${lastPage}`}</span>
        {result.rows.length === PAGE_SIZE && <Link href={qs({ page: p.page + 1 })} className="text-primary hover:underline">Next →</Link>}
      </div>
    </div>
  );
}
