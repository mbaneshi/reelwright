// AnimationSpec v0 (#317, docs/superpowers/specs/2026-10-06-fusion-kit-v0.md §1). The data an agent
// (or a person) supplies; fusion_kit.lua is the reviewed code that executes it. Strict: unknown keys,
// free hex colours and anything code-like are rejected. Geometry is frame-relative (0..1, origin
// bottom-left, as Fusion uses).
import { z } from "zod";

/** Brand tokens (tokens v3). The spec names a token; the hex lives here and in fusion_kit.lua. */
export const TOKENS = {
  ink: "1A1A1A", ink2: "2A2A2A", gold: "E5B53B", paper: "F2F0EA",
  purple: "A48BCE", teal: "6CC5B2", coral: "E47A5B", blue: "6BA2DA",
} as const;
/** The candy gradient stops (site global.css `.text-candy`), left → right. */
export const CANDY = ["F2C95A", "E47A5B", "C97FB6", "A48BCE", "6BA2DA", "6CC5B2"] as const;

const Token = z.enum(Object.keys(TOKENS) as [keyof typeof TOKENS, ...(keyof typeof TOKENS)[]]);
const unit = z.number().min(0).max(1);
const XY = z.tuple([unit, unit]);
const WH = z.tuple([unit, unit]);
const frame = z.number().int().min(0).max(300);
// Plain display text: letters (any script), digits, spaces and common punctuation. No code-ish
// characters ({ } [ ] < > ` $ \ = ;), so nothing in a text field can read as a program.
const DisplayText = z.string().min(1).max(120).regex(/^[^{}\[\]<>`$\\=;]+$/u, "text may not contain code-like characters");
const Id = z.string().regex(/^[a-z][a-z0-9_]{0,23}$/, "ids are lowercase letters, digits, underscore");
const Font = z.object({
  family: z.enum(["Vazirmatn", "Inter", "Fraunces", "JetBrains Mono"]),
  style: z.enum(["Bold", "ExtraBold", "SemiBold", "Regular"]),
}).strict();

const Fade = z.object({ preset: z.literal("fade"), from_frame: frame, to_frame: frame }).strict();
const Rise = z.object({ preset: z.literal("rise"), from_frame: frame, to_frame: frame, distance: z.number().min(0).max(0.2) }).strict();
const ScalePop = z.object({ preset: z.literal("scale_pop"), from_frame: frame, to_frame: frame, from: z.number().min(0.3).max(1) }).strict();
const DrawOn = z.object({ preset: z.literal("draw_on"), from_frame: frame, to_frame: frame }).strict();
const Pulse = z.object({ preset: z.literal("pulse"), from_frame: frame, to_frame: frame, amount: z.number().min(0).max(0.3), cycles: z.number().int().min(1).max(4) }).strict();
const Simple = z.discriminatedUnion("preset", [Fade, Rise, ScalePop, DrawOn, Pulse]);
const Stagger = z.object({ preset: z.literal("stagger"), of: z.array(Id).min(1).max(12), step_frames: z.number().int().min(0).max(30), then: Simple }).strict();
export const Motion = z.discriminatedUnion("preset", [Fade, Rise, ScalePop, DrawOn, Pulse, Stagger]);

const common = {
  id: Id,
  glow: z.number().min(0).max(2).optional(),
  opacity: unit.optional(),
  motion: z.array(Motion).max(4).optional(),
};
const Label = z.object({ text: DisplayText, font: Font, size: z.number().min(0.01).max(0.3), color: Token }).strict();

const Background = z.object({ ...common, kind: z.literal("background"), color: Token }).strict();
const Text = z.object({
  ...common, kind: z.literal("text"), text: DisplayText, font: Font, size: z.number().min(0.01).max(0.3),
  center: XY, color: z.union([Token, z.literal("candy")]), box: WH.optional(), align: z.literal("center").optional(),
}).strict();
const Rect = z.object({ ...common, kind: z.literal("rect"), center: XY, size: WH, radius: unit, color: Token, label: Label.optional() }).strict();
const Circle = z.object({ ...common, kind: z.literal("circle"), center: XY, diameter: z.number().min(0.005).max(1), color: Token }).strict();
const Line = z.object({ ...common, kind: z.literal("line"), from: XY, to: XY, width: z.number().min(0.001).max(0.05), color: Token }).strict();
export const Layer = z.discriminatedUnion("kind", [Background, Text, Rect, Circle, Line]);

export const AnimationSpec = z.object({
  version: z.literal(0),
  canvas: z.object({ width: z.literal(1080), height: z.literal(1920), fps: z.literal(30), frames: z.number().int().min(1).max(300) }).strict(),
  layers: z.array(Layer).min(1).max(24),
}).strict().superRefine((spec, ctx) => {
  const ids = new Set<string>();
  spec.layers.forEach((l, i) => {
    if (ids.has(l.id)) ctx.addIssue({ code: "custom", path: ["layers", i, "id"], message: `duplicate id ${l.id}` });
    ids.add(l.id);
  });
  spec.layers.forEach((l, i) => (l.motion ?? []).forEach((m, j) => {
    const at = ["layers", i, "motion", j];
    const check = (mm: z.infer<typeof Simple>, path: (string | number)[]) => {
      if (mm.to_frame < mm.from_frame) ctx.addIssue({ code: "custom", path, message: "to_frame < from_frame" });
      if (mm.to_frame >= spec.canvas.frames) ctx.addIssue({ code: "custom", path, message: "to_frame beyond the last frame" });
      if (mm.preset === "draw_on" && !(l.kind === "rect" || l.kind === "line")) ctx.addIssue({ code: "custom", path, message: "draw_on applies to rect and line only" });
    };
    if (m.preset === "stagger") {
      for (const id of m.of) if (!ids.has(id)) ctx.addIssue({ code: "custom", path: at, message: `stagger names unknown layer ${id}` });
      check(m.then, [...at, "then"]);
    } else check(m, at);
  }));
});
export type AnimationSpec = z.infer<typeof AnimationSpec>;
export type Layer = z.infer<typeof Layer>;
export type Motion = z.infer<typeof Motion>;
