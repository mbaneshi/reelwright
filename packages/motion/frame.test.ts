import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AnimationSpec } from "../resolve/fusion/spec";
import { expectedManifest, trackAt } from "../resolve/fusion/manifest";
import { H, layout, stateAt, tracks } from "./frame";

const spec = AnimationSpec.parse(JSON.parse(readFileSync(join(import.meta.dir, "../resolve/fusion/specs/ep02-hook.json"), "utf8")));

describe("frame.ts motion = Fusion's expected tracks", () => {
  // Fusion keys every 2 frames and blends linearly between keys, so the two agree exactly ON its keys.
  const exp = expectedManifest(spec).nodes;
  const fusion = (node: string, input: string, f: number) => trackAt(exp.get(node)!.anim[input], f);
  const keyFrames = (node: string, input: string) => [...exp.get(node)!.anim[input].keys.keys()];

  test("pill fade (Merge.Blend)", () => {
    for (const f of keyFrames("pill_merge", "Blend")) expect(stateAt(spec, f).pill.opacity).toBeCloseTo(fusion("pill_merge", "Blend", f) as number, 9);
  });
  test("pill rise (Merge.Center y, in frame heights)", () => {
    for (const f of keyFrames("pill_merge", "Center")) {
      const [, y] = fusion("pill_merge", "Center", f) as [number, number];
      expect(stateAt(spec, f).pill.dy).toBeCloseTo((0.5 - y) * H, 6);
    }
  });
  test("stagger: pill pops at 0–18, title at 8–26 (Transform.Size)", () => {
    for (const id of ["pill", "title"]) for (const f of keyFrames(`${id}_xf`, "Size")) expect(stateAt(spec, f)[id].scale).toBeCloseTo(fusion(`${id}_xf`, "Size", f) as number, 9);
    const t = tracks(spec).filter((x) => x.prop === "scale").map((x) => [x.id, x.f0, x.f1]);
    expect(t).toEqual([["pill", 0, 18], ["title", 8, 26]]);
  });
  test("scale_pop overshoots then settles to 1", () => {
    const s = Array.from({ length: 90 }, (_, f) => stateAt(spec, f).title.scale);
    expect(Math.max(...s)).toBeGreaterThan(1.01);
    expect(s[89]).toBe(1);
  });
});

describe("layout", () => {
  test("pill box sits on the spec centre; Persian label sets an RTL paragraph", () => {
    const pill = layout(spec).find((n) => n.id === "pill")!;
    expect(parseFloat(pill.css.left) + parseFloat(pill.css.width) / 2).toBeCloseTo(540, 6);
    expect(parseFloat(pill.css.top) + parseFloat(pill.css.height) / 2).toBeCloseTo((1 - 0.905) * H, 6);
    expect(pill.textCss!.direction).toBe("rtl");
  });
  test("display text reaches the page only as text, never markup", () => {
    // The Zod schema already rejects < > { } etc.; adapters set textContent / JSX children, not HTML.
    expect(() => AnimationSpec.parse({ ...spec, layers: [{ ...spec.layers[2], text: "<img src=x onerror=1>" }] })).toThrow();
  });
});
