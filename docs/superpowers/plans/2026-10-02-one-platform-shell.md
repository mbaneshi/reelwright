# One Platform Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `apps/web` into the one platform (Vercel-dashboard shape): registry-driven sidebar with Workspace + Platform groups, a native read-only data browser, Studio / eve / Traefik embedded, all styled from Geist-style 100–1000 brand scales generated from the brand repo.

**Architecture:** The brand repo (mbaneshi-ir-site) gains `scales.dark` in `tokens.json` v2, interpolated in OKLab around pinned v1 anchors. mytodo vendors it, generates `apps/web/src/app/tokens.css` (`--ds-*`), and maps shadcn variables onto those. `domain_registry` gains `kind` + `embed_url`; the sidebar groups by kind; the `[domain]` catch-all renders embeds and the `database` page. The data browser is a pure query builder (unit-tested) plus a thin read-only DB layer.

**Tech Stack:** Next.js 16 (App Router, RSC), Tailwind v4, shadcn, Drizzle + postgres-js, self-hosted Supabase Postgres, Traefik v3, Bun (`bun test` is the gate — never `tsc`), Node for the Astro brand repo.

**Spec:** `docs/superpowers/specs/2026-10-02-one-platform-shell-design.md` (issue #185)

## Global Constraints

- d-013: the mbaneshi palette is the only brand. **No literal hex in `apps/web/src`** except the generated `tokens.css`.
- d-014 §1: colours are owned by mbaneshi-ir-site; mytodo only vendors and generates.
- v1 anchors are pinned exactly: `background-100 = #1A1A1A`, `background-200 = #2A2A2A`, `gray-100 = #2A2A2A`, `gray-400 = #3A3A3A`, `gray-900 = #B8B8B8`, `gray-1000 = #FFFFFF`, `gold-700 = #E5B53B`, `red-700 = #B84545`, `green-700 = #4FAE9A`, `amber-700 = #D45B3F`, `blue-700 = #4A86C5`.
- Step roles (Geist): 100/200/300 component bg default/hover/active · 400/500/600 border default/hover/active · 700/800 solid bg/hover · 900 secondary text · 1000 primary text.
- Gold is the only text accent. Status hues (red/green/amber/blue) only in badges, borders and icons — never text colour. No shadows. Gradients only as chips. Mono only for metadata.
- Dark only for now; `.dark` class on `<html>`. Token names stay theme-neutral.
- Fonts: Fraunces (headings), Inter (UI), JetBrains Mono (metadata), Vazirmatn (FA). Work Sans + Space Grotesk removed.
- Architecture-principles: no page-per-table, no folder-per-domain; new sections are `domain_registry` rows.
- Migrations: `drizzle-kit generate` (+ `--custom` for hand SQL), applied by hand with `docker exec -i supabase-db psql -U postgres -d postgres < file.sql` — there is no `__drizzle_migrations` table.
- **Never run `docker compose` from a worktree** (bind-mount near-data-loss, 2026-09-17). Compose/Traefik changes are applied from the main checkout `~/mytodo` after merge.
- Data browser is read-only: every query in `BEGIN READ ONLY` with `SET LOCAL statement_timeout = '5s'`; identifiers only from the catalogue.
- One issue → one worktree → one PR into `dev`. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- mytodo main checkout needs `pnpm install --store-dir <pnpm store>` (plain install silently no-ops).

## Review Focus

1. **Hostile table/schema names in the URL** (`__proto__`, `constructor`, `users;drop table x`, quoted names) — expect 404, no SQL built. Catalogue uses `Map`, never plain-object lookup. Pinned in Task 6.
2. **Search text with LIKE metacharacters** (`100%`, `a_b`, a lone `\`) — expect a literal match, not a wildcard. Pinned in Task 6.
3. **Garbage paging params** (`page=0`, `page=-3`, `page=abc`, `page=1e9`, repeated `?page=2&page=5`) — expect page 1 / first value, never NaN or negative OFFSET. Pinned in Task 6.
4. **A table with no text columns, or a sort column that was dropped since the link was made** — search is ignored; unknown sort → 404 rather than a 500. Pinned in Task 6.
5. **`tokens.json` that is v1 (no scales) or has a missing step** — CSS generation must fail loudly, never emit a partial `tokens.css`. Pinned in Task 2.

---

## File Map

| File | Status | Responsibility |
|---|---|---|
| `~/dc/mbaneshi-ir-site/scripts/scales.mjs` | create | OKLab maths + `buildScales(tokens)` (pure) |
| `~/dc/mbaneshi-ir-site/scripts/scales.test.mjs` | create | `node --test` for anchors, monotonic lightness, completeness |
| `~/dc/mbaneshi-ir-site/scripts/gen-scales.mjs` | create | Writes `scales` + `version: 2` into `public/brand/tokens.json` |
| `~/dc/mbaneshi-ir-site/scripts/check-tokens.mjs` | modify | Also asserts scale anchors equal v1 values |
| `packages/preproduction/brand.ts` | modify | `tokensSchema` v1\|v2, `scalesSchema`, `renderTokensCss()` |
| `packages/preproduction/test/brand.test.ts` | modify | v2 schema + CSS generation tests |
| `skills/brand-mbaneshi/scripts/sync.ts` | modify | Optional local path argument |
| `skills/brand-mbaneshi/scripts/gen.ts` | modify | Also writes `apps/web/src/app/tokens.css` |
| `skills/brand-mbaneshi/tokens.json` | regenerated | Vendored v2 |
| `apps/web/src/app/tokens.css` | generated | `--ds-*` variables |
| `apps/web/src/app/type.css` | create | Geist-named type utilities |
| `apps/web/src/app/globals.css` | modify | shadcn → `--ds-*` mapping, brand fonts |
| `apps/web/src/app/layout.tsx` | modify | Brand fonts, `dark` class |
| `apps/web/src/no-hex.test.ts` | create | Guard: no literal hex outside `tokens.css` |
| `packages/db/domains/core/schema.ts` | modify | `kind`, `embed_url`, nullable `schema_name` |
| `packages/db/migrations/0011_*.sql`, `0012_registry-kinds.sql` | create | Columns, checks, seed rows |
| `packages/db/test/registry.test.ts` | create | Check constraints reject bad rows |
| `apps/web/src/lib/registry.ts` | create | `splitRegistry()` (pure) |
| `apps/web/src/lib/registry.test.ts` | create | Grouping tests |
| `apps/web/src/components/app-sidebar.tsx` | modify | Workspace / Platform groups |
| `apps/web/src/app/page.tsx` | modify | Home lists only `kind = domain` |
| `apps/web/src/app/[domain]/[[...rest]]/embed-view.tsx` | create | Framed tool + "open in new tab" |
| `apps/web/src/app/[domain]/[[...rest]]/page.tsx` | modify | Route `embed` rows and `database` |
| `infra/docker-compose.yml` | modify | Studio frame middleware, file-provider watch |
| `infra/traefik/dynamic.yml` | modify | `mytodo.localhost` → web |
| `apps/web/src/lib/data-browser.ts` | create | Pure: params, catalogue lookup, query building, cell formatting |
| `apps/web/src/lib/data-browser.test.ts` | create | Unit tests incl. Review Focus 1–4 |
| `apps/web/src/lib/data-browser-db.ts` | create | Catalogue load + read-only fetch |
| `apps/web/src/app/[domain]/[[...rest]]/database-view.tsx` | create | Catalogue list + table page (server) |
| `apps/web/src/app/[domain]/[[...rest]]/data-table.tsx` | create | Table + row drawer (client) |

Delivery: **Task 1** is its own issue + PR in mbaneshi-ir-site. **Tasks 2–3** = PR A, **Tasks 4–5** = PR B, **Tasks 6–7** = PR C, each its own issue/worktree in mytodo off `dev`. PR B and PR C don't depend on PR A to work; Task 2 depends on Task 1.

---

### Task 1: Brand scales in mbaneshi-ir-site (`tokens.json` v2)

**Repo:** `~/dc/mbaneshi-ir-site` (home `distributed-computation/mbaneshi-ir-site`, branch model on, Node/npm). File the issue there and use its `scripts/new-issue <N> brand-scales` to get a worktree. Copy `.sid-identity`/`.envrc` if the script doesn't.

**Files:**
- Create: `scripts/scales.mjs`, `scripts/scales.test.mjs`, `scripts/gen-scales.mjs`
- Modify: `scripts/check-tokens.mjs`, `public/brand/tokens.json`

**Interfaces:**
- Produces: `public/brand/tokens.json` with `"version": 2` and
  `scales.dark.{background{100,200}, gray|gold|red|green|amber|blue{100..1000}}`, every value `#RRGGBB` uppercase. All v1 keys unchanged.
- Produces: `buildScales(tokens) → { dark: {...} }` and `STEPS = ["100","200",…,"1000"]`.

- [ ] **Step 1: Write the failing test** — `scripts/scales.test.mjs`

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STEPS, buildScales, hexToOklab } from "./scales.mjs";

const v1 = JSON.parse(readFileSync(new URL("../public/brand/tokens.json", import.meta.url), "utf8"));
const { dark } = buildScales(v1);

test("v1 values land exactly on their pinned steps", () => {
  assert.equal(dark.background["100"], v1.neutrals.ink.toUpperCase());
  assert.equal(dark.background["200"], v1.neutrals.ink2.toUpperCase());
  assert.equal(dark.gray["100"], v1.neutrals.ink2.toUpperCase());
  assert.equal(dark.gray["400"], v1.neutrals.divider.toUpperCase());
  assert.equal(dark.gray["900"], v1.neutrals.textMute.toUpperCase());
  assert.equal(dark.gray["1000"], v1.neutrals.text.toUpperCase());
  assert.equal(dark.gold["700"], v1.accent.gold.toUpperCase());
  assert.equal(dark.red["700"], v1.chips.media[1].toUpperCase());
  assert.equal(dark.green["700"], v1.chips.fairlight[1].toUpperCase());
  assert.equal(dark.amber["700"], v1.chips.color[1].toUpperCase());
  assert.equal(dark.blue["700"], v1.chips.edit[1].toUpperCase());
});

test("every scale has all ten steps as #RRGGBB", () => {
  for (const name of ["gray", "gold", "red", "green", "amber", "blue"]) {
    assert.deepEqual(Object.keys(dark[name]), STEPS, name);
    for (const v of Object.values(dark[name])) assert.match(v, /^#[0-9A-F]{6}$/);
  }
});

test("lightness never decreases from 100 to 1000 (dark theme reads low → high)", () => {
  for (const name of ["gray", "gold", "red", "green", "amber", "blue"]) {
    const L = STEPS.map((s) => hexToOklab(dark[name][s])[0]);
    for (let i = 1; i < L.length; i++) assert.ok(L[i] >= L[i - 1] - 1e-6, `${name}-${STEPS[i]}`);
  }
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test scripts/scales.test.mjs`
Expected: FAIL — `Cannot find module './scales.mjs'`.

- [ ] **Step 3: Implement** — `scripts/scales.mjs`

```js
// Geist-style 100–1000 scales derived from the v1 brand tokens (d-014: this repo owns colour).
// Anchors are copied verbatim; every other step is interpolated in OKLab (perceptually even).
export const STEPS = ["100", "200", "300", "400", "500", "600", "700", "800", "900", "1000"];

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToHex([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return "#" + rgb.map((c) => Math.round(Math.min(1, Math.max(0, toSrgb(c))) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

// anchors: { "<step>": "#hex" } for step 100 and 1000 at least (as Lab or hex). Steps between two
// anchors are interpolated linearly by step index; anchor steps keep their exact hex.
function fill(anchors) {
  const idx = Object.keys(anchors).map((s) => STEPS.indexOf(s)).sort((a, b) => a - b);
  const lab = (s) => (typeof anchors[s] === "string" ? hexToOklab(anchors[s]) : anchors[s]);
  const out = {};
  for (let i = 0; i < STEPS.length; i++) {
    const s = STEPS[i];
    if (typeof anchors[s] === "string") { out[s] = anchors[s].toUpperCase(); continue; }
    const lo = Math.max(...idx.filter((j) => j <= i));
    const hi = Math.min(...idx.filter((j) => j >= i));
    const t = hi === lo ? 0 : (i - lo) / (hi - lo);
    const [A, B] = [lab(STEPS[lo]), lab(STEPS[hi])];
    out[s] = oklabToHex(A.map((v, k) => v + (B[k] - v) * t));
  }
  return out;
}

// A hue scale around one solid (step 700): a dim, low-chroma tint at 100, a light tint at 1000.
function hue(base) {
  const [L, a, b] = hexToOklab(base);
  return fill({ "100": [0.26, a * 0.25, b * 0.25], "700": base, "1000": [Math.max(L, 0.93), a * 0.35, b * 0.35] });
}

export function buildScales(t) {
  const n = t.neutrals;
  return {
    dark: {
      background: { "100": n.ink.toUpperCase(), "200": n.ink2.toUpperCase() },
      gray: fill({ "100": n.ink2, "400": n.divider, "900": n.textMute, "1000": n.text }),
      gold: hue(t.accent.gold),
      red: hue(t.chips.media[1]),
      green: hue(t.chips.fairlight[1]),
      amber: hue(t.chips.color[1]),
      blue: hue(t.chips.edit[1]),
    },
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test scripts/scales.test.mjs`
Expected: 3 tests pass. If the lightness test fails for one hue, its 700 solid is lighter than 0.93 L — the `Math.max(L, 0.93)` already guards that; inspect the failing hue rather than loosening the test.

- [ ] **Step 5: Write the generator** — `scripts/gen-scales.mjs`

```js
#!/usr/bin/env node
// Writes scales + version 2 into public/brand/tokens.json. v1 keys are kept byte-identical in value.
import { readFileSync, writeFileSync } from "node:fs";
import { buildScales } from "./scales.mjs";

const path = new URL("../public/brand/tokens.json", import.meta.url);
const t = JSON.parse(readFileSync(path, "utf8"));
const { scales: _old, version: _v, ...v1 } = t;
const out = { version: 2, ...v1, scales: buildScales(t) };
writeFileSync(path, JSON.stringify(out, null, 2) + "\n");
console.log("✓ tokens.json v2 written (scales.dark)");
```

Run: `node scripts/gen-scales.mjs && git diff --stat public/brand/tokens.json`
Expected: `✓ tokens.json v2 written`, one file changed. The v1 file used a compact one-line-per-group layout; the rewrite is standard 2-space JSON — that's fine, consumers parse it.

- [ ] **Step 6: Extend `check-tokens.mjs`** — append before the final `if (errors.length)`:

```js
if (tokens.version === 2) {
  const { buildScales } = await import("./scales.mjs");
  const want = JSON.stringify(buildScales(tokens));
  if (JSON.stringify(tokens.scales) !== want) errors.push("scales are stale — run node scripts/gen-scales.mjs");
}
```

Run: `node scripts/check-tokens.mjs`
Expected: `✓ tokens.json matches palette.css …`. Then flip one scale value by hand, rerun, expect `scales are stale`, and revert.

- [ ] **Step 7: Build check + commit + PR**

Run: `npm run build` (the site serves `public/brand/tokens.json` as-is; confirm the build still succeeds).

```bash
git add scripts/scales.mjs scripts/scales.test.mjs scripts/gen-scales.mjs scripts/check-tokens.mjs public/brand/tokens.json
git commit -m "brand: tokens.json v2 — Geist-style 100–1000 scales around pinned v1 anchors

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Open the PR into that repo's `dev`. **Deploying mbaneshi.ir is outward-facing — ask the user before promoting/deploying.** Task 2 does not need the deploy (it can vendor from the local file).

---

### Task 2: Vendor v2 and generate `tokens.css` in mytodo

**Files:**
- Modify: `packages/preproduction/brand.ts`, `packages/preproduction/test/brand.test.ts`, `skills/brand-mbaneshi/scripts/sync.ts`, `skills/brand-mbaneshi/scripts/gen.ts`
- Regenerate: `skills/brand-mbaneshi/tokens.json`, `skills/brand-mbaneshi/SKILL.md` (token block), `apps/web/src/app/tokens.css`

**Interfaces:**
- Consumes: Task 1's `tokens.json` v2 shape.
- Produces: `export const SCALE_STEPS`, `export const scalesSchema`, `export function renderTokensCss(t: BrandTokens): string`, `export const TOKENS_CSS_PATH: string` from `packages/preproduction/brand.ts`; file `apps/web/src/app/tokens.css` defining `--ds-background-100`, `--ds-background-200`, `--ds-<gray|gold|red|green|amber|blue>-<100..1000>`.

- [ ] **Step 1: Write the failing tests** — append to `packages/preproduction/test/brand.test.ts` (and add `renderTokensCss`, `scalesSchema`, `tokensSchema`, `SCALE_STEPS`, `TOKENS_CSS_PATH` to the existing import from `../brand`):

```ts
const v2Fixture = () => {
  const scale = (base: string) => Object.fromEntries(SCALE_STEPS.map((s) => [s, base]));
  return {
    ...loadBrandTokens(),
    version: 2 as const,
    scales: { dark: {
      background: { "100": "#1A1A1A", "200": "#2A2A2A" },
      gray: scale("#3A3A3A"), gold: scale("#E5B53B"), red: scale("#B84545"),
      green: scale("#4FAE9A"), amber: scale("#D45B3F"), blue: scale("#4A86C5"),
    } },
  };
};

test("tokensSchema accepts v2 with scales and still rejects unknown keys", () => {
  expect(tokensSchema.strict().safeParse(v2Fixture()).success).toBe(true);
  expect(tokensSchema.strict().safeParse({ ...v2Fixture(), extra: 1 }).success).toBe(false);
});

test("a scale missing a step is rejected", () => {
  const t = v2Fixture();
  delete (t.scales.dark.gold as Record<string, string>)["800"];
  expect(scalesSchema.safeParse(t.scales).success).toBe(false);
});

test("renderTokensCss emits every step as a --ds-* variable", () => {
  const css = renderTokensCss(v2Fixture());
  expect(css).toContain("--ds-background-100: #1A1A1A;");
  expect(css).toContain("--ds-background-200: #2A2A2A;");
  expect(css).toContain("--ds-gold-700: #E5B53B;");
  for (const s of SCALE_STEPS) expect(css).toContain(`--ds-blue-${s}: #4A86C5;`);
  expect(css.startsWith("/* generated")).toBe(true);
});

test("renderTokensCss refuses v1 tokens instead of emitting a partial file", () => {
  const { scales: _s, ...v1 } = v2Fixture();
  expect(() => renderTokensCss({ ...v1, version: 1 })).toThrow(/scales/);
});

test("the committed tokens.css is current (run skills/brand-mbaneshi/scripts/gen.ts if this fails)", () => {
  expect(readFileSync(TOKENS_CSS_PATH, "utf8")).toBe(renderTokensCss(loadBrandTokens()));
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd packages/preproduction && bun test test/brand.test.ts`
Expected: FAIL — `SCALE_STEPS` / `renderTokensCss` not exported.

- [ ] **Step 3: Implement in `packages/preproduction/brand.ts`**

Replace the `tokensSchema` block with:

```ts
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
export const tokensSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  neutrals: z.object({ ink: hex, ink2: hex, divider: hex, text: hex, textMute: hex }),
  accent: z.object({ gold: hex }),
  chips: z.record(z.enum(CHIP_NAMES), z.tuple([hex, hex, hex])),
  type: z.object({ display: z.string(), sans: z.string(), mono: z.string(), rtl: z.string() }),
  rules: z.array(z.string()).min(1),
  scales: scalesSchema.optional(),
});
```

(`scales` stays optional at the schema level on purpose: a superRefine would turn the schema into an effect type and break `sync.ts`'s `.strict()` call. `renderTokensCss` enforces presence instead.)

After `TOKENS_PATH`, add:

```ts
export const TOKENS_CSS_PATH = join(SKILLS_DIR, "..", "apps", "web", "src", "app", "tokens.css");

/** apps/web's colour variables — the only place a hex may appear in the web app. */
export function renderTokensCss(t: BrandTokens): string {
  if (!t.scales) throw new Error("tokens.json has no scales — vendor tokens v2 (skills/brand-mbaneshi/scripts/sync.ts)");
  const lines: string[] = [];
  for (const [name, steps] of Object.entries(t.scales.dark)) {
    for (const [step, value] of Object.entries(steps)) lines.push(`  --ds-${name}-${step}: ${value};`);
  }
  return `/* generated by skills/brand-mbaneshi/scripts/gen.ts from tokens.json — do not edit */\n:root {\n${lines.join("\n")}\n}\n`;
}
```

`SKILLS_DIR` is `<repo>/skills` (verified in `packages/preproduction/skills.ts`), so this resolves to `<repo>/apps/web/src/app/tokens.css`.

- [ ] **Step 4: Run tests — the first four pass, the "current" test still fails** (no `tokens.css` yet, vendored copy still v1)

Run: `cd packages/preproduction && bun test test/brand.test.ts`
Expected: 4 new tests PASS; "committed tokens.css is current" FAILS (ENOENT or "no scales").

- [ ] **Step 5: Let `sync.ts` vendor from a local file** — replace the fetch block:

```ts
// `bun sync.ts` pulls the live site; `bun sync.ts <path>` vendors a local checkout (before a deploy).
const src = process.argv[2];
let text: string;
if (src) {
  text = readFileSync(src, "utf8");
} else {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  text = await res.text();
}
```

and change the import line to `import { readFileSync, writeFileSync } from "node:fs";`. Update the log to `console.log(\`✓ vendored ${src ?? url}\`);`.

- [ ] **Step 6: Make `gen.ts` also write `tokens.css`** — after the SKILL.md write:

```ts
writeFileSync(TOKENS_CSS_PATH, renderTokensCss(loadBrandTokens()));
console.log(`✓ ${TOKENS_CSS_PATH} regenerated`);
```

and import `TOKENS_CSS_PATH, renderTokensCss` alongside the existing imports.

- [ ] **Step 7: Vendor v2 and regenerate**

Run (from the worktree root; use the Task 1 worktree's file if its PR isn't merged yet):
`bun skills/brand-mbaneshi/scripts/sync.ts ~/dc/mbaneshi-ir-site/public/brand/tokens.json`
Expected: `✓ vendored …`, `✓ SKILL.md token block regenerated`, `✓ …/apps/web/src/app/tokens.css regenerated`.

- [ ] **Step 8: Run the full preproduction suite**

Run: `cd packages/preproduction && bun test`
Expected: all pass, including "committed tokens.css is current" and the existing SKILL.md block test.

- [ ] **Step 9: Commit**

```bash
git add packages/preproduction/brand.ts packages/preproduction/test/brand.test.ts skills/brand-mbaneshi apps/web/src/app/tokens.css
git commit -m "brand: vendor tokens v2 and generate the web app's --ds-* variables (#<issue>)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Web app on brand tokens, fonts and type utilities

**Files:**
- Modify: `apps/web/src/app/globals.css`, `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/type.css`, `apps/web/src/no-hex.test.ts`

**Interfaces:**
- Consumes: `apps/web/src/app/tokens.css` (Task 2).
- Produces: Tailwind font tokens `font-sans` (Inter + Vazirmatn), `font-heading` (Fraunces), `font-mono` (JetBrains Mono); utilities `text-heading-{32,24,20,16}`, `text-label-{14,13,12}`, `text-label-{13,12}-mono`, `text-copy-{16,14,13}`, `text-copy-13-mono`, `text-button-{14,12}`.

- [ ] **Step 1: Write the failing guard test** — `apps/web/src/no-hex.test.ts`

```ts
import { test, expect } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// d-013: colours come only from the generated tokens.css. Any other literal hex is brand drift.
const SRC = import.meta.dir;
const HEX = /#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?\b/;

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(css|tsx?)$/.test(name) && !name.endsWith(".test.ts") && name !== "tokens.css") yield p;
  }
}

test("no literal hex colours in apps/web/src outside tokens.css", () => {
  const offenders = [...files(SRC)].filter((f) => HEX.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd apps/web && bun test src/no-hex.test.ts`
Expected: FAIL — `offenders` contains `…/globals.css`.

- [ ] **Step 3: Rewrite `globals.css`**

Keep the three `@import` lines and `@custom-variant`. Add right after the imports:

```css
@import "./tokens.css";
@import "./type.css";
```

In `@theme inline`, replace the two font lines with:

```css
  --font-sans: var(--font-inter), var(--font-vazirmatn), ui-sans-serif, system-ui, sans-serif;
  --font-heading: var(--font-fraunces), ui-serif, serif;
  --font-mono: var(--font-jetbrains-mono), ui-monospace, monospace;
```

Delete the whole `:root { … }` and `.dark { … }` blocks (and the "Warm paper / ink / brass" comment) and replace them with:

```css
/*
 * Dark only for now (spec §4). Every value is a --ds-* step from tokens.css, which is generated
 * from mbaneshi-ir-site's tokens.json (d-013, d-014). Step roles: 100-300 component bg ·
 * 400-600 border · 700/800 solid · 900 secondary text · 1000 primary text. Status hues
 * (red/green/amber/blue) are for badges, borders and icons only — gold is the only text accent.
 */
:root {
  --background: var(--ds-background-100);
  --foreground: var(--ds-gray-1000);
  --card: var(--ds-gray-100);
  --card-foreground: var(--ds-gray-1000);
  --popover: var(--ds-gray-100);
  --popover-foreground: var(--ds-gray-1000);
  --primary: var(--ds-gold-700);
  --primary-foreground: var(--ds-background-100);
  --secondary: var(--ds-gray-200);
  --secondary-foreground: var(--ds-gray-1000);
  --muted: var(--ds-gray-100);
  --muted-foreground: var(--ds-gray-900);
  --accent: var(--ds-gold-700);
  --accent-foreground: var(--ds-background-100);
  --destructive: var(--ds-red-700);
  --border: var(--ds-gray-400);
  --input: var(--ds-gray-400);
  --ring: var(--ds-gold-700);
  --chart-1: var(--ds-gold-700);
  --chart-2: var(--ds-blue-700);
  --chart-3: var(--ds-green-700);
  --chart-4: var(--ds-amber-700);
  --chart-5: var(--ds-gray-900);
  --radius: 0.5rem;
  --sidebar: var(--ds-background-200);
  --sidebar-foreground: var(--ds-gray-1000);
  --sidebar-primary: var(--ds-gold-700);
  --sidebar-primary-foreground: var(--ds-background-100);
  --sidebar-accent: var(--ds-gray-200);
  --sidebar-accent-foreground: var(--ds-gray-1000);
  --sidebar-border: var(--ds-gray-400);
  --sidebar-ring: var(--ds-gold-700);
}
```

Keep the `@layer base` block unchanged.

- [ ] **Step 4: Create `type.css`** (Geist names, brand fonts; no letter-spacing on anything that may carry Persian — only headings get tracking, and only Latin headings use `font-heading`)

```css
/* Geist-style type scale, named by use + px size (spec §4.2). Mono variants are for metadata only. */
@utility text-heading-32 { font-family: var(--font-heading); font-size: 2rem; line-height: 2.5rem; font-weight: 600; }
@utility text-heading-24 { font-family: var(--font-heading); font-size: 1.5rem; line-height: 2rem; font-weight: 600; }
@utility text-heading-20 { font-family: var(--font-heading); font-size: 1.25rem; line-height: 1.625rem; font-weight: 600; }
@utility text-heading-16 { font-family: var(--font-heading); font-size: 1rem; line-height: 1.5rem; font-weight: 600; }
@utility text-label-14 { font-size: 0.875rem; line-height: 1.25rem; }
@utility text-label-13 { font-size: 0.8125rem; line-height: 1rem; }
@utility text-label-12 { font-size: 0.75rem; line-height: 1rem; }
@utility text-label-13-mono { font-family: var(--font-mono); font-size: 0.8125rem; line-height: 1rem; }
@utility text-label-12-mono { font-family: var(--font-mono); font-size: 0.75rem; line-height: 1rem; }
@utility text-copy-16 { font-size: 1rem; line-height: 1.5rem; }
@utility text-copy-14 { font-size: 0.875rem; line-height: 1.375rem; }
@utility text-copy-13 { font-size: 0.8125rem; line-height: 1.25rem; }
@utility text-copy-13-mono { font-family: var(--font-mono); font-size: 0.8125rem; line-height: 1.25rem; }
@utility text-button-14 { font-size: 0.875rem; line-height: 1.25rem; font-weight: 500; }
@utility text-button-12 { font-size: 0.75rem; line-height: 1rem; font-weight: 500; }
```

- [ ] **Step 5: Fonts and dark class in `layout.tsx`** — replace the font import and the two font constants:

```tsx
import { Fraunces, Inter, JetBrains_Mono, Vazirmatn } from "next/font/google";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });
const vazirmatn = Vazirmatn({ variable: "--font-vazirmatn", subsets: ["arabic"] });
```

and the `<html>` className:

```tsx
      className={`dark ${fraunces.variable} ${inter.variable} ${jetbrainsMono.variable} ${vazirmatn.variable} h-full antialiased`}
```

- [ ] **Step 6: Run the guard**

Run: `cd apps/web && bun test src/no-hex.test.ts`
Expected: PASS.

- [ ] **Step 7: Run the whole web suite**

Run: `cd apps/web && bun test`
Expected: all pass (the existing `template-actions` / `preproduction-actions` tests are unaffected).

- [ ] **Step 8: Visual check** — with `just dev` running from **this worktree** (`pnpm --filter web dev`), open `http://localhost:47913`, `/content`, `/tasks`, `/chat`. Expected: ink page, ink2 sidebar, white primary text, `#B8B8B8` secondary text, gold active nav item, Fraunces headings, no white flashes or unreadable dark-on-dark text. Screenshot each for the PR.

- [ ] **Step 9: Commit + PR A** (Tasks 2–3)

```bash
git add apps/web/src/app/globals.css apps/web/src/app/type.css apps/web/src/app/layout.tsx apps/web/src/no-hex.test.ts
git commit -m "web: brand tokens, fonts and Geist-named type scale; dark only (#<issue>)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Registry kinds — schema, migrations, seeds

**Files:**
- Modify: `packages/db/domains/core/schema.ts`
- Create: `packages/db/migrations/0011_<drizzle-name>.sql` (generated), `packages/db/migrations/0012_registry-kinds.sql` (custom), `packages/db/test/registry.test.ts`

**Interfaces:**
- Produces: `domainRegistry` row type gains `kind: string` (`"domain" | "page" | "embed"` enforced in SQL), `embedUrl: string | null`; `schemaName` becomes `string | null`. Seed rows `database` (page, 100), `studio` (embed, 110), `agent` (embed, 120), `infra` (embed, 130).

- [ ] **Step 1: Write the failing test** — `packages/db/test/registry.test.ts`

```ts
import { afterAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

// Needs the live DB (`just up`). Own client, ended here — this package has no shared-pool preload.
const url = process.env.DATABASE_URL;
const sql = url ? postgres(url, { max: 1 }) : null;
afterAll(async () => { await sql?.end(); });

describe.skipIf(!url)("domain_registry kinds", () => {
  const insert = (row: Record<string, unknown>) =>
    sql!`insert into public.domain_registry ${sql!(row)}`;

  test("an embed row without embed_url is rejected", async () => {
    await expect(insert({ domain_key: "t-embed", label: "x", kind: "embed" })).rejects.toThrow(/domain_registry_embed_url_check/);
  });

  test("a domain row without schema_name is rejected", async () => {
    await expect(insert({ domain_key: "t-domain", label: "x", kind: "domain" })).rejects.toThrow(/domain_registry_schema_name_check/);
  });

  test("an unknown kind is rejected", async () => {
    await expect(insert({ domain_key: "t-kind", label: "x", kind: "widget", schema_name: "x" })).rejects.toThrow(/domain_registry_kind_check/);
  });

  test("the platform rows are seeded", async () => {
    const rows = await sql!`select domain_key, kind from public.domain_registry where kind <> 'domain' order by sort_order`;
    expect(rows.map((r) => `${r.domain_key}:${r.kind}`)).toEqual(["database:page", "studio:embed", "agent:embed", "infra:embed"]);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd packages/db && bun test test/registry.test.ts`
Expected: FAIL — `column "kind" … does not exist`. (If it reports 0 tests, `DATABASE_URL` isn't set in this shell: `direnv allow .` in the worktree, or export it from the repo `.env`.)

- [ ] **Step 3: Change the Drizzle schema** — in `domainRegistry`:

```ts
export const domainRegistry = pgTable("domain_registry", {
  domainKey: text("domain_key").primaryKey(),
  label: text("label").notNull(),
  icon: text("icon"),
  // 'domain' = a department with its own Postgres schema; 'page' = a native platform page;
  // 'embed' = a framed tool. Allowed values + per-kind requirements are CHECKs in 0012.
  kind: text("kind").default("domain").notNull(),
  schemaName: text("schema_name"),
  embedUrl: text("embed_url"),
  enabled: boolean("enabled").default(true).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
});
```

- [ ] **Step 4: Generate the column migration**

Run: `cd packages/db && pnpm exec drizzle-kit generate`
Expected: a new `migrations/0011_<name>.sql` with `ADD COLUMN "kind" text DEFAULT 'domain' NOT NULL`, `ADD COLUMN "embed_url" text`, `ALTER COLUMN "schema_name" DROP NOT NULL`. Read it; if it contains anything else (drift from earlier hand edits), stop and report instead of applying.

- [ ] **Step 5: Generate and fill the custom migration**

Run: `cd packages/db && pnpm exec drizzle-kit generate --custom --name=registry-kinds`
Fill `migrations/0012_registry-kinds.sql` with:

```sql
ALTER TABLE "public"."domain_registry" ADD CONSTRAINT "domain_registry_kind_check"
  CHECK (kind IN ('domain', 'page', 'embed'));
--> statement-breakpoint
ALTER TABLE "public"."domain_registry" ADD CONSTRAINT "domain_registry_embed_url_check"
  CHECK (kind <> 'embed' OR embed_url IS NOT NULL);
--> statement-breakpoint
ALTER TABLE "public"."domain_registry" ADD CONSTRAINT "domain_registry_schema_name_check"
  CHECK (kind <> 'domain' OR schema_name IS NOT NULL);
--> statement-breakpoint
INSERT INTO "public"."domain_registry" (domain_key, label, icon, kind, embed_url, sort_order) VALUES
  ('database', 'Database', 'database', 'page',  NULL, 100),
  ('studio',   'Studio',   'layout',   'embed', 'http://studio.mytodo.localhost:8088', 110),
  ('agent',    'Agent',    'bot',      'embed', 'http://agent.mytodo.localhost:8088', 120),
  ('infra',    'Infra',    'network',  'embed', 'http://traefik.mytodo.localhost:8088/dashboard/', 130)
ON CONFLICT (domain_key) DO NOTHING;
```

- [ ] **Step 6: Apply both to the live DB** (psql via `docker exec` is fine from a worktree — it's not `docker compose`)

```bash
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < packages/db/migrations/0011_<name>.sql
docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < packages/db/migrations/0012_registry-kinds.sql
```

Expected: `ALTER TABLE` ×N, `INSERT 0 4`.

- [ ] **Step 7: Run the test**

Run: `cd packages/db && bun test test/registry.test.ts`
Expected: 4 pass.

- [ ] **Step 8: Commit**

```bash
git add packages/db/domains/core/schema.ts packages/db/migrations packages/db/test/registry.test.ts
git commit -m "db: domain_registry kinds (domain/page/embed) + platform seed rows (#<issue>)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Grouped sidebar, embed sections, Traefik wiring

**Files:**
- Create: `apps/web/src/lib/registry.ts`, `apps/web/src/lib/registry.test.ts`, `apps/web/src/app/[domain]/[[...rest]]/embed-view.tsx`
- Modify: `apps/web/src/components/app-sidebar.tsx`, `apps/web/src/app/page.tsx`, `apps/web/src/app/[domain]/[[...rest]]/page.tsx`, `infra/docker-compose.yml`, `infra/traefik/dynamic.yml`

**Interfaces:**
- Consumes: registry rows with `kind`, `embedUrl` (Task 4).
- Produces: `type RegistryEntry = { domainKey: string; label: string; kind: string; embedUrl: string | null }`; `splitRegistry(rows) → { workspace: RegistryEntry[]; platform: RegistryEntry[] }`; `<EmbedView label url />`.

- [ ] **Step 1: Write the failing test** — `apps/web/src/lib/registry.test.ts`

```ts
import { test, expect } from "bun:test";
import { splitRegistry } from "./registry";

const row = (domainKey: string, kind: string) => ({ domainKey, label: domainKey, kind, embedUrl: null });

test("domains go to Workspace, pages and embeds to Platform, order preserved", () => {
  const { workspace, platform } = splitRegistry([
    row("tasks", "domain"), row("database", "page"), row("chat", "domain"), row("studio", "embed"),
  ]);
  expect(workspace.map((r) => r.domainKey)).toEqual(["tasks", "chat"]);
  expect(platform.map((r) => r.domainKey)).toEqual(["database", "studio"]);
});

test("an unknown kind is not shown anywhere rather than crashing the shell", () => {
  const { workspace, platform } = splitRegistry([row("odd", "widget")]);
  expect([...workspace, ...platform]).toEqual([]);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd apps/web && bun test src/lib/registry.test.ts`
Expected: FAIL — cannot find `./registry`.

- [ ] **Step 3: Implement `apps/web/src/lib/registry.ts`**

```ts
// The sidebar's two groups, Vercel-style: departments (Workspace) and tools (Platform).
export type RegistryEntry = { domainKey: string; label: string; kind: string; embedUrl: string | null };

export function splitRegistry<T extends RegistryEntry>(rows: T[]): { workspace: T[]; platform: T[] } {
  return {
    workspace: rows.filter((r) => r.kind === "domain"),
    platform: rows.filter((r) => r.kind === "page" || r.kind === "embed"),
  };
}
```

- [ ] **Step 4: Run the test** — `cd apps/web && bun test src/lib/registry.test.ts` → 2 pass.

- [ ] **Step 5: Sidebar groups** — in `app-sidebar.tsx`: change the `Domain` type to `RegistryEntry` (import from `@/lib/registry`), compute `const { workspace, platform } = splitRegistry(domains);`, render the existing `domains.map(...)` block over `workspace` instead of `domains`, then append after it:

```tsx
      {platform.length > 0 && (
        <>
          <div className="mx-1 h-4 shrink-0 border-l border-border md:mx-0 md:my-3 md:h-auto md:border-l-0 md:border-t" />
          <span className="hidden px-2 pb-1 text-label-12 text-muted-foreground md:block">Platform</span>
          {platform.map((d) => (
            <NavLink key={d.domainKey} href={`/${d.domainKey}`} active={isActive(`/${d.domainKey}`)}>
              {d.label}
            </NavLink>
          ))}
        </>
      )}
```

Also add `<span className="hidden px-2 pb-1 text-label-12 text-muted-foreground md:block">Workspace</span>` just before the workspace block.

- [ ] **Step 6: Home lists only departments** — in `apps/web/src/app/page.tsx`, after `const domains = await getDomains();` add `const departments = domains.filter((d) => d.kind === "domain");` and use `departments` for both the count line and the `.map`.

- [ ] **Step 7: Embed view** — `apps/web/src/app/[domain]/[[...rest]]/embed-view.tsx`

```tsx
// A framed platform tool (spec §5.3). Browsers don't expose frame-load errors, so the
// "open in new tab" link is the fallback, always visible.
export function EmbedView({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex h-[calc(100dvh-7rem)] flex-col gap-3 md:h-[calc(100dvh-4rem)]">
      <div className="flex items-center justify-between">
        <h1 className="text-heading-20">{label}</h1>
        <a href={url} target="_blank" rel="noreferrer" className="text-label-13 text-accent hover:underline">
          Open in new tab ↗
        </a>
      </div>
      <iframe src={url} title={label} className="min-h-0 w-full flex-1 rounded-md border border-border bg-background" />
    </div>
  );
}
```

- [ ] **Step 8: Route embeds** — in `[domain]/[[...rest]]/page.tsx`, import `EmbedView` and insert right after `if (!entry) notFound();`:

```tsx
  if (entry.kind === "embed") {
    if (!entry.embedUrl) notFound();
    return <EmbedView label={entry.label} url={entry.embedUrl} />;
  }
```

- [ ] **Step 9: Run the web suite** — `cd apps/web && bun test` → all pass (incl. `no-hex` if PR A merged first; otherwise it isn't in this branch yet).

- [ ] **Step 10: Traefik config (edit only — applied after merge)**

`infra/traefik/dynamic.yml` — change the web router rule:

```yaml
    web:
      rule: "Host(`mytodo.localhost`) || Host(`web.mytodo.localhost`)"
```

`infra/docker-compose.yml` — in the traefik `command:` list, after the `--providers.file.filename=…` line add `- "--providers.file.watch=true"`. In the studio `labels:` add:

```yaml
      # Local-only exception (spec §5.4): lets the platform shell frame Studio. Traefik is bound to
      # 127.0.0.1 — revisit this before exposing Traefik beyond loopback.
      traefik.http.routers.studio.middlewares: "studio-frame"
      traefik.http.middlewares.studio-frame.headers.customresponseheaders.X-Frame-Options: ""
      traefik.http.middlewares.studio-frame.headers.customresponseheaders.Content-Security-Policy: "frame-ancestors http://mytodo.localhost:8088 http://web.mytodo.localhost:8088 http://localhost:47913"
```

- [ ] **Step 11: Commit + PR B** (Tasks 4–5). In the PR body, list the post-merge apply step below.

```bash
git add apps/web/src/lib/registry.ts apps/web/src/lib/registry.test.ts apps/web/src/components/app-sidebar.tsx apps/web/src/app/page.tsx "apps/web/src/app/[domain]/[[...rest]]/embed-view.tsx" "apps/web/src/app/[domain]/[[...rest]]/page.tsx" infra/docker-compose.yml infra/traefik/dynamic.yml
git commit -m "web: one platform shell — Workspace/Platform sidebar, framed tools, Traefik routes (#<issue>)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 12: After merge — apply from the main checkout only**

```bash
cd ~/mytodo && git pull --ff-only
docker compose -f infra/docker-compose.yml up -d --no-deps traefik studio
curl -sI -H "Host: studio.mytodo.localhost" http://127.0.0.1:8088/project/default | grep -iE 'x-frame|content-security'
curl -s -o /dev/null -w '%{http_code}\n' -H "Host: mytodo.localhost" http://127.0.0.1:8088/
```

Expected: no `X-Frame-Options`; CSP is the new `frame-ancestors …` value; `mytodo.localhost` → 200 (with `just dev` running). Then open `http://mytodo.localhost:8088/studio`, `/agent`, `/infra` and confirm each renders inside the frame. If eve's UI or the Traefik dashboard refuse framing, record it in the PR and leave the fallback link — do not add more header rewriting without a spec update.

---

### Task 6: Data browser core (pure, unit-tested)

**Files:**
- Create: `apps/web/src/lib/data-browser.ts`, `apps/web/src/lib/data-browser.test.ts`

**Interfaces:**
- Produces:
  - `type Column = { name: string; dataType: string }`
  - `type Catalog = Map<string, Map<string, Column[]>>` (schema → table → columns, ordinal order)
  - `type BrowseParams = { page: number; sort: string | null; dir: "asc" | "desc" | null; q: string }`
  - `const PAGE_SIZE = 50`
  - `parseBrowseParams(sp: Record<string, string | string[] | undefined>): BrowseParams`
  - `resolveTable(catalog: Catalog, schema: string, table: string): Column[] | null`
  - `quoteIdent(name: string): string`
  - `class UnknownColumnError extends Error`
  - `buildRowsQuery(schema: string, table: string, columns: Column[], p: BrowseParams): { text: string; params: string[]; sort: string; dir: "asc" | "desc" }`
  - `buildCountQuery(schema: string, table: string, columns: Column[], p: BrowseParams): { text: string; params: string[] }`
  - `formatCell(v: unknown): { short: string; full: string }`

- [ ] **Step 1: Write the failing tests** — `apps/web/src/lib/data-browser.test.ts`

```ts
import { test, expect } from "bun:test";
import {
  PAGE_SIZE, UnknownColumnError, buildCountQuery, buildRowsQuery, formatCell,
  parseBrowseParams, quoteIdent, resolveTable, type Catalog, type Column,
} from "./data-browser";

const cols: Column[] = [
  { name: "id", dataType: "uuid" },
  { name: "title", dataType: "text" },
  { name: "notes", dataType: "character varying" },
  { name: "payload", dataType: "jsonb" },
  { name: "created_at", dataType: "timestamp with time zone" },
];
const catalog: Catalog = new Map([["content", new Map([["runs", cols]])]]);
const p = (o: Partial<ReturnType<typeof parseBrowseParams>> = {}) => ({ page: 1, sort: null, dir: null, q: "", ...o });

// Review Focus 1 — hostile names never resolve
test("resolveTable only returns catalogue entries", () => {
  expect(resolveTable(catalog, "content", "runs")).toBe(cols);
  for (const [s, t] of [["content", "__proto__"], ["content", "constructor"], ["__proto__", "runs"], ["content", "runs;drop table x"], ["public", "runs"]]) {
    expect(resolveTable(catalog, s, t)).toBeNull();
  }
});

test("quoteIdent doubles embedded quotes", () => {
  expect(quoteIdent("runs")).toBe('"runs"');
  expect(quoteIdent('we"ird')).toBe('"we""ird"');
});

// Review Focus 3 — garbage paging
test("parseBrowseParams normalises page, dir, sort and q", () => {
  for (const page of ["0", "-3", "abc", "", "1.5"]) expect(parseBrowseParams({ page }).page).toBe(1);
  expect(parseBrowseParams({ page: "1e9" }).page).toBe(1);
  expect(parseBrowseParams({ page: ["2", "5"] }).page).toBe(2);
  expect(parseBrowseParams({ page: "3" }).page).toBe(3);
  expect(parseBrowseParams({ dir: "DROP" }).dir).toBeNull();
  expect(parseBrowseParams({ dir: "desc" }).dir).toBe("desc");
  expect(parseBrowseParams({ sort: "" }).sort).toBeNull();
  expect(parseBrowseParams({ q: "  hi  " }).q).toBe("hi");
  expect(parseBrowseParams({ q: "x".repeat(500) }).q).toHaveLength(200);
});

test("default sort is created_at desc when present, else the first column asc", () => {
  expect(buildRowsQuery("content", "runs", cols, p())).toMatchObject({ sort: "created_at", dir: "desc" });
  const noCreated = cols.filter((c) => c.name !== "created_at");
  expect(buildRowsQuery("content", "runs", noCreated, p())).toMatchObject({ sort: "id", dir: "asc" });
});

test("rows query quotes identifiers, pages by PAGE_SIZE and puts nulls last", () => {
  const q = buildRowsQuery("content", "runs", cols, p({ page: 3, sort: "title", dir: "asc" }));
  expect(q.text).toBe(`SELECT * FROM "content"."runs" ORDER BY "title" ASC NULLS LAST LIMIT ${PAGE_SIZE} OFFSET ${2 * PAGE_SIZE}`);
  expect(q.params).toEqual([]);
});

// Review Focus 4 — stale sort column
test("an unknown sort column throws UnknownColumnError", () => {
  expect(() => buildRowsQuery("content", "runs", cols, p({ sort: "gone" }))).toThrow(UnknownColumnError);
});

// Review Focus 2 — LIKE metacharacters are literal
test("search ILIKEs text columns only, with LIKE metacharacters escaped", () => {
  const q = buildRowsQuery("content", "runs", cols, p({ q: "100%_a\\b" }));
  expect(q.text).toContain(`WHERE ("title" ILIKE $1 OR "notes" ILIKE $1)`);
  expect(q.params).toEqual(["%100\\%\\_a\\\\b%"]);
});

// Review Focus 4 — no text columns
test("search is ignored when the table has no text columns", () => {
  const nonText = cols.filter((c) => !["title", "notes"].includes(c.name));
  const q = buildRowsQuery("content", "runs", nonText, p({ q: "hello" }));
  expect(q.text).not.toContain("WHERE");
  expect(q.params).toEqual([]);
});

test("count query uses the same filter", () => {
  expect(buildCountQuery("content", "runs", cols, p({ q: "x" }))).toEqual({
    text: `SELECT count(*)::int AS count FROM "content"."runs" WHERE ("title" ILIKE $1 OR "notes" ILIKE $1)`,
    params: ["%x%"],
  });
});

test("formatCell renders nulls, dates, json and long text", () => {
  expect(formatCell(null)).toEqual({ short: "NULL", full: "NULL" });
  expect(formatCell(new Date("2026-10-02T00:00:00Z")).short).toBe("2026-10-02T00:00:00.000Z");
  expect(formatCell({ a: 1 })).toEqual({ short: '{"a":1}', full: '{\n  "a": 1\n}' });
  const long = formatCell("y".repeat(200));
  expect(long.short).toHaveLength(81);
  expect(long.short.endsWith("…")).toBe(true);
  expect(long.full).toHaveLength(200);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd apps/web && bun test src/lib/data-browser.test.ts`
Expected: FAIL — cannot find `./data-browser`.

- [ ] **Step 3: Implement `apps/web/src/lib/data-browser.ts`**

```ts
// Pure core of the read-only data browser (spec §6). No I/O here: identifiers are only ever
// taken from the catalogue (a Map, so "__proto__"-style names can't resolve) and quoted.
export type Column = { name: string; dataType: string };
export type Catalog = Map<string, Map<string, Column[]>>;
export type BrowseParams = { page: number; sort: string | null; dir: "asc" | "desc" | null; q: string };

export const PAGE_SIZE = 50;
const MAX_PAGE = 100_000;
const MAX_Q = 200;
const TEXT_TYPES = new Set(["text", "character varying", "character"]);

export class UnknownColumnError extends Error {}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseBrowseParams(sp: Record<string, string | string[] | undefined>): BrowseParams {
  const raw = first(sp.page);
  const n = /^\d+$/.test(raw) ? Number(raw) : 1;
  const dir = first(sp.dir);
  const sort = first(sp.sort);
  return {
    page: n >= 1 && n <= MAX_PAGE ? n : 1,
    sort: sort || null,
    dir: dir === "asc" || dir === "desc" ? dir : null,
    q: first(sp.q).trim().slice(0, MAX_Q),
  };
}

export function resolveTable(catalog: Catalog, schema: string, table: string): Column[] | null {
  return catalog.get(schema)?.get(table) ?? null;
}

export function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function where(columns: Column[], q: string): { clause: string; params: string[] } {
  const text = columns.filter((c) => TEXT_TYPES.has(c.dataType));
  if (!q || text.length === 0) return { clause: "", params: [] };
  return {
    clause: ` WHERE (${text.map((c) => `${quoteIdent(c.name)} ILIKE $1`).join(" OR ")})`,
    params: [`%${escapeLike(q)}%`],
  };
}

export function buildRowsQuery(schema: string, table: string, columns: Column[], p: BrowseParams) {
  const hasCreated = columns.some((c) => c.name === "created_at");
  const sort = p.sort ?? (hasCreated ? "created_at" : columns[0]?.name);
  if (!sort || !columns.some((c) => c.name === sort)) throw new UnknownColumnError(String(p.sort));
  const dir = p.dir ?? (p.sort === null && hasCreated ? "desc" : "asc");
  const w = where(columns, p.q);
  const text =
    `SELECT * FROM ${quoteIdent(schema)}.${quoteIdent(table)}${w.clause}` +
    ` ORDER BY ${quoteIdent(sort)} ${dir.toUpperCase()} NULLS LAST LIMIT ${PAGE_SIZE} OFFSET ${(p.page - 1) * PAGE_SIZE}`;
  return { text, params: w.params, sort, dir };
}

export function buildCountQuery(schema: string, table: string, columns: Column[], p: BrowseParams) {
  const w = where(columns, p.q);
  return { text: `SELECT count(*)::int AS count FROM ${quoteIdent(schema)}.${quoteIdent(table)}${w.clause}`, params: w.params };
}

export function formatCell(v: unknown): { short: string; full: string } {
  if (v === null || v === undefined) return { short: "NULL", full: "NULL" };
  if (v instanceof Date) return { short: v.toISOString(), full: v.toISOString() };
  if (typeof v === "object") return { short: clip(JSON.stringify(v)), full: JSON.stringify(v, null, 2) };
  const s = String(v);
  return { short: clip(s), full: s };
}

const clip = (s: string) => (s.length > 80 ? `${s.slice(0, 80)}…` : s);
```

- [ ] **Step 4: Run the tests** — `cd apps/web && bun test src/lib/data-browser.test.ts` → all pass. If the escaped-param assertion fails, compare the actual string character by character; the expected value is `%100\%\_a\\b%` in SQL terms.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/data-browser.ts apps/web/src/lib/data-browser.test.ts
git commit -m "web: data browser core — catalogue lookup, guarded query building, cell formatting (#<issue>)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Data browser pages (DB layer + UI)

**Files:**
- Create: `apps/web/src/lib/data-browser-db.ts`, `apps/web/src/app/[domain]/[[...rest]]/database-view.tsx`, `apps/web/src/app/[domain]/[[...rest]]/data-table.tsx`
- Modify: `apps/web/src/app/[domain]/[[...rest]]/page.tsx`

**Interfaces:**
- Consumes: Task 6's exports; `getDomains()` from `@/lib/domains` (rows with `kind`, `schemaName` — needs Task 4 merged first).
- Produces: `loadCatalog(schemas: string[]): Promise<Catalog>`; `fetchRows(schema, table, columns, p): Promise<{ rows: Record<string, unknown>[]; total: { exact: number } | { estimate: number }; sort: string; dir: "asc" | "desc" }>`; `<DatabaseView rest searchParams />`.

- [ ] **Step 1: DB layer** — `apps/web/src/lib/data-browser-db.ts`

```ts
import { db } from "@reelwright/db";
import type postgres from "postgres";
import { buildCountQuery, buildRowsQuery, type BrowseParams, type Catalog, type Column } from "./data-browser";

// drizzle's postgres-js client; the same pool the rest of the app uses.
const sql = (db as unknown as { $client: postgres.Sql }).$client;
const EXACT_COUNT_BELOW = 100_000;

export async function loadCatalog(schemas: string[]): Promise<Catalog> {
  const rows = await sql<{ table_schema: string; table_name: string; column_name: string; data_type: string }[]>`
    select table_schema, table_name, column_name, data_type
    from information_schema.columns
    where table_schema in ${sql(schemas)}
    order by table_schema, table_name, ordinal_position`;
  const catalog: Catalog = new Map();
  for (const r of rows) {
    const tables = catalog.get(r.table_schema) ?? new Map<string, Column[]>();
    catalog.set(r.table_schema, tables);
    const cols = tables.get(r.table_name) ?? [];
    tables.set(r.table_name, cols);
    cols.push({ name: r.column_name, dataType: r.data_type });
  }
  return catalog;
}

// Every browse query: read-only transaction, 5 s statement timeout (spec §6).
export async function fetchRows(schema: string, table: string, columns: Column[], p: BrowseParams) {
  const q = buildRowsQuery(schema, table, columns, p);
  return sql.begin("read only", async (tx) => {
    await tx`set local statement_timeout = '5s'`;
    const rows = (await tx.unsafe(q.text, q.params)) as Record<string, unknown>[];
    const [{ reltuples }] = await tx<{ reltuples: number }[]>`
      select c.reltuples::float8 as reltuples from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = ${schema} and c.relname = ${table}`;
    if (reltuples < EXACT_COUNT_BELOW) {
      const c = buildCountQuery(schema, table, columns, p);
      const [{ count }] = (await tx.unsafe(c.text, c.params)) as { count: number }[];
      return { rows, total: { exact: count }, sort: q.sort, dir: q.dir };
    }
    return { rows, total: { estimate: Math.round(reltuples) }, sort: q.sort, dir: q.dir };
  });
}
```

No `server-only` import: the package isn't installed in `apps/web` and this module is only imported from server components.

- [ ] **Step 2: Client table with row drawer** — `data-table.tsx`

```tsx
"use client";

import { useState } from "react";
import Link from "next/link";

type Cell = { short: string; full: string };

export function DataTable({
  columns, rows, sortHref, sort, dir, studioUrl,
}: {
  columns: string[];
  rows: Cell[][];
  sortHref: Record<string, string>;
  sort: string;
  dir: "asc" | "desc";
  studioUrl: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const row = open === null ? null : rows[open];

  return (
    <>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-copy-13">
          <thead className="bg-muted text-left">
            <tr>
              {columns.map((c) => (
                <th key={c} className="whitespace-nowrap px-3 py-2 font-medium">
                  <Link href={sortHref[c]} className="hover:text-accent">
                    {c}{c === sort ? (dir === "asc" ? " ↑" : " ↓") : ""}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} onClick={() => setOpen(i)} className="cursor-pointer border-t border-border hover:bg-secondary">
                {r.map((cell, j) => (
                  <td key={j} className="max-w-xs truncate whitespace-nowrap px-3 py-1.5 text-label-12-mono text-muted-foreground">
                    {cell.short}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {row && (
        <aside className="fixed inset-y-0 right-0 z-20 flex w-full max-w-lg flex-col border-l border-border bg-background">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-heading-16">Row</span>
            <div className="flex gap-4">
              <a href={studioUrl} target="_blank" rel="noreferrer" className="text-label-13 text-accent hover:underline">Edit in Studio ↗</a>
              <button onClick={() => setOpen(null)} className="text-label-13 text-muted-foreground hover:text-foreground">Close</button>
            </div>
          </div>
          <dl className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {columns.map((c, j) => (
              <div key={c}>
                <dt className="text-label-12 text-muted-foreground">{c}</dt>
                <dd className="whitespace-pre-wrap break-words text-copy-13-mono">{row[j].full}</dd>
              </div>
            ))}
          </dl>
        </aside>
      )}
    </>
  );
}
```

- [ ] **Step 3: Server view** — `database-view.tsx`

```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDomains } from "@/lib/domains";
import { PAGE_SIZE, UnknownColumnError, formatCell, parseBrowseParams, resolveTable } from "@/lib/data-browser";
import { fetchRows, loadCatalog } from "@/lib/data-browser-db";
import { DataTable } from "./data-table";

const STUDIO_EDITOR = "http://studio.mytodo.localhost:8088/project/default/editor";

export async function DatabaseView({
  rest, searchParams,
}: {
  rest: string[];
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const domains = await getDomains();
  const schemas = [...new Set(["public", ...domains.filter((d) => d.kind === "domain" && d.schemaName).map((d) => d.schemaName!)])];
  const catalog = await loadCatalog(schemas);

  if (rest.length === 0) {
    return (
      <div className="max-w-3xl">
        <h1 className="text-heading-24">Database</h1>
        <p className="mt-1 text-copy-14 text-muted-foreground">Read-only. Writes, SQL and auth live in Studio.</p>
        {[...catalog].map(([schema, tables]) => (
          <section key={schema} className="mt-6">
            <h2 className="text-label-13-mono text-muted-foreground">{schema}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {[...tables.keys()].map((t) => (
                <Link key={t} href={`/database/${schema}/${t}`} className="rounded-md border border-border px-3 py-1.5 text-label-13 hover:border-accent">
                  {t}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (rest.length !== 2) notFound();
  const [schema, table] = rest; // Next has already decoded params; decoding again would throw on a stray "%"
  const columns = resolveTable(catalog, schema, table);
  if (!columns) notFound();

  const p = parseBrowseParams(searchParams);
  let result: Awaited<ReturnType<typeof fetchRows>>;
  try {
    result = await fetchRows(schema, table, columns, p);
  } catch (e) {
    if (e instanceof UnknownColumnError) notFound();
    return (
      <div>
        <h1 className="text-heading-24">{schema}.{table}</h1>
        <p className="mt-4 rounded-md border border-destructive px-3 py-2 text-copy-13 text-muted-foreground">
          Query failed: {(e as Error).message}
        </p>
      </div>
    );
  }

  const base = `/database/${schema}/${table}`;
  const qs = (o: Record<string, string | number | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: p.q || null, sort: result.sort, dir: result.dir, ...o })) if (v !== null && v !== "") u.set(k, String(v));
    return `${base}?${u}`;
  };
  const sortHref = Object.fromEntries(columns.map((c) => [c.name, qs({ sort: c.name, dir: c.name === result.sort && result.dir === "asc" ? "desc" : "asc", page: null })]));
  const total = "exact" in result.total ? result.total.exact : result.total.estimate;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-heading-24">
          <Link href="/database" className="text-muted-foreground hover:text-accent">Database</Link> / {schema}.{table}
        </h1>
        <span className="text-label-12-mono text-muted-foreground">
          {"exact" in result.total ? `${total} rows` : `~${total} rows`}
        </span>
      </div>
      <form action={base} className="flex gap-2">
        <input name="q" defaultValue={p.q} placeholder="Search text columns…" className="w-full max-w-sm rounded-md border border-input bg-transparent px-3 py-1.5 text-copy-13" />
      </form>
      <DataTable
        columns={columns.map((c) => c.name)}
        rows={result.rows.map((r) => columns.map((c) => formatCell(r[c.name])))}
        sortHref={sortHref}
        sort={result.sort}
        dir={result.dir}
        studioUrl={STUDIO_EDITOR}
      />
      <div className="flex items-center gap-4 text-label-13">
        {p.page > 1 && <Link href={qs({ page: p.page - 1 })} className="text-accent hover:underline">← Prev</Link>}
        <span className="text-muted-foreground">Page {p.page} of {"exact" in result.total ? lastPage : `~${lastPage}`}</span>
        {result.rows.length === PAGE_SIZE && <Link href={qs({ page: p.page + 1 })} className="text-accent hover:underline">Next →</Link>}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Route it** — in `[domain]/[[...rest]]/page.tsx`: add `searchParams: Promise<Record<string, string | string[] | undefined>>` to the props type and destructure it; import `DatabaseView`; after the embed branch insert:

```tsx
  if (domain === "database") {
    return <DatabaseView rest={rest ?? []} searchParams={await searchParams} />;
  }
```

- [ ] **Step 5: Run the web suite** — `cd apps/web && bun test` → all pass.

- [ ] **Step 6: Manual verification** (dev server from this worktree; DB up)

1. `/database` lists `public`, `chat`, `content`, `tasks` with their tables.
2. `/database/content/runs` shows rows newest first; header click toggles ↑/↓; search narrows; Prev/Next work; a row click opens the drawer with pretty JSON for `payload`.
3. `/database/content/__proto__`, `/database/pg_catalog/pg_class`, `/database/content/runs?sort=nope` → 404.
4. `/database/content/runs?page=abc` → page 1. `?q=100%25` (`100%`) returns only literal matches.
5. Run `docker exec supabase-db psql -U postgres -c "select pg_sleep(0)"` to confirm the DB is reachable, then stop the DB (`docker stop supabase-db` — **only from a terminal, never via compose from the worktree**), reload a table page: the shell renders and the table area shows "Query failed". Start it again (`docker start supabase-db`). Record in the PR how the sidebar behaved (spec §7 asks for this to be verified).

- [ ] **Step 7: Commit + PR C** (Tasks 6–7)

```bash
git add apps/web/src/lib/data-browser-db.ts "apps/web/src/app/[domain]/[[...rest]]/database-view.tsx" "apps/web/src/app/[domain]/[[...rest]]/data-table.tsx" "apps/web/src/app/[domain]/[[...rest]]/page.tsx"
git commit -m "web: native read-only data browser at /database (#<issue>)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## After all three PRs merge

- [ ] `prostat propose` will pick up the decision-shaped commits; the user decides whether to lock "one platform shell" as a Spine decision.
- [ ] Update `HANDOFF.md` (what's running: `mytodo.localhost:8088` is the front door).
- [ ] `branch-rules` / release: `scripts/promote vX.Y.Z` when the user wants a release.
