"use server";

import { revalidatePath } from "next/cache";
import { requireExecutionContext } from "@/lib/auth/context";
import { createTask as createTaskFor, setTaskStatus } from "@/lib/data/tasks";

// Task mutations (P1.5, #357): the signed-in user's context, then the data layer — withDb as app_rls
// under RLS. A viewer's writes, or a task of another org, are refused by the database, not here.
// Every mutation writes its task_events row in the same transaction (RFC #8's audit log).

export async function createTask(formData: FormData) {
  const ctx = await requireExecutionContext();
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  await createTaskFor(ctx, { title, notes });
  revalidatePath("/tasks");
}

export async function updateTaskStatus(taskId: string, newStatus: string) {
  const ctx = await requireExecutionContext();
  await setTaskStatus(ctx, taskId, newStatus);
  revalidatePath("/tasks");
}

// Soft-delete via the 'dropped' status: task_events.task_id references tasks, so a hard delete would
// orphan the audit trail.
export async function dropTask(taskId: string) {
  const ctx = await requireExecutionContext();
  await setTaskStatus(ctx, taskId, "dropped");
  revalidatePath("/tasks");
}
