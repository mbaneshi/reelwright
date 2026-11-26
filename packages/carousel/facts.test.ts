import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectFacts, FACTS, factKeys, resolveFacts, type Fact, type FactReader } from "./facts";

const ROOT = mkdtempSync(join(tmpdir(), "mytodo-facts-test-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const facts: Record<string, Fact> = {
  merged_prs: { kind: "count", value: 86, source: { en: "GitHub", fa: "گیت‌هاب" }, as_of: "2026-10-04" },
  first_commit: { kind: "date", value: "2026-09-13", source: { en: "git history", fa: "تاریخچه‌ی git" }, as_of: "2026-10-04" },
};
const cut = (text: string) => ({ slides: [{ blocks: [{ type: "lead", text }], alt: "an alt text" }] });
const input = (en: string, fa: string) => ({ slug: "s", langs: { en: cut(en), fa: cut(fa) } });
const textOf = (r: any, lang: "en" | "fa") => r.langs[lang].slides[0].blocks[0].text;

describe("factKeys", () => {
  test("lists each fact a spec's text refers to, once, whatever the field", () => {
    expect(factKeys(input("{{fact:merged_prs}} and {{fact:merged_prs.source}}", "{{fact:first_commit.as_of}}")).sort())
      .toEqual(["first_commit", "merged_prs"]);
  });
  test("a spec without tokens needs no facts", () => {
    expect(factKeys(input("plain", "ساده"))).toEqual([]);
  });
});

describe("resolveFacts", () => {
  test("EN: Latin digits, ISO dates, the English source label", () => {
    const r = resolveFacts(input("{{fact:merged_prs}} PRs · {{fact:merged_prs.source}} · {{fact:merged_prs.as_of}} · since {{fact:first_commit}}", "x"), facts);
    expect(textOf(r, "en")).toBe("86 PRs · GitHub · 2026-10-04 · since 2026-09-13");
  });
  test("FA: Persian digits, Jalali dates, the Persian source label", () => {
    const r = resolveFacts(input("x", "{{fact:merged_prs}} کار · {{fact:merged_prs.source}} · {{fact:merged_prs.as_of}} · از {{fact:first_commit}}"), facts);
    expect(textOf(r, "fa")).toBe("۸۶ کار · گیت‌هاب · ۱۲ مهر ۱۴۰۵ · از ۲۲ شهریور ۱۴۰۵");
  });
  test("leaves the input untouched", () => {
    const i = input("{{fact:merged_prs}}", "x");
    resolveFacts(i, facts);
    expect(textOf(i, "en")).toBe("{{fact:merged_prs}}");
  });
  test("an unknown field on a known fact is refused", () => {
    expect(() => resolveFacts(input("{{fact:merged_prs.colour}}", "x"), facts)).toThrow(/merged_prs\.colour/);
  });
});

describe("collectFacts", () => {
  const reader = (value: number | string, kind: Fact["kind"] = "count"): FactReader =>
    ({ kind, source: { en: "test", fa: "آزمون" }, read: async () => value });

  test("reads only the facts asked for, stamped with today's date", async () => {
    let calls = 0;
    const readers = { a: { ...reader(3), read: async () => (calls++, 3) }, b: reader(9) };
    const r = await collectFacts(["a"], { readers, today: "2026-10-04" });
    expect(r).toEqual({ ok: true, facts: { a: { kind: "count", value: 3, source: { en: "test", fa: "آزمون" }, as_of: "2026-10-04" } } });
    expect(calls).toBe(1);
  });
  test("an unknown key fails, naming it and the known ones", async () => {
    const r = await collectFacts(["nope"], { readers: { a: reader(1) } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/nope.*known: a/);
  });
  test("a source that can't be read fails, naming the fact — never a stale value", async () => {
    const readers = { a: { ...reader(1), read: async () => { throw new Error("gh: not logged in"); } } };
    const r = await collectFacts(["a"], { readers });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/a.*gh: not logged in/);
  });
  test("a count must be a non-negative integer and a date must be YYYY-MM-DD", async () => {
    expect((await collectFacts(["a"], { readers: { a: reader(-1) } })).ok).toBe(false);
    expect((await collectFacts(["a"], { readers: { a: reader("13/09/2026", "date") } })).ok).toBe(false);
  });
});

describe("the built-in readers, on a fixture repo", () => {
  const repo = join(ROOT, "repo");
  mkdirSync(join(repo, "docs", "superpowers", "specs"), { recursive: true });
  writeFileSync(join(repo, "ledger.jsonl"), '{"id":"d-001"}\n{"id":"d-002"}\n\n{"id":"d-003"}\n');
  for (const f of ["a.md", "b.md", "notes.txt"]) writeFileSync(join(repo, "docs", "superpowers", "specs", f), "x");

  test("decisions = non-blank lines of ledger.jsonl", async () => {
    expect(await FACTS.decisions!.read({ repoRoot: repo })).toBe(3);
  });
  test("specs = markdown files in docs/superpowers/specs", async () => {
    expect(await FACTS.specs!.read({ repoRoot: repo })).toBe(2);
  });
  test("first_commit = the date of the repo's earliest root commit", async () => {
    const git = (...a: string[]) => Bun.spawnSync(["git", "-C", repo, ...a], {
      env: { ...process.env, GIT_AUTHOR_DATE: "2026-09-13T10:00:00", GIT_COMMITTER_DATE: "2026-09-13T10:00:00" },
    });
    git("init", "-q");
    git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "root");
    expect(await FACTS.first_commit!.read({ repoRoot: repo })).toBe("2026-09-13");
  });
});
