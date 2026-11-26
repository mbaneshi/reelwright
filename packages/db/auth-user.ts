// Provisioning through the privileged escape hatch (P1.3 #341 service principals; P1.4 #347 humans + orgs).
//
//   bun packages/db/auth-user.ts service <name> --org <org-uuid> [--role member]
//   bun packages/db/auth-user.ts human <email> --org <org-uuid> [--role member]   # password on stdin
//   bun packages/db/auth-user.ts org <name>                                        # prints the new org id
//   bun packages/db/auth-user.ts remove <email>                                    # user + memberships + identities
//   bun packages/db/auth-user.ts remove-org <org-uuid>                             # only if it holds no rows
//
// There is no public signup (DISABLE_SIGNUP=true) and no invitations yet (P6): accounts are created
// here. Humans get an email/password identity shaped like GoTrue's own (token columns '' not NULL, an
// auth.identities row) so GoTrue's password sign-in accepts them; the password is read from stdin,
// never from argv. Service principals have no password and can't sign in (app_metadata
// service_principal = true; the web session layer also refuses them). Runs as ADMIN_DATABASE_URL
// (`just auth-user …` sources ~/.secrets.admin); every run is audited as admin:provision:<target>.
import { explicitAdminDb } from "./admin";

const [kind, target, ...rest] = process.argv.slice(2);
const flag = (f: string) => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : undefined; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = ["owner", "admin", "member", "viewer"];
const usage = () => {
  console.error("usage: auth-user.ts service <name> --org <uuid> [--role r] | human <email> --org <uuid> [--role r] (password on stdin)\n" +
    "                    | org <name> | remove <email> | remove-org <uuid>");
  process.exit(2);
};

const org = flag("--org");
const role = flag("--role") ?? "member";
if (!kind || !target) usage();
if ((kind === "service" || kind === "human") && (!org || !UUID.test(org) || !ROLES.includes(role))) usage();
if (kind === "service" && !/^[a-z][a-z0-9-]{1,30}$/.test(target!)) usage();
if ((kind === "human" || kind === "remove") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target!)) usage();
if (kind === "org" && !/^[\w .-]{2,60}$/.test(target!)) usage();
if (kind === "remove-org" && !UUID.test(target!)) usage();
if (!["service", "human", "org", "remove", "remove-org"].includes(kind!)) usage();

async function readPassword(): Promise<string> {
  const pw = (await new Response(Bun.stdin.stream()).text()).replace(/\r?\n$/, "");
  if (pw.length < 12) { console.error("password must be at least 12 characters (read from stdin)"); process.exit(2); }
  return pw;
}

const email = kind === "service" ? `${target}@system.mytodo` : target!;
const password = kind === "human" ? await readPassword() : undefined;
const { sql, end } = explicitAdminDb(`provision:${kind === "org" || kind === "remove-org" ? "org" : email}`);

try {
  const result = await sql.begin(async (tx) => {
    if (kind === "org") {
      const [o] = await tx`insert into public.organizations (name) values (${target!}) returning id`;
      return { org: o!.id, name: target };
    }
    if (kind === "remove-org") {
      const [{ n }] = await tx`select
        (select count(*) from public.memberships where org_id = ${target!}) + (select count(*) from public.projects where org_id = ${target!}) +
        (select count(*) from tasks.tasks where org_id = ${target!}) + (select count(*) from chat.conversations where org_id = ${target!}) +
        (select count(*) from content.content_assets where org_id = ${target!}) + (select count(*) from content.runs where org_id = ${target!}) +
        (select count(*) from content.obs_templates where org_id = ${target!}) as n`;
      if (Number(n) > 0) throw new Error(`org ${target} still holds ${n} rows — remove them first`);
      const r = await tx`delete from public.organizations where id = ${target!} returning id`;
      return { removedOrg: r.length === 1 ? target : null };
    }
    if (kind === "remove") {
      const [u] = await tx`select id from auth.users where email = ${email}`;
      if (!u) return { removed: null };
      await tx`delete from public.memberships where user_id = ${u.id}`;
      await tx`delete from auth.identities where user_id = ${u.id}`;
      await tx`delete from auth.users where id = ${u.id}`;
      return { removed: email, id: u.id };
    }
    const [o] = await tx`select id from public.organizations where id = ${org!}`;
    if (!o) throw new Error(`org ${org} does not exist`);
    const [existing] = await tx`select id from auth.users where email = ${email}`;
    let uid: string = existing?.id;
    if (!uid && kind === "service") {
      uid = (await tx`
        insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
        values (gen_random_uuid(), 'authenticated', 'authenticated', ${email},
                ${JSON.stringify({ provider: "service", service_principal: true })}::jsonb, '{}'::jsonb, now(), now())
        returning id`)[0]!.id;
    } else if (!uid && kind === "human") {
      uid = (await tx`
        insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
          confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
          reauthentication_token, phone_change, phone_change_token)
        values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', ${email},
          extensions.crypt(${password!}, extensions.gen_salt('bf')), now(),
          ${JSON.stringify({ provider: "email", providers: ["email"] })}::jsonb, '{}'::jsonb, now(), now(),
          '', '', '', '', '', '', '', '')
        returning id`)[0]!.id;
      await tx`insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
        values (gen_random_uuid(), ${uid}, ${uid}, 'email',
          ${JSON.stringify({ sub: uid, email, email_verified: true })}::jsonb, now(), now(), now())`;
    } else if (uid && kind === "human") {
      await tx`update auth.users set encrypted_password = extensions.crypt(${password!}, extensions.gen_salt('bf')), updated_at = now() where id = ${uid}`;
    }
    await tx`insert into public.memberships (org_id, user_id, role) values (${org!}, ${uid}, ${role})
             on conflict (org_id, user_id) do update set role = excluded.role`;
    return { email, id: uid, org, role };
  });
  console.log(JSON.stringify(result));
} finally {
  await end();
}
