// HyperFrames capability templates (#323): reviewed HTML templates driven by validated rows.
// The model supplies rows (JSON); Zod validates them here; HyperFrames' --strict-variables validates
// them again against each template's data-composition-variables; text reaches the DOM only through
// textContent. The only value the runner writes into a template is __DURATION__ (a validated number),
// the same rule as template.html (#330) — enforced for every template by run.test.ts.
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { z } from "zod";

const HERE = import.meta.dir;
const MOTION = join(HERE, "..");
export const BIN = join(MOTION, "node_modules/.bin/hyperframes");
const FONTS = join(MOTION, "../carousel/fonts");
const NO_TELEMETRY = { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", DO_NOT_TRACK: "1" };

// An aspect is a separate static file in the template dir (sizes can't be runner-written).
export const FORMATS = { portrait: "index.html", square: "square.html", landscape: "landscape.html" } as const;
export type Format = keyof typeof FORMATS;

// Text slots never accept markup: templates assign them with textContent, and this rejects anything
// that looks like a tag, a script URL or a placeholder, so a row can't smuggle code into a template.
const safeText = (max: number) => z.string().min(1).max(max).refine((s) => !/[<>]|javascript:|__[A-Z]+__|\{\{/.test(s), "markup is not allowed in text");
const token = z.enum(["gold", "coral", "pink", "purple", "blue", "teal", "paper"]);
const name = z.string().regex(/^[a-z0-9-]{1,40}$/);
const words = z.array(z.strictObject({ w: safeText(40), s: z.number().min(0), e: z.number().min(0) })).min(1).max(3000);

export const SCHEMAS = {
  hook: z.strictObject({ name, title: safeText(60), label: safeText(60), accent: token.default("gold"), lang: z.enum(["fa", "ar", "en"]).default("fa") }),
  // Code lines may contain < and > (generics, comparisons): the template only ever sets them as textContent.
  codediff: z.strictObject({ name, title: safeText(50), file: z.string().regex(/^[\w./-]{1,60}$/), before: z.array(z.string().max(90)).min(1).max(14), after: z.array(z.string().max(90)).min(1).max(14) }),
  captions: z.strictObject({ name, words, audio: z.literal("voice.wav") }),
  diagram: z.strictObject({ name, nodes: z.array(safeText(24)).length(3), center: safeText(16), exit: safeText(16), repeat: safeText(16), caption: safeText(60) }),
  chart: z.strictObject({ name, title: safeText(60), rows: z.array(z.strictObject({ label: safeText(30), value: z.number().min(0).max(1e9) })).min(2).max(8), source: safeText(80) }),
  terminal: z.strictObject({ name, command: safeText(120), badge: safeText(40), lines: z.array(z.strictObject({ phase: z.enum(["gather", "action", "verify", "fail", "pass"]), text: safeText(80), hold: z.number().min(0.2).max(4) })).min(1).max(16) }),
  overlay: z.strictObject({ name, title: safeText(60), subtitle: safeText(80) }),
  slide: z.strictObject({ name, eyebrow: safeText(40), title: safeText(80), body: safeText(240), index: z.number().int().min(1).max(20), total: z.number().int().min(1).max(20) }),
  orbit3d: z.strictObject({ name, title: safeText(40) }),
  puppet: z.strictObject({ name, pose: z.enum(["neutral", "point", "think"]), bg: token, line: safeText(80), envelope: z.string().regex(/^[0-9]{1,9000}$/), audio: z.string().regex(/^[a-z0-9-]{1,40}\.wav$/), seconds: z.number().min(1).max(30) }),
  // EP02's cut list lives in the template as reviewed constants: <video> clip timing must be static
  // HTML (HyperFrames reads it before page scripts run), and only __DURATION__ may be runner-written.
  episode: z.strictObject({ name, seconds: z.number().min(5).max(600), hook: safeText(40), chips: safeText(60), takeaway: safeText(30), quote: safeText(80), endcard: safeText(40), badge: safeText(30), words }),
  longform: z.strictObject({ name, seconds: z.number().min(10).max(182.4), words }),
  // Screen-recording reframe (#350): camera keys in card px over the prepared, privacy-safe card.mp4
  // (1020×1360). Every key must stay inside the card; packages/motion/reframe/storyboard.ts validated
  // the same keys against the source allow-list first.
  reframe: z.strictObject({ name, seconds: z.number().min(1).max(120), keys: z.array(z.strictObject({
    t: z.number().min(0).max(120), x: z.number().min(0), y: z.number().min(0), w: z.number().positive(), h: z.number().positive(),
    ease: z.enum(["hold", "linear", "inOut"]),
  }).refine((k) => k.x + k.w <= 1020 && k.y + k.h <= 1360, "camera key leaves the card")).min(2).max(200) }),
} as const;
export type TemplateName = keyof typeof SCHEMAS;

export function validateRows(template: TemplateName, rows: unknown): Record<string, unknown>[] {
  const arr = z.array(z.unknown()).min(1).max(50).parse(rows);
  return arr.map((r) => SCHEMAS[template].parse(r) as Record<string, unknown>);
}

// HyperFrames variables are scalars: structured (Zod-validated) fields travel as JSON strings that the
// template JSON.parses. `name` is ours, not the template's.
export function toVariables(row: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(row)) if (k !== "name") out[k] = typeof v === "object" && v !== null ? JSON.stringify(v) : (v as string | number | boolean);
  return out;
}

// Fills the one placeholder. A template that has __DURATION__ needs a numeric row `seconds`.
export function fillDuration(html: string, seconds: unknown): string {
  if (!html.includes("__DURATION__")) return html;
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) throw new Error("template needs a numeric seconds for __DURATION__");
  return html.replaceAll("__DURATION__", String(seconds));
}

// Copies a reviewed template (one aspect file as index.html), brand CSS, the caption engine, fonts,
// GSAP and (for orbit3d) Three into a self-contained project dir. Everything is local: no CDN.
export function assemble(template: TemplateName, outDir: string, format: Format = "portrait", extra: Record<string, string> = {}, seconds?: unknown): string {
  const src = join(HERE, "templates", template), page = join(src, FORMATS[format]);
  if (!existsSync(page)) throw new Error(`template ${template} has no ${format} file (${FORMATS[format]})`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(HERE, "shared/brand.css"), join(outDir, "brand.css"));
  cpSync(join(HERE, "shared/captions.js"), join(outDir, "captions.js"));
  cpSync(FONTS, join(outDir, "fonts"), { recursive: true });
  cpSync(join(MOTION, "node_modules/gsap/dist/gsap.min.js"), join(outDir, "gsap.min.js"));
  if (template === "orbit3d") for (const f of ["three.module.js", "three.core.js"]) cpSync(join(MOTION, "node_modules/three/build", f), join(outDir, f));
  for (const [to, from] of Object.entries(extra)) cpSync(from, join(outDir, to));
  writeFileSync(join(outDir, "index.html"), fillDuration(readFileSync(page, "utf8"), seconds));
  return outDir;
}

export type RenderOpts = { format?: Format; out: string; container?: "mp4" | "webm" | "mov" | "png-sequence" | "gif"; quality?: "draft" | "looks" | "delivery"; extra?: Record<string, string>; fps?: number; assets?: string };

// Renders one validated row; returns the output path and wall-clock seconds.
export function renderRow(template: TemplateName, row: Record<string, unknown>, opts: RenderOpts): { out: string; seconds: number; ok: boolean; log: string } {
  // A row may name its own voice file (schema-checked as a bare *.wav name); it is copied from the
  // assets dir into the template's fixed `voice.wav` slot.
  const extra = { ...(opts.extra ?? {}) };
  if (typeof row.audio === "string" && opts.assets && /^[a-z0-9-]{1,40}\.wav$/.test(row.audio)) extra["voice.wav"] = join(opts.assets, row.audio);
  const project = assemble(template, join(dirname(opts.out), `.proj-${row.name}`), opts.format ?? "portrait", extra, row.seconds);
  const vars = join(project, "vars.json");
  writeFileSync(vars, JSON.stringify(toVariables(row)));
  return renderProject(project, vars, opts);
}

// The one HyperFrames CLI invocation (#334): catalog rows and run.ts's AnimationSpec path both render
// through here, so flags, telemetry opt-out and the bt709 alpha tagging can't drift between them.
export function renderProject(project: string, vars: string, opts: Omit<RenderOpts, "format" | "extra" | "assets">): { out: string; seconds: number; ok: boolean; log: string } {
  mkdirSync(dirname(opts.out), { recursive: true });
  const args = ["render", project, "--variables-file", vars, "--strict-variables", "-o", opts.out, "--quiet", "-q", opts.quality ?? "looks"];
  if (opts.container && opts.container !== "mp4") args.push("--format", opts.container);
  if (opts.fps) args.push("--fps", String(opts.fps));
  const t0 = performance.now();
  const r = spawnSync(BIN, args, { encoding: "utf8", env: NO_TELEMETRY, maxBuffer: 64 * 1024 * 1024 });
  if (r.status === 0 && (opts.container === "mov" || opts.container === "webm")) tagBt709(opts.out, opts.container);
  const seconds = (performance.now() - t0) / 1000;
  return { out: opts.out, seconds, ok: r.status === 0, log: (r.stdout + r.stderr).slice(-3000) };
}

// HyperFrames' H.264 output is tagged yuv420p/bt709, but its alpha encodes (ProRes 4444, VP9) come out
// untagged. Re-tag them bt709 losslessly (stream copy; VP9 keeps its alpha side channel).
export function tagBt709(file: string, container: "mov" | "webm"): void {
  const tmp = file.replace(/(\.[a-z0-9]+)$/, ".tag$1");
  const tags = container === "mov"
    ? ["-bsf:v", "prores_metadata=color_primaries=bt709:color_trc=bt709:colorspace=bt709"]
    : ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];
  const r = spawnSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", file, "-c", "copy", ...tags, tmp]);
  if (r.status !== 0) throw new Error(`bt709 tag failed: ${r.stderr}`);
  renameSync(tmp, file);
}

// Mouth envelope for the puppet: RMS per video frame, normalised to the clip's 95th percentile and
// quantised to one digit (0–9) per frame, so a row carries it as a compact string.
export function rmsEnvelope(samples: Float32Array, sampleRate: number, fps = 30): string {
  const per = Math.round(sampleRate / fps), frames = Math.ceil(samples.length / per), rms: number[] = [];
  for (let f = 0; f < frames; f++) {
    let sum = 0, n = 0;
    for (let i = f * per; i < Math.min(samples.length, (f + 1) * per); i++) { sum += samples[i] * samples[i]; n++; }
    rms.push(n ? Math.sqrt(sum / n) : 0);
  }
  const sorted = [...rms].sort((a, b) => a - b), ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  return rms.map((r) => Math.min(9, Math.round((r / ref) * 9))).join("");
}

// Cuts [from, from+seconds) of a voice file to mono 24 kHz WAV and returns its envelope.
export function cutVoice(src: string, from: number, seconds: number, outWav: string, fps = 30): string {
  const run = (args: string[]) => { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { maxBuffer: 256 * 1024 * 1024 }); if (r.status !== 0) throw new Error(String(r.stderr)); return r.stdout as Buffer; };
  run(["-ss", String(from), "-t", String(seconds), "-i", src, "-ac", "1", "-ar", "24000", outWav]);
  const raw = run(["-i", outWav, "-f", "f32le", "-ac", "1", "-ar", "24000", "-"]);
  const n = Math.floor(raw.byteLength / 4);
  return rmsEnvelope(new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + n * 4)), 24000, fps);
}
