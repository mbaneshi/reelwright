import { count, sql } from "drizzle-orm";
import { tasks, withDb } from "@reelwright/db";
import { routeContext } from "@/lib/auth/context";

// GET /api/whoami — the session's resolved identity and what RLS lets it see (P1.4, #347). The first
// Next.js path through withDb: no session → 401; otherwise the ExecutionContext built from the verified
// session + the membership table, and the number of tasks visible to it under RLS as app_rls. Takes no
// input: there is no way to ask about another org or user.
export async function GET() {
  const r = await routeContext();
  if ("response" in r) return r.response;
  const { ctx } = r;
  const visible = await withDb(ctx, async (tx) => {
    const [{ n }] = await tx.select({ n: count() }).from(tasks);
    // current_user is `authenticated` inside withDb; session_user is the login role (app_rls).
    const [{ db_user }] = (await tx.execute(sql`select session_user as db_user`)) as unknown as { db_user: string }[];
    return { tasks: n, dbLogin: db_user };
  });
  return Response.json({
    userId: ctx.userId, orgId: ctx.orgId, role: ctx.role, actor: ctx.actor, source: ctx.source,
    visible: { tasks: visible.tasks }, dbLogin: visible.dbLogin,
  });
}
