// The carousel producer (#199): a spec in, per language — slide PNGs, a LinkedIn document PDF, a
// contact sheet and captions.md — out, through the shared media contract (d-006):
// content-addressed job, validated on disk, MediaSuccess | MediaFailure, never throws.
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkInputFile, contentAddressedJob, failure, hashFile, mediaKey, sha256, validateOutputs,
  type Check, type MediaFailure, type MediaFile, type MediaSuccess, type OutputExpect,
} from "@reelwright/media";
import { brandViolations, CarouselSpec, motionViolations, type Lang, type Slide } from "./spec";
import { collectFacts, factKeys, resolveFacts, type Fact, type FactReader } from "./facts";
import { captionsMd, documentHtml, sheetHtml, sheetSize, slideHtml } from "./html";
import { chromeVersion, printPdf, shoot, shootFrames, withBrowser } from "./render";
import {
  buildTimeline, describeClip, encodeFrames, encodeVideoSlide, ffmpegVersion, fitInto, FPS, MAX_CLIP_S, slideMotion,
  stillWithLastFrame, videoFrames, visibleBox, type Box, type Clip,
} from "./motion";
import { CANVAS, FONTS, FONTS_FOR, type Canvas } from "./theme";

export { CarouselSpec } from "./spec";
export { FACTS, type Fact, type FactReader } from "./facts";
export { stats } from "./render";

export const TEMPLATE = "carousel";
export const TEMPLATE_VERSION = 1;
const LANGS: Lang[] = ["en", "fa"];

const env = (k: string) => process.env[k] || undefined;
// D5 (ledger d-010): one media root. Carousels live under renders/carousel/<key>/.
export const dataRoot = () => resolveDataRoot();
const renderRoot = () => env("MYTODO_CAROUSEL_DIR") ?? join(dataRoot(), "renders", "carousel");
// Where the avatar may come from.
const inputRoots = () =>
  (env("MYTODO_CAROUSEL_INPUT_ROOTS")?.split(":") ?? [dataRoot(), join(homedir(), "mbaneshi-assets"), join(homedir(), "Pictures")]).filter(Boolean);

const packageRoot = () => dirname(fileURLToPath(import.meta.url));
const fontsDir = () => join(packageRoot(), "fonts");

export type CarouselSuccess = MediaSuccess & {
  info: {
    slug: string; langs: Lang[]; canvases: Canvas[]; slides: Record<string, number>; captions: Record<string, string>; documents: Record<string, string>;
    /** Keyed like the sheet roles, minus `sheet_`: `en` (portrait), `en_square`, `fa_story`, … */
    sheets: Record<string, string>;
    /** Animated slides' MP4s (#228), keyed like `sheets`; absent when no slide moves. */
    videos?: Record<string, string[]>;
    /** The facts the spec's tokens were filled from (#210); also written to `facts.json`. */
    facts?: Record<string, Fact>;
  };
};
export type CarouselOutcome = CarouselSuccess | MediaFailure;

// Portrait keeps the paths and role names it had before there were other canvases.
const nn = (i: number) => String(i + 1).padStart(2, "0");
const canvasDir = (lang: Lang, c: Canvas) => (c === "portrait" ? lang : `${lang}/${c}`);
const tag = (lang: Lang, c: Canvas) => (c === "portrait" ? lang : `${lang}_${c}`);
const slideFile = (lang: Lang, c: Canvas, i: number) => `${canvasDir(lang, c)}/slide-${nn(i)}.png`;
const sheetFile = (lang: Lang, c: Canvas) => `${canvasDir(lang, c)}/sheet.png`;
const videoFile = (lang: Lang, c: Canvas, i: number) => `${canvasDir(lang, c)}/slide-${nn(i)}.mp4`;
const videoBlock = (slide: Slide) => slide.blocks.find((b) => b.type === "video") as Extract<Slide["blocks"][number], { type: "video" }> | undefined;
const videoSrc = (slide: Slide) => videoBlock(slide)?.src;

/** Everything about the output that isn't in the spec: the engine's source and the faces. */
function sourcesHash(): string {
  const files = ["theme.ts", "html.ts", "render.ts", "client.ts", "facts.ts", "motion.ts"].map((f) => readFileSync(join(packageRoot(), f)));
  const fonts = Object.values(FONTS).map((f) => readFileSync(join(fontsDir(), f)));
  return sha256(Buffer.concat([...files, ...fonts]));
}

/** A PDF can't be probed by ffprobe; check it exists, is a PDF, and has one page per slide. */
function checkPdf(dir: string, lang: Lang, pages: number): { file?: MediaFile; checks: Check[] } {
  const role = `document_${lang}`;
  const path = join(dir, lang, "linkedin.pdf");
  if (!existsSync(path)) return { checks: [{ name: `${role}: exists`, ok: false, detail: "missing" }] };
  const raw = readFileSync(path);
  const text = raw.toString("latin1");
  const got = (text.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
  return {
    file: { role, path, mime: "application/pdf", codec: "pdf", width: CANVAS.portrait.width, height: CANVAS.portrait.height, alpha: false, bytes: statSync(path).size },
    checks: [
      { name: `${role}: is a PDF`, ok: text.startsWith("%PDF-") },
      { name: `${role}: ${pages} pages`, ok: got === pages, detail: `${got}` },
    ],
  };
}

export async function produceCarousel(
  input: unknown,
  opts: { force?: boolean; trustedInputs?: string[]; factReaders?: Record<string, FactReader> } = {},
): Promise<CarouselOutcome> {
  const t0 = Date.now();
  const fail = (stage: string, error: string, extra: Partial<MediaFailure> = {}) =>
    failure(TEMPLATE, stage, error, { timings: { total: (Date.now() - t0) / 1000 }, ...extra });

  // Proof facts (#210): tokens are filled from their sources before anything else looks at the
  // text, so the resolved numbers are what gets validated, rendered and hashed into the key.
  const keys = factKeys(input);
  let facts: Record<string, Fact> | undefined;
  if (keys.length) {
    const got = await collectFacts(keys, { readers: opts.factReaders });
    if (!got.ok) return fail("validate_params", got.error);
    facts = got.facts;
    try {
      input = resolveFacts(input, facts);
    } catch (e) {
      return fail("validate_params", (e as Error).message);
    }
  }

  const parsed = CarouselSpec.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 6).map((i) => `${i.path.join(".") || "(spec)"}: ${i.message}`).join("; ");
    return fail("validate_params", `the spec doesn't validate: ${issues}`);
  }
  const spec = parsed.data;
  const off = brandViolations(spec);
  if (off.length) return fail("validate_params", `off-brand: ${off.join("; ")}`);
  const bad = checkInputFile("author.avatar", spec.author.avatar, "png", inputRoots(), opts.trustedInputs);
  if (bad) return fail("validate_params", bad);
  const motionOff = motionViolations(spec);
  if (motionOff.length) return fail("validate_params", motionOff.join("; "));

  // Video blocks are declared inputs: under a root, readable, short enough; their bytes join the key.
  const clips = new Map<string, { clip: Clip; sha: string; crop?: Box }>();
  for (const cut of Object.values(spec.langs)) {
    for (const slide of cut?.slides ?? []) {
      const src = videoSrc(slide);
      if (!src || clips.has(src)) continue;
      const why = checkInputFile("video.src", src, "video", inputRoots(), opts.trustedInputs);
      if (why) return fail("validate_params", why);
      const clip = await describeClip(src);
      if (!clip) return fail("validate_params", `video.src isn't a readable video: ${src}`);
      if (!(clip.duration > 0) || clip.duration > MAX_CLIP_S) return fail("validate_params", `video.src must be 0–${MAX_CLIP_S} s long (${src} is ${clip.duration} s)`);
      clips.set(src, { clip, sha: await hashFile(src) });
    }
  }
  const moving = Object.values(spec.langs).some((cut) => cut?.slides.some((sl) => slideMotion(sl)));
  const ffmpeg = moving ? await ffmpegVersion() : null;
  if (moving && !ffmpeg) return fail("setup", "ffmpeg not found — animated slides need it");

  const chrome = await chromeVersion();
  if (!chrome) return fail("setup", `Chrome not found at ${env("MYTODO_CHROME") ?? "the default macOS location"} (set MYTODO_CHROME)`);

  const avatarSha = await hashFile(spec.author.avatar);
  // Bytes count, not paths: the avatar's and every clip's paths leave the identity; their hashes stay.
  const identityParams = JSON.parse(JSON.stringify({ ...spec, author: { ...spec.author, avatar: undefined } },
    (k, v) => (k === "src" ? clips.get(v)?.sha : v)));
  const inputHashes = { avatar: avatarSha, ...Object.fromEntries([...clips.values()].map((c) => [`video_${c.sha.slice(0, 12)}`, c.sha])) };
  const key = mediaKey({ template: TEMPLATE, version: TEMPLATE_VERSION, sources: sourcesHash(), params: identityParams, inputs: inputHashes, chrome, canvas: CANVAS, ...(ffmpeg && { ffmpeg }) });
  const dir = join(renderRoot(), key);
  const langs = LANGS.filter((l) => spec.langs[l]);
  const counts = Object.fromEntries(langs.map((l) => [l, spec.langs[l]!.slides.length]));
  const canvases = spec.canvases;
  const pdf = canvases.includes("portrait"); // the LinkedIn document is portrait-only

  const expects: OutputExpect[] = langs.flatMap((l) => canvases.flatMap((c) => [
    ...spec.langs[l]!.slides.map((_, i) => ({ role: `slide_${tag(l, c)}_${nn(i)}`, file: slideFile(l, c, i), ...CANVAS[c], alpha: false })),
    { role: `sheet_${tag(l, c)}`, file: sheetFile(l, c), ...sheetSize(counts[l]!, c), alpha: false },
    ...spec.langs[l]!.slides.flatMap((slide, i) => {
      const kind = slideMotion(slide);
      if (!kind) return [];
      const frames = kind === "build" ? buildTimeline(slide).frames : videoFrames(clips.get(videoSrc(slide)!)!.clip);
      return [{ role: `video_${tag(l, c)}_${nn(i)}`, file: videoFile(l, c, i), ...CANVAS[c], alpha: false, frames, fps: FPS }];
    }),
  ]));
  const revalidate = async () => {
    const r = await validateOutputs(dir, expects);
    for (const l of langs) {
      if (pdf) {
        const p = checkPdf(dir, l, counts[l]!);
        if (p.file) r.outputs.push(p.file);
        r.checks.push(...p.checks);
      }
      const cap = join(dir, l, "captions.md");
      r.checks.push({ name: `captions_${l}: written`, ok: existsSync(cap) && statSync(cap).size > 0 });
    }
    if (facts) r.checks.push({ name: "facts: recorded", ok: existsSync(join(dir, "facts.json")) });
    return r;
  };

  return contentAddressedJob<CarouselSuccess>({
    template: TEMPLATE, key, dir, force: opts.force, lockStaleAfterS: 600,
    revalidate,
    produce: async () => {
      const work = join(dir, "work");
      for (const d of [work, ...langs.map((l) => join(dir, l))]) { // canvas dirs live inside the lang dir
        rmSync(d, { recursive: true, force: true });
        mkdirSync(d, { recursive: true });
      }
      const avatar = join(work, "avatar.png"); // the runtime only ever sees the job's copy
      copyFileSync(spec.author.avatar, avatar);

      const stop: { failure?: MediaFailure } = {};
      try {
        await withBrowser(async (b) => {
          for (const lang of langs) {
            const cut = spec.langs[lang]!;
            for (const canvas of canvases) {
              const { width, height } = CANVAS[canvas];
              const where = `${lang} ${canvas}`;
              mkdirSync(join(dir, canvasDir(lang, canvas)), { recursive: true });
              const pngs: string[] = [];
              for (const [i, slide] of cut.slides.entries()) {
                const html = join(work, `${tag(lang, canvas)}-${nn(i)}.html`);
                writeFileSync(html, slideHtml(slide, { lang, canvas, index: i, total: cut.slides.length, author: spec.author, avatar, fontsDir: fontsDir() }));
                const png = join(dir, slideFile(lang, canvas, i));
                const kind = slideMotion(slide);
                // A video slide's own screenshot is just the frame; its PNG is composed below.
                const shot = kind === "video" ? join(work, `${tag(lang, canvas)}-${nn(i)}-frame.png`) : png;
                const rep = await shoot(b, html, shot, width, height, FONTS_FOR[lang]);
                if (rep.fontsMissing.length) {
                  stop.failure = fail("setup", `${where} slide ${i + 1}: font(s) never loaded: ${rep.fontsMissing.join(", ")}`, { key, dir });
                  return;
                }
                if (rep.overflow.length) {
                  stop.failure = fail("validate_output", `${where} slide ${i + 1} doesn't fit — cut copy or set a smaller size: ${rep.overflow.join("; ")}`, { key, dir });
                  return;
                }
                const mp4 = join(dir, videoFile(lang, canvas, i));
                if (kind === "build") {
                  const tl = buildTimeline(slide);
                  const motionHtml = join(work, `${tag(lang, canvas)}-${nn(i)}-motion.html`);
                  writeFileSync(motionHtml, slideHtml(slide, { lang, canvas, index: i, total: cut.slides.length, author: spec.author, avatar, fontsDir: fontsDir(), motionCss: tl.css }));
                  const frames = join(work, `frames-${tag(lang, canvas)}-${nn(i)}`);
                  mkdirSync(frames, { recursive: true });
                  await shootFrames(b, motionHtml, frames, width, height, tl.frames, FPS);
                  const err = await encodeFrames(frames, tl.frames, mp4, work);
                  rmSync(frames, { recursive: true, force: true });
                  if (err) { stop.failure = fail("encode", `${where} slide ${i + 1}: ${err}`, { key, dir }); return; }
                } else if (kind === "video") {
                  const src = videoSrc(slide)!, c = clips.get(src)!;
                  const box = rep.boxes[0];
                  if (!box) { stop.failure = fail("validate_output", `${where} slide ${i + 1}: the video box didn't render`, { key, dir }); return; }
                  c.crop ??= await visibleBox(src, c.clip, work);
                  const at = fitInto(c.crop, box);
                  const err = (await stillWithLastFrame({ frame: shot, clip: src, duration: c.clip.duration, still: videoBlock(slide)!.still, crop: c.crop, at, out: png, cwd: work }))
                    ?? (await encodeVideoSlide({ frame: shot, clip: src, crop: c.crop, at, frames: videoFrames(c.clip), out: mp4, cwd: work }));
                  if (err) { stop.failure = fail("encode", `${where} slide ${i + 1}: ${err}`, { key, dir }); return; }
                }
                pngs.push(png);
              }
              if (canvas === "portrait") {
                const doc = join(work, `${lang}-document.html`);
                writeFileSync(doc, documentHtml(pngs, cut.documentTitle ?? spec.slug));
                await printPdf(b, doc, join(dir, lang, "linkedin.pdf"), width, height);
              }
              const sheet = sheetHtml(pngs, canvas);
              const sheetPath = join(work, `${tag(lang, canvas)}-sheet.html`);
              writeFileSync(sheetPath, sheet.html);
              await shoot(b, sheetPath, join(dir, sheetFile(lang, canvas)), sheet.width, sheet.height, []);
            }
            writeFileSync(join(dir, lang, "captions.md"), captionsMd(cut, lang));
          }
        });
      } catch (e) {
        return fail("crashed", `Chrome failed: ${(e as Error).message}`, { key, dir });
      }
      if (stop.failure) return stop.failure;
      if (facts) writeFileSync(join(dir, "facts.json"), `${JSON.stringify(facts, null, 2)}\n`);

      const { outputs, checks } = await revalidate();
      const failed = checks.filter((c) => !c.ok);
      if (failed.length) return fail("validate_output", failed.map((c) => `${c.name} (${c.detail ?? "failed"})`).join("; "), { key, dir });

      return {
        ok: true, template: TEMPLATE, template_version: TEMPLATE_VERSION, key, cached: false, dir, outputs,
        runtime: chrome, params: identityParams,
        inputs: {
          avatar: { sha256: avatarSha, source: spec.author.avatar },
          ...Object.fromEntries([...clips].map(([src, c]) => [`video_${c.sha.slice(0, 12)}`, { sha256: c.sha, source: src }])),
        },
        info: {
          slug: spec.slug, langs, canvases, slides: counts,
          captions: Object.fromEntries(langs.map((l) => [l, join(dir, l, "captions.md")])),
          documents: pdf ? Object.fromEntries(langs.map((l) => [l, join(dir, l, "linkedin.pdf")])) : {},
          sheets: Object.fromEntries(langs.flatMap((l) => canvases.map((c) => [tag(l, c), join(dir, sheetFile(l, c))]))),
          ...(moving && { videos: Object.fromEntries(langs.flatMap((l) => canvases.map((c) => [tag(l, c),
            spec.langs[l]!.slides.flatMap((sl, i) => (slideMotion(sl) ? [join(dir, videoFile(l, c, i))] : []))]))) }),
          ...(facts && { facts }),
        },
        checks, timings: { total: (Date.now() - t0) / 1000 },
      };
    },
  });
}
