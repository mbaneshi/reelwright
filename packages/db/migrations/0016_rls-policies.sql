-- P1.2 (#337): real row-level security. Replaces the 0001-era "org members can access" policies, which
-- recurse (42P17) for any non-bypass role, and grants `authenticated` exactly what the policies allow.
-- Live apps are unaffected until the P1.6 cutover: they still connect as the BYPASSRLS `postgres` role.
-- Reverse with down/0016_rls-policies.down.sql.

-- 1. authz helpers. SECURITY DEFINER (owner postgres, BYPASSRLS) so the membership lookup is not itself
--    filtered by RLS — that is what breaks the recursion. search_path is empty and every name is
--    schema-qualified. The schema is not exposed to PostgREST.
CREATE SCHEMA "authz";
--> statement-breakpoint
REVOKE ALL ON SCHEMA "authz" FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA "authz" TO "authenticated";
--> statement-breakpoint
CREATE FUNCTION "authz"."role_rank"(r public.member_role) RETURNS integer
  LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE r WHEN 'viewer' THEN 1 WHEN 'member' THEN 2 WHEN 'admin' THEN 3 WHEN 'owner' THEN 4 END
$$;
--> statement-breakpoint
CREATE FUNCTION "authz"."is_member"(org uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.org_id = org AND m.user_id = (SELECT auth.uid())
  )
$$;
--> statement-breakpoint
CREATE FUNCTION "authz"."has_role"(org uuid, min public.member_role) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.org_id = org AND m.user_id = (SELECT auth.uid())
      AND authz.role_rank(m.role) >= authz.role_rank(min)
  )
$$;
--> statement-breakpoint
-- Set-returning forms used by the policies: `org_id IN (SELECT authz.member_org_ids())` is evaluated
-- once per statement (an InitPlan) instead of once per row, which is what a per-row is_member(org_id)
-- call would cost. is_member/has_role stay for point checks in application code.
CREATE FUNCTION "authz"."member_org_ids"() RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.org_id FROM public.memberships m WHERE m.user_id = (SELECT auth.uid())
$$;
--> statement-breakpoint
CREATE FUNCTION "authz"."org_ids_with_role"(min public.member_role) RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.org_id FROM public.memberships m
  WHERE m.user_id = (SELECT auth.uid()) AND authz.role_rank(m.role) >= authz.role_rank(min)
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "authz"."role_rank"(public.member_role), "authz"."is_member"(uuid), "authz"."has_role"(uuid, public.member_role),
  "authz"."member_org_ids"(), "authz"."org_ids_with_role"(public.member_role) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "authz"."role_rank"(public.member_role), "authz"."is_member"(uuid), "authz"."has_role"(uuid, public.member_role),
  "authz"."member_org_ids"(), "authz"."org_ids_with_role"(public.member_role) TO "authenticated";
--> statement-breakpoint

-- 2. Drop every existing policy (all recursive or role-blind).
DROP POLICY "org members can access" ON "public"."organizations";
--> statement-breakpoint
DROP POLICY "org members can access" ON "public"."memberships";
--> statement-breakpoint
DROP POLICY "anyone signed in can read the registry" ON "public"."domain_registry";
--> statement-breakpoint
DROP POLICY "org members can access" ON "public"."projects";
--> statement-breakpoint
DROP POLICY "org members can access" ON "tasks"."tasks";
--> statement-breakpoint
DROP POLICY "org members can access" ON "tasks"."task_events";
--> statement-breakpoint
DROP POLICY "org members can access" ON "chat"."conversations";
--> statement-breakpoint
DROP POLICY "org members can access" ON "chat"."messages";
--> statement-breakpoint
DROP POLICY "org members can access" ON "content"."content_assets";
--> statement-breakpoint
DROP POLICY "org members can access" ON "content"."obs_templates";
--> statement-breakpoint
DROP POLICY "org members can access" ON "content"."runs";
--> statement-breakpoint

-- 3. Core tables.
--    organizations: members read their own; owners rename. Creating/deleting orgs is provisioning (admin).
CREATE POLICY "org_select" ON "public"."organizations" FOR SELECT TO "authenticated"
  USING (id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "org_update" ON "public"."organizations" FOR UPDATE TO "authenticated"
  USING (id IN (SELECT authz.org_ids_with_role('owner'))) WITH CHECK (id IN (SELECT authz.org_ids_with_role('owner')));
--> statement-breakpoint
--    memberships: you see your own memberships and your orgs' rosters; only owners change them.
CREATE POLICY "membership_select" ON "public"."memberships" FOR SELECT TO "authenticated"
  USING (user_id = (SELECT auth.uid()) OR org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "membership_insert" ON "public"."memberships" FOR INSERT TO "authenticated"
  WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('owner')));
--> statement-breakpoint
CREATE POLICY "membership_update" ON "public"."memberships" FOR UPDATE TO "authenticated"
  USING (org_id IN (SELECT authz.org_ids_with_role('owner'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('owner')));
--> statement-breakpoint
CREATE POLICY "membership_delete" ON "public"."memberships" FOR DELETE TO "authenticated"
  USING (org_id IN (SELECT authz.org_ids_with_role('owner')));
--> statement-breakpoint
--    domain_registry: a global catalog, read-only for signed-in users.
CREATE POLICY "registry_select" ON "public"."domain_registry" FOR SELECT TO "authenticated" USING (true);
--> statement-breakpoint

-- 4. Org-owned tables with attribution. SELECT: any member (viewer included). INSERT: member or above,
--    and the row must be attributed to the caller. UPDATE: member or above, staying in an org where
--    the caller is member or above. DELETE: admin or above.
CREATE POLICY "projects_select" ON "public"."projects" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "projects_insert" ON "public"."projects" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')) AND created_by = (SELECT auth.uid()));
--> statement-breakpoint
CREATE POLICY "projects_update" ON "public"."projects" FOR UPDATE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('member'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint
CREATE POLICY "projects_delete" ON "public"."projects" FOR DELETE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('admin')));
--> statement-breakpoint
CREATE POLICY "tasks_select" ON "tasks"."tasks" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "tasks_insert" ON "tasks"."tasks" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')) AND created_by = (SELECT auth.uid()));
--> statement-breakpoint
CREATE POLICY "tasks_update" ON "tasks"."tasks" FOR UPDATE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('member'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint
CREATE POLICY "tasks_delete" ON "tasks"."tasks" FOR DELETE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('admin')));
--> statement-breakpoint
CREATE POLICY "conversations_select" ON "chat"."conversations" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "conversations_insert" ON "chat"."conversations" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')) AND created_by = (SELECT auth.uid()));
--> statement-breakpoint
CREATE POLICY "conversations_update" ON "chat"."conversations" FOR UPDATE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('member'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint
CREATE POLICY "conversations_delete" ON "chat"."conversations" FOR DELETE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('admin')));
--> statement-breakpoint
CREATE POLICY "messages_select" ON "chat"."messages" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "messages_insert" ON "chat"."messages" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')) AND created_by = (SELECT auth.uid()));
--> statement-breakpoint
CREATE POLICY "messages_update" ON "chat"."messages" FOR UPDATE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('member'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint
CREATE POLICY "messages_delete" ON "chat"."messages" FOR DELETE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('admin')));
--> statement-breakpoint
CREATE POLICY "content_assets_select" ON "content"."content_assets" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "content_assets_insert" ON "content"."content_assets" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')) AND created_by = (SELECT auth.uid()));
--> statement-breakpoint
CREATE POLICY "content_assets_update" ON "content"."content_assets" FOR UPDATE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('member'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint
CREATE POLICY "content_assets_delete" ON "content"."content_assets" FOR DELETE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('admin')));
--> statement-breakpoint
CREATE POLICY "obs_templates_select" ON "content"."obs_templates" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "obs_templates_insert" ON "content"."obs_templates" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')) AND created_by = (SELECT auth.uid()));
--> statement-breakpoint
CREATE POLICY "obs_templates_update" ON "content"."obs_templates" FOR UPDATE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('member'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint
CREATE POLICY "obs_templates_delete" ON "content"."obs_templates" FOR DELETE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('admin')));
--> statement-breakpoint
CREATE POLICY "runs_select" ON "content"."runs" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "runs_insert" ON "content"."runs" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')) AND created_by = (SELECT auth.uid()));
--> statement-breakpoint
CREATE POLICY "runs_update" ON "content"."runs" FOR UPDATE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('member'))) WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint
CREATE POLICY "runs_delete" ON "content"."runs" FOR DELETE TO "authenticated" USING (org_id IN (SELECT authz.org_ids_with_role('admin')));
--> statement-breakpoint
--    task_events: an append-only log — members read and append; nobody edits or deletes.
CREATE POLICY "task_events_select" ON "tasks"."task_events" FOR SELECT TO "authenticated" USING (org_id IN (SELECT authz.member_org_ids()));
--> statement-breakpoint
CREATE POLICY "task_events_insert" ON "tasks"."task_events" FOR INSERT TO "authenticated" WITH CHECK (org_id IN (SELECT authz.org_ids_with_role('member')));
--> statement-breakpoint

-- 5. Grants: exactly what the policies allow, to `authenticated`; nothing to `anon` on app tables.
GRANT USAGE ON SCHEMA "tasks", "chat", "content" TO "authenticated";
--> statement-breakpoint
REVOKE ALL ON "public"."organizations", "public"."memberships", "public"."domain_registry", "public"."projects" FROM "anon";
--> statement-breakpoint
REVOKE ALL ON "public"."organizations", "public"."memberships", "public"."domain_registry", "public"."projects" FROM "authenticated";
--> statement-breakpoint
GRANT SELECT, UPDATE ON "public"."organizations" TO "authenticated";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "public"."memberships" TO "authenticated";
--> statement-breakpoint
GRANT SELECT ON "public"."domain_registry" TO "authenticated";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "public"."projects", "tasks"."tasks", "chat"."conversations", "chat"."messages",
  "content"."content_assets", "content"."obs_templates", "content"."runs" TO "authenticated";
--> statement-breakpoint
GRANT SELECT, INSERT ON "tasks"."task_events" TO "authenticated";
