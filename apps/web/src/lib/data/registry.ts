import { domainRegistry, withDb, type ExecutionContext } from "@reelwright/db";
import { asc, eq } from "drizzle-orm";

// domain_registry is a global catalog (RLS: read-only for any signed-in user); read through withDb all
// the same, so the web app has no second database path.
export function listDomains(ctx: ExecutionContext) {
  return withDb(ctx, (tx) =>
    tx.select().from(domainRegistry).where(eq(domainRegistry.enabled, true)).orderBy(asc(domainRegistry.sortOrder)));
}

export async function getDomainEntry(ctx: ExecutionContext, key: string) {
  const [entry] = await withDb(ctx, (tx) => tx.select().from(domainRegistry).where(eq(domainRegistry.domainKey, key)));
  return entry;
}
