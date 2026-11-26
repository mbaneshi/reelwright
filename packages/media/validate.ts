import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Check, MediaFile } from "./contract";
import { describe, pixelAt, probe } from "./media";
import { run, tail } from "./process";

/** What one output file must be. */
export type OutputExpect = {
  role: MediaFile["role"];
  file: string; // name inside the job directory
  width: number;
  height: number;
  alpha: boolean;
  frames?: number; // video only
  fps?: number; // video only
  /** A solid background colour sampled at pixel (2,2), with a per-channel tolerance. */
  background?: { hex: string; tolerance: number; time?: number };
  /** The corner pixel must be fully transparent. */
  transparentCorner?: boolean;
  /** An audio file (#233): checked for sample rate, channels, a duration and a clean decode
   *  instead of size and alpha (pass width/height 0). */
  audio?: { sampleRate: number; channels: number };
};

/** Checks the files on disk against what the job asked for. Run after producing and on every cache hit. */
export async function validateOutputs(dir: string, expects: OutputExpect[]): Promise<{ outputs: MediaFile[]; checks: Check[] }> {
  const checks: Check[] = [];
  const outputs: MediaFile[] = [];
  const found: [OutputExpect, MediaFile][] = [];
  for (const e of expects) {
    const path = join(dir, e.file);
    const p = await probe(path);
    if (!p) {
      checks.push({ name: `${e.role}: exists and decodes`, ok: false, detail: existsSync(path) ? "ffprobe can't read it" : "missing" });
      continue;
    }
    const m = describe(path, e.role, p);
    outputs.push(m);
    found.push([e, m]);
    if (e.audio) {
      checks.push({ name: `${e.role}: ${e.audio.sampleRate} Hz, ${e.audio.channels} ch`,
        ok: m.sample_rate === e.audio.sampleRate && m.channels === e.audio.channels, detail: `${m.sample_rate} Hz, ${m.channels} ch` });
      checks.push({ name: `${e.role}: has a duration`, ok: (m.duration_s ?? 0) > 0, detail: `${m.duration_s} s` });
      const dec = await run("ffmpeg", ["-v", "error", "-i", path, "-f", "null", "-"], dir, 120_000);
      checks.push({ name: `${e.role}: decodes cleanly`, ok: dec.code === 0 && !dec.stdout.trim(), detail: tail(dec.stdout, 3) || undefined });
      continue;
    }
    checks.push({ name: `${e.role}: ${e.width}×${e.height}`, ok: m.width === e.width && m.height === e.height, detail: `${m.width}×${m.height}` });
    checks.push({ name: `${e.role}: alpha ${e.alpha}`, ok: m.alpha === e.alpha, detail: m.codec });
    if (e.frames !== undefined) {
      checks.push({ name: `${e.role}: ${e.frames} frames at ${e.fps} fps`, ok: m.frames === e.frames && m.fps === e.fps,
        detail: `${m.frames} @ ${m.fps}` });
      // Full decode: catches truncated or corrupt files that still have a readable header.
      const dec = await run("ffmpeg", ["-v", "error", "-i", path, "-f", "null", "-"], dir, 120_000);
      checks.push({ name: `${e.role}: decodes cleanly`, ok: dec.code === 0 && !dec.stdout.trim(), detail: tail(dec.stdout, 3) || undefined });
    }
  }
  for (const [e, m] of found) {
    if (e.background) {
      const got = await pixelAt(m.path, 2, 2, e.background.time ?? 0);
      const want = e.background.hex;
      const diff = Math.max(...[0, 2, 4].map((i) => Math.abs(parseInt(got.slice(i, i + 2), 16) - parseInt(want.slice(i, i + 2), 16))));
      const tol = e.background.tolerance;
      checks.push({ name: `${e.role}: background ${want}${tol ? ` ±${tol}` : ""}`, ok: diff <= tol, detail: got });
    }
    if (e.transparentCorner) {
      const a = (await pixelAt(m.path, 2, 2, 0, true)).slice(6, 8);
      checks.push({ name: `${e.role}: transparent background`, ok: a === "00", detail: `alpha ${a}` });
    }
  }
  return { outputs, checks };
}
