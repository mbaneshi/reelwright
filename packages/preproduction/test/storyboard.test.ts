import { expect, test } from "bun:test";
import { validateDoc } from "../kinds";
import { storyboardErrors } from "../kinds/storyboard";

const research = { facts: [{ id: "f1" }, { id: "f2" }] };
const slide = (index: number, job: string, device: string, head = "Short head", factIds: string[] = []) =>
  ({ index, job, device, copy: { en: { head }, fa: { head: "سرتیتر کوتاه" } }, factIds });
const good = () => ({
  format: "carousel", aspect: "4:5", concept: "AI answers replace link lists, so being cited is the new rank.", chip: "edit",
  slides: [
    slide(0, "hook", "title-hook", "Your customer asked AI. Were you named?"),
    slide(1, "tension", "ai-answer-card"),
    slide(2, "proof", "stat-vs-stat", "Cited brands got 35% more clicks", ["f1"]),
    slide(3, "how", "checklist"),
    slide(4, "cta", "cta-card", "Next: Part 2 of 6"),
  ],
  caption: { en: "Caption", fa: "کپشن" },
  hashtags: { en: ["#GEO", "#AISearch", "#SEO"], fa: ["#سئو", "#هوش_مصنوعی", "#جستجو"] },
});

test("a well-formed storyboard passes schema and every hard check", () => {
  const r = validateDoc("storyboard", good(), { research });
  expect(r).toEqual({ ok: true, doc: expect.anything(), flags: [] });
});

test("(a) the first slide must be the hook and the last the cta", () => {
  const d = good(); d.slides[0].job = "proof";
  expect(storyboardErrors(d as any, research).join()).toContain("hook");
  const e = good(); e.slides[4].job = "recap";
  expect(storyboardErrors(e as any, research).join()).toContain("cta");
});

test("(b) heads over the word limit fail, per language", () => {
  const d = good(); d.slides[1].copy.en.head = "one two three four five six seven eight nine ten eleven twelve thirteen";
  expect(storyboardErrors(d as any, research).join()).toMatch(/slide 1.*en head.*13 words/);
});

test("(c) a number without a fact id fails — Latin and Persian digits alike", () => {
  const d = good(); d.slides[3].copy.en.head = "Ask 5 questions";
  expect(storyboardErrors(d as any, research).join()).toMatch(/slide 3.*number.*factIds/);
  const p = good(); p.slides[3].copy.fa.head = "۳۵٪ بیشتر";
  expect(storyboardErrors(p as any, research).join()).toMatch(/slide 3.*number.*factIds/);
});

test("(c) series markers and the cta slide are exempt; unknown fact ids fail", () => {
  const d = good(); d.slides[1].copy.en.head = "GEO from zero 1/6";
  expect(storyboardErrors(d as any, research)).toEqual([]);
  const u = good(); u.slides[2].factIds = ["f9"];
  expect(storyboardErrors(u as any, research).join()).toContain('unknown fact id "f9"');
});

test("(d) adjacent slides cannot repeat a device; stats cover at most half", () => {
  const d = good(); d.slides[2].device = "ai-answer-card";
  expect(storyboardErrors(d as any, research).join()).toMatch(/slides 1 and 2.*ai-answer-card/);
  const s = good(); s.slides[1].device = "big-stat"; s.slides[3].device = "big-stat";
  expect(storyboardErrors(s as any, research).join()).toMatch(/stat devices on 3 of 5/);
});

test("(e) Instagram hashtags must be 3–5 per language", () => {
  const d = good(); d.hashtags.en = ["#a", "#b", "#c", "#d", "#e", "#f"];
  expect(storyboardErrors(d as any, research).join()).toMatch(/en hashtags: 6.*3–5/);
});

test("(f) indexes must run 0..n-1 and the concept must be one short sentence", () => {
  const d = good(); d.slides[2].index = 7;
  expect(storyboardErrors(d as any, research).join()).toContain("indexes");
  const c = good(); c.concept = Array(26).fill("word").join(" ");
  expect(storyboardErrors(c as any, research).join()).toContain("concept");
});

test("schema rejects devices, jobs and chips outside the closed lists", () => {
  const d: any = good(); d.slides[1].device = "infographic";
  expect(validateDoc("storyboard", d, { research }).ok).toBe(false);
  const c: any = good(); c.chip = "mint";
  expect(validateDoc("storyboard", c, { research }).ok).toBe(false);
});

test("references needs 6–20 items and 3–8 patterns", () => {
  const item = { source: "https://instagram.com/p/x", platform: "instagram", hook: "h", device: "big-stat", whyItWorks: "w" };
  expect(validateDoc("references", { format: "carousel", items: Array(6).fill(item), patterns: ["a", "b", "c"] }, {}).ok).toBe(true);
  expect(validateDoc("references", { format: "carousel", items: Array(5).fill(item), patterns: ["a", "b", "c"] }, {}).ok).toBe(false);
});

test("(c) Arabic-Indic digits in fa copy count as numbers", () => {
  const d = good(); d.slides[3].copy.fa.head = "٣٥٪ بیشتر";
  expect(storyboardErrors(d as any, research).join()).toMatch(/slide 3.*number.*factIds/);
});

test("(c) a number only in body (not head) still needs factIds", () => {
  const d: any = good(); d.slides[3].copy.en.body = "Ask 5 questions";
  expect(storyboardErrors(d, research).join()).toMatch(/slide 3.*number.*factIds/);
});
