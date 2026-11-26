// Shared helpers for the probe runner and live tests.
import { readFileSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { rr } from "../bridge.ts";
import { ensureFixtures } from "./fixtures.ts";

export const SCRATCH = "rr-scratch-107";
const PROBES = join(import.meta.dir, "..", "probes");

export function luaLiteral(v: unknown): string {
  if (v === null || v === undefined) return "nil";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `{${v.map(luaLiteral).join(",")}}`;
  return `{${Object.entries(v as Record<string, unknown>).map(([k, x]) => `[${JSON.stringify(k)}]=${luaLiteral(x)}`).join(",")}}`;
}

/** Run probes/<name>.lua with rr, SCRATCH, FIX and any extra globals in scope. */
/** Exports refuse to overwrite (and Lua has no os.remove), so mutation probes start from an empty dir. */
export function cleanExports(): void {
  const fx = ensureFixtures();
  rmSync(fx.exportDir, { recursive: true, force: true });
  mkdirSync(fx.exportDir, { recursive: true });
}

export function probe<T = unknown>(name: string, globals: Record<string, unknown> = {}, timeoutMs = 60_000) {
  const fx = ensureFixtures();
  const pre = [`SCRATCH=${luaLiteral(SCRATCH)}`, `FIX=${luaLiteral(fx)}`, ...Object.entries(globals).map(([k, v]) => `${k}=${luaLiteral(v)}`)].join("\n");
  return rr<T>(`${pre}\n${readFileSync(join(PROBES, `${name}.lua`), "utf8")}`, timeoutMs);
}
