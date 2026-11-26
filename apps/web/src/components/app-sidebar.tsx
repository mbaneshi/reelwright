"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { splitRegistry, type RegistryEntry } from "@/lib/registry";
import { chipStyle } from "@/lib/sections";
import { domainLabel } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/client";

// The one instrument panel, shared by Home and every domain — not
// duplicated per-route. Home is a fixed entry (it's the aggregator, not a
// domain); the rest is read from domain_registry (RFC #12), so adding the
// next domain is a data row, not a nav-code change. Rows are grouped Vercel-style
// by kind (#185): departments under Workspace, native pages and framed tools
// under Platform.
export function AppSidebar({ domains }: { domains: RegistryEntry[] }) {
  const pathname = usePathname();
  const { locale, t } = useI18n();
  const { workspace, platform } = splitRegistry(domains);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <nav aria-label={t.nav.mainNav} className="sticky top-0 z-10 flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-sidebar/70 backdrop-blur-md px-3 py-2 [scrollbar-width:none] md:static md:w-60 md:flex-col md:items-stretch md:overflow-visible md:border-b-0 md:border-e md:px-4 md:py-6">
      <Link href="/" className="me-2 flex shrink-0 items-center gap-2 px-2 md:mb-6 md:me-0">
        <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
        <span dir="ltr" className="font-heading text-sm font-medium tracking-tight text-foreground">
          mytodo
        </span>
      </Link>

      <NavLink href="/" section="home" active={isActive("/")}>
        {t.nav.home}
      </NavLink>

      <div className="mx-1 h-4 shrink-0 border-s border-border md:mx-0 md:my-3 md:h-auto md:border-s-0 md:border-t" />

      <GroupLabel>{t.nav.workspace}</GroupLabel>
      {workspace.map((d) => {
        const isTemplatesRoute = d.domainKey === "content" && pathname.startsWith("/content/templates");
        return (
          <div key={d.domainKey} className="flex shrink-0 gap-1 md:flex-col">
            <NavLink href={`/${d.domainKey}`} section={d.domainKey} active={isActive(`/${d.domainKey}`) && !isTemplatesRoute}>
              {domainLabel(locale, t, d.domainKey, d.label)}
            </NavLink>
            {/* Templates is a sub-page of the content domain, not its own domain
                row — hardcoded here rather than in domain_registry on purpose. */}
            {d.domainKey === "content" && (
              <NavLink href="/content/templates" section="content" active={isTemplatesRoute}>
                <span className="md:ps-4">{t.nav.obsTemplates}</span>
              </NavLink>
            )}
          </div>
        );
      })}

      {platform.length > 0 && (
        <>
          <div className="mx-1 h-4 shrink-0 border-s border-border md:mx-0 md:my-3 md:h-auto md:border-s-0 md:border-t" />
          <GroupLabel>{t.nav.platform}</GroupLabel>
          {platform.map((d) => (
            <NavLink key={d.domainKey} href={`/${d.domainKey}`} section={d.domainKey} active={isActive(`/${d.domainKey}`)}>
              {domainLabel(locale, t, d.domainKey, d.label)}
            </NavLink>
          ))}
        </>
      )}
    </nav>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <span className="hidden px-2 pb-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground md:block">{children}</span>;
}

// The active item is the section's Resolve tab: its own chip gradient with the 3D sheen and drop.
function NavLink({
  href,
  section,
  active,
  children,
}: {
  href: string;
  section: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      style={active ? chipStyle(section) : undefined}
      className={cn(
        "shrink-0 whitespace-nowrap px-2 py-1.5 text-sm",
        active
          ? "brand-chip"
          : "rounded-md text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
      )}
    >
      {children}
    </Link>
  );
}
