import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import {
  checkInputFile, contentAddressedJob, encodeDeliverable, failure, hashFile, mediaKey, pixelAt, prepareVideo,
  probeVideo, run, sha256, tail, validateOutputs as validateFiles, videoPrepId,
  type Check, type InputSpec, type MediaFailure, type MediaFile, type MediaSuccess, type OutputExpect, type Stage,
  type VideoMeta,
} from "@reelwright/media";

// Headless Blender as a template renderer (issue #111) — one producer of the shared media
// contract (@reelwright/media, decision D1). This file holds only what is Blender's: templates,
// finding and versioning Blender, the sandbox, and the runner protocol.
//
//   eve sends DATA → Zod schema → trusted template (.py) → sandboxed `blender -b` → validated
//   media → content_assets (recorded by the eve tool, not here)
//
// renderTemplate() never throws: it returns a success or a failure naming the stage.

export { canonicalJson, pixelAt, type Check, type InputSpec, type MediaFile, type Stage } from "@reelwright/media";

export const MARKER = "__MYTODO_BLENDER_RESULT__";
const FPS = 30;

// Bump when anything in this file changes what lands on disk (output layout, settings), so old
// cache entries stop matching. Template and Python changes are covered by source hashes; the
// deliverable encode and video preparation by @reelwright/media's own identity parts.
const PIPELINE_VERSION = 2;

// The colour contract every job carries. With these, brand colours are bit-exact in the poster
// and the ProRes master (verified); Blender's own default (AgX) shifts them. The runner applies
// it and fails the job if a template changed it.
export const COLOR = {
  display_device: "sRGB",
  view_transform: "Standard",
  look: "None",
  exposure: 0,
  gamma: 1,
  use_curve_mapping: false,
  dither_intensity: 0,
} as const;

const env = (k: string) => process.env[k] || undefined;
const cacheDir = () => env("MYTODO_BLENDER_CACHE") ?? join(homedir(), ".cache/mytodo-blender");
// D5 (ledger d-010): one media root, #27's <data dir> (MYTODO_DATA_ROOT, shared with Resolve's
// session data). Blender renders live under renders/blender/<template>/<key>/.
export const dataRoot = () => resolveDataRoot();
const renderRoot = () => env("MYTODO_RENDER_DIR") ?? join(dataRoot(), "renders", "blender");
// Where a template's input files (a logo, a screen recording) may come from.
const inputRoots = () =>
  (env("MYTODO_BLENDER_INPUT_ROOTS")?.split(":") ?? [dataRoot(), renderRoot(), join(homedir(), "mbaneshi-assets"),
    join(homedir(), "Pictures"), join(homedir(), "Movies")]).filter(Boolean);

// ---- result types (the shared contract, plus Blender's version under its old name) ----------

export type RenderSuccess = MediaSuccess & { blender: string };
export type RenderFailure = MediaFailure;
export type RenderOutcome = RenderSuccess | RenderFailure;

// Counts real Blender launches; tests use it to prove a cache hit doesn't start Blender.
export const stats = { blenderLaunches: 0 };

// ---- discovery -----------------------------------------------------------------------------

// Templates and the Python runner are read from disk at render time, so this needs the package
// directory itself — and once eve bundles this file, import.meta.url points into the build
// output instead. Fall back to the repo layout relative to the agent's working directory.
export function packageRoot(): string {
  const candidates = [
    env("MYTODO_BLENDER_PKG"),
    dirname(fileURLToPath(import.meta.url)),
    join(process.cwd(), "../../packages/blender"), // eve runs from apps/agent
    join(process.cwd(), "packages/blender"),
  ];
  const root = candidates.find((d) => d && existsSync(join(d, "py/runner.py")));
  if (!root) throw new Error("Can't find packages/blender — set MYTODO_BLENDER_PKG.");
  return realpathSync(root);
}

export function findBlender(): string | null {
  if (env("BLENDER_BIN")) return existsSync(env("BLENDER_BIN")!) ? env("BLENDER_BIN")! : null;
  const candidates = [
    ...(process.env.PATH ?? "").split(":").filter(Boolean).map((d) => join(d, "blender")),
    "/Applications/Blender.app/Contents/MacOS/Blender",
    join(homedir(), "Applications/Blender.app/Contents/MacOS/Blender"),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

// The Blender version is part of a render's identity. Read it from the app bundle instead of
// launching Blender, so a cache hit never starts Blender at all.
const versionMemo = new Map<string, string>();
export async function blenderVersion(bin: string): Promise<string> {
  const memo = versionMemo.get(bin);
  if (memo) return memo;
  const plist = join(dirname(realpathSync(bin)), "../Info.plist");
  let v: string | undefined;
  if (existsSync(plist)) {
    v = readFileSync(plist, "utf8").match(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)</)?.[1];
  }
  if (!v) {
    const out = await run(bin, ["-b", "--factory-startup", "--version"], process.cwd(), 60_000);
    v = out.stdout.match(/Blender (\S+(?: LTS)?)/)?.[1];
  }
  if (!v) throw new Error(`Couldn't determine the version of ${bin}.`);
  versionMemo.set(bin, v);
  return v;
}

type TemplateModule = { schema: z.ZodType; version: number; inputs?: Record<string, InputSpec> };

export async function loadTemplate(template: string): Promise<TemplateModule> {
  if (!/^[a-z0-9_]+$/.test(template)) throw new Error(`Bad template name "${template}".`);
  const path = join(packageRoot(), "templates", `${template}.ts`);
  if (!existsSync(path)) throw new Error(`No template "${template}" in packages/blender/templates.`);
  const mod = await import(path);
  if (!mod.schema || typeof mod.version !== "number") {
    throw new Error(`templates/${template}.ts must export \`schema\` and a numeric \`version\`.`);
  }
  return mod as TemplateModule;
}

/** @deprecated kept for callers that only need the schema */
export async function loadSchema(template: string): Promise<z.ZodType> {
  return (await loadTemplate(template)).schema;
}

// ---- identity ------------------------------------------------------------------------------

// A render's identity: everything that changes the pixels. Two requests with the same identity
// get the same files and the same content_assets row.
export function renderIdentity(parts: {
  template: string;
  templateVersion: number;
  sources: string; // template .py + shared Python, hashed
  params: unknown; // after schema validation (defaults filled, colours normalised)
  inputs: Record<string, string>; // name → sha256 of the file's bytes, not its path
  preview: boolean;
  blender: string; // version, not install path
}): string {
  return mediaKey({ ...parts, pipeline: PIPELINE_VERSION, color: COLOR, fps: FPS });
}

// ---- sandbox -------------------------------------------------------------------------------

// macOS sandbox for the Blender process. Best-effort, not a security boundary against a
// determined attacker: sandbox-exec is deprecated (still enforced on Darwin 25), and everything
// outside $HOME stays readable. What it does enforce (verified by test):
//   - no network at all
//   - no reads anywhere under $HOME except the cache (fonts, Python libs), this package, and the
//     job's own directory — so not ~/.ssh, repo .env files, documents
//   - no writes anywhere except the job directory, the system temp/cache area Metal needs
//     (/private/var/folders) and /dev
// Blender also gets a scrubbed environment: no DATABASE_URL, tokens or passwords.
function sandboxProfile(home: string, readable: string[], jobDir: string): string {
  const q = (p: string) => JSON.stringify(p);
  return [
    "(version 1)",
    "(allow default)",
    "(deny network*)",
    `(deny file-read* (subpath ${q(home)}))`,
    `(allow file-read* (literal ${q(home)}) ${readable.map((p) => `(subpath ${q(p)})`).join(" ")})`,
    "(deny file-write*)",
    `(allow file-write* (subpath ${q(jobDir)}) (subpath "/private/var/folders") (subpath "/dev"))`,
  ].join("\n");
}

// ---- outputs -------------------------------------------------------------------------------

type Expect = { width: number; height: number; frames: number; alpha: boolean; background: string };

// The files a Blender job must leave, in contract terms. Brand colour where the background is
// solid: exact in the poster and master, ±8 per RGB channel in the 8-bit 4:2:0 deliverable.
function expectedOutputs(exp: Expect, preview: boolean): OutputExpect[] {
  const w = Math.round(exp.width * (preview ? 0.25 : 1));
  const h = Math.round(exp.height * (preview ? 0.25 : 1));
  const bg = (tolerance: number, time: number) => (exp.alpha ? undefined : { hex: exp.background, tolerance, time });
  const out: OutputExpect[] = [{ role: "poster", file: "poster.png", width: w, height: h, alpha: exp.alpha,
    background: bg(0, 0), transparentCorner: exp.alpha }];
  if (!preview) {
    out.push({ role: "master", file: "master.mov", width: w, height: h, alpha: exp.alpha, frames: exp.frames, fps: FPS, background: bg(0, 0.5) });
    if (!exp.alpha) out.push({ role: "deliverable", file: "deliverable.mp4", width: w, height: h, alpha: false, frames: exp.frames, fps: FPS, background: bg(8, 0.5) });
  }
  return out;
}

/** Checks a Blender job's files on disk. Used after a render and on every cache hit. */
export function validateOutputs(dir: string, exp: Expect, preview: boolean): Promise<{ outputs: MediaFile[]; checks: Check[] }> {
  return validateFiles(dir, expectedOutputs(exp, preview));
}

// ---- render --------------------------------------------------------------------------------

const ASPECTS: Record<string, [number, number]> = { "9:16": [1080, 1920], "1:1": [1080, 1080], "16:9": [1920, 1080], "4:5": [1080, 1350] };

export async function renderTemplate(
  template: string,
  rawParams: unknown,
  opts: {
    force?: boolean;
    preview?: boolean;
    timeoutMs?: number;
    // Exact files the caller vouches for — e.g. ones it resolved from content_assets rows the
    // system itself wrote (an OBS recording outside the input roots). Never paths from a model.
    trustedInputs?: string[];
  } = {},
): Promise<RenderOutcome> {
  const t0 = Date.now();
  const fail = (stage: Stage, error: string, extra: Partial<MediaFailure> = {}) => failure(template, stage, error, extra);

  // 1. params and input files
  let tpl: TemplateModule;
  try {
    tpl = await loadTemplate(template);
  } catch (e) {
    return fail("validate_params", (e as Error).message);
  }
  const parsed = tpl.schema.safeParse(rawParams);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "(params)"}: ${i.message}`);
    return fail("validate_params", issues.join("; "));
  }
  const params = parsed.data as Record<string, any>;
  const inputFiles: Record<string, string> = {};
  const inputMeta: Record<string, VideoMeta> = {};
  for (const [name, spec] of Object.entries(tpl.inputs ?? {})) {
    if (params[name] === undefined) continue;
    const err = checkInputFile(name, params[name], spec.kind, inputRoots(), opts.trustedInputs);
    if (err) return fail("validate_params", err);
    inputFiles[name] = realpathSync(params[name]);
    if (spec.kind === "video") {
      const meta = await probeVideo(name, inputFiles[name], spec, params, FPS);
      if (typeof meta === "string") return fail("validate_params", meta);
      inputMeta[name] = meta;
    }
  }

  // 2. machine setup
  const bin = findBlender();
  if (!bin) return fail("setup", "Blender not found: set BLENDER_BIN or install it (brew install --cask blender).");
  const cache = cacheDir();
  const fontsDir = join(cache, "fonts");
  for (const [what, p] of [["Python libraries", join(cache, "pydeps")], ["fonts", fontsDir]] as const) {
    if (!existsSync(p)) return fail("setup", `Blender helpers missing (${what}: ${p}) — run \`just blender-setup\`.`);
  }
  let version: string;
  try {
    version = await blenderVersion(bin);
  } catch (e) {
    return fail("setup", (e as Error).message);
  }

  // 3. identity
  const root = packageRoot();
  const pyPath = join(root, "templates", `${template}.py`);
  if (!existsSync(pyPath)) return fail("load_template", `templates/${template}.py is missing.`);
  const sources = sha256(["py/lib.py", "py/fa_text.py", "py/runner.py"]
    .reduce((acc, f) => acc + readFileSync(join(root, f), "utf8"), readFileSync(pyPath, "utf8")));
  const hashes: Record<string, string> = {};
  for (const [k, p] of Object.entries(inputFiles)) hashes[k] = await hashFile(p);
  // file bytes, plus the resolved trim (a defaulted trim end depends on the source's length)
  const inputs = Object.fromEntries(Object.entries(hashes).map(([k, h]) =>
    [k, inputMeta[k] ? `${h}@${inputMeta[k].trim.join("-")}@prep:${videoPrepId(FPS)}` : h]));
  const preview = opts.preview ?? false;
  const identityParams = { ...params };
  for (const k of Object.keys(inputFiles)) delete identityParams[k]; // the bytes count, not the path
  // The resolved trim is already in `inputs`; the raw values would make "no end given" and
  // "end given as the same time" two identities for one output.
  for (const spec of Object.values(tpl.inputs ?? {})) {
    if (spec.kind === "video") { delete identityParams[spec.trimStart]; delete identityParams[spec.trimEnd]; }
  }
  const key = renderIdentity({ template, templateVersion: tpl.version, sources, params: identityParams, inputs, preview, blender: version });
  const dir = join(renderRoot(), template, key);
  const [width, height] = ASPECTS[params.aspect] ?? [0, 0];
  if (!width) return fail("validate_params", `aspect "${params.aspect}" has no resolution`);
  // A video input sets the length; otherwise duration_s does.
  const frames = Object.values(inputMeta)[0]?.frames ?? Math.round((params.duration_s ?? 3) * FPS);
  const exp: Expect = { width, height, frames, alpha: Boolean(params.transparent), background: params.background };
  const timeoutMs = opts.timeoutMs ?? 10 * 60_000;

  return contentAddressedJob<RenderSuccess>({
    template, key, dir, force: opts.force, lockStaleAfterS: timeoutMs / 1000 + 60,
    revalidate: () => validateOutputs(dir, exp, preview),
    produce: async () => {
      // Clear partial outputs of any earlier failed attempt; keep the directory itself.
      for (const f of ["poster.png", "master.mov", "deliverable.mp4"]) rmSync(join(dir, f), { force: true });
      const work = join(dir, "work");
      rmSync(work, { recursive: true, force: true });
      mkdirSync(join(work, "home"), { recursive: true });
      mkdirSync(join(work, "tmp"), { recursive: true });
      mkdirSync(join(work, "inputs"), { recursive: true });
      const jobInputs: Record<string, string> = {};
      for (const [k, p] of Object.entries(inputFiles)) {
        const meta = inputMeta[k];
        if (!meta) {
          jobInputs[k] = join(work, "inputs", `${k}.png`);
          copyFileSync(p, jobInputs[k]);
          continue;
        }
        jobInputs[k] = join(work, "inputs", `${k}.mp4`);
        const why = await prepareVideo(p, meta, jobInputs[k], dir, FPS);
        if (why) return fail("prepare_inputs", `couldn't trim ${k}: ${why}`, { key, dir });
      }
      const jobSpec = {
        template_path: pyPath,
        pydeps: join(cache, "pydeps"),
        fonts_dir: fontsDir,
        aspect: params.aspect,
        fps: FPS,
        frames,
        alpha: exp.alpha,
        color: COLOR,
        resolution_percentage: preview ? 25 : 100,
        inputs: jobInputs,
        input_meta: inputMeta,
        outputs: { poster: join(dir, "poster.png"), master: preview ? null : join(dir, "master.mov") },
        params,
      };
      const jobPath = join(work, "job.json");
      writeFileSync(jobPath, JSON.stringify(jobSpec, null, 2));

      const home = realpathSync(homedir());
      const profile = sandboxProfile(home, [realpathSync(cache), root, realpathSync(dir)], realpathSync(dir));
      // Scrubbed environment: nothing from the agent's env (DATABASE_URL, tokens) reaches Blender.
      // BLENDER_USER_RESOURCES keeps Blender's own config/extension writes inside the job.
      const childEnv = {
        PATH: "/usr/bin:/bin", HOME: join(work, "home"), TMPDIR: join(work, "tmp"), LANG: "en_US.UTF-8",
        BLENDER_USER_RESOURCES: join(work, "home", "blender"),
      };
      stats.blenderLaunches++;
      const tb = Date.now();
      const r = await run("/usr/bin/sandbox-exec",
        ["-p", profile, bin, "-b", "--factory-startup", "--offline-mode", "--python-exit-code", "1",
          "--python", join(root, "py/runner.py"), "--", jobPath],
        dir, timeoutMs, childEnv);
      writeFileSync(join(dir, "blender.log"), r.stdout);
      const blenderWall = (Date.now() - tb) / 1000;

      const failed = (stage: Stage, error: string, timings?: Record<string, number>) => {
        for (const out of ["poster.png", "master.mov"]) rmSync(join(dir, out), { force: true }); // never leave half a render
        return fail(stage, error, { key, dir, log_tail: tail(r.stdout), timings });
      };
      if (r.timedOut) return failed("timeout", `Blender was killed after ${timeoutMs / 1000}s.`);
      const line = r.stdout.split("\n").reverse().find((l) => l.startsWith(MARKER));
      const report = line ? JSON.parse(line.slice(MARKER.length)) : null;
      if (!report) {
        const how = r.signal ? `signal ${r.signal}` : `exit ${r.code}`;
        return failed("crashed", `Blender stopped without reporting a result (${how}).`);
      }
      if (!report.ok) return failed(report.stage as Stage, report.error, report.timings);
      if (r.code !== 0) return failed("crashed", `Blender reported success but exited ${r.code}.`);

      // 5. deliverable
      const te = Date.now();
      if (!preview && !exp.alpha) {
        const enc = await encodeDeliverable(join(dir, "master.mov"), join(dir, "deliverable.mp4"), dir);
        if (enc.code !== 0) return failed("encode", `ffmpeg failed: ${tail(enc.stdout, 5)}`);
      }
      const encodeS = (Date.now() - te) / 1000;

      // 6. validate what's on disk, not what Blender said
      const tv = Date.now();
      const { outputs, checks } = await validateOutputs(dir, exp, preview);
      const info = report.info ?? {};
      if (typeof info.normalized_title === "string" && Array.isArray(info.lines)) {
        const joined = (info.lines as string[]).join(" ").replace(/\s+/g, " ");
        checks.push({ name: "text: wrapped lines keep every word in order", ok: joined === info.normalized_title.replace(/\s+/g, " ") });
      }
      const timings = {
        ...report.timings,
        blender_wall: blenderWall,
        blender_overhead: Math.max(0, blenderWall - Object.values(report.timings as Record<string, number>).reduce((a, b) => a + b, 0)),
        encode: encodeS,
        validate: (Date.now() - tv) / 1000,
        total: (Date.now() - t0) / 1000,
      };
      const bad = checks.filter((c) => !c.ok);
      if (bad.length) return failed("validate_output", bad.map((c) => `${c.name} (${c.detail ?? "failed"})`).join("; "), timings);

      rmSync(work, { recursive: true, force: true });
      return {
        ok: true as const, template, template_version: tpl.version, key, cached: false, dir, outputs,
        runtime: `blender ${report.blender}`, blender: report.blender, params,
        inputs: Object.fromEntries(Object.entries(inputFiles)
          .map(([k, p]) => [k, { sha256: hashes[k], source: p, ...(inputMeta[k] ? { trim_s: inputMeta[k].trim } : {}) }])),
        info, checks, timings,
      };
    },
  });
}

export const _internal = { sandboxProfile, run };
