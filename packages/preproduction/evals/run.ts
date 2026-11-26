#!/usr/bin/env bun
// LLM eval for one case (spec §G): fresh storyboard → hard checks → critic, plus the critic on the
// known-failed storyboard. Not a test: it spends subscription calls and is not deterministic.
//   bun run packages/preproduction/evals/run.ts geo-part-1
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_ATTEMPTS } from "../engine";
import { getKind, validateDoc } from "../kinds";
import { storyboardErrors } from "../kinds/storyboard";
import { resolvePlan } from "../recipes";
import { llmRunner } from "../runners";
import type { Stage } from "../types";

const name = process.argv[2];
if (!name) { console.error("usage: run.ts <case>"); process.exit(2); }
const dir = join(import.meta.dir, name);
const read = (p: string) => JSON.parse(readFileSync(join(dir, p), "utf8"));
const research = read("inputs/research.json");
const brief = read("inputs/brief.json");
const script = read("inputs/script.json");
const failed = read("failed-storyboard.json");
const exp = read("expect.json");

const plan = resolvePlan("instagram_set", { skip: ["references"] });
const stage = (k: string) => plan.stages.find((s) => s.key === k)!;
const runner = llmRunner();
const timings: string[] = [];

/** Same retry contract as the engine: up to MAX_ATTEMPTS attempts, feeding validation errors back. */
async function produce(st: Stage, byStage: Record<string, unknown>, byKind: Record<string, unknown>, note?: string) {
  let errors: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const t0 = Date.now();
    const out = await runner.produce(st, { byStage, byKind, parentIds: [] }, { errors, note });
    timings.push(`${st.key} attempt ${attempt}: ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    const r = validateDoc(st.docKind, out.raw, byKind);
    if (r.ok) return { doc: r.doc as any, flags: r.flags, attempts: attempt };
    errors = r.errors;
  }
  throw new Error(`${st.key} failed validation ${MAX_ATTEMPTS} times:\n- ${errors.join("\n- ")}`);
}

// Same maker↔critic loop as the engine (#177): the critic's reviseNote regenerates the storyboard, up to revise.maxRounds.
const sbIn = { brief, script, research };
let fresh = await produce(stage("storyboard"), sbIn, sbIn);
const critIn = () => ({ storyboard: fresh.doc, brief, research });
let critFresh = await produce(stage("critique"), critIn(), critIn());
const rounds: string[] = [`round 0: ${critFresh.doc.verdict} (${Object.values(critFresh.doc.scores).map((v: any) => v.score).join("/")})`];
const maxRounds = stage("critique").revise?.maxRounds ?? 0;
for (let r = 1; r <= maxRounds; r++) {
  const note = getKind("critique").reviseNote?.(critFresh.doc) ?? null;
  if (!note) break;
  fresh = await produce(stage("storyboard"), sbIn, sbIn, note);
  critFresh = await produce(stage("critique"), critIn(), critIn());
  rounds.push(`round ${r}: ${critFresh.doc.verdict} (${Object.values(critFresh.doc.scores).map((v: any) => v.score).join("/")})`);
}
// the failed storyboard is judged as-is: the critic must see it even though hard checks reject it
const critFailed = await produce(stage("critique"), { storyboard: failed, brief, research }, { storyboard: failed, brief, research });
const failedHard = storyboardErrors(failed, research);

const results: [string, boolean][] = [
  ["failed: hard checks fail as recorded", (failedHard.length > 0) === exp.failed.hardChecksFail],
  ["failed: critic verdict", critFailed.doc.verdict === exp.failed.critic.verdict],
  ...Object.entries(exp.failed.critic.maxScore as Record<string, number>).map(([k, max]) =>
    [`failed: critic ${k} ≤ ${max}`, critFailed.doc.scores[k].score <= max] as [string, boolean]),
  ["fresh: critic verdict", critFresh.doc.verdict === exp.fresh.critic.verdict],
];

const table = (c: any) => Object.entries(c.scores).map(([k, v]: any) => `| ${k} | ${v.score} | ${v.reason} |`).join("\n");
const issues = (c: any) => c.issues.map((i: any) => `- [${i.severity}] slide ${i.slide ?? "all"}: ${i.problem} → ${i.fix}`).join("\n") || "- none";
const slides = (d: any) => d.slides.map((s: any) =>
  `| ${s.index} | ${s.job} | ${s.device} | ${s.copy.en.head}${s.copy.en.body ? ` — ${s.copy.en.body}` : ""} | ${s.copy.fa.head} | ${s.factIds.join(", ")} |`).join("\n");

const md = `# Eval: ${name}

${results.map(([n, ok]) => `- ${ok ? "✅" : "❌"} ${n}`).join("\n")}

## Fresh storyboard (after the maker↔critic loop; scores hook/concept/flow/evidence/brand/clarity)
${rounds.map((r) => `- ${r}`).join("\n")}

Attempts on the final storyboard: ${fresh.attempts}
**Concept:** ${fresh.doc.concept} · **chip:** ${fresh.doc.chip}

| # | job | device | EN | FA | facts |
|---|---|---|---|---|---|
${slides(fresh.doc)}

**Caption (en):** ${fresh.doc.caption.en}
**Hashtags:** ${fresh.doc.hashtags.en.join(" ")} · ${fresh.doc.hashtags.fa.join(" ")}

### Critique of the fresh storyboard — ${critFresh.doc.verdict}
| rubric | score | reason |
|---|---|---|
${table(critFresh.doc)}

${issues(critFresh.doc)}

## Failed storyboard (the #166 carousel)
Hard checks: ${failedHard.length ? failedHard.map((e) => `\n- ${e}`).join("") : "none"}

### Critique of the failed storyboard — ${critFailed.doc.verdict}
| rubric | score | reason |
|---|---|---|
${table(critFailed.doc)}

${issues(critFailed.doc)}

## Cost
${timings.map((t) => `- ${t}`).join("\n")}
`;
writeFileSync(join(dir, "report.md"), md);
writeFileSync(join(dir, "fresh-storyboard.json"), `${JSON.stringify(fresh.doc, null, 2)}\n`);
console.log(md.split("\n").slice(0, results.length + 2).join("\n"));
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
