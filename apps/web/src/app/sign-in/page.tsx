import { SignInForm } from "./sign-in-form";
import { getI18n } from "@/lib/i18n/server";
import type { Dict } from "@/lib/i18n";

// The one page reachable without a session (P1.4, #347). A dedicated route, not a domain_registry
// entry: signing in is cross-cutting, not a department.
const DENIED: Record<string, keyof Dict["auth"]> = {
  no_membership: "deniedNoMembership",
  ambiguous_membership: "deniedAmbiguousMembership",
  service_principal: "deniedServicePrincipal",
};

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { denied } = await searchParams;
  const { t } = await getI18n();
  const key = typeof denied === "string" ? DENIED[denied] : undefined;
  const note = key ? t.auth[key] : undefined;
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6">
      <h1 className="text-2xl font-semibold">{t.auth.title}</h1>
      {note ? <p className="max-w-sm text-center text-sm text-muted-foreground">{note}</p> : null}
      <SignInForm />
    </div>
  );
}
