"use client";

import { useState } from "react";
import Link from "next/link";

type Cell = { short: string; full: string };

export function DataTable({
  columns, rows, sortHref, sort, dir, studioUrl,
}: {
  columns: string[];
  rows: Cell[][];
  sortHref: Record<string, string>;
  sort: string;
  dir: "asc" | "desc";
  studioUrl: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const row = open === null ? null : rows[open];

  return (
    <>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-start">
            <tr>
              {columns.map((c) => (
                <th key={c} className="whitespace-nowrap px-3 py-2 font-medium">
                  <Link href={sortHref[c]} className="hover:text-primary">
                    {c}{c === sort ? (dir === "asc" ? " ↑" : " ↓") : ""}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} onClick={() => setOpen(i)} className="cursor-pointer border-t border-border hover:bg-secondary">
                {r.map((cell, j) => (
                  <td key={j} className="max-w-xs truncate whitespace-nowrap px-3 py-1.5 font-mono text-xs text-muted-foreground">
                    {cell.short}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {row && (
        <aside className="fixed inset-y-0 end-0 z-20 flex w-full max-w-lg flex-col border-s border-border bg-background">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-base font-semibold">Row</span>
            <div className="flex gap-4">
              <a href={studioUrl} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">Edit in Studio ↗</a>
              <button onClick={() => setOpen(null)} className="text-sm text-muted-foreground hover:text-foreground">Close</button>
            </div>
          </div>
          <dl className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {columns.map((c, j) => (
              <div key={c}>
                <dt className="text-xs text-muted-foreground">{c}</dt>
                <dd className="whitespace-pre-wrap break-words font-mono text-sm">{row[j].full}</dd>
              </div>
            ))}
          </dl>
        </aside>
      )}
    </>
  );
}
