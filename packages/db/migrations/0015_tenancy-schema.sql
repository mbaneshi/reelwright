-- P1.1 (#333): tenancy schema. Database-only and additive for the running apps: every new NOT NULL
-- column has a default or a fill trigger, so pre-cutover writers keep working until P1.5/P1.6.
-- Applied with `just backup` then `just db-migrate`; reverse with down/0015_tenancy-schema.down.sql.

-- 1. Roles: viewer = read-only (ranking applied by the authz helpers in P1.2). ADD VALUE is allowed in
--    a transaction on PG17 as long as the new value isn't used in it — it isn't.
ALTER TYPE "public"."member_role" ADD VALUE IF NOT EXISTS 'viewer';
--> statement-breakpoint

-- 2. Memberships: one row per (org, user), tied to the real auth user.
-- 0001 seeded a membership for a specific auth user id. On any database where that user doesn't
-- exist (a fresh install, CI) the row is an orphan: a membership with no identity. It can't satisfy
-- the FK below and grants nothing, so it goes. On the live DB the user exists and this deletes 0 rows.
DELETE FROM "public"."memberships" m WHERE NOT EXISTS (SELECT 1 FROM "auth"."users" u WHERE u."id" = m."user_id");
--> statement-breakpoint
ALTER TABLE "public"."memberships" ADD CONSTRAINT "memberships_org_id_user_id_pk" PRIMARY KEY ("org_id", "user_id");
--> statement-breakpoint
ALTER TABLE "public"."memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;
--> statement-breakpoint
CREATE INDEX "memberships_user_id_idx" ON "public"."memberships" ("user_id");
--> statement-breakpoint

-- 3. Projects move to core with the same ids (approved N3). Policy, grants and FKs move with the table.
ALTER TABLE "tasks"."projects" SET SCHEMA "public";
--> statement-breakpoint

-- 4. Parents get UNIQUE (org_id, id) so children can reference (org_id, parent_id).
ALTER TABLE "public"."projects" ADD CONSTRAINT "projects_org_id_id_unique" UNIQUE ("org_id", "id");
--> statement-breakpoint
ALTER TABLE "tasks"."tasks" ADD CONSTRAINT "tasks_org_id_id_unique" UNIQUE ("org_id", "id");
--> statement-breakpoint
ALTER TABLE "chat"."conversations" ADD CONSTRAINT "conversations_org_id_id_unique" UNIQUE ("org_id", "id");
--> statement-breakpoint

-- 5. chat.messages gets its own org_id (backfilled), filled from the conversation when a writer omits it.
ALTER TABLE "chat"."messages" ADD COLUMN "org_id" uuid;
--> statement-breakpoint
UPDATE "chat"."messages" m SET "org_id" = c."org_id" FROM "chat"."conversations" c WHERE c."id" = m."conversation_id";
--> statement-breakpoint
ALTER TABLE "chat"."messages" ALTER COLUMN "org_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "chat"."messages" ADD CONSTRAINT "messages_org_id_organizations_id_fk"
  FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id");
--> statement-breakpoint
CREATE FUNCTION "chat"."messages_fill_org_id"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.org_id IS NULL THEN
    SELECT c.org_id INTO NEW.org_id FROM chat.conversations c WHERE c.id = NEW.conversation_id;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "messages_fill_org_id" BEFORE INSERT ON "chat"."messages"
  FOR EACH ROW EXECUTE FUNCTION "chat"."messages_fill_org_id"();
--> statement-breakpoint

-- 6. Composite FKs: a child can't point at a parent in another org.
ALTER TABLE "chat"."messages" DROP CONSTRAINT "messages_conversation_id_conversations_id_fk";
--> statement-breakpoint
ALTER TABLE "chat"."messages" ADD CONSTRAINT "messages_conversation_org_fk"
  FOREIGN KEY ("org_id", "conversation_id") REFERENCES "chat"."conversations"("org_id", "id");
--> statement-breakpoint
ALTER TABLE "tasks"."tasks" DROP CONSTRAINT "tasks_project_id_projects_id_fk";
--> statement-breakpoint
ALTER TABLE "tasks"."tasks" ADD CONSTRAINT "tasks_project_org_fk"
  FOREIGN KEY ("org_id", "project_id") REFERENCES "public"."projects"("org_id", "id");
--> statement-breakpoint
ALTER TABLE "tasks"."task_events" DROP CONSTRAINT "task_events_task_id_tasks_id_fk";
--> statement-breakpoint
ALTER TABLE "tasks"."task_events" ADD CONSTRAINT "task_events_task_org_fk"
  FOREIGN KEY ("org_id", "task_id") REFERENCES "tasks"."tasks"("org_id", "id");
--> statement-breakpoint

-- 7. org_id indexes (RLS predicates filter on them from P1.2).
CREATE INDEX "projects_org_id_idx" ON "public"."projects" ("org_id");
--> statement-breakpoint
CREATE INDEX "tasks_org_id_idx" ON "tasks"."tasks" ("org_id");
--> statement-breakpoint
CREATE INDEX "task_events_org_id_idx" ON "tasks"."task_events" ("org_id");
--> statement-breakpoint
CREATE INDEX "conversations_org_id_idx" ON "chat"."conversations" ("org_id");
--> statement-breakpoint
CREATE INDEX "messages_org_id_idx" ON "chat"."messages" ("org_id");
--> statement-breakpoint
CREATE INDEX "content_assets_org_id_idx" ON "content"."content_assets" ("org_id");
--> statement-breakpoint
CREATE INDEX "obs_templates_org_id_idx" ON "content"."obs_templates" ("org_id");
--> statement-breakpoint
CREATE INDEX "runs_org_id_idx" ON "content"."runs" ("org_id");
--> statement-breakpoint

-- 8. Attribution. created_by → auth.users (kept as NULL if the user is deleted); actor names the kind
--    of writer. Existing rows: created_by = their org's owner (if any), actor = 'legacy'. New rows
--    default to 'unattributed' until P1.6 removes the default.
ALTER TABLE "public"."projects" ADD COLUMN "created_by" uuid, ADD COLUMN "actor" text DEFAULT 'unattributed' NOT NULL;
--> statement-breakpoint
ALTER TABLE "tasks"."tasks" ADD COLUMN "created_by" uuid, ADD COLUMN "actor" text DEFAULT 'unattributed' NOT NULL;
--> statement-breakpoint
ALTER TABLE "chat"."conversations" ADD COLUMN "created_by" uuid, ADD COLUMN "actor" text DEFAULT 'unattributed' NOT NULL;
--> statement-breakpoint
ALTER TABLE "chat"."messages" ADD COLUMN "created_by" uuid, ADD COLUMN "actor" text DEFAULT 'unattributed' NOT NULL;
--> statement-breakpoint
ALTER TABLE "content"."content_assets" ADD COLUMN "created_by" uuid, ADD COLUMN "actor" text DEFAULT 'unattributed' NOT NULL;
--> statement-breakpoint
ALTER TABLE "content"."obs_templates" ADD COLUMN "created_by" uuid, ADD COLUMN "actor" text DEFAULT 'unattributed' NOT NULL;
--> statement-breakpoint
ALTER TABLE "content"."runs" ADD COLUMN "created_by" uuid, ADD COLUMN "actor" text DEFAULT 'unattributed' NOT NULL,
  ADD COLUMN "initiated_by" uuid;
--> statement-breakpoint
ALTER TABLE "public"."projects" ADD CONSTRAINT "projects_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "tasks"."tasks" ADD CONSTRAINT "tasks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "chat"."conversations" ADD CONSTRAINT "conversations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "chat"."messages" ADD CONSTRAINT "messages_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "content"."content_assets" ADD CONSTRAINT "content_assets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "content"."obs_templates" ADD CONSTRAINT "obs_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "content"."runs" ADD CONSTRAINT "runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "content"."runs" ADD CONSTRAINT "runs_initiated_by_users_id_fk" FOREIGN KEY ("initiated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
--> statement-breakpoint
-- Backfill: the org's owner (no hard-coded ids — a fresh or CI database simply has no owner, so NULL).
UPDATE "public"."projects" t SET "actor" = 'legacy', "created_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1);
--> statement-breakpoint
UPDATE "tasks"."tasks" t SET "actor" = 'legacy', "created_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1);
--> statement-breakpoint
UPDATE "chat"."conversations" t SET "actor" = 'legacy', "created_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1);
--> statement-breakpoint
UPDATE "chat"."messages" t SET "actor" = 'legacy', "created_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1);
--> statement-breakpoint
UPDATE "content"."content_assets" t SET "actor" = 'legacy', "created_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1);
--> statement-breakpoint
UPDATE "content"."obs_templates" t SET "actor" = 'legacy', "created_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1);
--> statement-breakpoint
UPDATE "content"."runs" t SET "actor" = 'legacy',
  "created_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1),
  "initiated_by" = (SELECT m.user_id FROM public.memberships m WHERE m.org_id = t.org_id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1);
--> statement-breakpoint

-- 9. updated_at: added where missing, kept current by one trigger instead of by each writer.
ALTER TABLE "public"."projects" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "content"."content_assets" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
UPDATE "public"."projects" SET "updated_at" = "created_at";
--> statement-breakpoint
UPDATE "content"."content_assets" SET "updated_at" = "created_at";
--> statement-breakpoint
CREATE FUNCTION "public"."set_updated_at"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "projects_set_updated_at" BEFORE UPDATE ON "public"."projects" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "tasks_set_updated_at" BEFORE UPDATE ON "tasks"."tasks" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "conversations_set_updated_at" BEFORE UPDATE ON "chat"."conversations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "content_assets_set_updated_at" BEFORE UPDATE ON "content"."content_assets" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "obs_templates_set_updated_at" BEFORE UPDATE ON "content"."obs_templates" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "runs_set_updated_at" BEFORE UPDATE ON "content"."runs" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();
