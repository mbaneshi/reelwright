ALTER TABLE "content"."runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY "org members can access" ON "content"."runs"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
