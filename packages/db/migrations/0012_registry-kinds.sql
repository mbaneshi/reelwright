ALTER TABLE "public"."domain_registry" ADD CONSTRAINT "domain_registry_kind_check"
  CHECK (kind IN ('domain', 'page', 'embed'));
--> statement-breakpoint
ALTER TABLE "public"."domain_registry" ADD CONSTRAINT "domain_registry_embed_url_check"
  CHECK (kind <> 'embed' OR embed_url IS NOT NULL);
--> statement-breakpoint
ALTER TABLE "public"."domain_registry" ADD CONSTRAINT "domain_registry_schema_name_check"
  CHECK (kind <> 'domain' OR schema_name IS NOT NULL);
--> statement-breakpoint
INSERT INTO "public"."domain_registry" (domain_key, label, icon, kind, embed_url, sort_order) VALUES
  ('database', 'Database', 'database', 'page',  NULL, 100),
  ('studio',   'Studio',   'layout',   'embed', 'http://studio.mytodo.localhost:8088', 110),
  ('agent',    'Agent',    'bot',      'embed', 'http://agent.mytodo.localhost:8088', 120),
  ('infra',    'Infra',    'network',  'embed', 'http://traefik.mytodo.localhost:8088/dashboard/', 130)
ON CONFLICT (domain_key) DO NOTHING;
