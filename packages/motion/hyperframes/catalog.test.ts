import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FORMATS, SCHEMAS, fillDuration, rmsEnvelope, toVariables, validateRows, type TemplateName } from "./catalog";

const here = import.meta.dir;
const templates = Object.keys(SCHEMAS) as TemplateName[];

describe("rows: the model supplies data, Zod decides", () => {
  test("every example row file validates against its template's schema", () => {
    for (const t of templates) {
      const file = join(here, "rows", `${t}.json`);
      expect(existsSync(file)).toBe(true);
      expect(validateRows(t, JSON.parse(readFileSync(file, "utf8"))).length).toBeGreaterThan(0);
    }
  });
  const hook = { name: "x", title: "یک جمله، چند قدم؟", label: "قسمت ۲" };
  test("unknown keys are rejected (strict objects)", () => {
    expect(() => validateRows("hook", [{ ...hook, html: "<b>" }])).toThrow();
  });
  test("markup, script URLs and placeholders are rejected in text", () => {
    for (const title of ["<img src=x onerror=alert(1)>", "javascript:alert(1)", "__DURATION__", "{{W}}"]) expect(() => validateRows("hook", [{ ...hook, title }])).toThrow();
  });
  test("tokens and enums are closed sets, never free values", () => {
    expect(() => validateRows("hook", [{ ...hook, accent: "#ff0000" }])).toThrow();
    expect(() => validateRows("puppet", [{ name: "p", pose: "dance", bg: "gold", line: "سلام", envelope: "0123", audio: "a.wav", seconds: 2 }])).toThrow();
  });
  test("a puppet row can only name a bare .wav, not a path", () => {
    const p = { name: "p", pose: "point", bg: "teal", line: "سلام", envelope: "0123", seconds: 2 };
    expect(validateRows("puppet", [{ ...p, audio: "puppet-1.wav" }]).length).toBe(1);
    expect(() => validateRows("puppet", [{ ...p, audio: "../../etc/x.wav" }])).toThrow();
  });
  test("batches are bounded (1..50 rows)", () => {
    expect(() => validateRows("hook", [])).toThrow();
    expect(() => validateRows("hook", Array.from({ length: 51 }, () => hook))).toThrow();
  });
});

describe("templates: reviewed HTML, one runner-written value", () => {
  test("fillDuration writes only a validated number", () => {
    expect(fillDuration('data-duration="__DURATION__"', 4.5)).toBe('data-duration="4.5"');
    expect(fillDuration("<div></div>", undefined)).toBe("<div></div>");
    expect(() => fillDuration("__DURATION__", "4")).toThrow();
    expect(() => fillDuration("__DURATION__", -1)).toThrow();
  });
  test("each template declares exactly the variables its schema allows (strict-variables lines up)", () => {
    for (const t of templates) {
      const html = readFileSync(join(here, "templates", t, FORMATS.portrait), "utf8");
      const decl = JSON.parse(html.match(/data-composition-variables='([^']*)'/)![1]) as { id: string; type: string; options?: unknown[] }[];
      const keys = Object.keys(SCHEMAS[t].shape).filter((k) => k !== "name").sort();
      expect(`${t}: ${decl.map((d) => d.id).sort().join(",")}`).toBe(`${t}: ${keys.join(",")}`);
      // enum options must be {value,label} objects — bare strings make --strict-variables fail
      for (const d of decl) if (d.type === "enum") for (const o of d.options!) expect(typeof o).toBe("object");
    }
  });
  test("toVariables drops our name and sends structured fields as JSON strings", () => {
    expect(toVariables({ name: "n", title: "t", rows: [{ label: "a", value: 1 }], index: 2 })).toEqual({ title: "t", rows: '[{"label":"a","value":1}]', index: 2 });
  });
});

describe("puppet: mouth envelope from the voice", () => {
  test("silence is all zeros, one digit per frame", () => {
    expect(rmsEnvelope(new Float32Array(24000), 24000, 30)).toBe("0".repeat(30));
  });
  test("loud frames reach 9, quiet ones stay low", () => {
    const s = new Float32Array(24000);
    for (let i = 0; i < 12000; i++) s[i] = Math.sin(i / 5) * 0.8; // first half loud
    for (let i = 12000; i < 24000; i++) s[i] = Math.sin(i / 5) * 0.08; // second half quiet
    const env = rmsEnvelope(s, 24000, 30);
    expect(env.length).toBe(30);
    expect(env[0]).toBe("9");
    expect(Number(env[29])).toBeLessThanOrEqual(1);
  });
});

describe("captions.js paging (shared by the captions and episode templates)", () => {
  const root: { HFCaptions?: { paginate: (w: { w: string }[], max?: number) => { w: string }[][] } } = {};
  new Function("window", readFileSync(join(here, "shared/captions.js"), "utf8"))(root);
  const W = (s: string) => s.split(" ").map((w) => ({ w, s: 0, e: 0 }));
  test("pages break after sentence punctuation and at 5 words", () => {
    const pages = root.HFCaptions!.paginate(W("یک جمله به Claude Code می‌دی؛ پشتش چند قدم اتفاق می‌افته؟"));
    expect(pages.map((p) => p.map((w) => w.w).join(" "))).toEqual(["یک جمله به Claude Code می‌دی؛", "پشتش چند قدم اتفاق می‌افته؟"]);
    expect(pages.every((p) => p.length <= 6)).toBe(true);
  });
  test("a one-word page is folded into the page before it", () => {
    const pages = root.HFCaptions!.paginate(W("الف ب پ ت ث ج"));
    expect(pages.map((p) => p.length)).toEqual([6]);
  });
});
