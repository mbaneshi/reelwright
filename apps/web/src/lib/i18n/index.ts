import { en } from "./en";
import { fa } from "./fa";
import type { Dict } from "./types";

// UI chrome i18n (#391): two typed dictionaries, no library. Locale lives in the `lang` cookie
// (default fa); server code reads it via ./server.ts, client components via ./client.tsx. Dates and
// numbers go through Intl: Jalali calendar + Persian digits for fa, en-GB for en.
export type { Dict };
export const LOCALES = ["fa", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fa";
export const LOCALE_COOKIE = "lang";

export const dictionaries: Record<Locale, Dict> = { fa, en };

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);
export const dirOf = (locale: Locale): "rtl" | "ltr" => (locale === "fa" ? "rtl" : "ltr");

/** Fill `{name}` placeholders. Unknown placeholders stay visible rather than vanish. */
export function fmt(s: string, vars: Record<string, string | number> = {}): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

const INTL: Record<Locale, string> = { fa: "fa-IR-u-ca-persian", en: "en-GB" };

export function formatDate(locale: Locale, d: Date | string | number, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }): string {
  return new Intl.DateTimeFormat(INTL[locale], opts).format(new Date(d));
}

export function formatNumber(locale: Locale, n: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-GB", opts).format(n);
}

/** A stage key's label, falling back to the raw key for a stage the dictionary doesn't know. */
export function stageLabel(t: Dict, key: string): string {
  return (t.stages as Record<string, string>)[key] ?? key;
}

/** A run status's label, falling back to the raw status with underscores as spaces. */
export function statusLabel(t: Dict, status: string): string {
  return (t.status as Record<string, string>)[status] ?? status.replace(/_/g, " ");
}

export function gateLabel(t: Dict, gate: string): string {
  return (t.gates as Record<string, string>)[gate] ?? gate;
}

/** A registry row's label: the registry's own label in en; the fa translation when there is one. */
export function domainLabel(locale: Locale, t: Dict, key: string, registryLabel: string): string {
  return locale === "en" ? registryLabel : ((t.domains as Record<string, string>)[key] ?? registryLabel);
}

export function recipeLabel(t: Dict, key: string, fallback: string): string {
  return (t.recipes as Record<string, string>)[key] ?? fallback;
}

/** Map the preproduction engine's English errors we know onto the dictionary; pass the rest through. */
export function engineError(t: Dict, message: string): string {
  if (/run is busy/i.test(message)) return t.errors.runBusy;
  if (/^no run\b|no such run/i.test(message)) return t.errors.noSuchRun;
  return message;
}
