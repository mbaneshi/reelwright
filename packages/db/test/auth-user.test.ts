import { afterAll, expect, test } from "bun:test";
import postgres from "postgres";
import { join } from "node:path";

// Provisioning through the escape hatch (#341): auth-user.ts creates a service principal and its
// membership, idempotently, and refuses bad input. Runs the real script against the test DB.
const url = process.env.DATABASE_URL;
const db = url ? postgres(url, { max: 1, onnotice: () => {} }) : null;
const ORG = "00000000-0000-4000-8000-0000000000a5";
const script = join(import.meta.dir, "../auth-user.ts");
const run = (...args: string[]) =>
  Bun.spawnSync(["bun", script, ...args], { env: { ...process.env, ADMIN_DATABASE_URL: url!, BUN_OPTIONS: "--no-env-file" } });

afterAll(async () => {
  if (db) {
    await db`delete from public.memberships where org_id = ${ORG}`;
    await db`delete from auth.users where email = 'p13probe@system.mytodo'`;
    await db`delete from public.organizations where id = ${ORG}`;
  }
  await db?.end();
});

test.skipIf(!db)("creates a service principal + membership, idempotently", async () => {
  await db!`insert into public.organizations (id, name) values (${ORG}, 'auth-user test') on conflict do nothing`;
  const first = run("service", "p13probe", "--org", ORG);
  expect(first.exitCode).toBe(0);
  const out = JSON.parse(first.stdout.toString().trim());
  expect(out).toMatchObject({ email: "p13probe@system.mytodo", org: ORG, role: "member" });
  const again = JSON.parse(run("service", "p13probe", "--org", ORG).stdout.toString().trim());
  expect(again.id).toBe(out.id);
  const [u] = await db!`select raw_app_meta_data->>'service_principal' as sp, encrypted_password from auth.users where id = ${out.id}`;
  expect(u).toEqual({ sp: "true", encrypted_password: null });
  const [m] = await db!`select role from public.memberships where org_id = ${ORG} and user_id = ${out.id}`;
  expect(m!.role).toBe("member");
});

test.skipIf(!db)("refuses bad input and an unknown org", () => {
  expect(run("service", "Bad Name", "--org", ORG).exitCode).toBe(2);
  expect(run("human", "x", "--org", ORG).exitCode).toBe(2);
  expect(run("service", "p13probe", "--org", "00000000-0000-4000-8000-0000000000ff").exitCode).not.toBe(0);
});
