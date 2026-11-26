import { pgSchema, uuid, text, smallint, timestamp, pgEnum, vector, jsonb, foreignKey, index, unique } from "drizzle-orm/pg-core";
import { attribution, organizations, projects } from "../core/schema";

// The one placeholder domain for the scaffold (per RFC #8). Every future
// domain (bidding, content, knowledge...) is another folder shaped like this
// one — a self-contained schema.ts in its own Postgres schema, discovered by
// drizzle.config.ts's glob. Nothing central needs editing to add the next
// one. Lives in its own Postgres schema (not `public`) per RFC #12 — a real
// database-level domain boundary, not just a Drizzle-file convention.

export const tasksSchema = pgSchema("tasks");

export const taskStatus = tasksSchema.enum("task_status", [
  "inbox",
  "next",
  "in_progress",
  "waiting",
  "done",
  "dropped",
]);

// projects moved to core (public.projects) in 0015 — see ../core/schema.ts.

export const tasks = tasksSchema.table("tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  projectId: uuid("project_id"),
  title: text("title").notNull(),
  notes: text("notes"),
  status: taskStatus("status").default("inbox").notNull(),
  priority: smallint("priority").default(0).notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }),
  source: text("source").default("dashboard").notNull(), // 'dashboard' | 'eve' | ...
  embedding: vector("embedding", { dimensions: 1536 }), // unused until knowledge-agent exists
  ...attribution(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique("tasks_org_id_id_unique").on(t.orgId, t.id),
  index("tasks_org_id_idx").on(t.orgId),
  // Composite: a task's project must belong to the same org (0015).
  foreignKey({ name: "tasks_project_org_fk", columns: [t.orgId, t.projectId], foreignColumns: [projects.orgId, projects.id] }),
]);

// Append-only log of every change project-agent makes — establishes the
// "planning" question from RFC #8 without deciding it: whether "planning" is
// its own artifact or a derived view over tasks is reconstructable from this
// log either way.
export const taskEvents = tasksSchema.table("task_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  taskId: uuid("task_id").notNull(),
  changeType: text("change_type").notNull(), // 'created' | 'status_changed' | 'reprioritized' | ...
  payload: jsonb("payload").notNull(), // { before, after, reason }
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index("task_events_org_id_idx").on(t.orgId),
  // Composite: an event's task must belong to the same org (0015).
  foreignKey({ name: "task_events_task_org_fk", columns: [t.orgId, t.taskId], foreignColumns: [tasks.orgId, tasks.id] }),
]);
