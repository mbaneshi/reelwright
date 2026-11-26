import { useI18n } from "@/lib/i18n/client";
import { fieldLabel, textDir } from "@/lib/i18n/fields";
import type { Locale } from "@/lib/i18n";

// Generic renderer: any document kind renders without kind-specific code, so new kinds need no UI work.
// Field labels come from a key → label map (raw key when unknown); each text picks its own direction.
export function DocView({ value }: { value: unknown }) {
  const { locale } = useI18n();
  return <Node value={value} locale={locale} />;
}

function Node({ value, locale }: { value: unknown; locale: Locale }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">—</span>;
  if (typeof value !== "object") {
    const s = String(value);
    return /^https?:\/\//.test(s)
      ? <a href={s} target="_blank" rel="noreferrer" dir="ltr" className="break-all underline">{s}</a>
      : <span dir={textDir(s)} className="block whitespace-pre-wrap break-words">{s}</span>;
  }
  if (Array.isArray(value)) {
    return (
      <ol className="list-decimal space-y-1 ps-5">
        {value.map((v, i) => <li key={i}><Node value={v} locale={locale} /></li>)}
      </ol>
    );
  }
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
      {Object.entries(value as Record<string, unknown>).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground" title={k}>{fieldLabel(locale, k)}</dt>
          <dd className="min-w-0"><Node value={v} locale={locale} /></dd>
        </div>
      ))}
    </dl>
  );
}
