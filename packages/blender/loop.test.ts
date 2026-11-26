import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { brandDir } from "@reelwright/media";

// The `loop` template (#282): params from labels only, colours from brand tokens v3, and a
// preview render that meets the shared media contract. Renders go to a throwaway root.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-loop-test-"));
process.env.MYTODO_RENDER_DIR = join(ROOT, "renders");
const { findBlender, pixelAt, renderTemplate } = await import("./client");
const { conformance } = await import("@reelwright/media");
const { schema, BRAND } = await import("./templates/loop");
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const CACHE = process.env.MYTODO_BLENDER_CACHE ?? join(homedir(), ".cache/mytodo-blender");
const canRender = Boolean(findBlender()) && existsSync(join(CACHE, "pydeps")) && existsSync(join(CACHE, "fonts", "Inter-w600.ttf"));
const tokens = JSON.parse(readFileSync(join(brandDir(), "tokens.json"), "utf8"));
const strip = (h: string) => h.replace(/^#/, "").toUpperCase();

describe("loop params", () => {
  test("defaults are the EP02 labels from the source docs, with colours from tokens v3", () => {
    // how-claude-code-works.md: "gather context, take action, and verify results"
    const p = schema.parse({});
    expect([p.top, p.center, p.left, p.right, p.repeat, p.exit]).toEqual(["GATHER CONTEXT", "TASK", "TAKE ACTION", "VERIFY RESULTS", "REPEAT", "DONE"]);
    expect(p.background).toBe(strip(tokens.neutrals.ink));
    expect(p.accent).toBe(strip(tokens.accent.gold));
    expect(p.card).toBe(strip(tokens.neutrals.ink2));
    expect(p.text).toBe(strip(tokens.neutrals.text));
    expect(p.ring_top).toEqual(tokens.ring.edge.top.stops.map((x: string) => strip(x.split(" ")[0])));
    expect(p.wash.map((w: { hex: string }) => w.hex)).toEqual([
      strip(tokens.wash.page.glows.find((g: any) => g.hue === "intro").hex),
      strip(tokens.wash.page.glows.find((g: any) => g.hue === "fusion").hex),
    ]);
    expect(BRAND.background).toBe("1A1A1A");
  });

  test("an alternate loop is only data", () => {
    const p = schema.parse({ top: "plan", center: "Goal", left: "work", right: "check", repeat: "retry", exit: "condition met" });
    expect([p.top, p.center, p.left, p.right, p.repeat, p.exit]).toEqual(["PLAN", "GOAL", "WORK", "CHECK", "RETRY", "CONDITION MET"]);
  });

  test("colours can't be set by the caller, and nothing outside the labels is accepted", () => {
    expect(schema.safeParse({ accent: "FF0000" }).success).toBe(false);
    expect(schema.safeParse({ script: "import os" }).success).toBe(false);
  });

  test("labels are Latin, short and non-empty (Persian stays an overlay in the edit, #119)", () => {
    expect(schema.safeParse({ top: "فکر" }).success).toBe(false);
    expect(schema.safeParse({ top: "A VERY LONG LABEL" }).success).toBe(false); // 17 > 16
    expect(schema.safeParse({ right: "VERIFY RESULTS" }).success).toBe(true); // wraps to two lines in its column
    expect(schema.safeParse({ exit: "   " }).success).toBe(false);
  });

  test("timing and format are bounded", () => {
    expect(schema.safeParse({ laps: 0 }).success).toBe(false);
    expect(schema.safeParse({ duration_s: 30 }).success).toBe(false);
    expect(schema.safeParse({ aspect: "16:9" }).success).toBe(false);
  });
});

describe.skipIf(!canRender)("loop render (preview)", () => {
  test("meets the media contract, with exact ink corners", async () => {
    const r = await renderTemplate("loop", {}, { preview: true });
    if (!r.ok) throw new Error(`${r.stage}: ${r.error}\n${r.log_tail ?? ""}`);
    expect(conformance(r)).toEqual([]);
    expect(await pixelAt(r.outputs[0].path, 2, 2)).toBe(BRAND.background);
    expect(r.info.label_cap_px).toBe(44);
    expect(r.info.label_lines).toEqual({ top: 1, left: 2, right: 2 }); // the default labels wrap in the columns
  }, 120_000);

  test("the same params render the same poster bytes", async () => {
    const a = await renderTemplate("loop", { exit: "Done" }, { preview: true, force: true });
    if (!a.ok) throw new Error(a.error);
    const first = readFileSync(a.outputs[0].path);
    const b = await renderTemplate("loop", { exit: "Done" }, { preview: true, force: true });
    if (!b.ok) throw new Error(b.error);
    expect(Buffer.compare(first, readFileSync(b.outputs[0].path))).toBe(0);
  }, 180_000);
});
