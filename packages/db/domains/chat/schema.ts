import { pgSchema, uuid, text, jsonb, timestamp, pgEnum, foreignKey, index, unique } from "drizzle-orm/pg-core";
import { attribution, organizations } from "../core/schema";

// Chat domain (RFC #15/#16). Own Postgres schema per RFC #12. Full message
// content lives here — unlike Inventory's pointer-only `sources` table, chat
// messages ARE the primary data for this domain, not a mirror of something
// external.
//
// `mode` is what makes "standalone vs eve-mediated vs combination" (chat
// thread on this domain) a per-conversation choice instead of a global
// switch — see RFC #16.

export const chatSchema = pgSchema("chat");

export const chatMode = chatSchema.enum("chat_mode", ["direct", "eve"]);
export const messageRole = chatSchema.enum("message_role", ["user", "assistant", "tool"]);

export const conversations = chatSchema.table("conversations", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  mode: chatMode("mode").default("direct").notNull(),
  title: text("title"),
  agentSessionId: text("agent_session_id"), // Claude Code's own session id, for --resume
  ...attribution(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [unique("conversations_org_id_id_unique").on(t.orgId, t.id), index("conversations_org_id_idx").on(t.orgId)]);

// org_id (0015): denormalized from the conversation so RLS is one indexed predicate; a BEFORE INSERT
// trigger fills it from the conversation when a writer omits it, and the composite FK makes a
// message in a conversation of another org impossible.
export const messages = chatSchema.table("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  conversationId: uuid("conversation_id").notNull(),
  role: messageRole("role").notNull(),
  content: jsonb("content").notNull(), // { text } for user/assistant, or tool_use/tool_result shape
  ...attribution(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("messages_org_id_idx").on(t.orgId),
  foreignKey({ name: "messages_conversation_org_fk", columns: [t.orgId, t.conversationId], foreignColumns: [conversations.orgId, conversations.id] }),
]);
