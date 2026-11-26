// fusion_kit v0 runner (#317, docs/superpowers/specs/2026-10-06-fusion-kit-v0.md §2–§3).
//   bun packages/resolve/fusion/run.ts <spec.json>
// Validates the AnimationSpec (Zod), sends it to Resolve inside the ONE fixed Lua template (the spec
// travels as an escaped JSON long string; no spec content is ever code), checks the graph Resolve
// reports back against the expected manifest, renders twice, and runs the frame-level checks.
// Evidence lands in <data dir>/renders/fusion-kit-v0/<spec hash>/.
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { runLua, withModules } from "../bridge";
import { AnimationSpec, TOKENS } from "./spec";
import { compareManifest, type ReportedManifest } from "./manifest";

export const OUT_ROOT = process.env.FUSION_KIT_OUT ?? join(resolveDataRoot(), "renders/fusion-kit-v0");

/** Embed `s` as a Lua long string whose closing delimiter cannot occur inside it. */
export function luaLongString(s: string): string {
  for (let level = 1; level < 64; level++) {
    const eq = "=".repeat(level);
    if (!s.includes(`]${eq}]`)) return `[${eq}[${s}]${eq}]`;
  }
  throw new Error("could not find a safe long-string delimiter");
}

/** The fixed templates. Only the JSON argument varies; every entry point is reviewed Lua in fusion_kit.lua. */
export function template(entry: "run" | "render_job" | "job_status" | "clear_jobs", arg?: unknown): string {
  const call = arg === undefined ? `rr.fusion_kit.${entry}()` : `rr.fusion_kit.${entry}(${luaLongString(JSON.stringify(arg))})`;
  return withModules(`return ${call}`);
}

export function specHash(spec: AnimationSpec): string {
  return createHash("sha256").update(JSON.stringify(spec)).digest("hex").slice(0, 10);
}

async function call<T>(entry: Parameters<typeof template>[0], arg?: unknown, timeoutMs = 60_000): Promise<T> {
  const r = await runLua<T>(template(entry, arg), timeoutMs);
  if (!r.ok) throw new Error(`fusion_kit.${entry}: ${JSON.stringify(r.error)}`);
  return r.result;
}

/** Build the spec in Resolve; returns the reported manifest, the mismatches against expectation, and timings. */
export async function build(spec: AnimationSpec) {
  const parsed = AnimationSpec.parse(spec);
  const hash = specHash(parsed);
  const timeline = `fx-${hash}${Math.floor(Date.now() / 1000).toString(16)}`;
  const t0 = performance.now();
  const r = await call<{ timeline: string; item_frames: number; manifest: ReportedManifest }>("run", { spec: parsed, timeline }, 120_000);
  const ms = Math.round(performance.now() - t0);
  return { hash, timeline: r.timeline, itemFrames: r.item_frames, manifest: r.manifest, mismatches: compareManifest(parsed, r.manifest), buildMs: ms };
}

/** Render frames [0, frames) of the current timeline and wait for the file. */
export async function render(dir: string, name: string, frames: number) {
  mkdirSync(dir, { recursive: true });
  const t0 = performance.now();
  const job = await call<{ job: string; started: boolean }>("render_job", { dir, name, frames });
  if (!job.started) throw new Error("render did not start");
  for (let i = 0; i < 300; i++) {
    const st = await call<{ status: string; percent: number; ms: number }>("job_status", { job: job.job });
    if (st.status === "Complete") break;
    if (st.status === "Failed" || st.status === "Cancelled") throw new Error(`render ${st.status}`);
    await Bun.sleep(500);
  }
  const file = join(dir, `${name}.mp4`);
  for (let i = 0; i < 40 && !(existsSync(file) && statSync(file).size > 1000); i++) await Bun.sleep(250);
  return { file, renderMs: Math.round(performance.now() - t0) };
}

// ------------------------------------------------------------------------- frame checks (§3.3)
const W = 1080, H = 1920;
const ff = (args: string[]) => execFileSync("ffmpeg", ["-nostdin", "-v", "error", ...args], { maxBuffer: 1 << 30 });

function framemd5(file: string): string[] {
  return ff(["-i", file, "-an", "-f", "framemd5", "-"]).toString().split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(",").pop()!.trim());
}

/** All frames as gray, downscaled to w×h (one Buffer per frame). */
function grayFrames(file: string, w = 270, h = 480): Buffer[] {
  const raw = ff(["-i", file, "-vf", `scale=${w}:${h},format=gray`, "-f", "rawvideo", "-"]);
  const n = raw.length / (w * h); const out: Buffer[] = [];
  for (let i = 0; i < n; i++) out.push(raw.subarray(i * w * h, (i + 1) * w * h));
  return out;
}

function rgbFrame(file: string, frame: number): Buffer {
  return ff(["-i", file, "-vf", `select=eq(n\\,${frame}),format=rgb24`, "-frames:v", "1", "-f", "rawvideo", "-"]);
}

function lab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
export function deltaE(a: string, rgb: [number, number, number]): number {
  const h = (i: number) => parseInt(a.slice(i, i + 2), 16);
  const x = lab(h(0), h(2), h(4)), y = lab(...rgb);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** Bounding box of pixels differing from the background by more than `thr` (gray frame). */
function bbox(g: Buffer, w: number, h: number, bg: number, thr: number, rows?: [number, number]) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  const [r0, r1] = rows ?? [0, h];
  for (let y = r0; y < r1; y++) for (let x = 0; x < w; x++) if (Math.abs(g[y * w + x] - bg) > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

function meanRows(g: Buffer, w: number, r0: number, r1: number) {
  let s = 0; for (let y = r0; y < r1; y++) for (let x = 0; x < w; x++) s += g[y * w + x];
  return s / ((r1 - r0) * w);
}

export type Check = { name: string; pass: boolean; detail: string };

/** EP02-hook checks (spec §3.3), parameterised by the spec's pill and title layers. */
export function frameChecks(spec: AnimationSpec, file: string, dir: string): Check[] {
  const checks: Check[] = [];
  const last = spec.canvas.frames - 1;
  const pill = spec.layers.find((l) => l.kind === "rect");
  const title = spec.layers.find((l) => l.kind === "text");
  // colour samples on the hold frame (full resolution)
  const rgb = rgbFrame(file, last);
  const px = (x: number, y: number): [number, number, number] => { const i = (Math.round(y) * W + Math.round(x)) * 3; return [rgb[i], rgb[i + 1], rgb[i + 2]]; };
  const bgPx = px(30, H - 30);
  const dBg = deltaE(TOKENS.ink, bgPx);
  checks.push({ name: "colour: background = ink", pass: dBg <= 2, detail: `ΔE ${dBg.toFixed(2)} (rgb ${bgPx})` });
  if (pill && pill.kind === "rect") {
    // the fill strip under the label: horizontally centred, 12% of the pill's height above its bottom edge
    // (samples at the left cap hit the label once it grew to fill the pill)
    const x = pill.center[0] * W, y = (1 - pill.center[1] + pill.size[1] / 2 - pill.size[1] * 0.12) * H;
    const p = px(x, y), d = deltaE(TOKENS[pill.color], p);
    checks.push({ name: `colour: pill = ${pill.color}`, pass: d <= 2, detail: `ΔE ${d.toFixed(2)} at (${Math.round(x)},${Math.round(y)}) rgb ${p}` });
  }
  // geometry + safe zones on the hold frame (gray, downscaled 270×480: 1 px = 4 px)
  const gw = 270, gh = 480, frames = grayFrames(file, gw, gh);
  const bgGray = frames[last][(gh - 5) * gw + 5];
  const all = bbox(frames[last], gw, gh, bgGray, 18);
  const bottomClear = !all || all.y1 < gh * 0.82, rightClear = !all || all.x1 < gw * 0.88;
  checks.push({ name: "safe zones: bottom 18% and right 12% clear", pass: bottomClear && rightClear, detail: all ? `content bbox x ${all.x0 * 4}–${all.x1 * 4}, y ${all.y0 * 4}–${all.y1 * 4}` : "empty frame" });
  // per-layer rows for motion checks
  const rowsOf = (cy: number, halfH: number): [number, number] => [Math.max(0, Math.floor((1 - cy - halfH) * gh)), Math.min(gh, Math.ceil((1 - cy + halfH) * gh))];
  if (pill && pill.kind === "rect") {
    const rows = rowsOf(pill.center[1], pill.size[1] / 2 + 0.006); // tight: the title sits just below
    const lum = frames.map((g) => meanRows(g, gw, rows[0], rows[1]));
    const fade = pill.motion?.find((m) => m.preset === "fade");
    if (fade && fade.preset === "fade") {
      const seg = lum.slice(fade.from_frame, fade.to_frame + 1);
      const mono = seg.every((v, i) => i === 0 || v >= seg[i - 1] - 0.5);
      checks.push({ name: "motion: pill fades in (monotonic)", pass: mono && seg[seg.length - 1] > seg[0] + 5, detail: `mean luma ${seg[0].toFixed(1)} → ${seg[seg.length - 1].toFixed(1)}` });
    }
    const rise = pill.motion?.find((m) => m.preset === "rise");
    if (rise && rise.preset === "rise") {
      const ys = frames.slice(rise.from_frame, rise.to_frame + 1).map((g) => bbox(g, gw, gh, bgGray, 18, rowsOf(pill.center[1] - rise.distance / 2, pill.size[1] / 2 + rise.distance / 2 + 0.006))?.cy ?? NaN);
      const valid = ys.filter((v) => !Number.isNaN(v));
      const mono = valid.every((v, i) => i === 0 || v <= valid[i - 1] + 0.5);
      checks.push({ name: "motion: pill rises (monotonic)", pass: valid.length > 2 && mono && valid[0] > valid[valid.length - 1], detail: `bbox centre y ${valid[0]?.toFixed(1)} → ${valid[valid.length - 1]?.toFixed(1)} (of ${gh})` });
    }
    const hold = bbox(frames[last], gw, gh, bgGray, 18, rows);
    if (hold) checks.push({ name: "geometry: pill position", pass: Math.abs(hold.cx * 4 - pill.center[0] * W) <= W * 0.01 && Math.abs(hold.cy * 4 - (1 - pill.center[1]) * H) <= H * 0.01, detail: `centre (${hold.cx * 4}, ${hold.cy * 4}) vs (${pill.center[0] * W}, ${(1 - pill.center[1]) * H})` });
  }
  if (title && title.kind === "text") {
    const half = (title.box?.[1] ?? 0.08) / 2 + 0.01;
    const widths = frames.map((g) => bbox(g, gw, gh, bgGray, 18, rowsOf(title.center[1], half))?.w ?? 0);
    const pop = [...(title.motion ?? []), ...spec.layers.flatMap((l) => (l.motion ?? []).filter((m) => m.preset === "stagger" && m.of.includes(title.id)).map((m) => (m as { then: { preset: string } }).then))].find((m) => m.preset === "scale_pop");
    const final = widths[last], peak = Math.max(...widths), first = widths.find((w) => w > 0) ?? 0;
    checks.push({ name: "motion: title scale_pop overshoots then settles", pass: !!pop && peak > final * 1.01 && first < final * 0.9, detail: `width first ${first * 4}px, peak ${peak * 4}px, final ${final * 4}px` });
    const hold = bbox(frames[last], gw, gh, bgGray, 18, rowsOf(title.center[1], half));
    if (hold) checks.push({ name: "geometry: title position", pass: Math.abs(hold.cx * 4 - title.center[0] * W) <= W * 0.01 && Math.abs(hold.cy * 4 - (1 - title.center[1]) * H) <= H * 0.01, detail: `centre (${hold.cx * 4}, ${hold.cy * 4}) vs (${title.center[0] * W}, ${(1 - title.center[1]) * H})` });
    // candy: the title's pixels should carry several distinct hues (not a flat or muddy fill)
    if (title.color === "candy" && hold) {
      const hues = new Set<number>(); let sat = 0, n = 0;
      for (let y = hold.y0 * 4; y <= hold.y1 * 4; y += 2) for (let x = hold.x0 * 4; x <= hold.x1 * 4; x += 2) {
        const [r, g, b] = px(x, y); const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx - mn < 40 || mx < 90) continue;
        n++; const s = (mx - mn) / mx; sat += s;
        const h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
        hues.add(Math.floor(h * 2));
      }
      // The full candy spectrum must be present, warm end included (rev 3: a lenient ≥4-bin check passed
      // a blue→pink-only fill). Hue bins are 30° wide: 0–1 = red/orange/gold, 7–9 = blue/teal.
      const warm = hues.has(0) || hues.has(1), cool = hues.has(6) || hues.has(7) || hues.has(8);
      checks.push({ name: "candy: vivid full-spectrum fill", pass: hues.size >= 4 && warm && cool && n > 0 && sat / n > 0.35, detail: `${hues.size} hue bins [${[...hues].sort((a, b) => a - b)}], warm ${warm}, cool ${cool}, mean saturation ${(n ? sat / n : 0).toFixed(2)} over ${n} px` });
    }
  }
  ff(["-y", "-i", file, "-vf", `select=eq(n\\,${last})`, "-frames:v", "1", join(dir, "hold.png")]);
  return checks;
}

/** Text check: OCR (eng) for Latin; for Persian, SSIM of the title glyph mask against a Chrome render. */
export function textChecks(spec: AnimationSpec, file: string, dir: string): Check[] {
  const checks: Check[] = [];
  const last = spec.canvas.frames - 1;
  const pill = spec.layers.find((l) => l.kind === "rect");
  if (pill && pill.kind === "rect" && pill.label) {
    const y = Math.round((1 - pill.center[1] - pill.size[1] / 2) * H), h = Math.round(pill.size[1] * H);
    const x = Math.round((pill.center[0] - pill.size[0] / 2) * W), w = Math.round(pill.size[0] * W);
    const crop = join(dir, "pill-crop.png");
    ff(["-y", "-i", file, "-vf", `select=eq(n\\,${last}),crop=${w}:${h}:${x}:${y},scale=iw*3:-1`, "-frames:v", "1", crop]);
    let txt = "";
    try { txt = execFileSync("tesseract", [crop, "-", "-l", "eng", "--psm", "7"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { /* not installed */ }
    const latin = (pill.label.text.match(/[A-Za-z][A-Za-z ]+[A-Za-z]/g) ?? []).map((s) => s.trim());
    const found = latin.filter((s) => s.split(" ").every((wd) => txt.includes(wd)));
    checks.push({ name: "text: pill Latin runs read back (tesseract eng)", pass: latin.length > 0 && found.length === latin.length, detail: `OCR "${txt}" · expected ${JSON.stringify(latin)}` });
  }
  const title = spec.layers.find((l) => l.kind === "text");
  if (title && title.kind === "text") {
    // Chrome reference: same string, same family/weight, white on black.
    const fontFile = join(import.meta.dir, "../../carousel/fonts", `${title.font.family.replace(" ", "")}.woff2`);
    const weight = { Regular: 400, SemiBold: 600, Bold: 700, ExtraBold: 800 }[title.font.style];
    const html = join(dir, "ref.html"), png = join(dir, "ref.png");
    writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:K;src:url("file://${fontFile}")}html,body{margin:0;background:#000}div{font:${weight} 120px K;color:#fff;direction:rtl;padding:40px 60px;white-space:nowrap}</style><div>${title.text}</div>`);
    // Headless Chrome can linger after writing the screenshot; bound it and keep the image if it exists.
    try {
      execFileSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", `--user-data-dir=${join(dir, ".chrome")}`, "--window-size=1600,300", `--screenshot=${png}`, `file://${html}`], { stdio: "ignore", timeout: 30_000, killSignal: "SIGKILL" });
    } catch { if (!existsSync(png)) throw new Error("Chrome reference render failed"); }
    const half = (title.box?.[1] ?? 0.08) / 2;
    const y = Math.round((1 - title.center[1] - half) * H), h = Math.round(2 * half * H);
    // Both sides: binarise, crop to the glyph bounding box, scale to 640×120, then SSIM.
    const band = ff(["-i", file, "-vf", `select=eq(n\\,${last}),crop=${W}:${h}:0:${y},format=gray`, "-frames:v", "1", "-f", "rawvideo", "-"]);
    const fb = bboxRaw(band, W, h, 45);
    const rb = bboxRaw(ff(["-i", png, "-vf", "format=gray", "-frames:v", "1", "-f", "rawvideo", "-"]), 1600, 300, 128);
    if (!fb || !rb) { checks.push({ name: "text: Persian title shape vs Chrome reference (SSIM)", pass: false, detail: "no glyphs found" }); return checks; }
    const fusionCrop = join(dir, "title-fusion.png"), refCrop = join(dir, "title-ref.png");
    ff(["-y", "-i", file, "-vf", `select=eq(n\\,${last}),crop=${W}:${h}:0:${y},crop=${fb.w}:${fb.h}:${fb.x0}:${fb.y0},format=gray,lut=y='if(gt(val,45),255,0)',scale=640:120`, "-frames:v", "1", fusionCrop]);
    ff(["-y", "-i", png, "-vf", `crop=${rb.w}:${rb.h}:${rb.x0}:${rb.y0},format=gray,lut=y='if(gt(val,128),255,0)',scale=640:120`, "-frames:v", "1", refCrop]);
    const r = Bun.spawnSync(["ffmpeg", "-nostdin", "-i", fusionCrop, "-i", refCrop, "-lavfi", "ssim", "-f", "null", "-"]);
    const m = r.stderr.toString().match(/All:([0-9.]+)/);
    const ssim = m ? Number(m[1]) : NaN;
    checks.push({ name: "text: Persian title shape vs Chrome reference (SSIM)", pass: ssim >= 0.75, detail: `SSIM ${Number.isNaN(ssim) ? "n/a" : ssim.toFixed(3)} (glyph masks at 640×120; aspect fusion ${(fb.w / fb.h).toFixed(2)} vs ref ${(rb.w / rb.h).toFixed(2)})` });
  }
  return checks;
}

function bboxRaw(g: Buffer, w: number, h: number, thr: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// ------------------------------------------------------------------------- main
if (import.meta.main) {
  const path = process.argv[2];
  if (!path) { console.error("usage: bun packages/resolve/fusion/run.ts <spec.json>"); process.exit(2); }
  const spec = AnimationSpec.parse(JSON.parse(readFileSync(path, "utf8")));
  const b = await build(spec);
  const dir = join(OUT_ROOT, b.hash);
  mkdirSync(dir, { recursive: true });
  const A = await render(dir, "a", spec.canvas.frames);
  const B = await render(dir, "b", spec.canvas.frames);
  await call("clear_jobs");
  const ma = framemd5(A.file), mb = framemd5(B.file);
  const diff = ma.map((h, i) => (h === mb[i] ? -1 : i)).filter((i) => i >= 0);
  const checks: Check[] = [
    { name: "graph: manifest matches expectation", pass: b.mismatches.length === 0, detail: b.mismatches.length ? b.mismatches.slice(0, 12).join("; ") : `${b.manifest.nodes.length} nodes match` },
    { name: "determinism: two renders frame-identical", pass: diff.length === 0 && ma.length === spec.canvas.frames, detail: `${ma.length - diff.length}/${ma.length} frames identical${diff.length ? `; differ: ${diff.slice(0, 10)}` : ""}` },
    ...frameChecks(spec, A.file, dir),
    ...textChecks(spec, A.file, dir),
  ];
  const report = { spec: path, hash: b.hash, timeline: b.timeline, buildMs: b.buildMs, renderMs: [A.renderMs, B.renderMs], files: [A.file, B.file], checks, manifest: b.manifest };
  writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2));
  for (const c of checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.name} — ${c.detail}`);
  console.log(`build ${b.buildMs} ms · render ${A.renderMs}/${B.renderMs} ms · evidence ${dir}`);
  process.exit(checks.every((c) => c.pass) ? 0 : 1);
}
