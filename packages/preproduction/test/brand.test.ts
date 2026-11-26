import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CHIP_NAMES, DEVICES, HASHTAG_POLICY, JOBS, SCALE_STEPS, TOKEN_BEGIN, TOKEN_END, TOKENS_CSS_PATH,
  contrast, loadBrandTokens, renderTokenBlock, renderTokensCss, scalesSchema, tokensSchema,
} from "../brand";
import { brandDir } from "@reelwright/media";
import { loadSkill } from "../skills";
import { buildPrompt } from "../runners";
import type { Stage } from "../types";

test("the vendored token snapshot parses and has every chip the kinds allow", () => {
  const t = loadBrandTokens();
  expect(t.accent.gold).toMatch(/^#[0-9A-F]{6}$/i);
  expect(Object.keys(t.chips).sort()).toEqual([...CHIP_NAMES].sort());
});

test("closed lists match the spec", () => {
  expect(DEVICES).toHaveLength(10);
  expect(JOBS).toEqual(["hook", "tension", "proof", "reframe", "how", "recap", "cta"]);
  expect(HASHTAG_POLICY.instagram).toEqual([3, 5]);
  expect(HASHTAG_POLICY.telegram).toEqual([0, 0]);
});

test("SKILL.md's generated token block is current (run the brand dir's gen script if this fails)", () => {
  const md = readFileSync(join(brandDir(), "SKILL.md"), "utf8");
  const block = md.slice(md.indexOf(TOKEN_BEGIN) + TOKEN_BEGIN.length, md.indexOf(TOKEN_END)).trim();
  expect(block).toBe(renderTokenBlock(loadBrandTokens()).trim());
});

test("the brand skill loads and buildPrompt inlines it", () => {
  const body = loadSkill("brand");
  expect(body).toContain(loadBrandTokens().accent.gold);
  expect(body).not.toMatch(/^---/);
  const stage: Stage = { key: "angles", docKind: "angles", inputs: ["idea"], gate: "auto",
    runner: { type: "llm", prompt: "angles", backend: "fake", skills: ["brand"] } };
  const p = buildPrompt(stage, { byStage: { idea: { text: "x" } }, byKind: {}, parentIds: [] }, {});
  expect(p).toContain("## Skill: brand");
  expect(p.indexOf("## Skill: brand")).toBeLessThan(p.indexOf("## Inputs"));
});

// tokens.json v3 (mbaneshi-ir-site#38): v2 (display/candy/wash/chip3d/ring) + Geist-style scales.
const v3Fixture = () => {
  const scale = (base: string) => Object.fromEntries(SCALE_STEPS.map((s) => [s, base]));
  return {
    ...loadBrandTokens(join(import.meta.dir, "../../../brand/default/tokens.json")),
    version: 3 as const,
    scales: { dark: {
      background: { "100": "#1A1A1A", "200": "#2A2A2A" },
      gray: scale("#3A3A3A"), gold: scale("#E5B53B"), red: scale("#B84545"),
      green: scale("#4FAE9A"), amber: scale("#D45B3F"), blue: scale("#4A86C5"),
    } },
  };
};

test("tokensSchema accepts v3 with scales and still rejects unknown keys", () => {
  expect(tokensSchema.strict().safeParse(v3Fixture()).success).toBe(true);
  expect(tokensSchema.strict().safeParse({ ...v3Fixture(), extra: 1 }).success).toBe(false);
});

test("a scale missing a step is rejected", () => {
  const t = v3Fixture();
  delete (t.scales.dark.gold as Record<string, string>)["800"];
  expect(scalesSchema.safeParse(t.scales).success).toBe(false);
});

test("renderTokensCss emits every step as a --ds-* variable", () => {
  const css = renderTokensCss(v3Fixture());
  expect(css).toContain("--ds-background-100: #1A1A1A;");
  expect(css).toContain("--ds-background-200: #2A2A2A;");
  expect(css).toContain("--ds-gold-700: #E5B53B;");
  for (const s of SCALE_STEPS) expect(css).toContain(`--ds-blue-${s}: #4A86C5;`);
  expect(css.startsWith("/* generated")).toBe(true);
});

test("renderTokensCss emits the site look as --brand-* recipes (candy, wash, chips, 3D chip, ring, pill glow)", () => {
  const t: any = v3Fixture();
  const css = renderTokensCss(t);
  const c0 = t.candy.stops[0];
  expect(css).toContain(`--brand-candy: linear-gradient(${t.candy.angle}, ${c0.color} ${c0.at},`);
  const g = t.wash.page.glows[0];
  expect(css).toContain(`--brand-wash: radial-gradient(${g.size} at ${g.at}, rgba(${g.rgb.join(",")},${g.alpha}), transparent ${t.wash.page.fadeAt})`);
  const [l, base, sh] = t.chips.edit;
  expect(css).toContain(`--brand-chip-edit: linear-gradient(var(--g-dir, 90deg), ${l} 0%, ${base} 35%, ${sh} 100%);`);
  expect(css).toContain(`--brand-chip3d-shadow: ${t.chip3d.shadows[0]}`);
  expect(css).toContain(`--brand-ring-top: linear-gradient(${t.ring.edge.top.angle}, ${t.ring.edge.top.stops.join(", ")});`);
  const [r, gr, bl] = [1, 3, 5].map((i) => parseInt(t.accent.gold.slice(i, i + 2), 16));
  expect(css).toContain(`--brand-pill-glow: 0 0 18px rgba(${r},${gr},${bl},0.35)`);
});
test("chip labels switch to ink where white falls under 3:1 on the chip's base hue", () => {
  const t: any = v3Fixture();
  const css = renderTokensCss(t);
  const white = t.chip3d.color === "#fff" ? "#FFFFFF" : t.chip3d.color;
  let ink = 0, light = 0;
  for (const [name, [, base]] of Object.entries(t.chips) as [string, string[]][]) {
    if (contrast(white, base) >= 3) {
      light++;
      expect(css).toContain(`--brand-chip-${name}-text: ${t.chip3d.color};`);
    } else {
      ink++;
      expect(css).toContain(`--brand-chip-${name}-text: ${t.neutrals.ink};`);
      expect(css).toContain(`--brand-chip-${name}-text-shadow: none;`);
    }
  }
  expect(ink).toBeGreaterThan(0);   // the rule is exercised both ways, whatever the theme
  expect(light).toBeGreaterThan(0);
  expect(contrast("#FFFFFF", "#1A1A1A")).toBeGreaterThan(17);
});
test("renderTokensCss refuses tokens without the site look instead of rendering a flat page", () => {
  const { candy: _c, ...flat } = v3Fixture();
  expect(() => renderTokensCss(flat)).toThrow(/candy/);
});
test("renderTokensCss refuses tokens without scales instead of emitting a partial file", () => {
  const { scales: _s, ...v1 } = v3Fixture();
  expect(() => renderTokensCss({ ...v1, version: 1 })).toThrow(/scales/);
});

test("the committed tokens.css is current (run the brand dir's gen script if this fails)", () => {
  expect(readFileSync(TOKENS_CSS_PATH, "utf8")).toBe(renderTokensCss(loadBrandTokens()));
});

// The bundled default theme must stay valid and its derived files current, or a clean clone breaks.
const DEFAULT_DIR = join(import.meta.dir, "../../../brand/default");
test("the default theme parses, covers every chip, and renders the web CSS", () => {
  const t = loadBrandTokens(join(DEFAULT_DIR, "tokens.json"));
  expect(Object.keys(t.chips).sort()).toEqual([...CHIP_NAMES].sort());
  expect(() => renderTokensCss(t)).not.toThrow();
  expect(JSON.stringify(t)).not.toMatch(/mbaneshi|Mehdi/i);
});
test("the default theme's SKILL.md token block is current (run bun brand/default/gen.ts)", () => {
  const md = readFileSync(join(DEFAULT_DIR, "SKILL.md"), "utf8");
  const block = md.slice(md.indexOf(TOKEN_BEGIN) + TOKEN_BEGIN.length, md.indexOf(TOKEN_END)).trim();
  expect(block).toBe(renderTokenBlock(loadBrandTokens(join(DEFAULT_DIR, "tokens.json"))).trim());
});
const OVERLAY = join(import.meta.dir, "../../../public/tree/apps/web/src/app/tokens.css");
// public/ is not exported, so this drift guard runs in the source repo only.
test.skipIf(!existsSync(OVERLAY))("the public tokens.css overlay is the default theme's (run bun brand/default/gen.ts)", () => {
  const css = readFileSync(OVERLAY, "utf8");
  expect(css).toBe(renderTokensCss(loadBrandTokens(join(DEFAULT_DIR, "tokens.json"))));
});
