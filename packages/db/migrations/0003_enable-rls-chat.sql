ALTER TABLE "chat"."conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "chat"."messages" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY "org members can access" ON "chat"."conversations"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
--> statement-breakpoint

CREATE POLICY "org members can access" ON "chat"."messages"
  USING (conversation_id IN (SELECT id FROM chat.conversations));
--> statement-breakpoint

INSERT INTO "public"."domain_registry" (domain_key, label, icon, schema_name, sort_order)
VALUES ('chat', 'Chat', 'message-circle', 'chat', 1);
