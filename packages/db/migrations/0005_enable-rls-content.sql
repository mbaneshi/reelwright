ALTER TABLE "content"."content_assets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY "org members can access" ON "content"."content_assets"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
