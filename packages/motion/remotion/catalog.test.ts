// The data contract: the model supplies JSON props, these Zod schemas gate them, reviewed compositions render.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chartSchema } from "./comps/Chart";
import { captionsSchema } from "./comps/Captions";
import { longSchema, lowerThirdSchema, episodeSchema } from "./comps/Extras";
import { hookSchema } from "./comps/Hook";
import { loopSchema } from "./comps/Loop";
import { puppetSchema } from "./comps/Puppet";
import { slideSchema } from "./comps/Slide";
import { terminalSchema } from "./comps/Terminal";
import { formatSchema } from "./comps/Hook";
import captions from "./data/ep02-captions.json";

const dir = join(import.meta.dir, "props");
const schemaFor: Record<string, { safeParse: (v: unknown) => { success: boolean } }> = {
  chart: chartSchema, format: formatSchema, hook: hookSchema, long: longSchema, puppet: puppetSchema, slide: slideSchema,
};

describe("props files", () => {
  for (const f of readdirSync(dir)) {
    test(f, () => {
      const schema = schemaFor[f.split(/[-.]/)[0]!];
      expect(schema).toBeDefined();
      expect(schema!.safeParse(JSON.parse(readFileSync(join(dir, f), "utf8"))).success).toBe(true);
    });
  }
});

describe("schemas reject bad data", () => {
  const hook = JSON.parse(readFileSync(join(dir, "hook-ep02.json"), "utf8"));
  test("unknown key", () => expect(hookSchema.safeParse({ ...hook, script: "alert(1)" }).success).toBe(false));
  test("over-long title", () => expect(hookSchema.safeParse({ ...hook, title: "x".repeat(61) }).success).toBe(false));
  test("bad enum", () => expect(puppetSchema.safeParse({ pose: "dance", chip: "intro", caption: "", audioFromSec: 0 }).success).toBe(false));
  test("chart row bounds", () => expect(chartSchema.safeParse({ title: "t", note: "n", rows: [] }).success).toBe(false));
  test("format enum", () => expect(formatSchema.safeParse({ ...hook, format: "cinema" }).success).toBe(false));
  test("long repeats cap", () => expect(longSchema.safeParse({ repeats: 101, pill: "", title: "", next: "" }).success).toBe(false));
  test("captions range", () => expect(captionsSchema.safeParse({ combineMs: 50 }).success).toBe(false));
  test("lower third / episode / loop / terminal strict", () => {
    expect(lowerThirdSchema.safeParse({ name: "a", role: "b", x: 1 }).success).toBe(false);
    expect(episodeSchema.safeParse({ pill: "a", title: "b" }).success).toBe(false);
    expect(loopSchema.safeParse({}).success).toBe(false);
    expect(terminalSchema.safeParse({ command: "ls", lines: [{ at: 0, phase: "think", text: "x" }] }).success).toBe(false);
  });
});

test("EP02 word timings are ordered and non-overlapping", () => {
  expect(captions.length).toBe(27);
  for (let i = 0; i < captions.length; i++) {
    const c = captions[i]!;
    expect(c.endMs).toBeGreaterThan(c.startMs);
    if (i > 0) expect(c.startMs).toBeGreaterThanOrEqual(captions[i - 1]!.endMs);
  }
  expect(captions.at(-1)!.endMs).toBeLessThanOrEqual(44_360);
});

describe("render gate (registry)", () => {
  const { validateProps, schemas } = require("./comps/registry") as typeof import("./comps/registry");
  test("covers every registered composition", () => {
    const root = readFileSync(join(import.meta.dir, "CatalogRoot.tsx"), "utf8");
    const ids = [...root.matchAll(/id="(\w+)"/g)].map((m) => m[1]).sort();
    expect(Object.keys(schemas).sort()).toEqual(ids as string[]);
  });
  test("rejects unknown composition", () => expect(() => validateProps("Nope", {})).toThrow("unknown composition"));
  test("rejects what the Remotion CLI let through", () =>
    expect(() => validateProps("Hook", { pill: "a", title: "x".repeat(80), dir: "sideways" })).toThrow("invalid props"));
  test("passes valid props through", () =>
    expect(validateProps("Puppet", { pose: "wave", chip: "intro", caption: "سلام", audioFromSec: 0 })).toBeTruthy());
  test("prop-less composition", () => {
    expect(validateProps("LottieProbe", undefined)).toEqual({});
    expect(() => validateProps("LottieProbe", { a: 1 })).toThrow();
  });
});
