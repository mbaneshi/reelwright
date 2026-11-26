"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_LOCALE, LOCALES, LOCALE_COOKIE, dictionaries, type Dict, type Locale } from "./index";

// Client-side access to the locale the root layout resolved from the cookie (#391).
const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useI18n(): { locale: Locale; t: Dict } {
  const locale = useContext(LocaleContext);
  return { locale, t: dictionaries[locale] };
}

const LABEL: Record<Locale, string> = { fa: "فا", en: "EN" };

function writeLocaleCookie(l: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
}

// فا / EN. Sets the cookie in the browser and re-renders the server tree: no server action, because
// every server action but sign-in's must start with requireExecutionContext() (auth-boundary.test.ts)
// and the toggle also has to work on /sign-in, before there is a session. The cookie is a display
// preference, not a credential, so it doesn't need httpOnly.
export function LocaleToggle({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const choose = (l: Locale) => {
    if (l === locale) return;
    writeLocaleCookie(l);
    router.refresh();
  };
  return (
    <div role="group" aria-label={t.locale.label} className={`inline-flex overflow-hidden rounded-md border border-border text-xs ${className ?? ""}`}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === locale}
          onClick={() => choose(l)}
          className={l === locale ? "bg-foreground/10 px-2 py-1 text-foreground" : "px-2 py-1 text-muted-foreground hover:text-foreground"}
        >
          {LABEL[l]}
        </button>
      ))}
    </div>
  );
}
