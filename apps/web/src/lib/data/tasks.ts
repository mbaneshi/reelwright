import { taskEvents, tasks, withDb, type ExecutionContext } from "@reelwright/db";
import { eq, ne } from "drizzle-orm";

export const TASK_STATUSES = ["inbox", "next", "in_progress", "waiting", "done", "dropped"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function listOpenTasks(ctx: ExecutionContext) {
  return withDb(ctx, (tx) => tx.select().from(tasks).where(ne(tasks.status, "dropped")));
}

export async function tasksSummary(ctx: ExecutionContext) {
  const rows = await withDb(ctx, (tx) => tx.select({ status: tasks.status }).from(tasks).where(ne(tasks.status, "dropped")));
  const done = rows.filter((r) => r.status === "done").length;
  return { open: rows.length - done, done };
}

// Every mutation also writes a task_events row (RFC #8's append-only log), in the same transaction.
export async function createTask(ctx: ExecutionContext, input: { title: string; notes: string | null }) {
  return withDb(ctx, async (tx) => {
    const [row] = await tx.insert(tasks).values({
      orgId: ctx.orgId, title: input.title, notes: input.notes, source: "dashboard", createdBy: ctx.userId, actor: ctx.actor,
    }).returning();
    await tx.insert(taskEvents).values({ orgId: ctx.orgId, taskId: row!.id, changeType: "created", payload: { title: input.title, notes: input.notes } });
    return row!;
  });
}

/** Returns false when the task doesn't exist for this caller (another org's task looks the same). */
export async function setTaskStatus(ctx: ExecutionContext, taskId: string, status: string): Promise<boolean> {
  if (!UUID.test(taskId) || !(TASK_STATUSES as readonly string[]).includes(status)) return false;
  return withDb(ctx, async (tx) => {
    const [before] = await tx.select().from(tasks).where(eq(tasks.id, taskId));
    if (!before) return false;
    const updated = await tx.update(tasks).set({ status: status as TaskStatus }).where(eq(tasks.id, taskId)).returning({ id: tasks.id });
    if (updated.length === 0) return false;
    await tx.insert(taskEvents).values({ orgId: before.orgId, taskId, changeType: "status_changed", payload: { before: before.status, after: status } });
    return true;
  });
}
