// The reviewed core shared by the Chrome engines (#321): an AnimationSpec v0 (#317) becomes static
// layout (CSS per layer) plus motion tracks. Remotion and HyperFrames are thin adapters over this
// module, so the model supplies data and only this code decides what is drawn. The easing maths and
// "last tween on a property wins" mirror packages/resolve/fusion/manifest.ts and fusion_kit.lua, so
// the three engines animate the same curves. Pure: no DOM, no React, no engine imports.
import { TOKENS, type AnimationSpec, type Layer } from "../resolve/fusion/spec";

export { TOKENS };
/** The site's own gradient (apps/web/src/app/tokens.css `--brand-candy`), used as-is. */
export const CANDY_CSS = "linear-gradient(100deg, #F2C95A 0%, #E47A5B 22%, #C97FB6 45%, #A48BCE 62%, #6BA2DA 80%, #6CC5B2 100%)";

export const W = 1080, H = 1920;
/** Fusion Text+ `Size` → CSS font-size in px, as a fraction of frame width. Calibrated once so the EP02
 *  title's glyph width matches the Fusion render (see the session README). */
export const FONT_K = 0.5;
export const WEIGHTS = { Regular: 400, SemiBold: 600, Bold: 700, ExtraBold: 800 } as const;
export const FONT_FILES = { Vazirmatn: "Vazirmatn.woff2", Inter: "Inter.woff2", Fraunces: "Fraunces.woff2", "JetBrains Mono": "JetBrainsMono.woff2" } as const;

type Ease = "linear" | "out" | "inout" | "back";
export const ease: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  inout: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const s = 1.70158 * 1.1; const u = t - 1; return u * u * ((s + 1) * u + s) + 1; },
};

export type Prop = "opacity" | "dy" | "scale" | "draw";
/** value(f) = from + (to - from) * curve(t), t = (f - f0) / (f1 - f0), held outside [f0, f1]. */
export type Track = { id: string; prop: Prop; from: number; to: number; f0: number; f1: number; curve: (t: number) => number };

/** Motion tracks for every layer. Same frame clamping and stagger expansion as fusion_kit.lua. */
export function tracks(spec: AnimationSpec): Track[] {
  const last = spec.canvas.frames - 1;
  const byId = new Map(spec.layers.map((l) => [l.id, l]));
  const out = new Map<string, Track>(); // key id:prop — a later tween replaces an earlier one, as in Fusion
  const apply = (id: string, m: Exclude<NonNullable<Layer["motion"]>[number], { preset: "stagger" }>, shift: number) => {
    const l = byId.get(id)!;
    const f0 = Math.min(m.from_frame + shift, last), f1 = Math.min(m.to_frame + shift, last);
    const put = (prop: Prop, from: number, to: number, curve: (t: number) => number) => out.set(`${id}:${prop}`, { id, prop, from, to, f0, f1, curve });
    if (m.preset === "fade") put("opacity", 0, l.opacity ?? 1, ease.out);
    else if (m.preset === "rise") put("dy", m.distance * H, 0, ease.out);
    else if (m.preset === "scale_pop") put("scale", m.from, 1, ease.back);
    else if (m.preset === "draw_on") put("draw", 0, 1, ease.inout);
    else put("scale", 1, 1 + m.amount, (t) => Math.sin(2 * Math.PI * m.cycles * t));
  };
  for (const l of spec.layers) for (const m of l.motion ?? []) {
    if (m.preset === "stagger") m.of.forEach((id, k) => apply(id, m.then, k * m.step_frames));
    else apply(l.id, m, 0);
  }
  return [...out.values()];
}

export function valueAt(tr: Track, f: number): number {
  const t = tr.f1 === tr.f0 ? 1 : Math.min(1, Math.max(0, (f - tr.f0) / (tr.f1 - tr.f0)));
  return tr.from + (tr.to - tr.from) * tr.curve(t);
}

export type State = Record<Prop, number>;
export function stateAt(spec: AnimationSpec, f: number, trs = tracks(spec)): Record<string, State> {
  const s: Record<string, State> = {};
  for (const l of spec.layers) s[l.id] = { opacity: l.opacity ?? 1, dy: 0, scale: 1, draw: 1 };
  for (const tr of trs) s[tr.id][tr.prop] = valueAt(tr, f);
  return s;
}

/** CSS (kebab-case keys) for the animated properties of one layer. */
export function dynamicCss(st: State): Record<string, string> {
  const css: Record<string, string> = { opacity: String(st.opacity), transform: `translateY(${st.dy}px) scale(${st.scale})` };
  if (st.draw < 1) { const cut = ((1 - st.draw) / 2) * 100; css["clip-path"] = `inset(0 ${cut}% 0 ${cut}%)`; }
  return css;
}

export type Node = { id: string; kind: Layer["kind"]; css: Record<string, string>; text?: string; textCss?: Record<string, string> };

const hex = (t: keyof typeof TOKENS) => `#${TOKENS[t]}`;
const rgba = (t: keyof typeof TOKENS, a: number) => { const h = TOKENS[t]; return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`; };
/** Persian/Arabic-script text sets an RTL paragraph (Fusion v0 defect 1: a Latin first word made it LTR). */
const dir = (s: string) => (/[؀-ۿ]/.test(s) ? "rtl" : "ltr");
const font = (f: { family: keyof typeof FONT_FILES; style: keyof typeof WEIGHTS }, size: number) => ({
  "font-family": `"${f.family}"`, "font-weight": String(WEIGHTS[f.style]), "font-size": `${(size * W * FONT_K).toFixed(2)}px`, "line-height": "1", "white-space": "nowrap",
});
/** Absolute box centred on a frame-relative point (spec origin is bottom-left). */
const boxCss = (cx: number, cy: number, w: number, h: number) => ({
  position: "absolute", left: `${(cx - w / 2) * W}px`, top: `${(1 - cy - h / 2) * H}px`, width: `${w * W}px`, height: `${h * H}px`, "transform-origin": "50% 50%",
});
const glowCss = (l: Layer, color: keyof typeof TOKENS) => (l.glow ? { filter: `drop-shadow(0 0 ${(12 * l.glow).toFixed(1)}px ${rgba(color, Math.min(1, l.glow))})` } : {});

/** Static layout: one absolutely positioned element per layer, painted in spec order. */
export function layout(spec: AnimationSpec): Node[] {
  return spec.layers.map((l): Node => {
    if (l.kind === "background") return { id: l.id, kind: l.kind, css: { position: "absolute", left: "0", top: "0", width: `${W}px`, height: `${H}px`, background: hex(l.color) } };
    if (l.kind === "text") {
      const [bw, bh] = l.box ?? [0.8, 0.1];
      const color = l.color === "candy"
        ? { "background-image": CANDY_CSS, "-webkit-background-clip": "text", "background-clip": "text", color: "transparent" }
        : { color: hex(l.color) };
      return { id: l.id, kind: l.kind, text: l.text, css: { ...boxCss(l.center[0], l.center[1], bw, bh), display: "flex", "align-items": "center", "justify-content": "center", direction: dir(l.text), ...font(l.font, l.size), ...color, ...glowCss(l, l.color === "candy" ? "gold" : l.color) } };
    }
    if (l.kind === "rect") {
      const r = l.radius * Math.min(l.size[0] * W, l.size[1] * H) / 2;
      return {
        id: l.id, kind: l.kind, text: l.label?.text,
        css: { ...boxCss(l.center[0], l.center[1], l.size[0], l.size[1]), background: hex(l.color), "border-radius": `${r}px`, display: "flex", "align-items": "center", "justify-content": "center", ...glowCss(l, l.color) },
        textCss: l.label ? { ...font(l.label.font, l.label.size), color: hex(l.label.color), direction: dir(l.label.text) } : undefined,
      };
    }
    if (l.kind === "circle") {
      const d = l.diameter * W;
      return { id: l.id, kind: l.kind, css: { ...boxCss(l.center[0], l.center[1], l.diameter, d / H), background: hex(l.color), "border-radius": "50%", ...glowCss(l, l.color) } };
    }
    const dx = (l.to[0] - l.from[0]) * W, dy = (l.to[1] - l.from[1]) * H, len = Math.hypot(dx, dy), t = l.width * W;
    const mx = ((l.from[0] + l.to[0]) / 2) * W, my = (1 - (l.from[1] + l.to[1]) / 2) * H;
    return { id: l.id, kind: l.kind, css: { position: "absolute", left: `${mx - len / 2}px`, top: `${my - t / 2}px`, width: `${len}px`, height: `${t}px`, background: hex(l.color), rotate: `${(-Math.atan2(dy, dx) * 180) / Math.PI}deg`, "transform-origin": "50% 50%", ...glowCss(l, l.color) } };
  });
}

/** @font-face rules for the families a spec uses, given a URL resolver for the vendored woff2 files. */
export function fontFaces(spec: AnimationSpec, url: (file: string) => string): string {
  const fams = new Set<keyof typeof FONT_FILES>();
  for (const l of spec.layers) { if (l.kind === "text") fams.add(l.font.family); if (l.kind === "rect" && l.label) fams.add(l.label.font.family); }
  return [...fams].map((f) => `@font-face{font-family:"${f}";src:url("${url(FONT_FILES[f])}") format("woff2");font-weight:100 900;font-display:block}`).join("\n");
}

export const camel = (k: string) => k.startsWith("-webkit-") ? `Webkit${k.slice(8).replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, (c) => c.toUpperCase())}` : k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
