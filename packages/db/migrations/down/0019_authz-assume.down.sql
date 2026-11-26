-- Reverses 0019_authz-assume (#369). Nothing outside this migration depends on these objects in G2.
DROP FUNCTION IF EXISTS "authz"."actor"(), "authz"."org"(), "authz"."acting_principal"(), "authz"."subject"(),
  "authz"."principal"(), "authz"."assume"(text), "authz"."verify_credential"(text), "authz"."verify_jws"(text),
  "authz"."deny"(text), "authz"."b64url"(text), "authz"."verify_ed25519"(bytea, bytea, bytea);
DROP TYPE IF EXISTS "authz"."identity";
DROP TABLE IF EXISTS "authz"."principal_keys";
DROP EXTENSION IF EXISTS pgsodium;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1791347179472;
