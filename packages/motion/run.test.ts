import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AnimationSpec } from "../resolve/fusion/spec";
import { motionMathsCheck } from "./run";

const here = import.meta.dir;
// Every HyperFrames capability template file (#323), including aspect variants. Listed by globbing so a
// new template can't skip the guards.
const HF_TEMPLATES = [...new Bun.Glob("hyperframes/templates/*/*.html").scanSync({ cwd: here })].sort();
const spec = AnimationSpec.parse(JSON.parse(readFileSync(join(here, "../resolve/fusion/specs/ep02-hook.json"), "utf8")));

describe("chrome engines: the data contract", () => {
  test("the motion check (stand-in for Fusion's graph read-back) passes on EP02", () => {
    const c = motionMathsCheck(spec);
    expect(c.pass).toBe(true);
    expect(c.detail).toContain("35 keyframes");
  });
  test("the HyperFrames template's only templated value is the duration", () => {
    const html = readFileSync(join(here, "hyperframes/template.html"), "utf8");
    expect([...new Set(html.match(/__[A-Z]+__/g))]).toEqual(["__DURATION__"]);
    expect(html).not.toMatch(/https?:\/\//); // GSAP and fonts are vendored, nothing from a CDN
  });
  test("every HyperFrames capability template (#323) follows the same rule: __DURATION__ at most, no CDN", () => {
    expect(HF_TEMPLATES.length).toBeGreaterThanOrEqual(12);
    for (const f of HF_TEMPLATES) {
      const html = readFileSync(join(here, f), "utf8");
      for (const p of new Set(html.match(/__[A-Z]+__|\{\{[^}]*\}\}/g) ?? [])) expect(`${f}: ${p}`).toBe(`${f}: __DURATION__`);
      expect(html).not.toMatch(/(src|href)=["']https?:\/\/|import .* from ["']https?:/);
    }
  });
  test("adapters put spec text in as text, never as HTML", () => {
    const comps = readdirSync(join(here, "remotion/comps")).map((f) => `remotion/comps/${f}`);
    expect(comps.length).toBeGreaterThan(5); // the #323 catalog compositions are covered, not exempted
    for (const f of ["hyperframes/client.ts", "remotion/Spec.tsx", "remotion/Root.tsx", "remotion/CatalogRoot.tsx", ...comps, ...HF_TEMPLATES, "hyperframes/shared/captions.js", "hyperframes/catalog.ts"]) {
      const src = readFileSync(join(here, f), "utf8");
      expect(src).not.toMatch(/innerHTML|dangerouslySetInnerHTML|insertAdjacentHTML|eval\(|new Function/);
    }
  });
  test("each engine has exactly one render call site (#334): renderMedia in remotion/media.ts, the HyperFrames CLI in hyperframes/catalog.ts", () => {
    const src = [...new Bun.Glob("**/*.{ts,tsx}").scanSync({ cwd: here })].filter((f) => !f.includes("node_modules") && !f.endsWith(".test.ts"));
    const sites = (re: RegExp) => src.filter((f) => re.test(readFileSync(join(here, f), "utf8"))).sort();
    expect(sites(/\brenderMedia\(/)).toEqual(["remotion/media.ts"]);
    expect(sites(/node_modules\/\.bin\/hyperframes/)).toEqual(["hyperframes/catalog.ts"]);
  });
});
