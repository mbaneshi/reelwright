import { budgetUnits, monthKey, readMonth, summarize, type Row, type Summary } from "@reelwright/models";
import { fmt, formatDate, formatNumber, type Dict, type Locale } from "@/lib/i18n";

// The Spend section (#266): what the AI calls cost and who answered them, read server-side from
// the spend log (<data dir>/spend/avalai-YYYY-MM.jsonl, written by @reelwright/models for eve and the
// generators and by the chat routes for the claude CLI). Pure aggregation lives in
// @reelwright/models/summary.ts (unit-tested); this file only lays it out.
//
// Chart forms (dataviz skill): the headline numbers are stat tiles, not charts; each breakdown is
// one magnitude series → horizontal bars in a single hue (gold) for the billed AvalAI units only,
// scaled to the largest billed row; notional cost (claude CLI, Ollama) is text, never a bar, so a
// subscription's large notional number can't flatten the real spend; no legend; the budget is a single bar against the cap with the 80% / 95% marks drawn and
// labelled, its state as a word plus a status hue. Every bar carries a hover tooltip (title).

// Plain decimals, never exponent notation: ~5 significant digits for the tiny per-call units. Digits
// and separators follow the UI language via Intl (#391): Persian digits for fa.
type L = { locale: Locale; t: Dict };
const fixed = (locale: Locale, n: number, digits: number) => formatNumber(locale, n, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
const fmtUnits = ({ locale }: L, u: number) => (u === 0 ? formatNumber(locale, 0) : fixed(locale, u, u < 0.0001 ? 6 : u < 0.01 ? 5 : u < 1 ? 4 : 2));
const fmtMs = ({ locale, t }: L, ms: number | null) => (ms === null ? "—" : ms < 1000 ? fmt(t.spend.ms, { n: formatNumber(locale, Math.round(ms)) }) : fmt(t.spend.s, { n: fixed(locale, ms / 1000, 1) }));
const pct = ({ locale }: L, ratio: number, digits: number) => formatNumber(locale, ratio, { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits });
const n = ({ locale }: L, v: number) => formatNumber(locale, v);

const LEVEL = {
  ok: { label: "levelOk", color: "var(--ds-green-700)" },
  alert: { label: "levelAlert", color: "var(--ds-amber-700)" },
  fallback: { label: "levelFallback", color: "var(--ds-red-700)" },
} as const;

export function SpendView({ locale, t }: L) {
  const l: L = { locale, t };
  const now = new Date();
  const month = monthKey(now);
  let s: Summary;
  let budgetError: string | null = null;
  let budget = 10;
  try {
    budget = budgetUnits();
  } catch (e) {
    budgetError = (e as Error).message;
  }
  try {
    s = summarize(readMonth(month), { month, budget, now });
  } catch (e) {
    return (
      <div className="max-w-6xl">
        <span className="brand-pill">{t.spend.pill}</span>
        <h1 className="mt-3 text-4xl font-medium">{t.spend.title}</h1>
        <p className="mt-4 text-sm text-muted-foreground">{fmt(t.spend.readError, { msg: (e as Error).message })}</p>
      </div>
    );
  }

  const empty = s.counts.calls === 0;
  return (
    <div className="max-w-6xl">
      <span className="brand-pill">{t.spend.pill}</span>
      <h1 className="mt-3 text-4xl font-medium">{t.spend.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {fmt(t.spend.intro, { month: formatDate(locale, now, { year: "numeric", month: "long" }) })}
      </p>
      {budgetError && <p className="mt-2 text-sm text-muted-foreground">{fmt(t.spend.budgetIgnored, { msg: budgetError })}</p>}

      {empty ? (
        <p className="mt-8 text-sm text-muted-foreground">{t.spend.empty}</p>
      ) : (
        <>
          <section className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label={t.spend.headline}>
            <Tile label={t.spend.thisMonth} value={fmtUnits(l, s.spent)} unit={t.spend.units} note={fmt(t.spend.calls, { n: n(l, s.monthTotals.calls) })} />
            <Tile label={t.spend.today} value={fmtUnits(l, s.today.units)} unit={t.spend.units} note={fmt(t.spend.calls, { n: n(l, s.today.calls) })} />
            <Tile label={t.spend.latency} value={`${fmtMs(l, s.latency.p50)} / ${fmtMs(l, s.latency.p95)}`} note={fmt(t.spend.timedCalls, { n: n(l, s.latency.n) })} />
            <Tile label={t.spend.notional} value={fmtUnits(l, s.monthTotals.notionalUnits)} unit={t.spend.units} note={t.spend.notionalSources} />
          </section>

          <BudgetGauge s={s} l={l} />

          <div className="mt-10 grid gap-10 lg:grid-cols-3">
            <Breakdown title={t.spend.byModel} rows={s.byModel} l={l} />
            <Breakdown title={t.spend.byJob} rows={s.byJob} l={l} />
            <Breakdown title={t.spend.byProvider} rows={s.byProvider} l={l} />
          </div>

          <section className="mt-10">
            <h2 className="text-sm font-medium">{t.spend.costliest}</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-start text-xs text-muted-foreground">
                    <th className="py-2 pe-4 text-start font-normal">{t.spend.colWhen}</th>
                    <th className="py-2 pe-4 text-start font-normal">{t.spend.colJob}</th>
                    <th className="py-2 pe-4 text-start font-normal">{t.spend.colModel}</th>
                    <th className="py-2 pe-4 text-start font-normal">{t.spend.colProvider}</th>
                    <th className="py-2 pe-4 text-end font-normal">{t.spend.colUnits}</th>
                    <th className="py-2 pe-4 text-start font-normal">{t.spend.colCost}</th>
                    <th className="py-2 text-end font-normal">{t.spend.colTime}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.top.map((c, i) => (
                    <tr key={i} className="border-b border-border/60">
                      <td className="py-2 pe-4 text-xs text-muted-foreground tabular-nums">{formatDate(locale, c.ts, { dateStyle: "short", timeStyle: "short" })}</td>
                      <td className="py-2 pe-4"><bdi>{c.job}</bdi></td>
                      <td className="py-2 pe-4 font-mono text-xs"><bdi>{c.model}</bdi></td>
                      <td className="py-2 pe-4 text-muted-foreground"><bdi>{c.provider}</bdi></td>
                      <td className="py-2 pe-4 text-end font-mono tabular-nums">{c.units === null ? "—" : fmtUnits(l, c.units)}</td>
                      <td className="py-2 pe-4 text-xs text-muted-foreground">{c.notional ? t.spend.costNotional : c.exact ? t.spend.costExact : t.spend.costEstimate}</td>
                      <td className="py-2 text-end font-mono text-xs tabular-nums text-muted-foreground">{fmtMs(l, c.ms)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <p className="mt-6 text-xs text-muted-foreground">
            {fmt(t.spend.footer, { exact: n(l, s.counts.exact), estimate: n(l, s.counts.estimate), unpriced: n(l, s.counts.unpriced) })}{" "}
            (<code dir="ltr" className="font-mono">bun packages/models/cli.ts reconcile</code>).
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, unit, note }: { label: string; value: string; unit?: string; note: string }) {
  return (
    <div className="rounded-lg border border-border px-4 py-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-2xl tabular-nums">
        {value}
        {unit && <span className="ms-1 text-xs text-muted-foreground">{unit}</span>}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">{note}</div>
    </div>
  );
}

// Marks sit at inset-inline-start, so the gauge fills from the right in RTL; the label centring
// translate flips with it.
function BudgetGauge({ s, l }: { s: Summary; l: L }) {
  const { t } = l;
  const level = LEVEL[s.level];
  const fill = Math.min(1, s.ratio) * 100;
  return (
    <section className="mt-8" aria-label={t.spend.budgetTitle}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-sm font-medium">{t.spend.budgetTitle}</h2>
        <div className="text-sm">
          <span className="font-mono tabular-nums">{fmtUnits(l, s.spent)}</span>
          <span className="text-muted-foreground"> {fmt(t.spend.budgetOf, { budget: n(l, s.budget), pct: pct(l, s.ratio, 1) })} · </span>
          <span>{t.spend[level.label]}</span>
        </div>
      </div>
      <div className="relative mt-3 h-3 rounded-full bg-muted" title={fmt(t.spend.budgetTip, { spent: fmtUnits(l, s.spent), budget: n(l, s.budget), pct: pct(l, s.ratio, 2) })}>
        <div className="h-3 rounded-full" style={{ width: `${Math.max(fill, s.spent > 0 ? 0.6 : 0)}%`, background: level.color }} />
        {[s.marks.alert, s.marks.fallback].map((m) => (
          <div key={m} className="absolute -top-1 h-5 w-0.5 bg-foreground/60" style={{ insetInlineStart: `${m * 100}%` }} aria-hidden />
        ))}
      </div>
      <div className="relative mt-1 h-4 text-xs text-muted-foreground">
        <span className="absolute -translate-x-1/2 whitespace-nowrap rtl:translate-x-1/2" style={{ insetInlineStart: `${s.marks.alert * 100}%` }}>{fmt(t.spend.markAlert, { pct: pct(l, s.marks.alert, 0) })}</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap rtl:translate-x-1/2" style={{ insetInlineStart: `${s.marks.fallback * 100}%` }}>{fmt(t.spend.markFallback, { pct: pct(l, s.marks.fallback, 0) })}</span>
      </div>
    </section>
  );
}

function Breakdown({ title, rows, l }: { title: string; rows: Row[]; l: L }) {
  const { t } = l;
  const max = Math.max(...rows.map((r) => r.units), 0);
  return (
    <section>
      <h2 className="text-sm font-medium">{title}</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((r) => {
          const w = max > 0 ? (r.units / max) * 100 : 0;
          const tip = fmt(t.spend.rowTip, { key: r.key, units: fmtUnits(l, r.units), notional: fmtUnits(l, r.notionalUnits), calls: n(l, r.calls), exact: n(l, r.exact) });
          return (
            <li key={r.key} title={tip}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <bdi className="truncate font-mono text-xs">{r.key}</bdi>
                <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                  {fmtUnits(l, r.units)}
                  {r.notionalUnits > 0 && <span> · {fmt(t.spend.rowNotional, { n: fmtUnits(l, r.notionalUnits) })}</span>} · {n(l, r.calls)}×
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-e bg-muted">
                <div className="h-1.5 rounded-e" style={{ width: `${Math.max(w, r.units > 0 ? 1 : 0)}%`, background: "var(--ds-gold-700)" }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
