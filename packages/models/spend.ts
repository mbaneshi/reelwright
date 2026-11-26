import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dataRoot as resolveDataRoot, rwEnv } from "@reelwright/media";
import { homedir } from "node:os";
import { join } from "node:path";
import { avalaiKey, AVALAI_USER_URL } from "./avalai";

// Spend log + budget guard (issue #232). Append-only JSONL per month under the media root (d-010):
//   <data dir>/spend/avalai-YYYY-MM.jsonl
// Three record types, never rewritten:
//   call   — one AvalAI request: job, model, avalai-request-id, token usage, estimated units
//   cost   — the exact units for a request id, read later from POST /user/v1/transactions/lookup
//   alert  — a Telegram alert already sent for (month, threshold), so it's sent once
// The month's spend is exact cost where reconciled, estimate otherwise.

export type CallRecord = {
  type: "call"; ts: string; job: string; model: string; request_id: string | null;
  usage: { input?: number; output?: number }; estimate_units: number | null;
  /** Who served it. Absent on records written before #266: those are all AvalAI. */
  provider?: "avalai" | "ollama" | "claude-cli";
  /** The model the provider reports having used, when it differs or is known (#266): catches
   *  silent swaps such as AvalAI's announced deepseek-v4-pro → deepseek-v4.1-flash redirect. */
  model_answered?: string;
  /** Wall time of the call, request to finish. */
  ms?: number;
  /** Cost that isn't billed to the AvalAI budget (claude CLI subscription "cost", local Ollama). */
  notional?: boolean;
};
export type CostRecord = { type: "cost"; ts: string; request_id: string; units: number };
export type AlertRecord = { type: "alert"; ts: string; month: string; threshold: number; ratio: number };
export type SpendRecord = CallRecord | CostRecord | AlertRecord;

export type Env = Record<string, string | undefined>;
export type SpendDeps = {
  env?: Env;
  now?: () => Date;
  fetch?: typeof fetch;
  /** Sends one alert line to the owner; resolves on success. */
  notify?: (text: string) => Promise<void>;
};

export const ALERT_RATIO = 0.8;
export const FALLBACK_RATIO = 0.95;

const env = (d: SpendDeps) => d.env ?? process.env;
const now = (d: SpendDeps) => (d.now ?? (() => new Date()))();

export function spendDir(e: Env = process.env): string {
  return rwEnv("SPEND_DIR", e) ?? join(resolveDataRoot({ env: e }), "spend");
}

/** Local calendar month (the M4 runs on Tehran time), e.g. "2026-10". */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function logPath(month: string, e: Env = process.env): string {
  return join(spendDir(e), `avalai-${month}.jsonl`);
}

export function appendRecord(rec: SpendRecord, deps: SpendDeps = {}): void {
  const dir = spendDir(env(deps));
  mkdirSync(dir, { recursive: true });
  appendFileSync(logPath(monthKey(new Date(rec.ts)), env(deps)), JSON.stringify(rec) + "\n");
}

export function readMonth(month: string, deps: SpendDeps = {}): SpendRecord[] {
  const p = logPath(month, env(deps));
  if (!existsSync(p)) return [];
  return readFileSync(p, "utf8").split("\n").filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line) as SpendRecord]; } catch { return []; } // a torn last line never blocks the guard
  });
}

/** Calls billed to the AvalAI budget: AvalAI records that aren't notional (#266 adds ollama and
 *  claude-cli records to the same log for visibility; they never count against the cap). */
export function billable(r: SpendRecord): r is CallRecord {
  return r.type === "call" && !r.notional && (r.provider === undefined || r.provider === "avalai");
}

export function monthSpend(records: SpendRecord[]): number {
  const exact = new Map<string, number>();
  for (const r of records) if (r.type === "cost") exact.set(r.request_id, r.units);
  let total = 0;
  for (const r of records) {
    if (!billable(r)) continue;
    total += (r.request_id && exact.has(r.request_id) ? exact.get(r.request_id) : r.estimate_units) ?? 0;
  }
  return total;
}

export function budgetUnits(e: Env = process.env): number {
  const raw = e.AVALAI_MONTHLY_BUDGET_UNITS;
  if (raw === undefined || raw === "") return 10;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`AVALAI_MONTHLY_BUDGET_UNITS must be a positive number, got "${raw}"`);
  return n;
}

export type GuardLevel = "ok" | "alert" | "fallback";
export type GuardState = { month: string; spent: number; budget: number; ratio: number; level: GuardLevel };

export function guardState(deps: SpendDeps = {}): GuardState {
  const month = monthKey(now(deps));
  const spent = monthSpend(readMonth(month, deps));
  const budget = budgetUnits(env(deps));
  const ratio = spent / budget;
  const level: GuardLevel = ratio >= FALLBACK_RATIO ? "fallback" : ratio >= ALERT_RATIO ? "alert" : "ok";
  return { month, spent, budget, ratio, level };
}

/**
 * Called before each AvalAI request. Sends at most one alert per (month, threshold) — 80% and 95% —
 * and says whether this job may still use AvalAI: critical jobs always may; non-critical jobs stop
 * at 95% and go to the local fallback. An alert that fails to send is retried on the next call
 * (the alert record is written only after a successful send).
 */
export async function checkGuard(job: { name: string; critical: boolean }, deps: SpendDeps = {}): Promise<{ allowAvalai: boolean; state: GuardState }> {
  const state = guardState(deps);
  const crossed = [ALERT_RATIO, FALLBACK_RATIO].filter((t) => state.ratio >= t);
  if (crossed.length) {
    const sent = new Set(readMonth(state.month, deps).filter((r): r is AlertRecord => r.type === "alert").map((r) => r.threshold));
    for (const threshold of crossed) {
      if (sent.has(threshold)) continue;
      const pct = Math.round(state.ratio * 100);
      const text = threshold === FALLBACK_RATIO
        ? `mytodo · AvalAI spend ${pct}% of ${state.budget} units (${state.month}). Non-critical jobs now use local Ollama.`
        : `mytodo · AvalAI spend ${pct}% of ${state.budget} units (${state.month}). At 95% non-critical jobs switch to local Ollama.`;
      try {
        await (deps.notify ?? telegramNotify)(text);
        appendRecord({ type: "alert", ts: now(deps).toISOString(), month: state.month, threshold, ratio: state.ratio }, deps);
      } catch (e) {
        console.error(`[models] spend alert not sent (will retry): ${(e as Error).message}`);
      }
    }
  }
  return { allowAvalai: job.critical || state.level !== "fallback", state };
}

/** Fills exact costs for logged calls that don't have one yet. Lookup lag is ~30 s, so run it later (or on the next call). */
export async function reconcile(deps: SpendDeps = {}): Promise<{ looked_up: number; filled: number }> {
  const month = monthKey(now(deps));
  const records = readMonth(month, deps);
  const known = new Set(records.filter((r) => r.type === "cost").map((r) => (r as CostRecord).request_id));
  // Only AvalAI ids are AvalAI's to look up (claude-cli / ollama records are notional, #266).
  const pending = [...new Set(records.flatMap((r) => (billable(r) && r.request_id && !known.has(r.request_id) ? [r.request_id] : [])))];
  if (!pending.length) return { looked_up: 0, filled: 0 };
  const res = await (deps.fetch ?? fetch)(`${AVALAI_USER_URL}/transactions/lookup`, {
    method: "POST",
    headers: { authorization: `Bearer ${avalaiKey(env(deps))}`, "content-type": "application/json" },
    body: JSON.stringify({ transaction_ids: pending }),
  });
  if (!res.ok) throw new Error(`AvalAI transaction lookup HTTP ${res.status}`);
  const body = (await res.json()) as unknown;
  let filled = 0;
  for (const t of transactionsOf(body)) {
    const id = t.id ?? t.transaction_id;
    const units = Number(t.cost?.unit);
    if (!id || !pending.includes(id) || !Number.isFinite(units)) continue;
    appendRecord({ type: "cost", ts: now(deps).toISOString(), request_id: id, units }, deps);
    filled++;
  }
  return { looked_up: pending.length, filled };
}

type Txn = { id?: string; transaction_id?: string; cost?: { unit?: string | number } };
function transactionsOf(body: unknown): Txn[] {
  const b = body as any;
  const list = Array.isArray(b) ? b : b?.data ?? b?.transactions ?? (b && typeof b === "object" ? [b] : []);
  return Array.isArray(list) ? list : [];
}

/**
 * Default alert channel: the owner's Telegram approval chat, through ~/bin/outbox-lib.ts (the bot
 * token and chat it already manages — no second copy of the token). A plain message, not a queued
 * post: nothing is published anywhere.
 */
export async function telegramNotify(text: string): Promise<void> {
  const lib = process.env.OUTBOX_LIB ?? join(homedir(), "bin", "outbox-lib.ts");
  const { botToken, approvalChat } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ lib)) as { botToken(): Promise<string>; approvalChat(): string };
  const res = await fetch(`https://api.telegram.org/bot${await botToken()}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: approvalChat(), text }),
  });
  if (!res.ok) throw new Error(`Telegram sendMessage HTTP ${res.status}`);
}
