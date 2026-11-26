import { expect, test } from "bun:test";
import { validateDoc } from "../kinds";

const s = (score: number) => ({ score, reason: "because of the evidence" });
const base = () => ({
  scores: { hook: s(4), concept: s(4), flow: s(4), evidence: s(5), brand: s(4), clarity: s(4) },
  issues: [{ slide: 2, severity: "nit", problem: "slightly long head", fix: "cut two words" }],
  verdict: "pass",
});

test("a consistent pass validates with no flags", () => {
  expect(validateDoc("critique", base(), {})).toEqual({ ok: true, doc: expect.anything(), flags: [] });
});

test("revise raises the critic_revise flag", () => {
  const d = { ...base(), verdict: "revise" };
  expect(validateDoc("critique", d, {})).toEqual({ ok: true, doc: expect.anything(), flags: ["critic_revise"] });
});

test("pass with a score of 2 or less is overridden to revise — the rubric beats the verdict", () => {
  const d = base(); d.scores.hook = s(2);
  const r = validateDoc("critique", d, {});
  expect(r).toEqual({ ok: true, doc: expect.anything(), flags: ["critic_revise"] });
  expect(r.ok && (r.doc as any).verdict).toBe("revise");
});

test("pass with a block issue is overridden to revise", () => {
  const d = base(); d.issues.push({ slide: null, severity: "block", problem: "no hook at all", fix: "open with tension" });
  const r = validateDoc("critique", d, {});
  expect(r).toEqual({ ok: true, doc: expect.anything(), flags: ["critic_revise"] });
  expect(r.ok && (r.doc as any).verdict).toBe("revise");
});

test("revise with low scores validates and flags critic_revise", () => {
  const d = { ...base(), verdict: "revise" }; d.scores.concept = s(1);
  const r = validateDoc("critique", d, {});
  expect(r).toEqual({ ok: true, doc: expect.anything(), flags: ["critic_revise"] });
  expect(r.ok && (r.doc as any).verdict).toBe("revise");
});

test("scores must be integers 1–5 for all six rubric keys", () => {
  const d: any = base(); d.scores.hook = s(6);
  expect(validateDoc("critique", d, {}).ok).toBe(false);
  const m: any = base(); delete m.scores.brand;
  expect(validateDoc("critique", m, {}).ok).toBe(false);
});

test("reviseNote: null on pass; on revise it lists weak scores and non-nit issues for the maker", () => {
  const { getKind } = require("../kinds");
  const k = getKind("critique");
  expect(k.reviseNote(base())).toBeNull();
  const d = base(); d.verdict = "revise"; d.scores.hook = s(2);
  d.issues.push({ slide: 0, severity: "block", problem: "topic label", fix: "ask the reader's stake" });
  const note = k.reviseNote(d) as string;
  expect(note).toContain("hook 2/5");
  expect(note).toContain("[block] slide 0: topic label → ask the reader's stake");
  expect(note).not.toContain("slightly long head"); // the nit is left out
});
