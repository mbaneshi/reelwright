import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import {
  checkInputFile, contentAddressedJob, failure, hashFile, mediaKey, pixelAt, run, tail, validateOutputs,
  type MediaFailure, type MediaSuccess, type OutputExpect,
} from "@reelwright/media";
import { ffmpegVersion, inputRoots, renderRoot } from "./common";

// Normalize (#233): any still image → an exact W×H frame (default 1080×1920, a Short / Reel).
// The image is scaled to fit inside the frame (never cropped, never stretched) and the rest is
// filled with the image's OWN background colour, sampled at a corner pixel — so a 2:3 render
// (1024×1536 → 1080×1620) gets 150 px bands top and bottom that are invisible against it. The
// sampled colour matters: gpt-image renders "#1A1A1A" as #111010, and a padded #1A1A1A band
// would show as a seam.

const TEMPLATE = "normalize_frame";
const VERSION = 2; // 2: background sampled 12 px in from the corner (screenshots have a thin dark edge)

/** RRGGBB of the background, sampled 12 px in from the top-left corner: a macOS screenshot of an
 *  image has a 1–2 px dark edge (the manual EP01 is #000000 at (2,2) but #191919 inside). */
export async function sampleBackground(path: string): Promise<string> {
  return (await pixelAt(path, 12, 12)).slice(0, 6);
}

/** ffmpeg filter: fit inside W×H, pad centred with `bg`. */
export const fitPadFilter = (w: number, h: number, bg: string) =>
  `scale=w=${w}:h=${h}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x${bg},format=rgb24`;

/** Writes `out` (PNG) = `src` fitted into W×H on its own background. Returns the colour used, or an error. */
export async function fitToFrame(src: string, out: string, w = 1080, h = 1920, bg?: string): Promise<{ bg: string } | { error: string }> {
  const colour = bg ?? (await sampleBackground(src));
  if (!/^[0-9A-F]{6}$/i.test(colour)) return { error: `couldn't sample a background colour from ${src}` };
  mkdirSync(dirname(out), { recursive: true });
  const r = await run("ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", fitPadFilter(w, h, colour), "-frames:v", "1", out], dirname(out), 120_000);
  if (r.code !== 0) return { error: `ffmpeg failed: ${tail(r.stdout, 5)}` };
  return { bg: colour.toUpperCase() };
}

/** The output checks for a normalized frame: exact size, no alpha, corner = the sampled colour. */
export const frameExpect = (file: string, w: number, h: number, bg: string, role = "deliverable"): OutputExpect =>
  ({ role, file, width: w, height: h, alpha: false, background: { hex: bg, tolerance: 3 } });

export const normalizeSchema = z.object({
  /** An absolute path to a PNG/JPEG under an allowed input root. */
  image: z.string().min(1),
  width: z.number().int().min(64).max(4096).default(1080),
  height: z.number().int().min(64).max(4096).default(1920),
  /** Pad colour override (RRGGBB); default: sampled from the image's corner. */
  background: z.string().regex(/^[0-9A-Fa-f]{6}$/).optional(),
});
export type NormalizeParams = z.input<typeof normalizeSchema>;

/** A content-addressed producer around fitToFrame, for images that didn't come from a generator. */
export async function normalizeImage(raw: NormalizeParams, opts: { force?: boolean; trustedInputs?: string[] } = {}): Promise<MediaSuccess | MediaFailure> {
  const t0 = Date.now();
  const parsed = normalizeSchema.safeParse(raw);
  if (!parsed.success) return failure(TEMPLATE, "validate_params", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const p = parsed.data;
  const bad = checkInputFile("image", p.image, "video", inputRoots(), opts.trustedInputs ?? []); // "video" = no PNG-only check
  if (bad) return failure(TEMPLATE, "validate_params", bad);
  let runtime: string;
  try { runtime = await ffmpegVersion(); } catch (e) { return failure(TEMPLATE, "setup", (e as Error).message); }
  const sha = await hashFile(p.image);
  const key = mediaKey({ template: TEMPLATE, version: VERSION, input: sha, w: p.width, h: p.height, bg: p.background?.toUpperCase(), runtime });
  const dir = join(renderRoot(), "normalize", key);
  const bgOf = async () => (p.background?.toUpperCase() ?? (await sampleBackground(p.image)));
  return contentAddressedJob({
    template: TEMPLATE, key, dir, force: opts.force, lockStaleAfterS: 120,
    revalidate: async () => validateOutputs(dir, [frameExpect("frame.png", p.width, p.height, await bgOf())]),
    produce: async () => {
      const made = await fitToFrame(p.image, join(dir, "frame.png"), p.width, p.height, p.background);
      if ("error" in made) return failure(TEMPLATE, "encode", made.error, { key, dir });
      const { outputs, checks } = await validateOutputs(dir, [frameExpect("frame.png", p.width, p.height, made.bg)]);
      if (!checks.every((c) => c.ok)) return failure(TEMPLATE, "validate_output", checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`).join("; "), { key, dir });
      return {
        ok: true as const, template: TEMPLATE, template_version: VERSION, key, cached: false, dir, outputs, runtime,
        params: { width: p.width, height: p.height, background: p.background }, inputs: { image: { sha256: sha, source: p.image } },
        info: { background: made.bg }, checks, timings: { total: (Date.now() - t0) / 1000 },
      };
    },
  });
}
