// @reelwright/db/identity — the P2 credential seam for context builders (#369). Imported only by the
// builders (web session context, eve/watcher/worker contexts) and web's worker spawn; application code
// keeps using withDb(ctx, …) and never touches keys or tokens (packages/db/test/boundary-guards.test.ts).
import type { ExecutionContext } from "../context";
import { attachCredential } from "./credentials";
import { readKeyFile } from "./keys";

export { attachCredential, mintGrant, type CredentialSource, type GrantAction } from "./credentials";
// Transitional (G3 shadow mode; deleted in G4): outcome counts for tests and the G3 report.
export { shadowStats } from "./shadow";

/** A service's principal id: from the environment if configured, else from its own key file. */
export function servicePrincipalId(slug: string, envValue: string | undefined): string | undefined {
  return envValue || readKeyFile(slug)?.principalId || undefined;
}

/** `ctx` speaking as service `slug` (signed with that service's own key), optionally for a human grant. */
export function asService<C extends ExecutionContext>(ctx: C, slug: string, obo?: string): C {
  return attachCredential(ctx, { kind: "service", slug, org: ctx.orgId, ...(obo ? { obo } : {}) });
}

/** `ctx` speaking for the verified human it was built from (signed with web's key). */
export function asVerifiedHuman<C extends ExecutionContext>(ctx: C): C {
  return attachCredential(ctx, { kind: "web", subject: ctx.userId, org: ctx.orgId, act: ["web"] });
}
