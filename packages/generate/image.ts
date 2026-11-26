import { rwEnv } from "@reelwright/media";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  contentAddressedJob, failure, mediaKey, probe, run, sha256, validateOutputs,
  type MediaFailure, type MediaSuccess, type OutputExpect,
} from "@reelwright/media";
import { post, type Call } from "./avalai";
import { ffmpegVersion, renderRoot } from "./common";
import { fitToFrame, frameExpect, sampleBackground } from "./normalize";

// Image generator (#233): a prompt (optionally behind a named style block) → AvalAI → a PNG,
// normalized to 1080×1920. Shelves the ChatGPT browser route: the API needs no browser, no
// session token and no generation-account profile (d-012).
//
// Routes (per ~/aval-ai/MEDIA_APIS.md and docs/fa/providers/gemini.md):
//   gpt-image-2.5-*        POST /v1/images/generations — always answers base64
//   gemini-3.1-flash-image POST /v1/chat/completions with modalities ["image","text"] and
//                          generationConfig.imageConfig.aspectRatio — answers message.images[]
// Content-addressed like every producer: the same request returns the same files without a
// second paid call. Generation isn't deterministic, so `force` is how you ask for a new take.

const TEMPLATE = "image";
const VERSION = 1;
export const PRIMARY_MODEL = "gpt-image-2.5-flare";
export const FALLBACK_MODEL = "gemini-3.1-flash-image";

const pkgRoot = () => {
  const candidates = [rwEnv("GENERATE_PKG"), import.meta.dir, join(process.cwd(), "../../packages/generate"), join(process.cwd(), "packages/generate")];
  return candidates.find((d) => d && existsSync(join(d, "styles"))) ?? import.meta.dir;
};

/** Named style blocks: packages/generate/styles/<name>.txt. */
export function loadStyle(name: string): string | null {
  if (!/^[a-z0-9-]+$/.test(name)) return null;
  const f = join(pkgRoot(), "styles", `${name}.txt`);
  return existsSync(f) ? readFileSync(f, "utf8").trim() : null;
}

export const imageSchema = z.object({
  prompt: z.string().min(1).max(8000),
  /** A style block name (styles/<name>.txt), prepended to the prompt. */
  style: z.string().regex(/^[a-z0-9-]+$/).optional(),
  model: z.enum(["gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "gemini-3.1-flash-image"]).default(PRIMARY_MODEL),
  /** Try the other route when the first one fails. */
  fallback: z.boolean().default(true),
  quality: z.enum(["low", "medium", "high"]).default("medium"),
  /** Fit into 1080×1920 on the image's own background. */
  normalize: z.boolean().default(true),
});
export type ImageParams = z.input<typeof imageSchema>;

type Attempt = { model: string; route: string; status: number; request_id: string | null; seconds: number; usage?: unknown; error?: string };

async function callModel(model: string, prompt: string, quality: string, fetchImpl?: typeof fetch): Promise<{ call: Call; png?: Buffer; route: string; error?: string }> {
  if (model.startsWith("gemini-")) {
    const route = "/v1/chat/completions";
    const call = await post(route, {
      model, messages: [{ role: "user", content: prompt }], modalities: ["image", "text"],
      generationConfig: { imageConfig: { aspectRatio: "9:16", imageSize: "1K" } },
    }, { fetchImpl });
    if (call.error) return { call, route, error: call.error };
    const url: string | undefined = call.json?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    const b64 = url?.startsWith("data:") ? url.slice(url.indexOf(",") + 1) : undefined;
    return b64 ? { call, route, png: Buffer.from(b64, "base64") } : { call, route, error: "no image in the response" };
  }
  const route = "/v1/images/generations";
  const call = await post(route, { model, prompt, size: "1024x1536", quality, n: 1, response_format: "b64_json" }, { fetchImpl });
  if (call.error) return { call, route, error: call.error };
  const b64: string | undefined = call.json?.data?.[0]?.b64_json;
  return b64 ? { call, route, png: Buffer.from(b64, "base64") } : { call, route, error: "no image in the response" };
}

export type ImageSuccess = MediaSuccess;

export async function generateImage(raw: ImageParams, opts: { force?: boolean; fetchImpl?: typeof fetch } = {}): Promise<MediaSuccess | MediaFailure> {
  const t0 = Date.now();
  const parsed = imageSchema.safeParse(raw);
  if (!parsed.success) return failure(TEMPLATE, "validate_params", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const p = parsed.data;
  let styleText = "";
  if (p.style) {
    const s = loadStyle(p.style);
    if (s === null) return failure(TEMPLATE, "validate_params", `unknown style "${p.style}" (styles/*.txt)`);
    styleText = s;
  }
  const fullPrompt = styleText ? `${styleText}\n\n${p.prompt.trim()}` : p.prompt.trim();
  let ffmpeg: string;
  try { ffmpeg = await ffmpegVersion(); } catch (e) { return failure(TEMPLATE, "setup", (e as Error).message); }
  // Identity: what was asked for (the full prompt text, so editing a style file is a new image).
  const key = mediaKey({ template: TEMPLATE, version: VERSION, prompt: sha256(fullPrompt), model: p.model, fallback: p.fallback,
    quality: p.quality, normalize: p.normalize, ffmpeg });
  const dir = join(renderRoot(), "image", key);

  const expects = (info: { master: { w: number; h: number }; background: string }): OutputExpect[] => [
    { role: "master", file: "master.png", width: info.master.w, height: info.master.h, alpha: false },
    ...(p.normalize ? [frameExpect("image.png", 1080, 1920, info.background)] : []),
  ];

  return contentAddressedJob({
    template: TEMPLATE, key, dir, force: opts.force, lockStaleAfterS: 600,
    revalidate: async () => {
      const prev = JSON.parse(readFileSync(join(dir, "result.json"), "utf8"));
      return validateOutputs(dir, expects(prev.info));
    },
    produce: async () => {
      const models = [p.model, ...(p.fallback ? [p.model === FALLBACK_MODEL ? PRIMARY_MODEL : FALLBACK_MODEL] : [])];
      const attempts: Attempt[] = [];
      let png: Buffer | undefined;
      let used: string | undefined;
      for (const model of models) {
        const r = await callModel(model, fullPrompt, p.quality, opts.fetchImpl);
        attempts.push({ model, route: r.route, status: r.call.status, request_id: r.call.requestId, seconds: r.call.seconds,
          usage: r.call.json?.usage, error: r.error });
        if (r.png) { png = r.png; used = model; break; }
      }
      if (!png || !used) {
        return failure(TEMPLATE, "generate", `every model failed: ${attempts.map((a) => `${a.model}: ${a.error}`).join(" | ")}`,
          { key, dir, timings: { total: (Date.now() - t0) / 1000 } });
      }
      const master = join(dir, "master.png");
      const isPng = png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      if (isPng) writeFileSync(master, png);
      else {
        // Gemini may answer JPEG or WebP: keep the provider's bytes, store the master as PNG.
        const rawPath = join(dir, "provider.bin");
        writeFileSync(rawPath, png);
        const c = await run("ffmpeg", ["-v", "error", "-y", "-i", rawPath, "-frames:v", "1", master], dir, 60_000);
        if (c.code !== 0) return failure(TEMPLATE, "encode", `couldn't convert the provider's image to PNG: ${c.stdout.slice(-300)}`, { key, dir });
      }
      const pr = await probe(master);
      const v = pr?.streams?.find((s: any) => s.codec_type === "video");
      if (!v) return failure(TEMPLATE, "validate_output", "the provider's bytes aren't a readable image", { key, dir });
      let background = await sampleBackground(master);
      if (p.normalize) {
        // Re-encode the master as PNG too: Gemini can answer JPEG/WebP bytes.
        const made = await fitToFrame(master, join(dir, "image.png"), 1080, 1920, background);
        if ("error" in made) return failure(TEMPLATE, "encode", made.error, { key, dir });
        background = made.bg;
      }
      const info = { master: { w: v.width, h: v.height }, background: background.toUpperCase() };
      const { outputs, checks } = await validateOutputs(dir, expects(info));
      if (!checks.every((c) => c.ok)) {
        return failure(TEMPLATE, "validate_output", checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`).join("; "), { key, dir });
      }
      const last = attempts[attempts.length - 1];
      return {
        ok: true as const, template: TEMPLATE, template_version: VERSION, key, cached: false, dir, outputs,
        runtime: `avalai ${used}; ${ffmpeg}`,
        params: { prompt: p.prompt, style: p.style, model: p.model, fallback: p.fallback, quality: p.quality, normalize: p.normalize },
        inputs: {},
        info: {
          ...info,
          prompt_full: fullPrompt,
          // What the payload keeps for spend and cost lookup (#232 will read these).
          provider: { name: "avalai", model: used, request_id: last.request_id, usage: last.usage, seconds: last.seconds, attempts },
        },
        checks, timings: { total: (Date.now() - t0) / 1000, provider: attempts.reduce((s, a) => s + a.seconds, 0) },
      };
    },
  });
}
