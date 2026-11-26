import { pgTable, uuid, text, boolean, integer, timestamp, pgEnum, primaryKey, index, unique } from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

// Cross-cutting, shared by every domain — not itself a "domain" in the
// per-folder sense. Lives in the default `public` Postgres schema since
// every domain's RLS policies need to reference it. See RFC #12, #13.

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// viewer = read-only (P1.1, #333); rank viewer < member < admin < owner is applied by authz helpers (P1.2).
export const memberRole = pgEnum("member_role", ["owner", "admin", "member", "viewer"]);

// user_id → auth.users (GoTrue's table; referenced, never managed, via drizzle-orm/supabase's
// authUsers). One membership per (org, user).
export const memberships = pgTable(
  "memberships",
  {
    orgId: uuid("org_id").references(() => organizations.id).notNull(),
    userId: uuid("user_id")
      .references(() => authUsers.id, { onDelete: "cascade" })
      .notNull(),
    role: memberRole("role").default("member").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] }), index("memberships_user_id_idx").on(t.userId)],
);

// Who/what wrote a row (P1.1, #333). created_by is the human or service principal (auth.users id);
// actor names the kind of writer ('user', 'agent:eve', 'worker:preproduction', 'watcher:obs', …).
// Rows from before P1 carry actor 'legacy'. Since P1.6 (#366, migration 0018) there is no default:
// a write that doesn't say who made it fails.
export const attribution = () => ({
  createdBy: uuid("created_by").references(() => authUsers.id, { onDelete: "set null" }),
  actor: text("actor").notNull(),
});

// Projects span domains (tasks, runs, artifacts, chat), so they live in core (approved N3; moved
// from tasks.projects in 0015 with the same ids).
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orgId: uuid("org_id").references(() => organizations.id).notNull(),
    name: text("name").notNull(),
    description: text("description"),
    status: text("status").default("active").notNull(),
    ...attribution(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique("projects_org_id_id_unique").on(t.orgId, t.id), index("projects_org_id_idx").on(t.orgId)],
);

// The DB-side mirror of the Next.js domain registry (RFC #12) — one row per
// domain, read by the sidebar (and later eve) instead of each hardcoding its
// own list of what departments exist.
export const domainRegistry = pgTable("domain_registry", {
  domainKey: text("domain_key").primaryKey(),
  label: text("label").notNull(),
  icon: text("icon"),
  // 'domain' = a department with its own Postgres schema; 'page' = a native platform page;
  // 'embed' = a framed tool. Allowed values + per-kind requirements are CHECKs in 0012.
  kind: text("kind").default("domain").notNull(),
  schemaName: text("schema_name"),
  embedUrl: text("embed_url"),
  enabled: boolean("enabled").default(true).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
});
