import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { schema } from "./schema";

// @reelwright/db/admin — the privileged escape hatch (P1.3, #341). A BYPASSRLS connection for work that
// legitimately sits outside tenant isolation: applying migrations and provisioning users / service
// principals / memberships. Never an application database client.
//
// - Explicit: every use names its reason, e.g. explicitAdminDb("migrate").
// - Auditable: the reason becomes the session's application_name (`admin:<reason>`), visible in
//   pg_stat_activity and the Postgres logs, and each open is logged to stderr.
// - Restricted: credentials are ADMIN_DATABASE_URL, kept only in ~/.secrets.admin — a separate file,
//   because the launchd services source ~/.secrets (never an app .env, a service env, or git); who may import this module is pinned by
//   packages/db/test/boundary-guards.test.ts (ADMIN_ALLOWLIST).

export function adminUrl(): string {
  const url = process.env.ADMIN_DATABASE_URL;
  if (!url) throw new Error("ADMIN_DATABASE_URL is not set — it lives in ~/.secrets.admin (admin work only)");
  return url;
}

export function explicitAdminDb(reason: string) {
  if (!/^[a-z][a-z0-9:_.@-]{2,60}$/.test(reason)) {
    throw new Error(`explicitAdminDb needs a short reason slug (e.g. "migrate"), got ${JSON.stringify(reason)}`);
  }
  console.error(`[admin-db] open: ${reason}`);
  const client = postgres(adminUrl(), {
    max: 1,
    prepare: false,
    onnotice: () => {},
    connection: { application_name: `admin:${reason}` },
  });
  return { db: drizzle(client, { schema }), sql: client, end: () => client.end() };
}
