-- Seed the Content section's registry row (#290, P0.2). It was inserted by hand when the content
-- domain shipped (#40) and no migration ever recorded it, so a DB built from migrations alone lacked
-- it. Idempotent: a no-op on the live DB, which already has the row.
INSERT INTO "public"."domain_registry" (domain_key, label, icon, schema_name, enabled, sort_order, kind, embed_url) VALUES
  ('content', 'Content', 'video', 'content', true, 2, 'domain', NULL)
ON CONFLICT (domain_key) DO NOTHING;
