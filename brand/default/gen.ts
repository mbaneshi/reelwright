#!/usr/bin/env bun
// Regenerates everything derived from brand/default/tokens.json (#419):
//   brand/default/SKILL.md token block, and public/tree/apps/web/src/app/tokens.css, the CSS that
//   scripts/public-export places in the public tree so a clean clone's dashboard matches this theme.
// Run: bun brand/default/gen.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOKEN_BEGIN, TOKEN_END, loadBrandTokens, renderTokenBlock, renderTokensCss } from "../../packages/preproduction/brand";

const here = dirname(fileURLToPath(import.meta.url));
const tokens = loadBrandTokens(join(here, "tokens.json"));

const skill = join(here, "SKILL.md");
const md = readFileSync(skill, "utf8");
const a = md.indexOf(TOKEN_BEGIN), b = md.indexOf(TOKEN_END);
if (a < 0 || b < a) throw new Error(`SKILL.md needs ${TOKEN_BEGIN} … ${TOKEN_END}`);
writeFileSync(skill, `${md.slice(0, a + TOKEN_BEGIN.length)}\n${renderTokenBlock(tokens)}\n${md.slice(b)}`);
console.log("✓ brand/default/SKILL.md token block regenerated");

const css = join(here, "..", "..", "public", "tree", "apps", "web", "src", "app", "tokens.css");
mkdirSync(dirname(css), { recursive: true });
writeFileSync(css, renderTokensCss(tokens));
console.log(`✓ ${css} regenerated`);
