// Screen-recording reframing (#350): an approved storyboard (docs/sessions/<id>/storyboard.json) → one
// camera path that both engines render. Privacy is structural: the prep stage masks in source space and
// crops to the allow-listed card, so the engines never receive a private pixel; this file validates
// that every camera rectangle stays inside that card before anything is rendered.
import { readFileSync } from "node:fs";
import { z } from "zod";

const Rect = z.strictObject({ x: z.number().min(0), y: z.number().min(0), w: z.number().positive(), h: z.number().positive() });
export type Rect = z.infer<typeof Rect>;
export const EASES = ["hold", "linear", "inOut"] as const;
const Key = z.strictObject({ t: z.number(), x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive(), ease: z.enum(EASES) });
export type Key = z.infer<typeof Key>;

export const Storyboard = z.object({
  schema: z.literal("screen-reframe-storyboard/v0"),
  status: z.literal("approved"), // an unapproved storyboard never renders
  source: z.object({ path: z.string(), width: z.number().int(), height: z.number().int(), fps: z.number() }),
  window: z.object({ recommended: z.object({ in: z.number(), out: z.number(), hold_last_clean_frame_from: z.number() }) }),
  output: z.object({ width: z.literal(1080), height: z.literal(1920), background: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    layout: z.object({ content_viewport: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }), webcam: z.object({ diameter: z.number(), x: z.number(), y: z.number() }) }) }),
  privacy: z.object({
    allowed_source_rects: z.object({ card: Rect, webcam_circle: z.object({ cx: z.number(), cy: z.number(), r: z.number() }) }),
    masks: z.array(z.object({ id: z.string(), x: z.number(), y: z.number(), w: z.number(), h: z.number(), fill: z.string().regex(/^#[0-9A-Fa-f]{6}$/) })).min(1),
  }),
  camera: z.object({ freeze_from: z.number(), keys: z.array(Key).min(2) }),
});
export type Storyboard = z.infer<typeof Storyboard>;

export const ASPECT = 3 / 4; // content viewport 1080×1440

/** The card as delivered to the engines: cropped to the allow-list and padded at the bottom to 3:4. */
export function cardFrame(sb: Storyboard) {
  const c = sb.privacy.allowed_source_rects.card;
  return { w: c.w, h: Math.round(c.w / ASPECT), x0: c.x, y0: c.y };
}

/** Throws unless the storyboard is safe and self-consistent. Returns the reasons it checked. */
export function validate(sb: Storyboard): string[] {
  const c = sb.privacy.allowed_source_rects.card, w = sb.window.recommended, k = sb.camera.keys;
  const fail = (m: string) => { throw new Error(`storyboard: ${m}`); };
  if (k[0]!.t !== w.in || k.at(-1)!.t !== w.out) fail(`camera must span the window ${w.in}–${w.out}`);
  for (let i = 1; i < k.length; i++) if (!(k[i]!.t > k[i - 1]!.t)) fail(`key ${i} is not after key ${i - 1}`);
  for (const [i, r] of k.entries()) {
    if (r.x < c.x || r.y < c.y || r.x + r.w > c.x + c.w || r.y + r.h > c.y + c.h) fail(`key ${i} (t=${r.t}) leaves the allowed card`);
    if (Math.abs(r.w / r.h - ASPECT) > 0.002) fail(`key ${i} is not 3:4`);
  }
  for (const m of sb.privacy.masks) if (m.x + m.w <= c.x || m.y + m.h <= c.y || m.x >= c.x + c.w || m.y >= c.y + c.h) fail(`mask ${m.id} is outside the card (it would protect nothing)`);
  if (sb.camera.freeze_from > w.out || sb.camera.freeze_from !== w.hold_last_clean_frame_from) fail("freeze_from must match the window's last clean frame");
  return ["camera spans the window", "keys increase", "every key inside the card", "every key 3:4", "masks overlap the card", "freeze matches"];
}

export function load(path: string): Storyboard {
  const sb = Storyboard.parse(JSON.parse(readFileSync(path, "utf8")));
  validate(sb);
  return sb;
}

// The one easing both engines use; hyperframes/templates/reframe/index.html carries the same three lines
// (a test checks the copies stay identical).
export const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/** Camera rectangle (source px) at window time t (seconds from the window start). */
export function cameraAt(keys: Key[], t0: number, t: number): Rect {
  const abs = t0 + t;
  if (abs <= keys[0]!.t) return pick(keys[0]!);
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!, b = keys[i]!;
    if (abs <= b.t) {
      if (b.ease === "hold") return pick(a);
      const p = (abs - a.t) / (b.t - a.t), e = b.ease === "inOut" ? inOut(p) : p;
      return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e };
    }
  }
  return pick(keys.at(-1)!);
}
const pick = (k: Key): Rect => ({ x: k.x, y: k.y, w: k.w, h: k.h });

/** Keys in card-local px (origin at the card's top-left), the coordinates the engines see. */
export function localKeys(sb: Storyboard): Key[] {
  const { x0, y0 } = cardFrame(sb);
  return sb.camera.keys.map((k) => ({ ...k, x: k.x - x0, y: k.y - y0 }));
}

/**
 * ffmpeg expression for one camera coordinate as a function of the frame index, at `scale` px per
 * card px. Piecewise over the keys, same easing as cameraAt. The perspective filter's per-frame
 * variable `in` counts from 1 (measured on ffmpeg 9.0.2), so the frame index is `in-1`; using `in`
 * directly puts the camera one frame ahead of HyperFrames.
 */
export function ffmpegExpr(keys: Key[], t0: number, fps: number, field: "x" | "y" | "w" | "h", scale: number): string {
  const N = "(in-1)";
  const f = (k: Key) => +(k[field] * scale).toFixed(4);
  const T = (k: Key) => +((k.t - t0) * fps).toFixed(4);
  let expr = String(f(keys.at(-1)!));
  for (let i = keys.length - 1; i >= 1; i--) {
    const a = keys[i - 1]!, b = keys[i]!;
    const seg = b.ease === "hold" ? `${f(a)}` : (() => {
      const p = `((${N}-${T(a)})/${+(T(b) - T(a)).toFixed(4)})`;
      const e = b.ease === "inOut" ? `if(lt(${p},0.5),4*pow(${p},3),1-pow(-2*${p}+2,3)/2)` : p;
      return `(${f(a)}+(${+(f(b) - f(a)).toFixed(4)})*${e})`;
    })();
    expr = `if(lte(${N},${T(b)}),${seg},${expr})`;
  }
  return `if(lte(${N},${T(keys[0]!)}),${f(keys[0]!)},${expr})`;
}
