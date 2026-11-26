import { redirect } from "next/navigation";
import { ExecutionContext, membershipsFor as dbMembershipsFor, type Membership } from "@reelwright/db";
import { asVerifiedHuman } from "@reelwright/db/identity";
import { supabaseAuth } from "./supabase";

// The verified identity → ExecutionContext (P1.4, #347; target architecture §A.5/§A.6).
//
// Identity comes from exactly one place: the Supabase session, verified with auth.getClaims() (never
// getSession(), whose user object is not verified on the server). The org and role come from the
// `memberships` table, read under RLS as app_rls for that verified user — not from the JWT, the request
// body, the URL, query parameters, headers, or anything a model wrote. This function takes no request
// input at all, so nothing a client sends can steer it (src/lib/auth/auth-boundary.test.ts checks the
// source stays that way). role is informational; RLS re-checks membership on every query.
//
// One org per user for now: a user with no membership, or with several (org switching is P6), gets no
// context rather than a guessed one. Service principals (eve@system, …) never get a web session.

export type Denial = "unauthenticated" | "service_principal" | "no_membership" | "ambiguous_membership";
export type ContextResult = { ok: true; ctx: ExecutionContext } | { ok: false; reason: Denial };

type Claims = { sub?: string; app_metadata?: { service_principal?: boolean } } & Record<string, unknown>;
export type ContextDeps = {
  verifiedClaims: () => Promise<Claims | null>;
  membershipsFor: (userId: string) => Promise<Membership[]>;
  requestId: () => string;
};

const defaultDeps: ContextDeps = {
  verifiedClaims: async () => {
    const { data, error } = await (await supabaseAuth()).auth.getClaims();
    return error || !data?.claims ? null : (data.claims as Claims);
  },
  membershipsFor: dbMembershipsFor,
  requestId: () => crypto.randomUUID(),
};

export async function resolveExecutionContext(deps: ContextDeps = defaultDeps): Promise<ContextResult> {
  const claims = await deps.verifiedClaims();
  if (!claims?.sub) return { ok: false, reason: "unauthenticated" };
  if (claims.app_metadata?.service_principal) return { ok: false, reason: "service_principal" };
  const memberships = await deps.membershipsFor(claims.sub);
  if (memberships.length === 0) return { ok: false, reason: "no_membership" };
  if (memberships.length > 1) return { ok: false, reason: "ambiguous_membership" };
  const [m] = memberships;
  return {
    ok: true,
    // P2 (#369): the context also carries this human's credential, signed with web's key at use.
    ctx: asVerifiedHuman(ExecutionContext.parse({
      orgId: m!.orgId, userId: claims.sub, role: m!.role,
      actor: "user", source: "web", requestId: deps.requestId(),
    })),
  };
}

export class Unauthorized extends Error {
  constructor(public reason: Denial) { super(`unauthorized: ${reason}`); }
}

/** Server actions: the first statement of every action (enforced by the auth-boundary test). */
export async function requireExecutionContext(): Promise<ExecutionContext> {
  const r = await resolveExecutionContext();
  if (!r.ok) throw new Unauthorized(r.reason);
  return r.ctx;
}

/** Pages: no session → the sign-in page. */
export async function requirePageContext(): Promise<ExecutionContext> {
  const r = await resolveExecutionContext();
  if (!r.ok) redirect(r.reason === "unauthenticated" ? "/sign-in" : `/sign-in?denied=${r.reason}`);
  return r.ctx;
}

/** Route handlers: the context, or a 401 response to return as-is. */
export async function routeContext(): Promise<{ ctx: ExecutionContext } | { response: Response }> {
  const r = await resolveExecutionContext();
  return r.ok ? { ctx: r.ctx } : { response: Response.json({ error: "unauthorized" }, { status: 401 }) };
}
