// Runs the probe suite in order (reset -> setup -> groups) and writes one raw file per group.
import { cleanExports, probe } from "./lib.ts";

export const GROUPS = ["m_timeline", "m_media", "m_items", "m_color", "m_project", "m_render", "m_audio", "m_fusion", "m_risky"] as const;

/** Groups whose cases switch projects, touch app presets or render: one case per request. */
export const ISOLATED = new Set(["m_project", "m_render", "m_risky"]);

type CaseResult = { id: string; verified?: boolean; executed?: boolean; error?: string; note?: string; returned?: unknown; listed?: boolean };

export async function runGroup(name: string, from?: string): Promise<CaseResult[]> {
  let results: CaseResult[];
  if (ISOLATED.has(name)) {
    const listed = await probe<CaseResult[]>(name, { RUN: false }, 60_000);
    if (!listed.ok) throw new Error(`${name} (list): ${String(listed.error)}`);
    if (listed.result.some((c) => !c.listed)) throw new Error(`${name}: list request executed cases; refusing to continue`);
    // Resume support: keep earlier results, skip ids before `from`.
    let prior: CaseResult[] = [];
    if (from) try { prior = JSON.parse(await Bun.file(new URL(`../capabilities/raw/${name}.json`, import.meta.url)).text()); } catch {}
    const startAt = from ? listed.result.findIndex((c) => c.id === from) : 0;
    results = prior.filter((x) => listed.result.findIndex((c) => c.id === x.id) < startAt);
    for (const c of listed.result.slice(Math.max(startAt, 0))) {
      try {
        const r = await probe<CaseResult[]>(name, { RUN: true, ONLY: c.id }, 180_000);
        if (!r.ok) results.push({ ...c, listed: false, executed: false, error: String(r.error) });
        else results.push(...r.result);
      } catch (e) {
        // A timeout or a dead bridge here is itself a finding: record it against this case and stop.
        results.push({ ...c, listed: false, executed: false, error: `HAZARD: ${(e as Error).message}` });
        break;
      }
      await Bun.write(new URL(`../capabilities/raw/${name}.json`, import.meta.url), JSON.stringify(results, null, 1));
    }
  } else {
    const r = await probe<CaseResult[]>(name, { RUN: true }, 120_000);
    if (!r.ok) throw new Error(`${name}: ${String(r.error)}`);
    results = r.result;
  }
  await Bun.write(new URL(`../capabilities/raw/${name}.json`, import.meta.url), JSON.stringify(results, null, 1));
  return results;
}

export async function fresh(): Promise<void> {
  cleanExports();
  for (const step of ["reset", "setup"]) {
    const r = await probe(step, {}, 120_000);
    if (!r.ok) throw new Error(`${step}: ${String(r.error)}`);
  }
}

if (import.meta.main) {
  // usage: run-probes.ts [group...] [--from <case-id>] [--no-reset]
  const args = process.argv.slice(2);
  const fi = args.indexOf("--from");
  const from = fi >= 0 ? args.splice(fi, 2)[1] : undefined;
  const nr = args.indexOf("--no-reset");
  if (nr >= 0) args.splice(nr, 1);
  else await fresh();
  for (const g of args.length ? args : GROUPS) {
    const res = await runGroup(g, from);
    for (const x of res) if (!x.verified) console.log(`${x.executed ? "FAILED " : "ERROR  "} ${g}:${x.id} ${x.error ?? ""} ${x.note ?? ""} ${JSON.stringify(x.returned)}`);
    console.log(`${g}: verified ${res.filter((x) => x.verified).length}/${res.length}`);
  }
}
