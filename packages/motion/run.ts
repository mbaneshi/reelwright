// Chrome-engine runner (#321): the same AnimationSpec and the same checks as fusion_kit v0 (#317),
// rendered by Remotion or HyperFrames.
//   bun packages/motion/run.ts <remotion|hyperframes> <spec.json>
// Validates the spec (Zod), renders it twice, then runs determinism (framemd5) plus the frame and text
// checks imported unchanged from packages/resolve/fusion/run.ts. Evidence lands in
// <data dir>/renders/chrome-engines-v0/<engine>/<spec hash>/.
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { AnimationSpec } from "../resolve/fusion/spec";
import { expectedManifest, trackAt } from "../resolve/fusion/manifest";
import { type Check, frameChecks, specHash, textChecks } from "../resolve/fusion/run";
import { FONT_FILES, H, stateAt } from "./frame";
import { bundleRemotion, FONTS_DIR, renderRemotion } from "./remotion/media";
import { renderProject } from "./hyperframes/catalog";

export const OUT_ROOT = process.env.CHROME_ENGINES_OUT ?? join(resolveDataRoot(), "renders/chrome-engines-v0");
const FONTS = FONTS_DIR;

type Engine = { setup: (spec: AnimationSpec, dir: string) => Promise<number>; render: (spec: AnimationSpec, dir: string, name: string) => Promise<string> };

// ------------------------------------------------------------------------- Remotion
let serveUrl = "";
const remotion: Engine = {
  async setup() {
    const t0 = performance.now();
    serveUrl = await bundleRemotion(FONTS);
    return Math.round(performance.now() - t0);
  },
  async render(spec, dir, name) {
    return renderRemotion({ serveUrl, id: "Spec", inputProps: { spec }, out: join(dir, `${name}.mp4`) });
  },
};

// ------------------------------------------------------------------------- HyperFrames
const hyperframes: Engine = {
  async setup(spec, dir) {
    const t0 = performance.now();
    const proj = join(dir, "project");
    rmSync(proj, { recursive: true, force: true });
    mkdirSync(join(proj, "fonts"), { recursive: true });
    const seconds = spec.canvas.frames / spec.canvas.fps; // a number from the validated spec: the only templated value
    writeFileSync(join(proj, "index.html"), readFileSync(join(import.meta.dir, "hyperframes/template.html"), "utf8").replaceAll("__DURATION__", String(seconds)));
    const built = await Bun.build({ entrypoints: [join(import.meta.dir, "hyperframes/client.ts")], format: "iife", target: "browser", minify: false });
    if (!built.success) throw new Error(`client bundle failed: ${built.logs.join("\n")}`);
    writeFileSync(join(proj, "client.js"), await built.outputs[0].text());
    copyFileSync(join(import.meta.dir, "node_modules/gsap/dist/gsap.min.js"), join(proj, "gsap.min.js"));
    for (const f of Object.values(FONT_FILES)) copyFileSync(join(FONTS, f), join(proj, "fonts", f));
    writeFileSync(join(proj, "hyperframes.json"), JSON.stringify({ paths: { blocks: "compositions", components: "compositions/components", assets: "assets" } }));
    writeFileSync(join(dir, "variables.json"), JSON.stringify({ spec: JSON.stringify(spec) }));
    return Math.round(performance.now() - t0);
  },
  async render(spec, dir, name) {
    const file = join(dir, `${name}.mp4`);
    const r = renderProject(join(dir, "project"), join(dir, "variables.json"), { out: file, fps: spec.canvas.fps, quality: "looks" });
    if (!r.ok) throw new Error(`hyperframes render failed:\n${r.log}`);
    return file;
  },
};

const ENGINES: Record<string, Engine> = { remotion, hyperframes };

// ------------------------------------------------------------------------- checks
export function framemd5(file: string): string[] {
  return execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-i", file, "-an", "-f", "framemd5", "-"], { maxBuffer: 1 << 30 }).toString()
    .split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(",").pop()!.trim());
}

/** Stands in for Fusion's graph read-back, which a browser engine has no equivalent of: the motion the
 *  engines are driven by equals Fusion's expected tracks on every Fusion keyframe. */
export function motionMathsCheck(spec: AnimationSpec): Check {
  const exp = expectedManifest(spec).nodes;
  let worst = 0, n = 0;
  for (const l of spec.layers) {
    const node = (s: string) => exp.get(`${l.id}_${s}`);
    const pairs: [string, string, (f: number) => number, (v: unknown) => number][] = [
      ["merge", "Blend", (f) => stateAt(spec, f)[l.id].opacity, (v) => v as number],
      ["merge", "Center", (f) => stateAt(spec, f)[l.id].dy, (v) => ((exp.get(`${l.id}_merge`)!.anim.Center.keys.get(Math.max(...exp.get(`${l.id}_merge`)!.anim.Center.keys.keys()))! as number[])[1] - (v as number[])[1]) * H],
      ["xf", "Size", (f) => stateAt(spec, f)[l.id].scale, (v) => v as number],
    ];
    for (const [s, input, ours, theirs] of pairs) {
      const tr = node(s)?.anim[input];
      if (!tr) continue;
      for (const f of tr.keys.keys()) { worst = Math.max(worst, Math.abs(ours(f) - theirs(trackAt(tr, f)))); n++; }
    }
  }
  return { name: "motion: tracks equal Fusion's expected tracks (no graph read-back in a browser)", pass: n > 0 && worst < 1e-6, detail: `${n} keyframes compared, max |Δ| ${worst.toExponential(1)}` };
}

// ------------------------------------------------------------------------- main
if (import.meta.main) {
  const [engineName, path] = process.argv.slice(2);
  const engine = ENGINES[engineName];
  if (!engine || !path) { console.error("usage: bun packages/motion/run.ts <remotion|hyperframes> <spec.json>"); process.exit(2); }
  const spec = AnimationSpec.parse(JSON.parse(readFileSync(path, "utf8")));
  const hash = specHash(spec);
  const dir = join(OUT_ROOT, engineName, hash);
  mkdirSync(dir, { recursive: true });
  const setupMs = await engine.setup(spec, dir);
  const times: number[] = [], files: string[] = [];
  for (const name of ["a", "b"]) { const t0 = performance.now(); files.push(await engine.render(spec, dir, name)); times.push(Math.round(performance.now() - t0)); }
  const ma = framemd5(files[0]), mb = framemd5(files[1]);
  const diff = ma.map((h, i) => (h === mb[i] ? -1 : i)).filter((i) => i >= 0);
  const checks: Check[] = [
    motionMathsCheck(spec),
    { name: "determinism: two renders frame-identical", pass: diff.length === 0 && ma.length === spec.canvas.frames, detail: `${ma.length - diff.length}/${ma.length} frames identical${diff.length ? `; differ: ${diff.slice(0, 10)}` : ""}` },
    ...frameChecks(spec, files[0], dir),
    ...textChecks(spec, files[0], dir),
  ];
  const report = { engine: engineName, spec: path, hash, setupMs, renderMs: times, files, checks };
  writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2));
  for (const c of checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.name} — ${c.detail}`);
  console.log(`${engineName}: setup ${setupMs} ms · render ${times.join("/")} ms · evidence ${dir}`);
  process.exit(checks.every((c) => c.pass) ? 0 : 1);
}
