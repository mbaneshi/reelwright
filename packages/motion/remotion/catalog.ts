// Catalog runner (#323): validate JSON props against the composition's own Zod schema, then render through
// the shared media.ts call (yuv420p / BT.709). Remotion itself does not validate props against
// <Composition schema>; this runner is the gate.
//   bun packages/motion/remotion/catalog.ts render <CompositionId> <out> [props.json] [--output=h264|prores-alpha|webm-alpha|gif] [--frames=a-b] [--concurrency=N]
//   bun packages/motion/remotion/catalog.ts still <CompositionId> <out.png> [props.json] [--frame=N] [--scale=X]
//   bun packages/motion/remotion/catalog.ts demos [name ...]     # every catalog demo → $MOTION_REMOTION_OUT, timings.tsv
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { validateProps } from "./comps/registry";
import { bundleRemotion, FONTS_DIR, type Output, OUTPUTS, renderRemotion, renderRemotionStill } from "./media";
import { FONT_FILES } from "../frame";

export const OUT = process.env.MOTION_REMOTION_OUT ?? join(resolveDataRoot(), "renders/motion-engines/remotion");
const PROPS = join(import.meta.dir, "props");
const D = resolveDataRoot();
/** Real EP02 media the demos use; media lives in <data dir>, never in the repo. */
const MEDIA: Record<string, string> = {
  "ep02-voice.wav": join(D, "sessions/2026-10-06-cc-shorts-ep02/2-raw/voice.wav"),
  "ep02-demo.mp4": join(D, "sessions/2026-10-06-cc-shorts-ep02/2-raw/ep02.mp4"),
  "ep02-loop.mp4": join(D, "renders/blender-loop-exp/polish1/ep02-loop-final.mp4"),
};

/** Public dir for the catalog: the same vendored fonts as run.ts plus the EP02 media, staged in tmp. */
export function stagePublicDir(): string {
  const dir = join(tmpdir(), "motion-remotion-public");
  mkdirSync(dir, { recursive: true });
  for (const f of Object.values(FONT_FILES)) copyFileSync(join(FONTS_DIR, f), join(dir, f));
  for (const [name, src] of Object.entries(MEDIA)) if (existsSync(src)) copyFileSync(src, join(dir, name));
  return dir;
}

/** Props from a file, or the composition's reviewed defaultProps; either way they pass the schema gate. */
async function propsFor(serveUrl: string, id: string, file?: string): Promise<Record<string, unknown>> {
  let raw: unknown;
  if (file) raw = JSON.parse(readFileSync(file, "utf8"));
  else raw = (await (await import("@remotion/renderer")).selectComposition({ serveUrl, id, inputProps: {} })).defaultProps;
  return validateProps(id, raw) as Record<string, unknown>;
}
const flag = (args: string[], k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];

type Demo = { name: string; id: string; out: string; props?: string; output?: Output; still?: boolean };
export const DEMOS: Demo[] = [
  { name: "hook", id: "Hook", out: "hook.mp4", props: "hook-ep02.json" },
  { name: "captions", id: "Captions", out: "captions.mp4" },
  { name: "loop", id: "Loop", out: "loop.mp4" },
  { name: "chart", id: "Chart", out: "chart.mp4", props: "chart.json" },
  { name: "terminal", id: "Terminal", out: "terminal.mp4" },
  { name: "lowerthird-prores", id: "LowerThird", out: "lowerthird.mov", output: "prores-alpha" },
  { name: "lowerthird-webm", id: "LowerThird", out: "lowerthird.webm", output: "webm-alpha" },
  { name: "lottie", id: "LottieProbe", out: "lottie.mp4" },
  { name: "lottie-gif", id: "LottieProbe", out: "lottie.gif", output: "gif" },
  { name: "episode", id: "Episode", out: "episode.mp4" },
  ...[1, 2, 3].map((i) => ({ name: `puppet-${i}`, id: "Puppet", out: `puppet-${i}.mp4`, props: `puppet-${i}.json` })),
  ...["01", "02", "03"].map((e) => ({ name: `batch-ep${e}`, id: "Hook", out: `hook-ep${e}.mp4`, props: `hook-ep${e}.json` })),
  ...["story", "square", "wide"].map((f) => ({ name: `format-${f}`, id: "HookFormat", out: `format-${f}.mp4`, props: `format-${f}.json` })),
  ...[1, 2, 3, 4].map((i) => ({ name: `slide-${i}`, id: "Slide", out: `slide-${i}.png`, props: `slide-${i}.json`, still: true })),
  { name: "long-3m", id: "Long", out: "long-3m.mp4", props: "long-9.json" },
];

if (import.meta.main) {
  const [cmd, ...args] = process.argv.slice(2);
  const pos = args.filter((a) => !a.startsWith("--"));
  const t0 = performance.now();
  const serveUrl = await bundleRemotion(stagePublicDir());
  console.log(`bundled in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  if (cmd === "render" || cmd === "still") {
    const [id, out, propsFile] = pos;
    if (!id || !out) { console.error("usage: see the header of catalog.ts"); process.exit(2); }
    const inputProps = await propsFor(serveUrl, id, propsFile);
    if (cmd === "still") await renderRemotionStill({ serveUrl, id, inputProps, out, frame: Number(flag(args, "frame") ?? 0), scale: Number(flag(args, "scale") ?? 1) });
    else {
      const output = (flag(args, "output") ?? "h264") as Output;
      if (!(output in OUTPUTS)) throw new Error(`unknown output ${output}`);
      const fr = flag(args, "frames")?.split("-").map(Number) as [number, number] | undefined;
      const conc = flag(args, "concurrency");
      await renderRemotion({ serveUrl, id, inputProps, out, output, frameRange: fr, concurrency: conc ? Number(conc) : undefined });
    }
    console.log(out);
  } else if (cmd === "demos") {
    mkdirSync(OUT, { recursive: true });
    for (const d of DEMOS.filter((d) => pos.length === 0 || pos.includes(d.name) || pos.includes(d.name.replace(/-.*$/, "")))) {
      const inputProps = await propsFor(serveUrl, d.id, d.props && join(PROPS, d.props));
      const s = performance.now();
      let status = "ok";
      try {
        if (d.still) await renderRemotionStill({ serveUrl, id: d.id, inputProps, out: join(OUT, d.out) });
        else await renderRemotion({ serveUrl, id: d.id, inputProps, out: join(OUT, d.out), output: d.output });
      } catch (e) { status = `FAIL ${(e as Error).message.split("\n")[0]}`; }
      const line = `${d.name}\t${status}\t${((performance.now() - s) / 1000).toFixed(1)}`;
      console.log(line);
      appendFileSync(join(OUT, "timings.tsv"), `${line}\n`);
    }
  } else { console.error("usage: see the header of catalog.ts"); process.exit(2); }
}
