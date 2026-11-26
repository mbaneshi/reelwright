import Link from "next/link";
import type { ExecutionContext } from "@reelwright/db";
import { listDomains } from "@/lib/data/registry";
import { tasksSummary } from "@/lib/data/tasks";
import { chipStyle } from "@/lib/sections";
import { requirePageContext } from "@/lib/auth/context";
import { domainLabel, fmt, formatNumber, type Dict, type Locale } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";

export default async function Home() {
  const ctx = await requirePageContext();
  const domains = await listDomains(ctx);
  const { locale, t } = await getI18n();
  // Home summarises departments only; platform pages and framed tools live in the sidebar.
  const departments = domains.filter((d) => d.kind === "domain");

  return (
    <div className="max-w-5xl">
      <span className="brand-pill">{t.home.pill}</span>
      <h1 className="mt-4 text-4xl font-medium">{t.home.title}</h1>
      <p className="mt-2 text-muted-foreground">
        {fmt(departments.length === 1 ? t.home.domainsRunningOne : t.home.domainsRunningOther, { n: formatNumber(locale, departments.length) })}
      </p>

      <div className="mt-8 flex flex-col gap-3">
        {departments.map((d, i) => (
          <DomainSummary key={d.domainKey} ctx={ctx} locale={locale} t={t} index={i + 1} domainKey={d.domainKey} label={domainLabel(locale, t, d.domainKey, d.label)} />
        ))}
      </div>
    </div>
  );
}

// A gradient-edge card per department: number, the section's chip, name, live summary.
async function DomainSummary({ ctx, locale, t, index, domainKey, label }: { ctx: ExecutionContext; locale: Locale; t: Dict; index: number; domainKey: string; label: string }) {
  const summary = domainKey === "tasks" ? await tasksSummaryText(ctx, locale, t) : null;

  return (
    <div className="card-ring flex items-center justify-between px-5 py-4">
      <Link href={`/${domainKey}`} className="relative z-10 flex items-center gap-3">
        <span className="font-mono text-xs text-muted-foreground">{formatNumber(locale, index, { minimumIntegerDigits: 2 })}</span>
        <span className="brand-chip h-3 w-3" style={chipStyle(domainKey)} aria-hidden />
        <span className="font-medium text-foreground">{label}</span>
      </Link>
      <div className="relative z-10 flex items-center gap-4">
        {summary && <span className="text-sm text-muted-foreground">{summary}</span>}
        {domainKey === "content" && (
          <Link href="/content/templates" className="text-sm text-accent hover:underline">
            {t.nav.obsTemplates}
          </Link>
        )}
      </div>
    </div>
  );
}

async function tasksSummaryText(ctx: ExecutionContext, locale: Locale, t: Dict) {
  const { open, done } = await tasksSummary(ctx);
  return fmt(t.home.tasksSummary, { open: formatNumber(locale, open), done: formatNumber(locale, done) });
}
