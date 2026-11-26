-- RLS: on by default everywhere, simple single-owner policy per RFC #12/#13.
-- Real per-tenant enforcement (JWT custom claims instead of a per-row
-- subquery) is a documented future upgrade, not needed at one org.

ALTER TABLE "public"."organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."domain_registry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tasks"."projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tasks"."tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tasks"."task_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY "org members can access" ON "public"."organizations"
  USING (id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
--> statement-breakpoint

CREATE POLICY "org members can access" ON "public"."memberships"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
--> statement-breakpoint

CREATE POLICY "anyone signed in can read the registry" ON "public"."domain_registry"
  FOR SELECT USING (auth.role() = 'authenticated');
--> statement-breakpoint

CREATE POLICY "org members can access" ON "tasks"."projects"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
--> statement-breakpoint

CREATE POLICY "org members can access" ON "tasks"."tasks"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
--> statement-breakpoint

CREATE POLICY "org members can access" ON "tasks"."task_events"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
--> statement-breakpoint

-- Seed: exactly one org, one membership (you, owner), one registry row for
-- the Tasks domain. This is the seam from RFC #13 — the shape exists, but
-- there is only ever one tenant today.

INSERT INTO "public"."organizations" (id, name)
VALUES ('00000000-0000-0000-0000-000000000001', 'personal');
--> statement-breakpoint

INSERT INTO "public"."memberships" (org_id, user_id, role)
VALUES ('00000000-0000-0000-0000-000000000001', '000ae449-58fa-4285-8fb8-03888a18a9e1', 'owner');
--> statement-breakpoint

INSERT INTO "public"."domain_registry" (domain_key, label, icon, schema_name, sort_order)
VALUES ('tasks', 'Tasks & Projects', 'check-square', 'tasks', 0);
