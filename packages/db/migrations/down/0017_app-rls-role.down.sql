-- Reverses 0017_app-rls-role (#341). Apply as supabase_admin after `just backup`, once no app connects
-- as app_rls; then delete the 0017 row from drizzle.__drizzle_migrations.
BEGIN;
REVOKE "authenticated" FROM "app_rls";
DROP ROLE IF EXISTS "app_rls";
COMMIT;
