-- P2 G2 (#369): authenticated identity at the DB boundary — the verifier, not yet wired in.
-- Spec: docs/superpowers/specs/2026-10-07-p2-service-identity-grant-design.md (§5, §13).
--
-- Adds the registry of signing keys and the functions that verify a credential:
--   authz.assume(token)  — verify, then hold the token for this transaction (withDb calls it, G3)
--   authz.principal()    — the verified identity of this transaction, or NULL; re-verifies each call,
--                          judged at transaction start (now()), so a transaction that starts valid
--                          finishes valid. A token planted with set_config is only as good as its own
--                          signature: there is no unsigned path to an identity.
-- Nothing reads these yet: the P1 policies keep using auth.uid() until G4 (amendment R1).
-- Ed25519 comes from pgsodium (decision D2a), used only through authz.verify_ed25519.
-- Reverse with down/0019_authz-assume.down.sql.

CREATE EXTENSION IF NOT EXISTS pgsodium;
--> statement-breakpoint

-- 1. Signing keys. One row per key; a principal may hold two active keys during a rotation. Written
--    only through the admin hatch (packages/db/auth-key.ts); no app role can read or write it.
CREATE TABLE "authz"."principal_keys" (
  "kid" text PRIMARY KEY CHECK ("kid" ~ '^[a-z0-9][a-z0-9._:-]{0,63}$'),
  "principal_slug" text NOT NULL CHECK ("principal_slug" ~ '^[a-z]+:[a-z0-9_-]+$'),
  "kind" text NOT NULL CHECK ("kind" IN ('human_issuer', 'service')),
  "principal_id" uuid REFERENCES "auth"."users"("id") ON DELETE CASCADE,
  "public_key" bytea NOT NULL CHECK (length("public_key") = 32),
  "status" text NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'retired', 'revoked')),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "status_changed_at" timestamptz,
  -- web is the only human issuer and is not itself a principal; every service key belongs to a user
  CHECK (("kind" = 'human_issuer' AND "principal_slug" = 'mytodo:web' AND "principal_id" IS NULL)
      OR ("kind" = 'service' AND "principal_slug" <> 'mytodo:web' AND "principal_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "authz"."principal_keys" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON "authz"."principal_keys" FROM PUBLIC, "anon", "authenticated";
--> statement-breakpoint

-- 2. The verified identity of a transaction.
CREATE TYPE "authz"."identity" AS (
  "subject" uuid,            -- on whose behalf: the human, or the service itself when autonomous
  "acting_principal" uuid,   -- who is acting: the service, or the human for web's own requests
  "org" uuid,
  "actor" text,              -- 'user' or the acting service slug, e.g. 'worker:preproduction'
  "role" public.member_role, -- effective: the lower of the subject's and the acting principal's role
  "run" uuid,                -- set when web bound the grant to one run
  "grant_jti" uuid           -- the human grant's jti, or the service credential's when autonomous
);
--> statement-breakpoint

-- 3. Primitives (internal: no grants).
CREATE FUNCTION "authz"."verify_ed25519"(msg bytea, sig bytea, pub bytea) RETURNS boolean
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF length(sig) <> 64 OR length(pub) <> 32 THEN RETURN false; END IF;
  RETURN pgsodium.crypto_sign_verify_detached(sig, msg, pub);
EXCEPTION WHEN OTHERS THEN
  RETURN false; -- fail closed; the CI canary (authz-assume.test.ts) catches a missing pgsodium
END $$;
--> statement-breakpoint
CREATE FUNCTION "authz"."b64url"(t text) RETURNS bytea
  LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT decode(rpad(translate(t, '-_', '+/'), (length(t) + 3) / 4 * 4, '='), 'base64')
$$;
--> statement-breakpoint
CREATE FUNCTION "authz"."deny"(reason text) RETURNS void
  LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'authz: %', reason USING ERRCODE = '28000';
END $$;
--> statement-breakpoint

-- One compact JWS: shape, algorithm, key, signature, audience, validity window, issuer.
-- Returns {kind, slug, principal_id, claims}. Raises 28000 with a reason code on any failure.
CREATE FUNCTION "authz"."verify_jws"(tok text) RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  p text[]; h jsonb; c jsonb; k authz.principal_keys;
  now_s numeric := extract(epoch FROM now());
  skew constant numeric := 30;
  iat numeric; exp numeric; nbf numeric;
BEGIN
  IF tok IS NULL OR length(tok) > 4096 OR tok !~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' THEN
    PERFORM authz.deny('malformed');
  END IF;
  p := string_to_array(tok, '.');
  BEGIN
    h := convert_from(authz.b64url(p[1]), 'UTF8')::jsonb;
    c := convert_from(authz.b64url(p[2]), 'UTF8')::jsonb;
  EXCEPTION WHEN data_exception OR invalid_text_representation THEN
    PERFORM authz.deny('malformed');
  END;
  IF jsonb_typeof(h) <> 'object' OR jsonb_typeof(c) <> 'object' THEN PERFORM authz.deny('malformed'); END IF;
  IF h->>'alg' IS DISTINCT FROM 'EdDSA' THEN PERFORM authz.deny('bad_alg'); END IF;

  SELECT * INTO k FROM authz.principal_keys WHERE kid = h->>'kid';
  IF NOT FOUND THEN PERFORM authz.deny('unknown_key'); END IF;
  IF k.status = 'revoked' THEN PERFORM authz.deny('key_revoked'); END IF;
  IF k.status = 'retired' THEN PERFORM authz.deny('key_retired'); END IF;
  IF NOT authz.verify_ed25519(convert_to(p[1] || '.' || p[2], 'UTF8'), authz.b64url(p[3]), k.public_key) THEN
    PERFORM authz.deny('bad_signature');
  END IF;

  IF c->>'iss' IS DISTINCT FROM k.principal_slug THEN PERFORM authz.deny('impersonation'); END IF;
  IF c->>'aud' IS DISTINCT FROM 'mytodo:db' THEN PERFORM authz.deny('bad_audience'); END IF;
  IF jsonb_typeof(c->'iat') <> 'number' OR jsonb_typeof(c->'exp') <> 'number' THEN PERFORM authz.deny('malformed'); END IF;
  iat := (c->>'iat')::numeric; exp := (c->>'exp')::numeric; nbf := (c->>'nbf')::numeric;
  IF iat > now_s + skew OR (nbf IS NOT NULL AND nbf > now_s + skew) THEN PERFORM authz.deny('not_yet_valid'); END IF;
  IF exp < now_s - skew THEN PERFORM authz.deny('expired'); END IF;
  -- a validly signed long-lived token is still refused: service credentials 120 s, human grants 60 min
  IF exp - iat > (CASE k.kind WHEN 'service' THEN 120 ELSE 3600 END) THEN PERFORM authz.deny('lifetime_exceeded'); END IF;

  RETURN jsonb_build_object('kind', k.kind, 'slug', k.principal_slug, 'principal_id', k.principal_id, 'claims', c);
END $$;
--> statement-breakpoint

-- A credential → the identity it proves (spec §5.4). Raises 28000 with a reason code.
CREATE FUNCTION "authz"."verify_credential"(tok text) RETURNS authz.identity
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v jsonb := authz.verify_jws(tok);
  c jsonb := v->'claims';
  g jsonb; gc jsonb;
  id authz.identity;
  human_role public.member_role; service_role public.member_role;
BEGIN
  BEGIN
    id.org := (c->>'org')::uuid;
    IF id.org IS NULL THEN PERFORM authz.deny('malformed'); END IF;

    IF v->>'kind' = 'human_issuer' THEN
      -- web's own request: the human grant presented directly, so web must be among the actors it names
      IF jsonb_typeof(c->'act') <> 'array' OR NOT (c->'act' ? 'web') THEN PERFORM authz.deny('delegation_refused'); END IF;
      id.subject := (c->>'sub')::uuid;
      id.acting_principal := id.subject;
      id.actor := 'user';
      id.run := (c->>'run')::uuid;
      id.grant_jti := (c->>'jti')::uuid;
      SELECT m.role INTO human_role FROM public.memberships m WHERE m.org_id = id.org AND m.user_id = id.subject;
      IF human_role IS NULL THEN PERFORM authz.deny('not_member'); END IF;
      id.role := human_role;
      RETURN id;
    END IF;

    -- a service credential, signed by the service's own key (verify_jws checked iss against the kid)
    id.acting_principal := (v->>'principal_id')::uuid;
    id.actor := v->>'slug';
    SELECT m.role INTO service_role FROM public.memberships m WHERE m.org_id = id.org AND m.user_id = id.acting_principal;
    IF service_role IS NULL THEN PERFORM authz.deny('not_member'); END IF;

    IF c ? 'obo' THEN
      -- acting for a human: web's grant must name this service, for this org
      g := authz.verify_jws(c->>'obo');
      IF g->>'kind' <> 'human_issuer' THEN PERFORM authz.deny('impersonation'); END IF;
      gc := g->'claims';
      IF jsonb_typeof(gc->'act') <> 'array' OR NOT (gc->'act' ? id.actor) THEN PERFORM authz.deny('delegation_refused'); END IF;
      IF (gc->>'org')::uuid IS DISTINCT FROM id.org THEN PERFORM authz.deny('delegation_refused'); END IF;
      id.subject := (gc->>'sub')::uuid;
      SELECT m.role INTO human_role FROM public.memberships m WHERE m.org_id = id.org AND m.user_id = id.subject;
      IF human_role IS NULL THEN PERFORM authz.deny('not_member'); END IF;
      id.role := (CASE WHEN authz.role_rank(human_role) <= authz.role_rank(service_role) THEN human_role ELSE service_role END);
      id.run := (gc->>'run')::uuid;
      id.grant_jti := (gc->>'jti')::uuid;
    ELSE
      id.subject := id.acting_principal;
      id.role := service_role;
      id.grant_jti := (c->>'jti')::uuid;
    END IF;
    RETURN id;
  EXCEPTION WHEN data_exception OR invalid_text_representation THEN
    PERFORM authz.deny('malformed');
  END;
END $$;
--> statement-breakpoint

-- 4. The entry point withDb calls first in every transaction (G3), and the per-transaction reader.
CREATE FUNCTION "authz"."assume"(tok text) RETURNS authz.identity
  LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE id authz.identity; h jsonb; c jsonb;
BEGIN
  id := authz.verify_credential(tok);
  PERFORM set_config('authz.token', tok, true);
  RETURN id;
EXCEPTION WHEN SQLSTATE '28000' THEN
  -- log the reason and identifiers, never the token
  BEGIN
    h := convert_from(authz.b64url(split_part(tok, '.', 1)), 'UTF8')::jsonb;
    c := convert_from(authz.b64url(split_part(tok, '.', 2)), 'UTF8')::jsonb;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RAISE LOG 'authz.assume rejected: % (kid=% iss=% jti=%)', SQLERRM, h->>'kid', c->>'iss', c->>'jti';
  RAISE;
END $$;
--> statement-breakpoint
CREATE FUNCTION "authz"."principal"() RETURNS authz.identity
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE tok text := nullif(current_setting('authz.token', true), '');
BEGIN
  IF tok IS NULL THEN RETURN NULL; END IF;
  RETURN authz.verify_credential(tok);
EXCEPTION WHEN SQLSTATE '28000' THEN
  RETURN NULL; -- no valid credential means no identity: P1's no-claims behaviour (0 rows, writes denied)
END $$;
--> statement-breakpoint
CREATE FUNCTION "authz"."subject"() RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT (authz.principal()).subject $$;
--> statement-breakpoint
CREATE FUNCTION "authz"."acting_principal"() RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT (authz.principal()).acting_principal $$;
--> statement-breakpoint
CREATE FUNCTION "authz"."org"() RETURNS uuid LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT (authz.principal()).org $$;
--> statement-breakpoint
CREATE FUNCTION "authz"."actor"() RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT (authz.principal()).actor $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "authz"."verify_ed25519"(bytea, bytea, bytea), "authz"."b64url"(text), "authz"."deny"(text),
  "authz"."verify_jws"(text), "authz"."verify_credential"(text), "authz"."assume"(text), "authz"."principal"(),
  "authz"."subject"(), "authz"."acting_principal"(), "authz"."org"(), "authz"."actor"() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "authz"."assume"(text), "authz"."principal"(), "authz"."subject"(), "authz"."acting_principal"(),
  "authz"."org"(), "authz"."actor"() TO "authenticated";
