import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { brandDir } from "@reelwright/media";
import { SKILLS_DIR } from "./skills";

// d-013 / d-014: mbaneshi.ir is the single brand source; these lists are what the kinds validate against.
export const CHIP_NAMES = ["intro", "media", "cut", "edit", "fusion", "color", "fairlight", "deliver", "menu"] as const;
export const DEVICES = [
  "title-hook", "big-stat", "stat-vs-stat", "comparison-grid", "checklist",
  "flow", "ai-answer-card", "myth-vs-fact", "quote", "cta-card",
] as const;
export const JOBS = ["hook", "tension", "proof", "reframe", "how", "recap", "cta"] as const;
export const HASHTAG_POLICY = {
  instagram: [3, 5], linkedin: [0, 3], x: [0, 1], shorts: [2, 3], telegram: [0, 0],
} as const satisfies Record<string, readonly [number, number]>;

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
export const SCALE_STEPS = ["100", "200", "300", "400", "500", "600", "700", "800", "900", "1000"] as const;
const scale = z.object(Object.fromEntries(SCALE_STEPS.map((s) => [s, hex])) as Record<(typeof SCALE_STEPS)[number], typeof hex>).strict();
// Geist step roles: 100-300 component bg · 400-600 border · 700/800 solid · 900 secondary text · 1000 primary text.
export const scalesSchema = z.object({
  dark: z.object({
    background: z.object({ "100": hex, "200": hex }).strict(),
    gray: scale, gold: scale, red: scale, green: scale, amber: scale, blue: scale,
  }).strict(),
}).strict();
// v1: neutrals/accent/chips/type/rules. v2 (site): + display, candy, wash, chip3d, ring (the site's CSS look,
// validated by the site's own check-tokens; carried here as-is). v3 (mbaneshi-ir-site#38): + scales.
// `scales` stays optional at the schema level: a superRefine would make this an effect type and break
// sync.ts's .strict(). renderTokensCss enforces presence instead.
export const tokensSchema = z.object({
  version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  source: z.string().optional(),
  neutrals: z.object({ ink: hex, ink2: hex, divider: hex, text: hex, textMute: hex }),
  accent: z.object({ gold: hex }),
  chips: z.record(z.enum(CHIP_NAMES), z.tuple([hex, hex, hex])),
  type: z.object({ display: z.string(), sans: z.string(), mono: z.string(), rtl: z.string() }),
  display: z.unknown().optional(),
  candy: z.unknown().optional(),
  wash: z.unknown().optional(),
  chip3d: z.unknown().optional(),
  ring: z.unknown().optional(),
  rules: z.array(z.string()).min(1),
  scales: scalesSchema.optional(),
});
export type BrandTokens = z.infer<typeof tokensSchema>;

export const tokensPath = () => join(brandDir(), "tokens.json");
export const TOKENS_PATH = tokensPath();
export const TOKENS_CSS_PATH = join(SKILLS_DIR, "..", "apps", "web", "src", "app", "tokens.css");

// The site's real look (mbaneshi-ir-site global.css, tokens v2+). Validated only where the web app reads
// it: a missing or reshaped recipe fails generation loudly instead of emitting a page that looks flat.
const glow = z.object({ rgb: z.tuple([z.number(), z.number(), z.number()]), alpha: z.number(), size: z.string(), at: z.string() });
export const lookSchema = z.object({
  candy: z.object({ angle: z.string(), stops: z.array(z.object({ color: hex, at: z.string() })).min(2), drift: z.object({ duration: z.string(), backgroundSize: z.string() }) }),
  wash: z.object({ page: z.object({ fadeAt: z.string(), glows: z.array(glow).min(1) }) }),
  chip3d: z.object({ radius: z.string(), color: hex.or(z.literal("#fff")), weight: z.number(), letterSpacing: z.string(), textShadow: z.string(), shadows: z.array(z.string()).min(1) }),
  ring: z.object({
    radius: z.string(),
    edge: z.object({ opacity: z.number(), top: z.object({ angle: z.string(), stops: z.array(z.string()).min(2) }), bottom: z.object({ angle: z.string(), stops: z.array(z.string()).min(2) }) }),
    conic: z.object({ stops: z.array(hex).min(2), spin: z.string() }),
  }),
});

// WCAG relative luminance and contrast ratio, for picking chip label colours.
const luminance = (hexColor: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hexColor.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const rgba = (hexColor: string, a: number) =>
  `rgba(${[1, 3, 5].map((i) => parseInt(hexColor.slice(i, i + 2), 16)).join(",")},${a})`;

/** apps/web's colour variables — the only place a hex may appear in the web app (d-013). */
export function renderTokensCss(t: BrandTokens): string {
  if (!t.scales) throw new Error("tokens.json has no scales — use tokens v3 (see brand/default/tokens.json)");
  const look = lookSchema.safeParse(t);
  if (!look.success) throw new Error(`tokens.json is missing the site look (candy/wash/chip3d/ring): ${look.error.issues[0]?.path.join(".")}`);
  const { candy, wash, chip3d, ring } = look.data;
  const lines: string[] = [];
  for (const [name, steps] of Object.entries(t.scales.dark)) {
    for (const [step, value] of Object.entries(steps)) lines.push(`  --ds-${name}-${step}: ${value};`);
  }
  // Brand recipes (gradients are allowed only as chips, candy titles, the wash and ring edges — rules in tokens.json).
  const n = t.neutrals;
  lines.push(
    `  --brand-ink: ${n.ink};`, `  --brand-ink2: ${n.ink2};`, `  --brand-divider: ${n.divider};`,
    `  --brand-text: ${n.text};`, `  --brand-text-mute: ${n.textMute};`, `  --brand-gold: ${t.accent.gold};`,
  );
  for (const [name, [light, base, shadow]] of Object.entries(t.chips)) {
    lines.push(`  --brand-chip-${name}: linear-gradient(var(--g-dir, 90deg), ${light} 0%, ${base} 35%, ${shadow} 100%);`);
    // The site labels every chip in white; where white drops under 3:1 on the base hue (intro gold,
    // fairlight, menu) the label switches to ink and loses the dark text shadow.
    const white = contrast(chip3d.color === "#fff" ? "#FFFFFF" : chip3d.color, base) >= 3;
    lines.push(`  --brand-chip-${name}-text: ${white ? chip3d.color : n.ink};`);
    lines.push(`  --brand-chip-${name}-text-shadow: ${white ? chip3d.textShadow : "none"};`);
  }
  lines.push(
    `  --brand-candy: linear-gradient(${candy.angle}, ${candy.stops.map((s) => `${s.color} ${s.at}`).join(", ")});`,
    `  --brand-candy-size: ${candy.drift.backgroundSize};`,
    `  --brand-candy-drift: ${candy.drift.duration};`,
    `  --brand-wash: ${wash.page.glows.map((g) => `radial-gradient(${g.size} at ${g.at}, rgba(${g.rgb.join(",")},${g.alpha}), transparent ${wash.page.fadeAt})`).join(", ")};`,
    `  --brand-chip3d-radius: ${chip3d.radius};`,
    `  --brand-chip3d-color: ${chip3d.color};`,
    `  --brand-chip3d-weight: ${chip3d.weight};`,
    `  --brand-chip3d-tracking: ${chip3d.letterSpacing};`,
    `  --brand-chip3d-text-shadow: ${chip3d.textShadow};`,
    `  --brand-chip3d-shadow: ${chip3d.shadows.join(", ")};`,
    `  --brand-ring-radius: ${ring.radius};`,
    `  --brand-ring-opacity: ${ring.edge.opacity};`,
    `  --brand-ring-top: linear-gradient(${ring.edge.top.angle}, ${ring.edge.top.stops.join(", ")});`,
    `  --brand-ring-bottom: linear-gradient(${ring.edge.bottom.angle}, ${ring.edge.bottom.stops.join(", ")});`,
    `  --brand-ring-conic: ${ring.conic.stops.join(", ")};`,
    `  --brand-ring-spin: ${ring.conic.spin};`,
    // "the glow on gold pills" (rules): the accent at low alpha plus the chip drop, derived — not a new colour.
    `  --brand-pill-glow: 0 0 18px ${rgba(t.accent.gold, 0.35)}, 0 2px 6px ${rgba(n.ink, 0.6)};`,
  );
  return `/* generated from the brand tokens.json (bun brand/default/gen.ts) — do not edit */\n:root {\n${lines.join("\n")}\n}\n`;
}

export const TOKEN_BEGIN = "<!-- tokens:begin -->";
export const TOKEN_END = "<!-- tokens:end -->";

export function loadBrandTokens(path: string = TOKENS_PATH): BrandTokens {
  return tokensSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

/** The generated part of SKILL.md: tables an LLM can read, derived only from the tokens. */
export function renderTokenBlock(t: BrandTokens): string {
  const rows = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `| ${k} | \`${v}\` |`).join("\n");
  const chips = Object.entries(t.chips).map(([k, [l, b, s]]) => `| ${k} | \`${l}\` → \`${b}\` → \`${s}\` |`).join("\n");
  return [
    "### Neutrals (surfaces and text)", "| token | hex |", "|---|---|", rows(t.neutrals), "",
    "### Accent", "| token | hex |", "|---|---|", rows(t.accent), "",
    "### Chips (gradient light → base → shadow; chips only)", "| chip | stops |", "|---|---|", chips, "",
    "### Type", "| role | face |", "|---|---|", rows(t.type), "",
    "### Rules", ...t.rules.map((r) => `- ${r}`),
  ].join("\n");
}
