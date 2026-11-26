import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type postgres from "postgres";
import { generateSigningKey } from "./identity/jws";
import { keyFileFor, type KeyFile } from "./identity/keys";

// @reelwright/db/testing — test support only (imported only by test files; boundary-guards enforces it).
// provisionTestKeys: fresh Ed25519 keys for the given principals in a temporary MYTODO_KEYS_DIR,
// registered in the test DB through the caller's privileged fixture connection — so tests run the
// same context builders and withDb path as production, with keys generated per run.
export async function provisionTestKeys(admin: postgres.Sql, principals: { slug: string; principalId: string | null }[]) {
  const dir = mkdtempSync(join(tmpdir(), "mytodo-keys-"));
  process.env.MYTODO_KEYS_DIR = dir;
  const kids: string[] = [];
  for (const { slug, principalId } of principals) {
    const g = await generateSigningKey(`test-${slug.replace(":", "-")}-${crypto.randomUUID().slice(0, 8)}`);
    const file: KeyFile = {
      kid: g.kid, slug, principalId,
      publicKey: Buffer.from(g.publicKey).toString("hex"),
      privateKey: Buffer.from(await crypto.subtle.exportKey("pkcs8", g.privateKey)).toString("base64"),
    };
    writeFileSync(keyFileFor(slug), JSON.stringify(file), { mode: 0o600 });
    await admin`insert into authz.principal_keys (kid, principal_slug, kind, principal_id, public_key)
      values (${g.kid}, ${slug}, ${principalId ? "service" : "human_issuer"}, ${principalId}, ${Buffer.from(g.publicKey)})`;
    kids.push(g.kid);
  }
  return {
    dir,
    cleanup: () => admin`delete from authz.principal_keys where kid in ${admin(kids)}`,
  };
}
