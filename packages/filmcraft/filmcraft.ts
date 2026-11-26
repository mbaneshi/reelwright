import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dataRoot as resolveDataRoot, rwEnv } from "@reelwright/media";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import {
  checkInputFile, contentAddressedJob, failure, hashFile, mediaKey, prepareVideo, probeVideo, run, tail,
  validateOutputs, videoPrepId, type Check, type InputRecord, type MediaFailure, type MediaSuccess, type OutputExpect,
} from "@reelwright/media";

// FilmCraft finishing producer (#362, spike #358, RFC #359 Q1-B): a list of clips plus an
// allow-listed list of finishing steps → FilmCraft (storytold/filmcraft, an open-source Premiere
// clone) → an H.264 deliverable and the edited timeline as OTIO, for Resolve (d-009).
//
//   eve sends DATA → Zod → each clip checked (input roots / trusted) and prepared by prepareVideo
//   (exact frames, BT.709) → the producer writes the OTIO and the command script itself → ONE
//   `filmcraft-cli run` per job → validated on disk.
//
// Why one run per job: no project state to keep or reload, so nothing here saves a .fcproj. (Builds
// before upstream ff8aa87 also couldn't reopen a project saved after an OTIO import: #365.)
// Why prepared inputs only: FilmCraft decodes untagged media with a different matrix (25 dB vs
// 35.6 dB in the spike). Output is byte-identical across runs, so the usual content-addressed key
// holds; the CLI binary's own hash is part of it.

const TEMPLATE = "filmcraft_finish";
const VERSION = 1;
const FPS = 30;
const MAX_CLIP_S = 120;
const MAX_CLIPS = 24;

const env = (k: string) => process.env[k] || undefined;
const dataRoot = () => resolveDataRoot();
// D5 (ledger d-010): one media root.
export const renderRoot = () => rwEnv("FILMCRAFT_DIR") ?? join(dataRoot(), "renders", "filmcraft");
export const inputRoots = () =>
  rwEnv("FILMCRAFT_INPUT_ROOTS")?.split(":").filter(Boolean) ?? [dataRoot(), join(homedir(), "Movies")];

/** The CLI to run: REELWRIGHT_FILMCRAFT_BIN (legacy MYTODO_FILMCRAFT_BIN), else the spike's clone (#358). Never looked up on PATH. */
export function findFilmcraft(): string | null {
  const bin = rwEnv("FILMCRAFT_BIN") ?? join(homedir(), "cod/ship/filmcraft/target/release/filmcraft-cli");
  return existsSync(bin) ? bin : null;
}

// Lumetri Basic Correction + vibrance, with FilmCraft's own ranges (crates/project/src/effect.rs).
const grade = z.object({
  op: z.literal("grade"),
  clip: z.number().int().min(0),
  temperature: z.number().min(-100).max(100).optional(),
  tint: z.number().min(-100).max(100).optional(),
  exposure: z.number().min(-5).max(5).optional(),
  contrast: z.number().min(-100).max(100).optional(),
  highlights: z.number().min(-100).max(100).optional(),
  shadows: z.number().min(-100).max(100).optional(),
  saturation: z.number().min(0).max(200).optional(),
  vibrance: z.number().min(-100).max(100).optional(),
}).strict();
const GRADE_PARAMS = ["temperature", "tint", "exposure", "contrast", "highlights", "shadows", "saturation", "vibrance"] as const;

const trim = z.object({
  op: z.literal("trim"),
  clip: z.number().int().min(0),
  edge: z.enum(["in", "out"]),
  /** Frames to remove from that edge; the rest of the timeline closes up (ripple). */
  frames: z.number().int().min(1).max(MAX_CLIP_S * FPS),
}).strict();

export const stepSchema = z.discriminatedUnion("op", [trim, grade]);
export type Step = z.infer<typeof stepSchema>;

export const finishSchema = z.object({
  clips: z.array(z.object({
    /** An absolute path under the input roots, or a trusted path resolved from content_assets. */
    media: z.string().min(1),
    in_s: z.number().min(0),
    out_s: z.number().positive(),
  }).strict()).min(1).max(MAX_CLIPS),
  steps: z.array(stepSchema).max(64).default([]),
}).strict();
export type FinishParams = z.input<typeof finishSchema>;

/** An OTIO timeline over whole prepared clips: one video track, clips back to back. */
export function buildOtio(name: string, clips: { path: string; frames: number }[], fps: number): any {
  const rt = (v: number) => ({ OTIO_SCHEMA: "RationalTime.1", rate: fps, value: v });
  const range = (frames: number) => ({ OTIO_SCHEMA: "TimeRange.1", start_time: rt(0), duration: rt(frames) });
  const base = { metadata: {}, effects: [], markers: [], enabled: true };
  return {
    OTIO_SCHEMA: "Timeline.1", name, metadata: {}, global_start_time: rt(0),
    tracks: {
      OTIO_SCHEMA: "Stack.1", name: "tracks", source_range: null, ...base,
      children: [{
        OTIO_SCHEMA: "Track.1", name: "V1", kind: "Video", source_range: null, ...base,
        children: clips.map((c, i) => ({
          OTIO_SCHEMA: "Clip.2", name: `clip${i}`, source_range: range(c.frames), ...base,
          media_references: {
            DEFAULT_MEDIA: {
              OTIO_SCHEMA: "ExternalReference.1", name: `clip${i}`, metadata: {}, target_url: `file://${c.path}`,
              available_range: range(c.frames), available_image_bounds: null,
            },
          },
          active_media_reference_key: "DEFAULT_MEDIA",
        })),
      }],
    },
  };
}

const cmd = (id: string, params: Record<string, unknown> = {}) => JSON.stringify({ id, params });
const openTimeline = (otio: string) => [cmd("file.import", { paths: [otio] }), cmd("sequence.open", { item: 1 })];

/** Import the OTIO and report the sequence: how the producer learns FilmCraft's clip ids. */
export const probeScript = (otio: string) => [...openTimeline(otio), cmd("sequence.inspect")].join("\n") + "\n";

/** The whole job as one FilmCraft command script (JSON lines for `filmcraft-cli run`). */
export function buildScript(o: { otio: string; out: string; otioOut: string; clipIds: number[]; size: [number, number]; steps: Step[] }): string {
  // An OTIO import makes a 1920×1080 sequence whatever the media is: set it to the clips' size.
  const lines = [...openTimeline(o.otio), cmd("sequence.settings", { width: o.size[0], height: o.size[1], fps: FPS })];
  for (const s of o.steps) {
    const clip = o.clipIds[s.clip];
    if (s.op === "trim") {
      lines.push(cmd("timeline.trim", { clip, edge: s.edge, mode: "ripple", deltaFrames: s.edge === "out" ? -s.frames : s.frames }));
    } else {
      lines.push(cmd("effects.apply", { clips: [clip], effect: "lumetri" }));
      for (const p of GRADE_PARAMS) {
        if (s[p] !== undefined) lines.push(cmd("effects.setParam", { clip, effect: "lumetri", param: p, value: s[p] }));
      }
    }
  }
  lines.push(cmd("sequence.inspect"), cmd("file.exportMedia", { path: o.out, format: "h264", wait: true }), cmd("file.exportOtio", { path: o.otioOut }));
  return lines.join("\n") + "\n";
}

type RunLine = { id: string; ok: boolean; result?: any; error?: string };
const parseRun = (stdout: string): RunLine[] =>
  stdout.split("\n").filter((l) => l.startsWith("{")).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

/** The size prepareVideo gives a clip: long side at most 1920, aspect kept, even dimensions. */
export function preparedSize(w: number, h: number): [number, number] {
  const even = (n: number) => Math.round(n / 2) * 2;
  if (w >= h) return w <= 1920 ? [w, h] : [1920, even((h * 1920) / w)];
  return h <= 1920 ? [w, h] : [even((w * 1920) / h), 1920];
}

const videoItems = (seq: any): any[] => seq?.video?.[0]?.items ?? [];

let runtimeMemo: { bin: string; runtime: string } | null = null;
/** "filmcraft-cli 0.2.1 (bin 1a2b3c4d5e6f)": the version and the binary's own bytes. */
async function runtimeOf(bin: string): Promise<string> {
  if (runtimeMemo?.bin === bin) return runtimeMemo.runtime;
  const v = await run(bin, ["--version"], homedir(), 30_000);
  const version = v.stdout.match(/filmcraft-cli (\S+)/)?.[1];
  if (v.code !== 0 || !version) throw new Error(`${bin} --version failed: ${tail(v.stdout, 3)}`);
  const runtime = `filmcraft-cli ${version} (bin ${(await hashFile(bin)).slice(0, 12)})`;
  runtimeMemo = { bin, runtime };
  return runtime;
}

export async function finishEdit(raw: FinishParams, opts: { force?: boolean; trustedInputs?: string[] } = {}): Promise<MediaSuccess | MediaFailure> {
  const t0 = Date.now();
  const parsed = finishSchema.safeParse(raw);
  if (!parsed.success) return failure(TEMPLATE, "validate_params", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const p = parsed.data;
  const bad = p.steps.findIndex((s) => s.clip >= p.clips.length);
  if (bad >= 0) return failure(TEMPLATE, "validate_params", `steps.${bad}: clip ${p.steps[bad].clip} doesn't exist (${p.clips.length} clips)`);

  const metas = [];
  const inputs: Record<string, InputRecord> = {};
  for (const [i, c] of p.clips.entries()) {
    const name = `clips.${i}.media`;
    const err = checkInputFile(name, c.media, "video", inputRoots(), opts.trustedInputs);
    if (err) return failure(TEMPLATE, "validate_params", err);
    const meta = await probeVideo(name, c.media, { kind: "video", trimStart: "in_s", trimEnd: "out_s", maxSeconds: MAX_CLIP_S }, c, FPS);
    if (typeof meta === "string") return failure(TEMPLATE, "validate_params", meta);
    metas.push(meta);
    inputs[`clip${i}`] = { sha256: await hashFile(c.media), source: c.media, trim_s: meta.trim };
  }
  // One picture size per job: FilmCraft's behaviour with mixed sizes isn't verified yet.
  const sizes = metas.map((m) => preparedSize(m.width, m.height));
  const odd = sizes.findIndex(([w, h]) => w !== sizes[0][0] || h !== sizes[0][1]);
  if (odd >= 0) {
    return failure(TEMPLATE, "validate_params", `all clips must have the same picture size: clip 0 is ${sizes[0].join("×")}, clip ${odd} is ${sizes[odd].join("×")}`);
  }
  const size = sizes[0];
  // Every trim must leave its clip at least one frame.
  const left = metas.map((m) => m.frames);
  for (const s of p.steps) if (s.op === "trim") left[s.clip] -= s.frames;
  const empty = left.findIndex((f) => f < 1);
  if (empty >= 0) return failure(TEMPLATE, "validate_params", `the trims remove all of clip ${empty} (${metas[empty].frames} frames)`);
  const frames = left.reduce((a, b) => a + b, 0);

  const bin = findFilmcraft();
  if (!bin) return failure(TEMPLATE, "setup", "FilmCraft CLI not found: set REELWRIGHT_FILMCRAFT_BIN or build ~/cod/ship/filmcraft (cargo build --release -p filmcraft-cli)");
  let runtime: string;
  try { runtime = await runtimeOf(bin); } catch (e) { return failure(TEMPLATE, "setup", (e as Error).message); }

  const key = mediaKey({
    template: TEMPLATE, version: VERSION, runtime, prep: videoPrepId(FPS),
    clips: Object.values(inputs).map((r) => [r.sha256, r.trim_s]), steps: p.steps,
  });
  const dir = join(renderRoot(), key);
  const expects: OutputExpect[] = [
    { role: "deliverable", file: "video.mp4", width: size[0], height: size[1], alpha: false, frames, fps: FPS },
  ];
  const otioOut = join(dir, "timeline.otio");
  const otioCheck = (): Check => {
    try {
      const t = JSON.parse(readFileSync(otioOut, "utf8"));
      const clips = t.tracks.children.find((k: any) => k.kind === "Video").children.filter((c: any) => String(c.OTIO_SCHEMA).startsWith("Clip"));
      const got = clips.reduce((n: number, c: any) => n + c.source_range.duration.value, 0);
      return { name: `timeline.otio: ${frames} frames`, ok: Math.round(got) === frames, detail: `${got} frames in ${clips.length} clips` };
    } catch (e) {
      return { name: `timeline.otio: ${frames} frames`, ok: false, detail: (e as Error).message };
    }
  };

  return contentAddressedJob({
    template: TEMPLATE, key, dir, force: opts.force, lockStaleAfterS: 900,
    revalidate: async () => {
      const v = await validateOutputs(dir, expects);
      return { outputs: v.outputs, checks: [...v.checks, otioCheck()] };
    },
    produce: async () => {
      const prepared = [];
      for (const [i, c] of p.clips.entries()) {
        const out = join(dir, `clip${i}.mp4`);
        const why = await prepareVideo(c.media, metas[i], out, dir, FPS);
        if (why) return failure(TEMPLATE, "prepare_inputs", `clip ${i}: ${why}`, { key, dir });
        prepared.push({ path: out, frames: metas[i].frames });
      }
      const otioIn = join(dir, "input.otio");
      writeFileSync(otioIn, JSON.stringify(buildOtio(key, prepared, FPS), null, 1));

      // FilmCraft numbers clips at import; the same OTIO always gets the same ids. Ask once.
      const probe = join(dir, "probe.jsonl");
      writeFileSync(probe, probeScript(otioIn));
      const pr = await run(bin, ["run", probe], dir, 5 * 60_000);
      const seq0 = parseRun(pr.stdout).find((l) => l.id === "sequence.inspect")?.result;
      const clipIds: number[] = videoItems(seq0).map((it: any) => it.clip);
      if (pr.code !== 0 || clipIds.length !== prepared.length) {
        return failure(TEMPLATE, pr.timedOut ? "timeout" : "import", `FilmCraft imported ${clipIds.length} of ${prepared.length} clips`,
          { key, dir, log_tail: tail(pr.stdout, 20) });
      }

      const script = join(dir, "job.jsonl");
      writeFileSync(script, buildScript({ otio: otioIn, out: join(dir, "video.mp4"), otioOut, clipIds, size, steps: p.steps }));
      const t1 = Date.now();
      const r = await run(bin, ["run", script], dir, 30 * 60_000);
      const lines = parseRun(r.stdout);
      writeFileSync(join(dir, "filmcraft.log"), r.stdout);
      const failed = lines.find((l) => !l.ok);
      if (r.timedOut) return failure(TEMPLATE, "timeout", "FilmCraft didn't finish in 30 minutes", { key, dir, log_tail: tail(r.stdout, 20) });
      if (failed || r.code !== 0) {
        const stage = failed?.id === "file.exportMedia" ? "encode" : failed ? "edit" : "crashed";
        return failure(TEMPLATE, stage, failed ? `${failed.id}: ${failed.error}` : `filmcraft-cli exited ${r.code ?? r.signal}`,
          { key, dir, log_tail: tail(r.stdout, 20) });
      }
      const seq = lines.find((l) => l.id === "sequence.inspect")?.result;
      const v = await validateOutputs(dir, expects);
      const checks: Check[] = [
        { name: `sequence: ${frames} frames after the steps`, ok: seq?.durationFrames === frames, detail: String(seq?.durationFrames) },
        ...v.checks, otioCheck(),
      ];
      if (!checks.every((c) => c.ok)) {
        return failure(TEMPLATE, "validate_output", checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`).join("; "), { key, dir });
      }
      return {
        ok: true as const, template: TEMPLATE, template_version: VERSION, key, cached: false, dir, outputs: v.outputs,
        runtime, params: p, inputs,
        info: { timeline_otio: otioOut, frames, fps: FPS, clip_ids: clipIds, items: videoItems(seq).map((it: any) => ({ clip: it.clip, frames: it.durationFrames })) },
        checks, timings: { total: (Date.now() - t0) / 1000, filmcraft: (Date.now() - t1) / 1000 },
      };
    },
  });
}
