-- Reverses 0016_rls-policies (#337): restores the 0001-era policies and grants exactly as they were.
-- Not run by the migrator: apply as supabase_admin in one transaction after `just backup`, then delete
-- the 0016 row from drizzle.__drizzle_migrations (created_at = 0016's journal `when`).
BEGIN;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT schemaname, tablename, policyname FROM pg_policies
           WHERE schemaname IN ('public', 'tasks', 'chat', 'content') LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;
CREATE POLICY "org members can access" ON public.organizations USING (id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
CREATE POLICY "org members can access" ON public.memberships USING (org_id IN (SELECT memberships_1.org_id FROM memberships memberships_1 WHERE memberships_1.user_id = auth.uid()));
CREATE POLICY "anyone signed in can read the registry" ON public.domain_registry FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "org members can access" ON public.projects USING (org_id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
CREATE POLICY "org members can access" ON tasks.tasks USING (org_id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
CREATE POLICY "org members can access" ON tasks.task_events USING (org_id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
CREATE POLICY "org members can access" ON chat.conversations USING (org_id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
CREATE POLICY "org members can access" ON chat.messages USING (conversation_id IN (SELECT conversations.id FROM chat.conversations));
CREATE POLICY "org members can access" ON content.content_assets USING (org_id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
CREATE POLICY "org members can access" ON content.obs_templates USING (org_id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
CREATE POLICY "org members can access" ON content.runs USING (org_id IN (SELECT memberships.org_id FROM memberships WHERE memberships.user_id = auth.uid()));
REVOKE ALL ON public.projects, tasks.tasks, tasks.task_events, chat.conversations, chat.messages,
  content.content_assets, content.obs_templates, content.runs FROM authenticated;
REVOKE USAGE ON SCHEMA tasks, chat, content FROM authenticated;
GRANT ALL ON public.organizations, public.memberships, public.domain_registry TO anon, authenticated;
DROP SCHEMA authz CASCADE;
COMMIT;
