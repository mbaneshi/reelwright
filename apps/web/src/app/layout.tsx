import type { Metadata } from "next";
import { Fraunces, Inter, JetBrains_Mono, Vazirmatn } from "next/font/google";
import { AppSidebar } from "@/components/app-sidebar";
import { listDomains } from "@/lib/data/registry";
import { resolveExecutionContext } from "@/lib/auth/context";
import { signOut } from "./sign-in/actions";
import { dirOf } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { I18nProvider, LocaleToggle } from "@/lib/i18n/client";
import "./globals.css";

// opsz + SOFT: the site's display setting ("opsz" 144, "SOFT" 30) for candy titles.
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz", "SOFT"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });
const vazirmatn = Vazirmatn({ variable: "--font-vazirmatn", subsets: ["arabic", "latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: "Reelwright", description: t.meta.description };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Chrome (sidebar, sign-out) only for a signed-in session; the signed-out shell is just the page
  // (in practice /sign-in — proxy.ts and each page send everything else there). Not an access check:
  // pages, actions and routes each resolve their own context (P1.4, #347).
  const session = await resolveExecutionContext();
  const domains = session.ok ? await listDomains(session.ctx) : [];
  // The UI language (#391): the `lang` cookie, default fa. <html lang dir> follows it; fa switches
  // the type to Vazirmatn (globals.css, html:lang(fa)).
  const { locale, t } = await getI18n();

  return (
    <html
      lang={locale}
      dir={dirOf(locale)}
      className={`dark ${fraunces.variable} ${inter.variable} ${jetbrainsMono.variable} ${vazirmatn.variable} h-full antialiased`}
    >
      <body className="brand-wash flex min-h-full flex-col md:flex-row">
        <I18nProvider locale={locale}>
          {session.ok ? <AppSidebar domains={domains} /> : null}
          <main className="min-w-0 flex-1 px-4 py-5 md:px-10 md:py-8">
            <div className="mb-4 flex items-center justify-end gap-3">
              <LocaleToggle />
              {session.ok ? (
                <form action={signOut}>
                  <button type="submit" className="text-sm text-muted-foreground hover:underline">{t.common.signOut}</button>
                </form>
              ) : null}
            </div>
            {children}
          </main>
        </I18nProvider>
      </body>
    </html>
  );
}
