import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AnimationSpec } from "./spec";
import { ease, expectedManifest, sampleFrames, trackAt } from "./manifest";
import { luaLongString, template } from "./run";
import { bridgeStatus, runLua, withModules } from "../bridge";

const hook = JSON.parse(readFileSync(join(import.meta.dir, "specs/ep02-hook.json"), "utf8"));
const clone = () => JSON.parse(JSON.stringify(hook));

describe("AnimationSpec v0", () => {
  test("the EP02 hook spec is valid", () => {
    expect(AnimationSpec.safeParse(hook).success).toBe(true);
  });
  test("rejects unknown keys anywhere", () => {
    const s = clone(); s.layers[1].onload = "x";
    expect(AnimationSpec.safeParse(s).success).toBe(false);
    const t = clone(); t.extra = 1;
    expect(AnimationSpec.safeParse(t).success).toBe(false);
  });
  test("rejects free hex colours: only brand tokens", () => {
    const s = clone(); s.layers[1].color = "#ff0000";
    expect(AnimationSpec.safeParse(s).success).toBe(false);
  });
  test("rejects code-like text", () => {
    for (const bad of ["a; b", "x = 1", "]] .. evil .. [[", "${x}", "<script>"]) {
      const s = clone(); s.layers[2].text = bad;
      expect(AnimationSpec.safeParse(s).success).toBe(false);
    }
  });
  test("rejects draw_on on text, stagger of unknown ids, tweens past the last frame", () => {
    const a = clone(); a.layers[2].motion = [{ preset: "draw_on", from_frame: 0, to_frame: 10 }];
    expect(AnimationSpec.safeParse(a).success).toBe(false);
    const b = clone(); b.layers[0].motion[0].of = ["nope"];
    expect(AnimationSpec.safeParse(b).success).toBe(false);
    const c = clone(); c.layers[1].motion[0].to_frame = 200;
    expect(AnimationSpec.safeParse(c).success).toBe(false);
  });
});

describe("the fixed template", () => {
  test("long-string delimiter never occurs in the payload", () => {
    const payload = 'x ]] y ]=] z ]==]';
    const s = luaLongString(payload);
    expect(s.startsWith("[===[")).toBe(true);
    expect(s.slice(5, -5)).toBe(payload);
  });
  test("only the JSON argument varies", () => {
    const a = template("run", { spec: hook, timeline: "fx-1" }), b = template("run", { spec: { ...hook, layers: [] }, timeline: "fx-2" });
    const strip = (s: string) => s.replace(/\[(=+)\[[\s\S]*\]\1\]/, "<JSON>");
    expect(strip(a)).toBe(strip(b));
    expect(strip(a)).toMatch(/return rr\.fusion_kit\.run\(<JSON>\)$/);
  });
});

describe("expected manifest", () => {
  test("easing endpoints and overshoot", () => {
    for (const e of Object.values(ease)) { expect(e(0)).toBeCloseTo(0, 9); expect(e(1)).toBeCloseTo(1, 9); }
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => ease.back(i / 100)))).toBeGreaterThan(1.05);
  });
  test("sample frames step 2 and end on the last frame", () => {
    expect(sampleFrames(0, 5)).toEqual([0, 2, 4, 5]);
    expect(sampleFrames(8, 8)).toEqual([8]);
  });
  test("EP02 hook: 27 nodes plus MediaOut1, staggered pop starts at frame 8 and holds 0.7 before", () => {
    const { nodes, top } = expectedManifest(AnimationSpec.parse(hook));
    expect(nodes.size).toBe(27);
    expect(top).toBe("title_merge");
    const size = nodes.get("title_xf")!.anim.Size;
    expect(size.from).toBe(8);
    expect(trackAt(size, 0)).toBeCloseTo(0.7, 9);
    expect(trackAt(size, 26)).toBeCloseTo(1, 9);
    expect(nodes.get("pill_merge")!.anim.Blend).toBeDefined();
    expect(nodes.get("title_in")!.wires).toEqual({ Background: "title_text", Foreground: "title_segm5" });
  });
});

describe("live: json.lua decodes in Resolve (skips when the bridge is down)", async () => {
  const alive = (await bridgeStatus()).alive;
  test.skipIf(!alive)("unicode, escapes, nesting round-trip", async () => {
    const v = { a: "یک جمله، چند قدم؟", b: 'q"\\/\n\t', c: [1, 2.5, -3e2, true, false], d: { e: [] } };
    const r = await runLua<typeof v>(withModules(`local d = rr.json.decode(${luaLongString(JSON.stringify(v))}); d.d.e = nil; return d`), 20_000);
    expect(r.ok).toBe(true);
    expect(r.result.a).toBe(v.a);
    expect(r.result.b).toBe(v.b);
    expect(r.result.c).toEqual(v.c);
  });
  test.skipIf(!alive)("the kit rejects a spec that bypasses Zod (defence in depth)", async () => {
    const bad = clone(); bad.layers[1].color = "ff0000";
    const r = await runLua(template("run", { spec: bad, timeline: "fx-0bad" }), 20_000);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r.error)).toContain("brand token");
  });
});
