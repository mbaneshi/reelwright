// The expected graph manifest for an AnimationSpec (#317, spec §3.1), computed in TypeScript from the
// spec alone, so the graph Resolve reports back can be checked node by node. The easing maths and node
// naming mirror packages/resolve/lua/fusion_kit.lua exactly.
import type { AnimationSpec, Layer, Motion } from "./spec";

type Ease = "linear" | "out" | "inout" | "back";
export const ease: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  inout: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const s = 1.70158 * 1.1; const u = t - 1; return u * u * ((s + 1) * u + s) + 1; },
};

/** Keyframe frames of a tween: f0, f0+2, …, always ending on f1 (mirrors M.sample_frames). */
export function sampleFrames(f0: number, f1: number): number[] {
  const out: number[] = [];
  for (let f = f0; ; f = Math.min(f + 2, f1)) { out.push(f); if (f >= f1) break; }
  return out;
}

export type Value = number | [number, number];
/** A tween as keyframes {frame: value}. Between keyframes Fusion interpolates its own spline, so the
 *  expected value at a sample frame is only exact ON a keyframe; samples elsewhere get a tolerance. */
export type Track = { keys: Map<number, Value>; from: number; to: number };

function tween(a: Value, b: Value, f0: number, f1: number, e: Ease): Track {
  const keys = new Map<number, Value>();
  if (f0 > 0) keys.set(0, a); // mirrors the frame-0 pin in fusion_kit.lua (AddModifier's stray key)
  for (const f of sampleFrames(f0, f1)) {
    const t = f1 === f0 ? 1 : (f - f0) / (f1 - f0);
    const k = ease[e](t);
    keys.set(f, Array.isArray(a) ? [a[0] + ((b as [number, number])[0] - a[0]) * k, a[1] + ((b as [number, number])[1] - a[1]) * k] : a + ((b as number) - a) * k);
  }
  return { keys, from: f0, to: f1 };
}

/** Value of a track at a frame: hold before the first key / after the last; linear between keys
 *  (our keys are 2 frames apart, so Fusion's spline and a linear blend agree closely). */
export function trackAt(tr: Track, f: number): Value {
  const fs = [...tr.keys.keys()].sort((x, y) => x - y);
  if (f <= fs[0]) return tr.keys.get(fs[0])!;
  if (f >= fs[fs.length - 1]) return tr.keys.get(fs[fs.length - 1])!;
  for (let i = 1; i < fs.length; i++) if (f <= fs[i]) {
    const a = tr.keys.get(fs[i - 1])!, b = tr.keys.get(fs[i])!, t = (f - fs[i - 1]) / (fs[i] - fs[i - 1]);
    return Array.isArray(a) ? [a[0] + ((b as [number, number])[0] - a[0]) * t, a[1] + ((b as [number, number])[1] - a[1]) * t] : (a as number) + ((b as number) - (a as number)) * t;
  }
  return tr.keys.get(fs[fs.length - 1])!;
}

export type ExpectedNode = { name: string; id: string; wires: Record<string, string>; anim: Record<string, Track> };

const CANDY_STOPS = 6;
const W = 1080, H = 1920;

/** The expected node set (excluding MediaOut1 and modifier nodes), with wiring and animation tracks. */
export function expectedManifest(spec: AnimationSpec): { nodes: Map<string, ExpectedNode>; top: string } {
  const nodes = new Map<string, ExpectedNode>();
  const add = (name: string, id: string, wires: Record<string, string> = {}) => { const n = { name, id, wires, anim: {} }; nodes.set(name, n); return n; };
  add("base", "Background");
  let top = "base";
  const layerInfo = new Map<string, { merge: ExpectedNode; xf: ExpectedNode; mask?: ExpectedNode; mergeCenter: [number, number]; maskFull?: number; layer: Layer }>();

  const finish = (l: Layer, img: string, mergeCenter: [number, number]) => {
    if (l.glow && l.glow > 0) {
      add(`${l.id}_glowblur`, "Blur", { Input: img });
      add(`${l.id}_glow`, "Merge", { Background: `${l.id}_glowblur`, Foreground: img });
      img = `${l.id}_glow`;
    }
    const xf = add(`${l.id}_xf`, "Transform", { Input: img });
    const merge = add(`${l.id}_merge`, "Merge", { Background: top, Foreground: xf.name });
    top = merge.name;
    return { merge, xf, mergeCenter, layer: l };
  };

  for (const l of spec.layers) {
    if (l.kind === "background") {
      add(`${l.id}_fill`, "Background");
      layerInfo.set(l.id, finish(l, `${l.id}_fill`, [0.5, 0.5]));
    } else if (l.kind === "text" && l.color !== "candy") {
      add(`${l.id}_text`, "TextPlus");
      layerInfo.set(l.id, finish(l, `${l.id}_text`, [0.5, 0.5]));
    } else if (l.kind === "text") {
      add(`${l.id}_text`, "TextPlus");
      add(`${l.id}_gbase`, "Background");
      let grad = `${l.id}_gbase`;
      for (let k = 1; k < CANDY_STOPS; k++) {
        add(`${l.id}_seg${k}`, "Background");
        add(`${l.id}_segm${k}`, "Merge", { Background: grad, Foreground: `${l.id}_seg${k}` });
        grad = `${l.id}_segm${k}`;
      }
      add(`${l.id}_in`, "Merge", { Background: `${l.id}_text`, Foreground: grad });
      layerInfo.set(l.id, finish(l, `${l.id}_in`, l.center));
    } else if (l.kind === "rect") {
      const mask = add(`${l.id}_mask`, "RectangleMask");
      add(`${l.id}_fill`, "Background", { EffectMask: mask.name });
      let img = `${l.id}_fill`;
      if (l.label) { add(`${l.id}_label`, "TextPlus"); add(`${l.id}_lab`, "Merge", { Background: img, Foreground: `${l.id}_label` }); img = `${l.id}_lab`; }
      layerInfo.set(l.id, { ...finish(l, img, [0.5, 0.5]), mask, maskFull: l.size[0] });
    } else if (l.kind === "circle") {
      const mask = add(`${l.id}_mask`, "EllipseMask");
      add(`${l.id}_fill`, "Background", { EffectMask: mask.name });
      layerInfo.set(l.id, finish(l, `${l.id}_fill`, [0.5, 0.5]));
    } else {
      const mask = add(`${l.id}_mask`, "RectangleMask");
      add(`${l.id}_fill`, "Background", { EffectMask: mask.name });
      const dx = (l.to[0] - l.from[0]) * W, dy = (l.to[1] - l.from[1]) * H;
      layerInfo.set(l.id, { ...finish(l, `${l.id}_fill`, [0.5, 0.5]), mask, maskFull: Math.hypot(dx, dy) / W });
    }
  }

  const last = spec.canvas.frames - 1;
  const apply = (id: string, m: Exclude<Motion, { preset: "stagger" }>, shift: number) => {
    const h = layerInfo.get(id)!;
    const f0 = Math.min(m.from_frame + shift, last), f1 = Math.min(m.to_frame + shift, last);
    if (m.preset === "fade") h.merge.anim.Blend = tween(0, h.layer.opacity ?? 1, f0, f1, "out");
    else if (m.preset === "rise") h.merge.anim.Center = tween([h.mergeCenter[0], h.mergeCenter[1] - m.distance], h.mergeCenter, f0, f1, "out");
    else if (m.preset === "scale_pop") h.xf.anim.Size = tween(m.from, 1, f0, f1, "back");
    else if (m.preset === "draw_on") h.mask!.anim.Width = tween(0, h.maskFull!, f0, f1, "inout");
    else if (m.preset === "pulse") {
      const keys = new Map<number, Value>();
      if (f0 > 0) keys.set(0, 1);
      for (const f of sampleFrames(f0, f1)) { const t = f1 === f0 ? 1 : (f - f0) / (f1 - f0); keys.set(f, 1 + m.amount * Math.sin(2 * Math.PI * m.cycles * t)); }
      h.xf.anim.Size = { keys, from: f0, to: f1 };
    }
  };
  for (const l of spec.layers) for (const m of l.motion ?? []) {
    if (m.preset === "stagger") m.of.forEach((id, k) => apply(id, m.then, k * m.step_frames));
    else apply(l.id, m, 0);
  }
  return { nodes, top };
}

export type ReportedNode = { name: string; id: string; wires: Record<string, string>; static: Record<string, unknown>; anim: Record<string, Value[]> };
export type ReportedManifest = { samples: number[]; nodes: ReportedNode[] };

/** Compare the manifest Resolve reported with the expected one. Returns a list of mismatches (empty = pass).
 *  Animated values must match within `tol` at every sample frame (exact on keyframes, near between). */
export function compareManifest(spec: AnimationSpec, got: ReportedManifest, tol = 0.02): string[] {
  const exp = expectedManifest(spec);
  const errs: string[] = [];
  const byName = new Map(got.nodes.filter((n) => n.name !== "MediaOut1").map((n) => [n.name, n]));
  for (const [name, e] of exp.nodes) {
    const g = byName.get(name);
    if (!g) { errs.push(`missing node ${name}`); continue; }
    if (g.id !== e.id) errs.push(`${name}: type ${g.id} != ${e.id}`);
    for (const [inp, up] of Object.entries(e.wires)) if (g.wires[inp] !== up) errs.push(`${name}.${inp} wired to ${g.wires[inp] ?? "nothing"}, expected ${up}`);
    for (const [inp, tr] of Object.entries(e.anim)) {
      const vals = g.anim?.[inp];
      if (!vals) { errs.push(`${name}.${inp} not animated`); continue; }
      got.samples.forEach((f, i) => {
        const want = trackAt(tr, f), have = vals[i];
        const d = Array.isArray(want) ? Math.max(Math.abs(want[0] - (have as number[])[0]), Math.abs(want[1] - (have as number[])[1])) : Math.abs((want as number) - (have as number));
        if (!(d <= tol)) errs.push(`${name}.${inp}@${f}: ${JSON.stringify(have)} vs ${JSON.stringify(want)}`);
      });
    }
  }
  for (const name of byName.keys()) if (!exp.nodes.has(name)) errs.push(`unexpected node ${name}`);
  const mo = got.nodes.find((n) => n.name === "MediaOut1");
  if (!mo || mo.wires.Input !== exp.top) errs.push(`MediaOut1 wired to ${mo?.wires.Input}, expected ${exp.top}`);
  return errs;
}
