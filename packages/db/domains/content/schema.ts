import { pgSchema, uuid, text, jsonb, timestamp, boolean, index } from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import { attribution, organizations } from "../core/schema";

// Content domain (RFC #37/discussion #38). Generic bucket per the
// architecture doc's "generic bucket, promote later" principle — asset_type
// is a discriminator string, not a table per asset kind, since the set of
// asset kinds (obs_recording today, others later) is still growing and
// doesn't have real query pressure yet. Own Postgres schema per RFC #12,
// same as every other domain.

export const contentSchema = pgSchema("content");

export const contentAssets = contentSchema.table("content_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  assetType: text("asset_type").notNull(), // 'obs_recording' | ... future kinds
  payload: jsonb("payload").notNull(), // ffprobe output + scene collection + scene name, etc.
  ...attribution(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("content_assets_org_id_idx").on(t.orgId)]);

// OBS Templates (RFC-driven by #64, discussion #65) — a named launch preset: a target
// scene + per-source visibility overrides + optional auto-start-recording, applied in one
// click from the web UI. Own table, not folded into content_assets' generic bucket: a
// template is a reusable config, not a produced content artifact, and its shape (scene,
// overrides, a boolean flag) doesn't fit content_assets' asset_type/payload pattern.
export const obsTemplates = contentSchema.table("obs_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  targetScene: text("target_scene").notNull(),
  sourceOverrides: jsonb("source_overrides").notNull().default([]), // [{ sourceName: string, visible: boolean }]
  autoStartRecording: boolean("auto_start_recording").notNull().default(false),
  ...attribution(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("obs_templates_org_id_idx").on(t.orgId)]);

// Pre-production runs (#154): one idea's journey through a recipe's stages. A workflow entity,
// constantly listed and filtered by stage/status, so it gets typed columns. Its stage documents live
// in content_assets (asset_type = document kind, payload.runId/stage/version/…).
export const runs = contentSchema.table("runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  title: text("title").notNull(),
  recipe: text("recipe").notNull(),
  plan: jsonb("plan").notNull(), // recipe snapshot + per-run overrides
  stage: text("stage").notNull(),
  status: text("status").notNull().default("pending"),
  error: text("error"),
  // The human or service principal that started the run (0015); null on pre-P1 rows whose org had no owner.
  initiatedBy: uuid("initiated_by").references(() => authUsers.id, { onDelete: "set null" }),
  ...attribution(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("runs_org_id_idx").on(t.orgId)]);
