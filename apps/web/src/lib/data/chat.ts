import { conversations, messages, withDb, type ExecutionContext } from "@reelwright/db";
import { and, desc, eq } from "drizzle-orm";

type Mode = "direct" | "eve";
type Role = "user" | "assistant";

export function recentConversations(ctx: ExecutionContext, limit = 60) {
  return withDb(ctx, (tx) => tx
    .select({ id: conversations.id, mode: conversations.mode, title: conversations.title, updatedAt: conversations.updatedAt })
    .from(conversations).orderBy(desc(conversations.updatedAt)).limit(limit));
}

/** The conversation if it exists for this caller (and has this mode, when given); else undefined. */
export async function getConversation(ctx: ExecutionContext, id: string, mode?: Mode) {
  const [c] = await withDb(ctx, (tx) => tx.select().from(conversations)
    .where(mode ? and(eq(conversations.id, id), eq(conversations.mode, mode)) : eq(conversations.id, id)));
  return c;
}

export function conversationMessages(ctx: ExecutionContext, conversationId: string) {
  return withDb(ctx, (tx) => tx.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt));
}

export async function createConversation(ctx: ExecutionContext, mode: Mode, title: string) {
  const [c] = await withDb(ctx, (tx) => tx.insert(conversations)
    .values({ orgId: ctx.orgId, mode, title, createdBy: ctx.userId, actor: ctx.actor }).returning());
  return c!;
}

/**
 * A message in one of this caller's conversations. created_by is always the signed-in user (the
 * person on whose behalf it exists); `actor` says who wrote it: 'user', or the backend that replied.
 */
export async function addMessage(ctx: ExecutionContext, conversationId: string, role: Role, content: unknown, actor = ctx.actor) {
  await withDb(ctx, (tx) => tx.insert(messages)
    .values({ orgId: ctx.orgId, conversationId, role, content, createdBy: ctx.userId, actor }));
}

/** False when RLS let nothing change (another org's conversation, or a viewer). */
export async function touchConversation(ctx: ExecutionContext, id: string, patch: { agentSessionId?: string | null } = {}) {
  const rows = await withDb(ctx, (tx) => tx.update(conversations).set({ ...patch, updatedAt: new Date() })
    .where(eq(conversations.id, id)).returning({ id: conversations.id }));
  return rows.length === 1;
}

/** A write the database refused under RLS (Postgres insufficient_privilege, SQLSTATE 42501). */
export const isRlsDenied = (e: unknown) => (e as { code?: string } | null)?.code === "42501";
