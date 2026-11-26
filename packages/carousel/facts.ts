// Proof facts (#210): numbers on a slide come from their source at render time, never from a hand.
// A spec's text refers to a fact with a token, resolved per language before validate_params:
//   {{fact:merged_prs}}         the value   (EN: 86, 2026-09-13 · FA: ۸۶, ۲۲ شهریور ۱۴۰۵)
//   {{fact:merged_prs.source}}  where it came from, in that language
//   {{fact:merged_prs.as_of}}   the day it was read
// A fact that can't be read fails the job; there is no fallback to an old value.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Lang } from "./spec";

export type Fact = {
  kind: "count" | "date";
  /** A count, or a date as YYYY-MM-DD. */
  value: number | string;
  source: Record<Lang, string>;
  /** The day the fact was read, YYYY-MM-DD. */
  as_of: string;
};
export type FactContext = { repoRoot: string };
export type FactReader = Pick<Fact, "kind" | "source"> & { read: (ctx: FactContext) => Promise<number | string> };

const sh = (cwd: string, ...cmd: string[]) => {
  const r = Bun.spawnSync(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`${cmd.slice(0, 3).join(" ")}: ${r.stderr.toString().trim() || `exit ${r.exitCode}`}`);
  return r.stdout.toString().trim();
};

const PR_LIMIT = 5000;

/** Adding a fact = adding an entry here. */
export const FACTS: Record<string, FactReader> = {
  merged_prs: {
    kind: "count", source: { en: "GitHub", fa: "گیت‌هاب" },
    read: async ({ repoRoot }) => {
      const n = Number(sh(repoRoot, "gh", "pr", "list", "--state", "merged", "--limit", String(PR_LIMIT), "--json", "number", "-q", "length"));
      if (n >= PR_LIMIT) throw new Error(`${n} merged PRs reaches the --limit; raise PR_LIMIT`);
      return n;
    },
  },
  decisions: {
    kind: "count", source: { en: "decision log", fa: "دفتر تصمیم‌ها" },
    read: async ({ repoRoot }) => readFileSync(join(repoRoot, "ledger.jsonl"), "utf8").split("\n").filter((l) => l.trim()).length,
  },
  specs: {
    kind: "count", source: { en: "design specs", fa: "سندهای طراحی" },
    read: async ({ repoRoot }) => readdirSync(join(repoRoot, "docs", "superpowers", "specs")).filter((f) => f.endsWith(".md")).length,
  },
  first_commit: {
    kind: "date", source: { en: "git history", fa: "تاریخچه‌ی git" },
    read: async ({ repoRoot }) => {
      const roots = sh(repoRoot, "git", "rev-list", "--max-parents=0", "HEAD").split("\n");
      return roots.map((sha) => sh(repoRoot, "git", "show", "-s", "--format=%ad", "--date=short", sha)).sort()[0]!;
    },
  },
};

const TOKEN = /\{\{fact:([a-z0-9_]+)(?:\.([a-z_]+))?\}\}/g;

/** Walk every string under langs.<lang>, handing each to `fn` with its language. */
function mapLangStrings(input: any, fn: (s: string, lang: Lang) => string): any {
  const walk = (v: any, lang: Lang): any =>
    typeof v === "string" ? fn(v, lang)
    : Array.isArray(v) ? v.map((x) => walk(x, lang))
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, lang)]))
    : v;
  if (!input || typeof input !== "object" || !input.langs || typeof input.langs !== "object") return input;
  const langs = Object.fromEntries(Object.entries(input.langs).map(([l, cut]) => [l, walk(cut, l as Lang)]));
  return { ...input, langs };
}

/** The fact keys a spec's text refers to. */
export function factKeys(input: unknown): string[] {
  const keys = new Set<string>();
  mapLangStrings(input, (s) => {
    for (const m of s.matchAll(TOKEN)) keys.add(m[1]!);
    return s;
  });
  return [...keys];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const faDigits = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const jalali = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function formatDate(iso: string, lang: Lang) {
  return lang === "fa" ? jalali.format(new Date(`${iso}T12:00:00Z`)) : iso;
}
function formatValue(f: Fact, lang: Lang) {
  if (f.kind === "date") return formatDate(String(f.value), lang);
  return lang === "fa" ? faDigits.format(Number(f.value)) : String(f.value);
}

/** Replace every token with its fact, formatted for the language it sits in. Pure; throws on a
 *  token it can't fill (collectFacts has already refused unknown keys). */
export function resolveFacts(input: unknown, facts: Record<string, Fact>): unknown {
  return mapLangStrings(input, (s, lang) =>
    s.replace(TOKEN, (tok, key: string, field?: string) => {
      const f = facts[key];
      if (!f) throw new Error(`${tok}: no such fact`);
      if (!field) return formatValue(f, lang);
      if (field === "source") return f.source[lang];
      if (field === "as_of") return formatDate(f.as_of, lang);
      throw new Error(`${tok}: unknown field "${key}.${field}" (value, .source or .as_of)`);
    }));
}

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Read the named facts from their sources. Any failure names the fact and stops. */
export async function collectFacts(
  keys: string[],
  opts: { readers?: Record<string, FactReader>; repoRoot?: string; today?: string } = {},
): Promise<{ ok: true; facts: Record<string, Fact> } | { ok: false; error: string }> {
  const readers = opts.readers ?? FACTS;
  const unknown = keys.filter((k) => !readers[k]);
  if (unknown.length) return { ok: false, error: `unknown fact(s): ${unknown.join(", ")} — known: ${Object.keys(readers).join(", ")}` };
  const as_of = opts.today ?? localToday();
  const ctx = { repoRoot: opts.repoRoot ?? join(import.meta.dir, "..", "..") };
  const facts: Record<string, Fact> = {};
  for (const key of keys) {
    const r = readers[key]!;
    let value: number | string;
    try {
      value = await r.read(ctx);
    } catch (e) {
      return { ok: false, error: `fact ${key} couldn't be read: ${(e as Error).message}` };
    }
    if (r.kind === "count" && !(Number.isInteger(value) && (value as number) >= 0)) return { ok: false, error: `fact ${key}: "${value}" isn't a count` };
    if (r.kind === "date" && !(typeof value === "string" && DATE.test(value))) return { ok: false, error: `fact ${key}: "${value}" isn't a YYYY-MM-DD date` };
    facts[key] = { kind: r.kind, value, source: r.source, as_of };
  }
  return { ok: true, facts };
}
