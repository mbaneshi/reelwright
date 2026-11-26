import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dataRoot as resolveDataRoot, rwEnv } from "@reelwright/media";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import {
  canonicalJson, checkInputFile, contentAddressedJob, failure, hashFile, mediaKey, probe, run, sha256, tail,
  validateOutputs, type MediaFailure, type MediaSuccess, type OutputExpect,
} from "@reelwright/media";
import presetsJson from "./presets.json" with { type: "json" };

// PhotoCraft polish producer (#364, spike #358, RFC #359 Q3): a still image plus a NAMED, reviewed
// preset → an exact-size, graded, opaque PNG for one platform. The model picks a preset; it never
// writes PhotoCraft actions. Chrome stays the layout engine (carousels); this only post-processes.
//
//   eve sends DATA → Zod → the image checked (input roots / trusted) and probed → ffmpeg cover-scales
//   (lanczos) and centre-crops to the preset's size → ONE `photocraft-cli batch` runs the preset's
//   grade → validated on disk.
//
// Why ffmpeg does the geometry: PhotoCraft's image.imageSize (lanczos and bicubic, @7ee4bb2) leaves
// light, half-transparent rows at the frame edges — up to 21 levels off on a flat colour. Its grade
// commands on an already-sized image leave the edges clean. Every preset ends with
// layer.flattenImage, so the output is RGB with no alpha.
// Beside normalizeImage (packages/generate), not instead of it: normalize FITS and pads (the whole
// image, for video frames); polish FILLS and crops (a full-bleed post).

const TEMPLATE = "photocraft_polish";
const VERSION = 1;
/** More enlargement than this is a different (upscaling) job, not polish. */
const MAX_UPSCALE = 2;
const MAX_INPUT_BYTES = 40 * 1024 * 1024;
const IMAGE_CODECS = ["png", "mjpeg", "webp"];

const env = (k: string) => process.env[k] || undefined;
const dataRoot = () => resolveDataRoot();
// D5 (ledger d-010): one media root.
export const renderRoot = () => rwEnv("PHOTOCRAFT_DIR") ?? join(dataRoot(), "renders", "photocraft");
export const inputRoots = () =>
  rwEnv("PHOTOCRAFT_INPUT_ROOTS")?.split(":").filter(Boolean)
    ?? [dataRoot(), join(homedir(), "Screenshots"), join(homedir(), "Pictures"), join(homedir(), "Downloads"), join(homedir(), "ai-images")];

/** The CLI to run: REELWRIGHT_PHOTOCRAFT_BIN (legacy MYTODO_PHOTOCRAFT_BIN), else the spike's clone (#358). Never looked up on PATH. */
export function findPhotocraft(): string | null {
  const bin = rwEnv("PHOTOCRAFT_BIN") ?? join(homedir(), "cod/ship/photocraft/target/release/photocraft-cli");
  return existsSync(bin) ? bin : null;
}

const action = z.object({ command: z.string().min(1), params: z.record(z.string(), z.unknown()) }).strict();
const preset = z.object({
  width: z.number().int().min(64).max(4096),
  height: z.number().int().min(64).max(4096),
  use: z.string(),
  actions: z.array(action).min(1),
}).strict();
export type Preset = z.infer<typeof preset>;
/** The reviewed presets (presets.json, imported so eve's bundle carries them). Adding one is a code
 *  change, never model input. */
export const PRESETS: Record<string, Preset> = z.record(z.string(), preset).parse(presetsJson);
export const PRESET_NAMES = Object.keys(PRESETS) as [string, ...string[]];

export const polishSchema = z.object({
  /** An absolute path to a PNG/JPEG/WebP under an input root, or a trusted path from content_assets. */
  image: z.string().min(1),
  preset: z.enum(PRESET_NAMES),
}).strict();
export type PolishParams = z.input<typeof polishSchema>;

/** The smallest size that covers W×H at the source's aspect ratio (each side at least the frame's). */
export function coverSize(w: number, h: number, W: number, H: number): [number, number] {
  const s = Math.max(W / w, H / h);
  return [Math.max(W, Math.round(w * s)), Math.max(H, Math.round(h * s))];
}

/** ffmpeg filter: cover-scale with lanczos, centre-crop to W×H, opaque RGB. */
const coverFilter = (sw: number, sh: number, W: number, H: number) =>
  `scale=${sw}:${sh}:flags=lanczos,crop=${W}:${H}:(iw-${W})/2:(ih-${H})/2,format=rgb24`;

let runtimeMemo: { bin: string; runtime: string } | null = null;
/** "photocraft-cli 0.2.0 (bin 1a2b3c4d5e6f) + ffmpeg 8.0.1": both programs that touch the pixels. */
async function runtimeOf(bin: string): Promise<string> {
  if (runtimeMemo?.bin === bin) return runtimeMemo.runtime;
  const v = await run(bin, ["--version"], homedir(), 30_000);
  const version = v.stdout.match(/photocraft-cli (\S+)/)?.[1];
  if (v.code !== 0 || !version) throw new Error(`${bin} --version failed: ${tail(v.stdout, 3)}`);
  const f = await run("ffmpeg", ["-hide_banner", "-version"], homedir(), 30_000);
  const ff = f.stdout.match(/ffmpeg version (\S+)/)?.[1];
  if (!ff) throw new Error("ffmpeg not found on PATH");
  const runtime = `photocraft-cli ${version} (bin ${(await hashFile(bin)).slice(0, 12)}) + ffmpeg ${ff}`;
  runtimeMemo = { bin, runtime };
  return runtime;
}

export async function polishImage(raw: PolishParams, opts: { force?: boolean; trustedInputs?: string[] } = {}): Promise<MediaSuccess | MediaFailure> {
  const t0 = Date.now();
  const parsed = polishSchema.safeParse(raw);
  if (!parsed.success) return failure(TEMPLATE, "validate_params", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const p = parsed.data;
  const pr = PRESETS[p.preset];

  const bad = checkInputFile("image", p.image, "video", inputRoots(), opts.trustedInputs ?? []); // "video" = no PNG-only check
  if (bad) return failure(TEMPLATE, "validate_params", bad);
  if (statSync(p.image).size > MAX_INPUT_BYTES) return failure(TEMPLATE, "validate_params", "image is larger than 40 MB");
  const info = await probe(p.image);
  const v = info?.streams?.find((s: any) => s.codec_type === "video");
  if (!v || !IMAGE_CODECS.includes(v.codec_name) || !(v.width > 0 && v.height > 0)) {
    return failure(TEMPLATE, "validate_params", `image isn't a PNG, JPEG or WebP picture: ${p.image}`);
  }
  const [w, h] = [v.width as number, v.height as number];
  const scale = Math.max(pr.width / w, pr.height / h);
  if (scale > MAX_UPSCALE) {
    return failure(TEMPLATE, "validate_params",
      `image is ${w}×${h}; ${p.preset} (${pr.width}×${pr.height}) would enlarge it ${scale.toFixed(2)}× (max ${MAX_UPSCALE}×)`);
  }

  const bin = findPhotocraft();
  if (!bin) return failure(TEMPLATE, "setup", "PhotoCraft CLI not found: set REELWRIGHT_PHOTOCRAFT_BIN or build ~/cod/ship/photocraft (cargo build --release -p photocraft-cli)");
  let runtime: string;
  try { runtime = await runtimeOf(bin); } catch (e) { return failure(TEMPLATE, "setup", (e as Error).message); }

  const sha = await hashFile(p.image);
  const [sw, sh] = coverSize(w, h, pr.width, pr.height);
  // The preset's content, not just its name: editing presets.json is a new identity.
  const key = mediaKey({ template: TEMPLATE, version: VERSION, runtime, input: sha, preset: p.preset, recipe: sha256(canonicalJson(pr)), cover: [sw, sh] });
  const dir = join(renderRoot(), key);
  const expect: OutputExpect[] = [{ role: "deliverable", file: "polished.png", width: pr.width, height: pr.height, alpha: false }];

  return contentAddressedJob({
    template: TEMPLATE, key, dir, force: opts.force, lockStaleAfterS: 120,
    revalidate: () => validateOutputs(dir, expect),
    produce: async () => {
      const inDir = join(dir, "in");
      const outDir = join(dir, "out");
      rmSync(inDir, { recursive: true, force: true });
      rmSync(outDir, { recursive: true, force: true });
      mkdirSync(inDir, { recursive: true });
      mkdirSync(outDir, { recursive: true });
      const cropped = join(inDir, "frame.png");
      const c = await run("ffmpeg", ["-v", "error", "-y", "-i", p.image, "-vf", coverFilter(sw, sh, pr.width, pr.height), "-frames:v", "1", cropped], dir, 120_000);
      if (c.code !== 0) return failure(TEMPLATE, "prepare_inputs", `ffmpeg couldn't scale and crop the image: ${tail(c.stdout, 5)}`, { key, dir });

      const actions = join(dir, "actions.json");
      writeFileSync(actions, JSON.stringify(pr.actions, null, 1) + "\n");
      const r = await run(bin, ["batch", "--actions", actions, "--in", inDir, "--out", outDir, "--format", "png"], dir, 120_000);
      writeFileSync(join(dir, "photocraft.log"), r.stdout);
      if (r.timedOut) return failure(TEMPLATE, "timeout", "PhotoCraft didn't finish in 2 minutes", { key, dir, log_tail: tail(r.stdout, 20) });
      if (r.code !== 0) {
        const failed = r.stdout.match(/^FAIL\s+.*$/m)?.[0];
        return failure(TEMPLATE, r.code === null ? "crashed" : "grade", failed ?? `photocraft-cli exited ${r.code ?? r.signal}`,
          { key, dir, log_tail: tail(r.stdout, 20) });
      }
      const made = join(outDir, "frame.png");
      if (!existsSync(made)) return failure(TEMPLATE, "grade", "PhotoCraft reported success but wrote no image", { key, dir, log_tail: tail(r.stdout, 20) });
      renameSync(made, join(dir, "polished.png"));

      const { outputs, checks } = await validateOutputs(dir, expect);
      if (!checks.every((x) => x.ok)) {
        return failure(TEMPLATE, "validate_output", checks.filter((x) => !x.ok).map((x) => `${x.name} (${x.detail})`).join("; "), { key, dir });
      }
      return {
        ok: true as const, template: TEMPLATE, template_version: VERSION, key, cached: false, dir, outputs, runtime,
        params: p, inputs: { image: { sha256: sha, source: p.image } },
        info: { preset: p.preset, use: pr.use, source_size: [w, h], cover_size: [sw, sh], actions: pr.actions.map((a) => a.command) },
        checks, timings: { total: (Date.now() - t0) / 1000 },
      };
    },
  });
}
