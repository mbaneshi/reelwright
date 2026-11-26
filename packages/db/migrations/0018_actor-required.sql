-- P1.6 (#366): every writer now sets `actor` (web data layer, RlsStore, eve's tools, the watchers), so
-- the transitional 'unattributed' default from 0015 goes: a write that doesn't say who made it fails
-- (NOT NULL) instead of being silently stamped. Existing rows keep their values. Reverse with
-- down/0018_actor-required.down.sql.
ALTER TABLE "public"."projects" ALTER COLUMN "actor" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "tasks"."tasks" ALTER COLUMN "actor" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "chat"."conversations" ALTER COLUMN "actor" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "chat"."messages" ALTER COLUMN "actor" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "content"."content_assets" ALTER COLUMN "actor" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "content"."obs_templates" ALTER COLUMN "actor" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "content"."runs" ALTER COLUMN "actor" DROP DEFAULT;
