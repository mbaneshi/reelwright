import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cameraAt, ffmpegExpr, inOut, load, localKeys, Storyboard, validate } from "./storyboard";

const here = import.meta.dir;
const SB_PATH = join(here, "../test-fixtures/screen-zoom-storyboard.json");
const raw = () => JSON.parse(readFileSync(SB_PATH, "utf8"));

describe("reframe storyboard (#350): privacy is validated before anything renders", () => {
  test("the approved session storyboard loads and passes every check", () => {
    const sb = load(SB_PATH);
    expect(validate(sb)).toContain("every key inside the card");
    expect(sb.camera.keys[0]!.t).toBe(sb.window.recommended.in);
  });
  test("an unapproved storyboard never parses", () => {
    expect(() => Storyboard.parse({ ...raw(), status: "awaiting-owner-approval" })).toThrow();
  });
  test("a camera key outside the allow-listed card is rejected", () => {
    const s = raw();
    s.camera.keys[3].x = 1500; // the terminal pane
    expect(() => validate(Storyboard.parse(s))).toThrow(/leaves the allowed card/);
  });
  test("a key that isn't 3:4 is rejected", () => {
    const s = raw();
    s.camera.keys[3].h = 600;
    expect(() => validate(Storyboard.parse(s))).toThrow(/3:4/);
  });
});

describe("one camera, two engines", () => {
  const sb = load(SB_PATH), w = sb.window.recommended, keys = localKeys(sb), fps = sb.source.fps;
  test("cameraAt hits every key exactly and holds where told to", () => {
    for (const k of keys) expect(cameraAt(keys, w.in, k.t - w.in)).toEqual({ x: k.x, y: k.y, w: k.w, h: k.h });
    const holdTo = keys.find((k, i) => i > 0 && k.ease === "hold")!, before = keys[keys.indexOf(holdTo) - 1]!;
    expect(cameraAt(keys, w.in, (before.t + holdTo.t) / 2 - w.in).x).toBe(before.x);
  });
  test("the ffmpeg expression equals cameraAt on every frame (perspective's `in` counts from 1)", () => {
    // Evaluate ffmpeg's expression syntax in JS: if/lte/lt/pow map one to one.
    const run = (expr: string, inVar: number) =>
      new Function("iff", "lte", "lt", "pow", "IN", `return ${expr.replaceAll("if(", "iff(").replaceAll("in", "IN")};`)(
        (c: boolean, a: number, b: number) => (c ? a : b), (a: number, b: number) => a <= b, (a: number, b: number) => a < b, Math.pow, inVar) as number;
    const exprs = { x: ffmpegExpr(keys, w.in, fps, "x", 2), w: ffmpegExpr(keys, w.in, fps, "w", 2) };
    const frames = Math.round((w.out - w.in) * fps);
    for (let n = 0; n < frames; n++) {
      const c = cameraAt(keys, w.in, n / fps);
      expect(Math.abs(run(exprs.x, n + 1) - c.x * 2)).toBeLessThan(0.01);
      expect(Math.abs(run(exprs.w, n + 1) - c.w * 2)).toBeLessThan(0.01);
    }
  });
  test("the HyperFrames template carries the same easing and interpolation lines", () => {
    const html = readFileSync(join(here, "../hyperframes/templates/reframe/index.html"), "utf8");
    expect(html).toContain("const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);");
    expect(html).toContain('const p = (t - a.t) / (b.t - a.t), e = b.ease === "inOut" ? inOut(p) : p;');
    expect(inOut(0)).toBe(0);
    expect(inOut(1)).toBe(1);
    expect(inOut(0.5)).toBe(0.5);
  });
});
