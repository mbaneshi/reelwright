// Screen-recording reframe (#350): approved storyboard → privacy-safe prep → 9:16 render on ffmpeg and/or
// HyperFrames from the same camera keys.
//   bun packages/motion/reframe/render.ts <storyboard.json> <outDir> [ffmpeg|hyperframes|both]
// Media goes under outDir (use <data dir>, d-010); nothing private is written outside prep/.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { renderRow, validateRows } from "../hyperframes/catalog";
import { cardFrame, ffmpegExpr, load, localKeys, type Storyboard } from "./storyboard";

const SS = 2; // the ffmpeg route supersamples the card 2× before the sub-pixel camera, then downscales
const sh = (cmd: string, args: string[]) => {
  const t0 = performance.now();
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr || r.stdout).slice(-2000)}`);
  return { out: r.stdout, seconds: (performance.now() - t0) / 1000 };
};
const hex = (c: string) => `0x${c.slice(1)}`;
const STRIP = ["-dn", "-sn", "-map_metadata", "-1", "-map_chapters", "-1"];
const H264 = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];

/** Privacy stage: the only step that reads the raw recording. Mask in source space, crop to the card, bake the webcam circle. */
export function prep(sb: Storyboard, dir: string) {
  mkdirSync(dir, { recursive: true });
  const src = sb.source.path.replace(/^~/, homedir()), w = sb.window.recommended, ink = hex(sb.output.background);
  const live = +(w.hold_last_clean_frame_from - w.in).toFixed(3), hold = +(w.out - w.hold_last_clean_frame_from).toFixed(3);
  const c = sb.privacy.allowed_source_rects.card, cf = cardFrame(sb), cam = sb.privacy.allowed_source_rects.webcam_circle;
  const d = sb.output.layout.webcam.diameter, side = Math.round(cam.r * 2), r = d / 2;
  const masks = sb.privacy.masks.map((m) => `drawbox=x=${m.x}:y=${m.y}:w=${m.w}:h=${m.h}:color=${hex(m.fill)}:t=fill`).join(",");
  const graph = [
    `[0:v]trim=duration=${live},setpts=PTS-STARTPTS,fps=${sb.source.fps},${masks},split=2[m1][m2]`,
    `[m1]crop=${c.w}:${c.h}:${c.x}:${c.y},pad=${cf.w}:${cf.h}:0:0:color=${ink},tpad=stop_mode=clone:stop_duration=${hold},setsar=1[card]`,
    // the webcam square is cut from the masked frame and reduced to its circle on ink, so no screen pixel survives
    `[m2]crop=${side}:${side}:${Math.round(cam.cx - cam.r)}:${Math.round(cam.cy - cam.r)},scale=${d}:${d}:flags=lanczos,format=yuva444p,` +
      `geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='clip((${r}-hypot(X-${r - 0.5},Y-${r - 0.5}))*128+128,0,255)'[camA]`,
    `color=c=${ink}:s=${d}x${d}:r=${sb.source.fps}:d=${live}[camBg]`,
    `[camBg][camA]overlay=0:0:shortest=1,tpad=stop_mode=clone:stop_duration=${hold},setsar=1[cam]`,
  ].join(";");
  const t = sh("ffmpeg", ["-v", "error", "-y", "-ss", String(w.in), "-t", String(+(w.out - w.in).toFixed(3)), "-i", src,
    "-filter_complex", graph,
    // OBS writes chapters and a data track; output options are per file, so every output strips them:
    // nothing but the mapped picture/sound leaves prep
    "-map", "[card]", ...STRIP, ...H264, "-crf", "10", "-an", join(dir, "card.mp4"),
    "-map", "[cam]", ...STRIP, ...H264, "-crf", "14", "-an", join(dir, "cam.mp4"),
    "-map", "0:a", ...STRIP, "-c:a", "pcm_s16le", "-ar", "48000", join(dir, "audio.wav")]);
  return { dir, seconds: t.seconds, card: join(dir, "card.mp4"), cam: join(dir, "cam.mp4"), audio: join(dir, "audio.wav") };
}

/** Engine A: ffmpeg perspective (per-frame, cubic, sub-pixel) over the 2×-supersampled card. */
export function renderFfmpeg(sb: Storyboard, p: ReturnType<typeof prep>, out: string) {
  const w = sb.window.recommended, fps = sb.source.fps, cf = cardFrame(sb), vp = sb.output.layout.content_viewport, cam = sb.output.layout.webcam;
  const k = localKeys(sb), e = (f: "x" | "y" | "w" | "h") => ffmpegExpr(k, w.in, fps, f, SS);
  const X = e("x"), Y = e("y"), W = e("w"), Hh = e("h");
  const persp = `perspective=x0='${X}':y0='${Y}':x1='(${X})+(${W})':y1='${Y}':x2='${X}':y2='(${Y})+(${Hh})':x3='(${X})+(${W})':y3='(${Y})+(${Hh})':interpolation=cubic:sense=source:eval=frame`;
  const dur = +(w.out - w.in).toFixed(3);
  const graph = [
    // perspective outputs at its input size, so the supersampled card is first squeezed to the viewport's 3:4 at 2×
    `[0:v]scale=${cf.w * SS}:${cf.h * SS}:flags=lanczos,${persp},scale=${vp.w}:${vp.h}:flags=lanczos[view]`,
    `color=c=${hex(sb.output.background)}:s=${sb.output.width}x${sb.output.height}:r=${fps}:d=${dur}[bg]`,
    `[bg][view]overlay=${vp.x}:${vp.y}:shortest=1[a]`,
    `[a][1:v]overlay=${cam.x}:${cam.y}:shortest=1,format=yuv420p[v]`,
  ].join(";\n");
  const script = `${out}.filtergraph.txt`;
  writeFileSync(script, graph);
  const t = sh("ffmpeg", ["-v", "error", "-y", "-i", p.card, "-i", p.cam, "-i", p.audio, "-/filter_complex", script,
    "-map", "[v]", "-map", "2:a", ...STRIP, ...H264, "-crf", "16", "-preset", "slow", "-r", String(fps), "-c:a", "aac", "-b:a", "192k", "-t", String(dur), out]);
  return { out, seconds: t.seconds };
}

/** Engine B: the reframe HyperFrames template, same keys (card px, t from 0), same prepared inputs. */
export function renderHyperframes(sb: Storyboard, p: ReturnType<typeof prep>, out: string) {
  const w = sb.window.recommended;
  const keys = localKeys(sb).map((k) => ({ ...k, t: +(k.t - w.in).toFixed(4) }));
  const [row] = validateRows("reframe", [{ name: "reframe", seconds: +(w.out - w.in).toFixed(3), keys }]);
  return renderRow("reframe", row!, { out, fps: sb.source.fps, quality: "looks", extra: { "card.mp4": p.card, "cam.mp4": p.cam, "audio.wav": p.audio } });
}

if (import.meta.main) {
  const [sbPath, outDir, which = "both"] = process.argv.slice(2);
  if (!sbPath || !outDir || !["ffmpeg", "hyperframes", "both"].includes(which)) {
    console.error("usage: render.ts <storyboard.json> <outDir> [ffmpeg|hyperframes|both]");
    process.exit(2);
  }
  const sb = load(sbPath);
  const p = prep(sb, join(outDir, "prep"));
  console.log(JSON.stringify({ step: "prep", seconds: +p.seconds.toFixed(1) }));
  if (which !== "hyperframes") {
    const r = renderFfmpeg(sb, p, join(outDir, "ffmpeg.mp4"));
    console.log(JSON.stringify({ step: "ffmpeg", seconds: +r.seconds.toFixed(1), out: r.out }));
  }
  if (which !== "ffmpeg") {
    const r = renderHyperframes(sb, p, join(outDir, "hyperframes.mp4"));
    console.log(JSON.stringify({ step: "hyperframes", ok: r.ok, seconds: +r.seconds.toFixed(1), out: r.out }));
    if (!r.ok) { console.error(r.log); process.exit(1); }
  }
  if (!existsSync(outDir)) process.exit(1);
}
