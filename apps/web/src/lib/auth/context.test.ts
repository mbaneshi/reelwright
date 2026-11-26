import { describe, expect, test } from "bun:test";
import { resolveExecutionContext, type ContextDeps } from "./context";

// P1.4 (#347): identity resolution, with the session verifier and the membership lookup injected.
const USER = "11111111-1111-4111-8111-111111111111";
const ORG = "00000000-0000-0000-0000-000000000001";
const OTHER_ORG = "22222222-2222-4222-8222-222222222222";

const deps = (over: Partial<ContextDeps> = {}): ContextDeps & { looked: string[] } => {
  const looked: string[] = [];
  return {
    looked,
    verifiedClaims: async () => ({ sub: USER }),
    membershipsFor: async (uid) => { looked.push(uid); return [{ orgId: ORG, role: "member" }]; },
    requestId: () => "req-1",
    ...over,
  };
};

describe("resolveExecutionContext", () => {
  test("no verified session → unauthenticated", async () => {
    expect(await resolveExecutionContext(deps({ verifiedClaims: async () => null }))).toEqual({ ok: false, reason: "unauthenticated" });
    expect(await resolveExecutionContext(deps({ verifiedClaims: async () => ({}) }))).toEqual({ ok: false, reason: "unauthenticated" });
  });

  test("userId is the verified session's sub; org and role come from the membership lookup", async () => {
    const d = deps();
    const r = await resolveExecutionContext(d);
    expect(r).toEqual({ ok: true, ctx: { orgId: ORG, userId: USER, role: "member", actor: "user", source: "web", requestId: "req-1" } });
    expect(d.looked).toEqual([USER]); // looked up for exactly the verified user, nothing else
  });

  test("org and role in the token are ignored — a forged org or elevated role changes nothing", async () => {
    const forged = { sub: USER, org_id: OTHER_ORG, role: "service_role",
      app_metadata: { org_id: OTHER_ORG, role: "owner" }, user_metadata: { orgId: OTHER_ORG, role: "owner" } };
    const r = await resolveExecutionContext(deps({ verifiedClaims: async () => forged }));
    expect(r.ok && r.ctx.orgId).toBe(ORG);
    expect(r.ok && r.ctx.role).toBe("member");
  });

  test("service principals never get a web context", async () => {
    const r = await resolveExecutionContext(deps({ verifiedClaims: async () => ({ sub: USER, app_metadata: { service_principal: true } }) }));
    expect(r).toEqual({ ok: false, reason: "service_principal" });
  });

  test("no membership, or several (no org switching yet), → no context rather than a guess", async () => {
    expect(await resolveExecutionContext(deps({ membershipsFor: async () => [] }))).toEqual({ ok: false, reason: "no_membership" });
    expect(await resolveExecutionContext(deps({ membershipsFor: async () => [{ orgId: ORG, role: "owner" }, { orgId: OTHER_ORG, role: "owner" }] })))
      .toEqual({ ok: false, reason: "ambiguous_membership" });
  });

  test("a malformed id from the lookup is refused, not passed on", async () => {
    await expect(resolveExecutionContext(deps({ membershipsFor: async () => [{ orgId: "x' or 1=1", role: "member" }] }))).rejects.toThrow();
  });
});
