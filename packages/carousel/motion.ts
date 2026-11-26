// Motion (#228): a slide can also be an MP4. Two kinds, from the two prototypes approved on
// 2026-10-04 (<data dir>/content/carousels/2026-10-04-motion-proto/):
//   build — the slide's own CSS, animated: the pill and blocks rise in, in order; step and
//           checklist items stagger. Rendered deterministically by pausing every animation and
//           seeking it to each frame's time (render.ts `shootFrames`), then encoded here.
//   video — a clip (e.g. Blender's device_mockup, transparent) cropped to its visible area,
//           fitted into the slide's reserved box, then held on its last frame.
// What looks like a "GIF" in a pro carousel is one of these: Instagram drops a GIF's animation and
// LinkedIn document posts are static, so the output is an MP4 to Instagram's publishing spec.
import { probe, run, tail } from "@reelwright/media";
import type { Block, Slide } from "./spec";

export const FPS = 30;
const HOLD_S = 1.8; // a build holds the finished slide before it loops
const VIDEO_HOLD_S = 2; // a clip holds its last frame
const MIN_S = 3; // Instagram won't take a carousel video under 3 s
export const MAX_CLIP_S = 55; // a carousel video can be 60 s; leave room for the hold

// ---- build: a timeline over the slide's elements -------------------------------------------

const RISE = 0.5, GAP = 0.35, ITEM_GAP = 0.42;

/** CSS that animates a slide's build, and how long the MP4 runs. Element order is the spec's:
 *  the pill (child 1 of .bd when present), then each block; inside steps and checklists every
 *  item gets its own entrance, a step's connector draws after it, and a highlighted step pulses. */
export function buildTimeline(slide: Slide): { css: string; seconds: number; frames: number } {
  const rules: string[] = [];
  let t = 0, child = 0, last = 0;
  const at = (sel: string, anim: string, delay: number) => {
    rules.push(`${sel}{animation:${anim};animation-delay:${delay.toFixed(2)}s}`);
    last = Math.max(last, delay);
  };
  if (slide.pill) {
    child++;
    at(`.bd>:nth-child(${child})`, `rise .45s cubic-bezier(.2,.7,.2,1) both`, 0);
    t = 0.2;
  }
  for (const b of slide.blocks) {
    child++;
    const me = `.bd>:nth-child(${child})`;
    if (b.type === "steps") {
      b.items.forEach((item, j) => {
        at(`${me}>:nth-child(${2 * j + 1})`, `rise-x ${RISE}s cubic-bezier(.2,.7,.2,1) both`, t);
        if (item.highlight) rules.push(`${me}>:nth-child(${2 * j + 1}){animation:rise-x ${RISE}s cubic-bezier(.2,.7,.2,1) ${t.toFixed(2)}s both,pulse .9s ease-out ${(t + 0.45).toFixed(2)}s both}`);
        if (j < b.items.length - 1) at(`${me}>:nth-child(${2 * j + 2})`, `draw .25s ease-out both`, t + 0.38);
        t += ITEM_GAP;
      });
    } else if (b.type === "checklist") {
      b.items.forEach((_, j) => {
        at(`${me}>:nth-child(${j + 1})`, `rise-x ${RISE}s cubic-bezier(.2,.7,.2,1) both`, t);
        t += ITEM_GAP;
      });
    } else {
      at(me, `rise ${b.type === "title" || b.type === "headline" ? 0.55 : RISE}s cubic-bezier(.2,.7,.2,1) both`, t);
      t += GAP;
    }
  }
  const seconds = Math.max(MIN_S, last + 0.9 + HOLD_S);
  const frames = Math.round(seconds * FPS);
  return { seconds: frames / FPS, frames, css: `${KEYFRAMES}${rules.join("\n")}` };
}

const KEYFRAMES = `
@keyframes rise{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
@keyframes rise-x{from{opacity:0;transform:translateX(calc(var(--dir) * -36px))}to{opacity:1;transform:none}}
@keyframes draw{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes pulse{0%{filter:brightness(1)}40%{filter:brightness(1.45)}100%{filter:brightness(1)}}
:root{--dir:1}[dir=rtl]{--dir:-1}
.link{transform-origin:top}
`;

// ---- ffmpeg ----------------------------------------------------------------------------------

export async function ffmpegVersion(): Promise<string | null> {
  try {
    const r = await run("ffmpeg", ["-version"], process.cwd(), 15_000);
    return r.code === 0 ? (r.stdout.split("\n")[0]?.match(/ffmpeg version (\S+)/)?.[1] ?? null) : null;
  } catch {
    return null;
  }
}

export type Clip = { width: number; height: number; duration: number; alpha: boolean };

/** What the clip is: size, length, and whether it has an alpha channel. */
export async function describeClip(path: string): Promise<Clip | null> {
  const p = await probe(path);
  const v = p?.streams?.find((s: any) => s.codec_type === "video");
  if (!v) return null;
  const duration = Number(v.duration ?? p.format?.duration);
  return { width: v.width, height: v.height, duration, alpha: /^(yuva|rgba|bgra|argb|abgr|gbrap|ya|pal8)/.test(v.pix_fmt ?? "") };
}

export type Box = { x: number; y: number; w: number; h: number };

/** The part of the clip that's ever visible: the union of the alpha bounding boxes of frames
 *  sampled across it (a camera move grows the subject over time). An opaque clip is all visible. */
export async function visibleBox(path: string, clip: Clip, cwd: string): Promise<Box> {
  if (!clip.alpha) return { x: 0, y: 0, w: clip.width, h: clip.height };
  let x0 = clip.width, y0 = clip.height, x1 = -1, y1 = -1;
  for (const f of [0, 0.25, 0.5, 0.75, 1]) {
    const at = Math.max(0, Math.min(clip.duration - 0.05, clip.duration * f));
    const r = await run("ffmpeg", ["-v", "error", "-ss", at.toFixed(3), "-i", path, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], cwd, 60_000);
    const px = r.raw;
    if (px.length < clip.width * clip.height * 4) continue;
    for (let y = 0; y < clip.height; y++) {
      const row = y * clip.width * 4;
      for (let x = 0; x < clip.width; x++) {
        if (px[row + x * 4 + 3]! > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w: clip.width, h: clip.height }; // fully transparent: show it all
  const even = (n: number) => n - (n % 2);
  return { x: even(x0), y: even(y0), w: even(x1 - x0 + 2), h: even(y1 - y0 + 2) };
}

/** Fit `src` inside `box` (contain), centred: the size and offset to scale and place it at. */
export function fitInto(src: { w: number; h: number }, box: Box): Box {
  const k = Math.min(box.w / src.w, box.h / src.h);
  const w = Math.round((src.w * k) / 2) * 2, h = Math.round((src.h * k) / 2) * 2;
  return { x: Math.round(box.x + (box.w - w) / 2), y: Math.round(box.y + (box.h - h) / 2), w, h };
}

// Instagram's publishing spec: H.264 high, yuv420p, 23–60 fps, closed GOP, moov first, AAC audio.
const ENCODE = (frames: number) => [
  "-frames:v", String(frames), "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium",
  "-r", String(FPS), "-g", String(FPS), "-keyint_min", String(FPS), "-sc_threshold", "0", "-bf", "0",
  "-c:a", "aac", "-b:a", "64k", "-ar", "48000", "-movflags", "+faststart",
];
const silence = (seconds: number) => ["-f", "lavfi", "-t", seconds.toFixed(3), "-i", "anullsrc=r=48000:cl=stereo"];

async function ff(args: string[], cwd: string): Promise<string | null> {
  const r = await run("ffmpeg", ["-v", "error", "-y", ...args], cwd, 10 * 60_000);
  return r.code === 0 ? null : tail(r.stdout || "ffmpeg failed", 6);
}

/** A build: numbered PNG frames → MP4. Returns an error, or null. */
export function encodeFrames(framesDir: string, frames: number, out: string, cwd: string) {
  return ff(["-framerate", String(FPS), "-i", `${framesDir}/f%04d.png`, ...silence(frames / FPS),
    "-map", "0:v", "-map", "1:a", ...ENCODE(frames), out], cwd);
}

/** The video slide's length: the clip (capped), then the hold. */
export const videoFrames = (clip: Clip) =>
  Math.max(Math.round(MIN_S * FPS), Math.ceil((Math.min(clip.duration, MAX_CLIP_S) + VIDEO_HOLD_S) * FPS));

/** A video slide: the still frame (an empty box) with the clip cropped to its visible area, fitted
 *  into the box, and held on its last frame. */
export function encodeVideoSlide(o: { frame: string; clip: string; crop: Box; at: Box; frames: number; out: string; cwd: string }) {
  const { crop: c, at } = o;
  return ff(["-loop", "1", "-framerate", String(FPS), "-i", o.frame, "-i", o.clip, ...silence(o.frames / FPS),
    "-filter_complex",
    `[1:v]crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${at.w}:${at.h}:flags=lanczos,tpad=stop_mode=clone:stop_duration=${MAX_CLIP_S + VIDEO_HOLD_S}[clip];` +
    `[0:v][clip]overlay=${at.x}:${at.y}:eof_action=repeat,format=yuv420p[v]`,
    "-map", "[v]", "-map", "2:a", ...ENCODE(o.frames), o.out], o.cwd);
}

/** The PNG for a video slide: the frame with the clip's last frame (or the `still` moment) in place, so the sheet, the PDF
 *  and anyone scrolling past a still see the finished slide. */
export function stillWithLastFrame(o: { frame: string; clip: string; duration: number; still?: number; crop: Box; at: Box; out: string; cwd: string }) {
  const { crop: c, at } = o;
  // Trimmed inside the filter, with timestamps reset. Seeking the input instead (`-ss`/`-sseof`)
  // leaves the clip's timestamps offset from the still's, and overlay then silently passes the empty
  // frame through — a PNG with a blank box.
  const end = Math.max(0, Math.min(o.duration, MAX_CLIP_S) - 1.5 / FPS);
  const last = o.still === undefined ? end : Math.min(o.still, end);
  return ff(["-i", o.frame, "-i", o.clip, "-filter_complex",
    `[1:v]trim=start=${last.toFixed(3)},setpts=PTS-STARTPTS,crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${at.w}:${at.h}:flags=lanczos[clip];` +
    `[0:v][clip]overlay=${at.x}:${at.y}:eof_action=repeat,format=rgb24[v]`,
    "-map", "[v]", "-frames:v", "1", "-update", "1", o.out], o.cwd);
}

/** True when a slide is animated, and how. */
export function slideMotion(slide: Slide): "build" | "video" | null {
  if (slide.blocks.some((b: Block) => b.type === "video")) return "video";
  return slide.motion === "build" ? "build" : null;
}
