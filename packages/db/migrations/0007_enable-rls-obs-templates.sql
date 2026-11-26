ALTER TABLE "content"."obs_templates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY "org members can access" ON "content"."obs_templates"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
