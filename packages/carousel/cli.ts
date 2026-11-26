#!/usr/bin/env bun
// `just carousel <spec.json> [--force]` — render a carousel spec (#199). Prints where the slides,
// the LinkedIn PDF, the contact sheet and captions.md landed, or the stage that failed.
//
// `--json` (#213): machine mode for callers that must not import the producer — eve bundles each
// tool file, and playwright-core can't survive that bundle. The spec comes from a file or stdin
// (`-`); the CarouselOutcome is printed as one JSON line on stdout, exit 0 whether it succeeded or
// not (the outcome carries the stage).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { produceCarousel } from "./client";

const args = process.argv.slice(2);
const json = args.includes("--json");
const file = args.find((a) => a === "-" || !a.startsWith("--"));
if (!file) {
  console.error("usage: just carousel <spec.json> [--force]   (machine mode: --json <spec.json | ->)");
  process.exit(2);
}
const raw = file === "-" ? await Bun.stdin.text() : readFileSync(resolve(file), "utf8");
const spec = JSON.parse(raw.replaceAll("~/", `${process.env.HOME}/`));
const r = await produceCarousel(spec, { force: args.includes("--force") });

if (json) {
  process.stdout.write(`${JSON.stringify(r)}\n`);
  process.exit(0);
}
if (!r.ok) {
  console.error(`✗ ${r.stage}: ${r.error}${r.dir ? `\n  ${r.dir}` : ""}`);
  process.exit(1);
}
console.log(`✓ ${r.info.slug}${r.cached ? " (cached)" : ""} in ${r.timings.total.toFixed(1)}s → ${r.dir}`);
for (const l of r.info.langs) {
  console.log(`  ${l}: ${r.info.slides[l]} slides × ${r.info.canvases.join(", ")}`);
  for (const [k, sheet] of Object.entries(r.info.sheets)) if (k === l || k.startsWith(`${l}_`)) console.log(`      ${sheet}`);
  for (const f of [r.info.documents[l], r.info.captions[l]]) if (f) console.log(`      ${f}`);
  for (const [k, vids] of Object.entries(r.info.videos ?? {})) if (k === l || k.startsWith(`${l}_`)) for (const v of vids) console.log(`      ▶ ${v}`);
}
console.log("  fitcheck is geometry only — open the sheets and look before posting.");
