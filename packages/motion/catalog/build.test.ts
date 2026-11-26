import { test, expect } from "bun:test";
import { CAPABILITIES, FAMILIES } from "./capabilities";
import { Entry } from "./evidence";
import { loadEvidence, merge, renderMarkdown } from "./build";
import { COSTS, ROUTES, WORKFLOWS } from "./routing";
import { query } from "./query";
import { existsSync } from "node:fs";
import { join } from "node:path";

test("capability ids are unique and families are known", () => {
  const ids = CAPABILITIES.map((c) => c.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const c of CAPABILITIES) expect(FAMILIES).toContain(c.family as (typeof FAMILIES)[number]);
});

test("proven needs evidence; tested needs how", () => {
  expect(Entry.safeParse({ id: "x", status: "proven", how: "css" }).success).toBe(false);
  expect(Entry.safeParse({ id: "x", status: "partial" }).success).toBe(false);
  expect(Entry.safeParse({ id: "x", status: "untested" }).success).toBe(true);
});

test("committed evidence parses and merges into every capability for every engine", () => {
  const ev = loadEvidence();
  expect(ev.map((e) => e.engine).sort()).toEqual(["hyperframes", "remotion"]);
  const m = merge(ev);
  expect(m.capabilities).toHaveLength(CAPABILITIES.length);
  for (const r of m.capabilities) for (const e of ev) expect(r.engines[e.engine]).toBeDefined();
  for (const [, c] of Object.entries(m.coverage)) expect(c.proven + c.partial + c["not-possible"] + c.untested).toBe(CAPABILITIES.length);
  expect(renderMarkdown(m)).toContain("## Matrix");
});

test("routing covers exactly the catalog, with known workflows", () => {
  const ids = CAPABILITIES.map((c) => c.id).sort();
  expect(Object.keys(ROUTES).sort()).toEqual(ids);
  for (const r of Object.values(ROUTES)) {
    expect(r.workflows.length).toBeGreaterThan(0);
    for (const w of r.workflows) expect(WORKFLOWS).toContain(w);
  }
});

test("the manifest keeps the #323 evidence counts", () => {
  // Pinned on purpose: adding routing/cost/invoke must never move evidence. Change these only with new evidence.
  const c = merge(loadEvidence()).coverage;
  expect([c.hyperframes!.proven, c.hyperframes!.partial, c.hyperframes!.untested]).toEqual([33, 15, 5]);
  expect([c.remotion!.proven, c.remotion!.partial, c.remotion!.untested]).toEqual([20, 18, 15]);
});

test("every engine entry answers cost / invoke / invocable / limitation", () => {
  const m = merge(loadEvidence());
  for (const r of m.capabilities) for (const e of Object.values(r.engines)) {
    expect(COSTS).toContain(e.cost);
    expect(["template", "composition", "cli", "property", "none"]).toContain(e.invoke.kind);
    if (e.invocable) expect(e.invoke.command).toBeTruthy();
    if (e.status === "untested") expect(e.invocable).toBe(false);
    if (e.status !== "proven") expect(e.limitation.length).toBeGreaterThan(0);
  }
});

test("template refs point at real templates and rows", () => {
  const m = merge(loadEvidence());
  for (const r of m.capabilities) {
    const e = r.engines.hyperframes!;
    if (e.invoke.kind !== "template") continue;
    expect(existsSync(join(import.meta.dir, "../hyperframes/templates", e.invoke.ref!, "index.html"))).toBe(true);
    expect(existsSync(join(import.meta.dir, "../hyperframes/rows", `${e.invoke.ref}.json`))).toBe(true);
  }
});

test("query filters and --best pick one engine by evidence then cost", () => {
  const m = merge(loadEvidence());
  const viz = query(m, { workflow: ["technical-viz"], status: ["proven"], engine: ["hyperframes"] });
  expect(viz.map((h) => h.id)).toContain("viz.chart");
  expect(viz.every((h) => h.engine === "hyperframes" && h.status === "proven")).toBe(true);
  const best = query(m, { id: ["fx.lottie"] }, true);
  expect(best).toHaveLength(1);
  expect(best[0]!.engine).toBe("remotion"); // proven only on Remotion
  expect(query(m, { id: ["int.ai-assets"] }).every((h) => h.cost === "paid")).toBe(true);
});
