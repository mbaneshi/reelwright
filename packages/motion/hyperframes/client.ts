// HyperFrames adapter (#321). Bundled to an IIFE and loaded by template.html. The spec arrives as a
// declared string variable (`--variables-file`), is re-validated with the same Zod schema, and drawn
// by frame.ts. GSAP is only the seekable clock: each shared track becomes one fromTo tween whose ease
// IS the track's curve, so HyperFrames animates the exact curves Remotion and Fusion do.
import { AnimationSpec } from "../../resolve/fusion/spec";
import { layout, stateAt, tracks, dynamicCss, type Prop } from "../frame";

type Gsap = { timeline: (o: object) => { fromTo: (t: Element, a: object, b: object, at: number) => void; duration: () => number } };
declare const gsap: Gsap;
declare global { interface Window { __hyperframes: { getVariables: () => Record<string, string> }; __timelines: Record<string, unknown> } }

const spec = AnimationSpec.parse(JSON.parse(window.__hyperframes.getVariables().spec));
const fps = spec.canvas.fps;
const stage = document.getElementById("stage")!;
const els = new Map<string, HTMLElement>();
const s0 = stateAt(spec, 0);
for (const n of layout(spec)) {
  const el = document.createElement("div");
  for (const [k, v] of Object.entries({ ...n.css, ...dynamicCss(s0[n.id]) })) el.style.setProperty(k, v);
  if (n.textCss) {
    const span = document.createElement("span");
    for (const [k, v] of Object.entries(n.textCss)) span.style.setProperty(k, v);
    span.textContent = n.text ?? "";
    el.appendChild(span);
  } else if (n.text) el.textContent = n.text;
  stage.appendChild(el); els.set(n.id, el);
}

// GSAP property per track prop; draw is a clip-path string GSAP interpolates number by number.
const prop = (p: Prop, v: number): Record<string, string | number> =>
  p === "opacity" ? { opacity: v } : p === "dy" ? { y: v } : p === "scale" ? { scale: v } : { clipPath: `inset(0 ${((1 - v) / 2) * 100}% 0 ${((1 - v) / 2) * 100}%)` };
const tl = gsap.timeline({ paused: true });
for (const tr of tracks(spec)) {
  const el = els.get(tr.id)!;
  // the curve maps 0..1 progress to the track's 0..1 blend (pulse returns sin, so from/to span the amplitude)
  tl.fromTo(el, prop(tr.prop, tr.from), { ...prop(tr.prop, tr.to), duration: Math.max(tr.f1 - tr.f0, 1e-6) / fps, ease: tr.curve, immediateRender: true }, tr.f0 / fps);
}
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
