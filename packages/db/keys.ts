// `just keys` (P2 G3, #369; spec §4 dev ergonomics): make sure every principal has a signing key on
// this machine and its public half is registered. Idempotent — safe to run any time.
//
//   bun packages/db/keys.ts            # create missing key files, register missing public keys
//
// Private keys are written to MYTODO_KEYS_DIR (default ~/.config/mytodo/keys), one file per principal,
// mode 600, and never leave this machine; only public keys reach the database. A service principal must
// already exist (`just auth-user service <name> --org …`). Runs as ADMIN_DATABASE_URL (`just keys`
// sources ~/.secrets.admin); audited as admin:keys. Rotation/revocation: `just auth-key`.
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { explicitAdminDb } from "./admin";
import { generateSigningKey } from "./identity/jws";
import { keyFileFor, keysDir, readKeyFile, type KeyFile } from "./identity/keys";

// slug → the service principal's account (null: web, the human issuer, is not a principal)
const PRINCIPALS: Record<string, string | null> = {
  "mytodo:web": null,
  "agent:eve": "eve@system.mytodo",
  "worker:preproduction": "worker@system.mytodo",
  "watcher:dl": "watcher@system.mytodo",
  "watcher:obs": "watcher@system.mytodo",
};

const { sql, end } = explicitAdminDb("keys");
try {
  mkdirSync(keysDir(), { recursive: true, mode: 0o700 });
  chmodSync(keysDir(), 0o700);
  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  for (const [slug, email] of Object.entries(PRINCIPALS)) {
    let principalId: string | null = null;
    if (email) {
      const [u] = await sql`select id from auth.users where email = ${email}`;
      if (!u) { console.log(`${slug.padEnd(22)} SKIPPED: no ${email} — run \`just auth-user service ${email.split("@")[0]} --org <org>\``); continue; }
      principalId = u.id as string;
    }
    let k = readKeyFile(slug);
    let created = false;
    if (!k) {
      const g = await generateSigningKey(`${slug.replace(":", "-")}-${stamp}`);
      const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", g.privateKey)).toString("base64");
      k = { kid: g.kid, slug, principalId, publicKey: Buffer.from(g.publicKey).toString("hex"), privateKey: pkcs8 } satisfies KeyFile;
      writeFileSync(keyFileFor(slug), JSON.stringify(k, null, 2) + "\n", { mode: 0o600, flag: "wx" });
      created = true;
    }
    if (k.principalId !== principalId) throw new Error(`${keyFileFor(slug)} belongs to ${k.principalId}, but ${email} is ${principalId} — rotate it with just auth-key`);
    const [row] = await sql`select status from authz.principal_keys where kid = ${k.kid}`;
    if (!row) {
      await sql`insert into authz.principal_keys (kid, principal_slug, kind, principal_id, public_key)
        values (${k.kid}, ${slug}, ${principalId ? "service" : "human_issuer"}, ${principalId}, ${Buffer.from(k.publicKey, "hex")})`;
    }
    console.log(`${slug.padEnd(22)} kid=${k.kid} ${created ? "created" : "present"}, ${row ? `registered (${row.status})` : "registered now"}`);
  }
} finally {
  await end();
}
