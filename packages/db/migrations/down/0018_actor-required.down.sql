-- Reverses 0018_actor-required (#366): restores the transitional default. Apply as supabase_admin after
-- `just backup`, then delete the 0018 row from drizzle.__drizzle_migrations.
BEGIN;
ALTER TABLE "public"."projects" ALTER COLUMN "actor" SET DEFAULT 'unattributed';
ALTER TABLE "tasks"."tasks" ALTER COLUMN "actor" SET DEFAULT 'unattributed';
ALTER TABLE "chat"."conversations" ALTER COLUMN "actor" SET DEFAULT 'unattributed';
ALTER TABLE "chat"."messages" ALTER COLUMN "actor" SET DEFAULT 'unattributed';
ALTER TABLE "content"."content_assets" ALTER COLUMN "actor" SET DEFAULT 'unattributed';
ALTER TABLE "content"."obs_templates" ALTER COLUMN "actor" SET DEFAULT 'unattributed';
ALTER TABLE "content"."runs" ALTER COLUMN "actor" SET DEFAULT 'unattributed';
COMMIT;
