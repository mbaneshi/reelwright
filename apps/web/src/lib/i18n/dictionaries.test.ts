import { expect, test } from "bun:test";
import { en } from "./en";
import { fa } from "./fa";
import { fmt, formatDate, formatNumber, stageLabel, dictionaries } from "./index";

// TypeScript enforces fa's shape at edit time, but nothing runs tsc (bun test is the gate), so the
// same contract is checked here: identical key sets and identical {placeholders} per key (#391).
function flatten(o: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else Object.assign(out, flatten(v as Record<string, unknown>, key));
  }
  return out;
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("fa and en have identical key sets", () => {
  expect(Object.keys(flatten(fa)).sort()).toEqual(Object.keys(flatten(en)).sort());
});

test("every key uses the same placeholders in fa and en", () => {
  const f = flatten(fa), e = flatten(en);
  const bad = Object.keys(e).filter((k) => placeholders(e[k]!).join() !== placeholders(f[k] ?? "").join());
  expect(bad).toEqual([]);
});

test("no fa value is empty", () => {
  expect(Object.entries(flatten(fa)).filter(([, v]) => !v.trim()).map(([k]) => k)).toEqual([]);
});

test("fmt fills placeholders and leaves unknown ones visible", () => {
  expect(fmt("{n} calls of {m}", { n: 3 })).toBe("3 calls of {m}");
});

test("fa dates are Jalali with Persian digits; en stays Gregorian", () => {
  const d = new Date("2026-10-08T12:00:00Z");
  const f = formatDate("fa", d, { dateStyle: "long", timeZone: "UTC" });
  expect(f).toContain("۱۴۰۵"); // Jalali year for Oct 2026
  expect(f).toContain("مهر");
  expect(formatDate("en", d, { dateStyle: "long", timeZone: "UTC" })).toBe("8 October 2026");
  expect(formatNumber("fa", 1234.5)).toBe("۱٬۲۳۴٫۵");
});

test("stageLabel translates known keys and falls back to the raw key", () => {
  expect(stageLabel(dictionaries.fa, "candidates")).toBe("گزینه‌های داستان");
  expect(stageLabel(dictionaries.fa, "brand_new_stage")).toBe("brand_new_stage");
});

test("document field labels and per-text direction (#394)", async () => {
  const { fieldLabel, textDir } = await import("./fields");
  expect(fieldLabel("fa", "surprise")).toBe("غافلگیری");
  expect(fieldLabel("fa", "someNewKey")).toBe("someNewKey");
  expect(fieldLabel("en", "surprise")).toBe("surprise");
  expect(textDir("Physarum polycephalum سلولی تنها است.")).toBe("rtl");
  expect(textDir("Reid et al. 2012, PNAS")).toBe("ltr");
});
