import { ALERT_RATIO, FALLBACK_RATIO, billable, type CallRecord, type SpendRecord } from "./spend";

// Read-side of the spend log (#266): pure functions over one month's records, used by the web
// app's Spend page, the chat routes (`meta` on each reply) and the CLI. No I/O here.
//
// A call's units = its exact cost once reconcile() has booked it, otherwise the estimate. Only
// billable calls (AvalAI, not notional) count toward the budget; claude-cli and Ollama calls are
// shown for visibility with their notional cost kept apart.

export type CallView = {
  ts: string; job: string; model: string; provider: string; request_id: string | null;
  units: number | null; exact: boolean; notional: boolean; ms: number | null;
};

export type Row = { key: string; calls: number; units: number; notionalUnits: number; exact: number };
export type Totals = { calls: number; units: number; notionalUnits: number };

export type Summary = {
  month: string;
  budget: number;
  spent: number;
  ratio: number;
  level: "ok" | "alert" | "fallback";
  marks: { alert: number; fallback: number };
  today: Totals;
  monthTotals: Totals;
  byModel: Row[];
  byJob: Row[];
  byProvider: Row[];
  latency: { p50: number | null; p95: number | null; n: number };
  top: CallView[];
  counts: { calls: number; exact: number; estimate: number; unpriced: number };
};

export function callViews(records: SpendRecord[]): CallView[] {
  const exact = new Map<string, number>();
  for (const r of records) if (r.type === "cost") exact.set(r.request_id, r.units);
  return records.filter((r): r is CallRecord => r.type === "call").map((r) => {
    const booked = r.request_id ? exact.get(r.request_id) : undefined;
    return {
      ts: r.ts,
      job: r.job,
      model: r.model_answered ?? r.model,
      provider: r.provider ?? "avalai",
      request_id: r.request_id,
      units: booked ?? r.estimate_units ?? null,
      exact: booked !== undefined,
      notional: !billable(r),
      ms: typeof r.ms === "number" ? r.ms : null,
    };
  });
}

/** Nearest-rank percentile; null for an empty list. */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)));
  return sorted[rank - 1];
}

function totals(calls: CallView[]): Totals {
  let units = 0, notionalUnits = 0;
  for (const c of calls) (c.notional ? (notionalUnits += c.units ?? 0) : (units += c.units ?? 0));
  return { calls: calls.length, units, notionalUnits };
}

function groupBy(calls: CallView[], key: (c: CallView) => string): Row[] {
  const rows = new Map<string, Row>();
  for (const c of calls) {
    const k = key(c);
    const row = rows.get(k) ?? { key: k, calls: 0, units: 0, notionalUnits: 0, exact: 0 };
    row.calls++;
    if (c.notional) row.notionalUnits += c.units ?? 0; else row.units += c.units ?? 0;
    if (c.exact) row.exact++;
    rows.set(k, row);
  }
  return [...rows.values()].sort((a, b) => b.units - a.units || b.notionalUnits - a.notionalUnits || b.calls - a.calls);
}

/** Local calendar day, matching monthKey()'s local month (the M4 runs on Tehran time). */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function summarize(records: SpendRecord[], opts: { month: string; budget: number; now: Date; top?: number }): Summary {
  const calls = callViews(records);
  const today = dayKey(opts.now);
  const monthTotals = totals(calls);
  const spent = monthTotals.units;
  const ratio = opts.budget > 0 ? spent / opts.budget : 0;
  const ms = calls.flatMap((c) => (c.ms !== null ? [c.ms] : []));
  return {
    month: opts.month,
    budget: opts.budget,
    spent,
    ratio,
    level: ratio >= FALLBACK_RATIO ? "fallback" : ratio >= ALERT_RATIO ? "alert" : "ok",
    marks: { alert: ALERT_RATIO, fallback: FALLBACK_RATIO },
    today: totals(calls.filter((c) => dayKey(new Date(c.ts)) === today)),
    monthTotals,
    byModel: groupBy(calls, (c) => c.model),
    byJob: groupBy(calls, (c) => c.job),
    byProvider: groupBy(calls, (c) => c.provider),
    latency: { p50: percentile(ms, 50), p95: percentile(ms, 95), n: ms.length },
    top: [...calls].filter((c) => c.units !== null).sort((a, b) => (b.units ?? 0) - (a.units ?? 0)).slice(0, opts.top ?? 8),
    counts: {
      calls: calls.length,
      exact: calls.filter((c) => c.exact).length,
      estimate: calls.filter((c) => !c.exact && c.units !== null).length,
      unpriced: calls.filter((c) => c.units === null).length,
    },
  };
}

export type ReplyMeta = { model: string; provider: string; units?: number; ms?: number };

/**
 * What answered one chat reply: the model calls of `job` logged since `sinceIso` (eve may make
 * several per reply — a routing step, then the answer). Model and provider come from the last
 * call; units and ms are summed. Null when nothing was logged in the window.
 */
export function replyMeta(records: SpendRecord[], sinceIso: string, job = "orchestrator"): ReplyMeta | null {
  const since = Date.parse(sinceIso);
  const calls = callViews(records).filter((c) => c.job === job && Date.parse(c.ts) >= since);
  if (!calls.length) return null;
  const last = calls[calls.length - 1];
  const units = calls.reduce((s, c) => s + (c.units ?? 0), 0);
  const ms = calls.reduce((s, c) => s + (c.ms ?? 0), 0);
  return {
    model: last.model,
    provider: last.provider,
    ...(calls.some((c) => c.units !== null) ? { units } : {}),
    ...(calls.some((c) => c.ms !== null) ? { ms } : {}),
  };
}
