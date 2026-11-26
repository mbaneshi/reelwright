-- P1.3 (#341): the login role every app process will use (cutover in P1.6). It holds no privileges of
-- its own — not on tables, schemas or functions — so a session connected as app_rls can do nothing
-- until it switches to `authenticated`, and then only what the 0016 policies allow for the claims it
-- sets. NOINHERIT plus a membership granted WITH INHERIT FALSE means none of `authenticated`'s grants
-- apply implicitly. NOBYPASSRLS: policies always apply. The password is set out of band by
-- scripts/db-set-app-password (never in git). Reverse with down/0017_app-rls-role.down.sql.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_rls') THEN
    CREATE ROLE "app_rls" LOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END $$;
--> statement-breakpoint
GRANT "authenticated" TO "app_rls" WITH INHERIT FALSE, SET TRUE;
