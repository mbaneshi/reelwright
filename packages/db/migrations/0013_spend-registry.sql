-- The Spend section (#266): a platform page with no schema of its own (kind 'page', like 'database').
-- Applied by hand after merge: docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 < packages/db/migrations/0013_spend-registry.sql
INSERT INTO "public"."domain_registry" (domain_key, label, icon, kind, embed_url, sort_order) VALUES
  ('spend', 'Spend', 'wallet', 'page', NULL, 105)
ON CONFLICT (domain_key) DO NOTHING;
