-- Reverses 0015_tenancy-schema (#333). Not run by the migrator: apply by hand as supabase_admin, in one
-- transaction, after `just backup`, then delete the 0015 row from drizzle.__drizzle_migrations
-- (created_at = the journal `when` of 0015). Attribution data written after 0015 is lost.
-- The 'viewer' enum value is left in place: Postgres can't drop an enum value, and no row uses it.
BEGIN;
DROP TRIGGER IF EXISTS "runs_set_updated_at" ON "content"."runs";
DROP TRIGGER IF EXISTS "obs_templates_set_updated_at" ON "content"."obs_templates";
DROP TRIGGER IF EXISTS "content_assets_set_updated_at" ON "content"."content_assets";
DROP TRIGGER IF EXISTS "conversations_set_updated_at" ON "chat"."conversations";
DROP TRIGGER IF EXISTS "tasks_set_updated_at" ON "tasks"."tasks";
DROP TRIGGER IF EXISTS "projects_set_updated_at" ON "public"."projects";
DROP FUNCTION IF EXISTS "public"."set_updated_at"();
ALTER TABLE "content"."content_assets" DROP COLUMN "updated_at";
ALTER TABLE "public"."projects" DROP COLUMN "updated_at";

ALTER TABLE "content"."runs" DROP COLUMN "initiated_by", DROP COLUMN "actor", DROP COLUMN "created_by";
ALTER TABLE "content"."obs_templates" DROP COLUMN "actor", DROP COLUMN "created_by";
ALTER TABLE "content"."content_assets" DROP COLUMN "actor", DROP COLUMN "created_by";
ALTER TABLE "chat"."messages" DROP COLUMN "actor", DROP COLUMN "created_by";
ALTER TABLE "chat"."conversations" DROP COLUMN "actor", DROP COLUMN "created_by";
ALTER TABLE "tasks"."tasks" DROP COLUMN "actor", DROP COLUMN "created_by";
ALTER TABLE "public"."projects" DROP COLUMN "actor", DROP COLUMN "created_by";

DROP INDEX "content"."runs_org_id_idx", "content"."obs_templates_org_id_idx", "content"."content_assets_org_id_idx",
  "chat"."messages_org_id_idx", "chat"."conversations_org_id_idx", "tasks"."task_events_org_id_idx",
  "tasks"."tasks_org_id_idx", "public"."projects_org_id_idx";

ALTER TABLE "tasks"."task_events" DROP CONSTRAINT "task_events_task_org_fk";
ALTER TABLE "tasks"."task_events" ADD CONSTRAINT "task_events_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "tasks"."tasks"("id");
ALTER TABLE "tasks"."tasks" DROP CONSTRAINT "tasks_project_org_fk";
ALTER TABLE "chat"."messages" DROP CONSTRAINT "messages_conversation_org_fk";
ALTER TABLE "chat"."messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "chat"."conversations"("id");

DROP TRIGGER IF EXISTS "messages_fill_org_id" ON "chat"."messages";
DROP FUNCTION IF EXISTS "chat"."messages_fill_org_id"();
ALTER TABLE "chat"."messages" DROP COLUMN "org_id";

ALTER TABLE "chat"."conversations" DROP CONSTRAINT "conversations_org_id_id_unique";
ALTER TABLE "tasks"."tasks" DROP CONSTRAINT "tasks_org_id_id_unique";
ALTER TABLE "public"."projects" DROP CONSTRAINT "projects_org_id_id_unique";

ALTER TABLE "public"."projects" SET SCHEMA "tasks";
ALTER TABLE "tasks"."tasks" ADD CONSTRAINT "tasks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "tasks"."projects"("id");

DROP INDEX "public"."memberships_user_id_idx";
ALTER TABLE "public"."memberships" DROP CONSTRAINT "memberships_user_id_users_id_fk";
ALTER TABLE "public"."memberships" DROP CONSTRAINT "memberships_org_id_user_id_pk";
COMMIT;
