// Signing-key registry through the privileged escape hatch (P2 G2, #369; spec §6 Q12–Q13).
//
//   bun packages/db/auth-key.ts register <kid> --slug mytodo:web --pub <hex>                    # web, the human issuer
//   bun packages/db/auth-key.ts register <kid> --slug <service-slug> --principal <uuid> --pub <hex>
//   bun packages/db/auth-key.ts retire <kid>      # rotation: stop accepting after the overlap window
//   bun packages/db/auth-key.ts revoke <kid>      # compromise: rejected from the next transaction on
//   bun packages/db/auth-key.ts list
//
// Only public keys reach the database. Private keys never pass through here. Runs as
// ADMIN_DATABASE_URL (`just auth-key …` sources ~/.secrets.admin); every run is audited as
// admin:auth-key:<command>.
import { explicitAdminDb } from "./admin";

const [cmd, kid, ...rest] = process.argv.slice(2);
const flag = (f: string) => { const i = rest.indexOf(f); return i >= 0 ? rest[i + 1] : undefined; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const usage = () => {
  console.error("usage: auth-key.ts register <kid> --slug <slug> [--principal <uuid>] --pub <hex> | retire <kid> | revoke <kid> | list");
  process.exit(2);
};
if (!cmd || !["register", "retire", "revoke", "list"].includes(cmd)) usage();
if (cmd !== "list" && !/^[a-z0-9][a-z0-9._:-]{0,63}$/.test(kid ?? "")) usage();

const slug = flag("--slug");
const principal = flag("--principal");
const pub = flag("--pub");
if (cmd === "register") {
  if (!slug || !/^[a-z]+:[a-z0-9_-]+$/.test(slug) || !pub || !/^[0-9a-f]{64}$/i.test(pub)) usage();
  if (slug === "mytodo:web" ? principal !== undefined : !principal || !UUID.test(principal)) usage();
}

const { sql, end } = explicitAdminDb(`auth-key:${cmd}`);
try {
  if (cmd === "list") {
    const rows = await sql`select kid, principal_slug, kind, principal_id, status, created_at, status_changed_at
      from authz.principal_keys order by principal_slug, created_at`;
    console.log(JSON.stringify(rows, null, 2));
  } else if (cmd === "register") {
    const kind = slug === "mytodo:web" ? "human_issuer" : "service";
    const [row] = await sql`insert into authz.principal_keys (kid, principal_slug, kind, principal_id, public_key)
      values (${kid!}, ${slug!}, ${kind}, ${principal ?? null}, ${Buffer.from(pub!, "hex")})
      returning kid, principal_slug, kind, principal_id, status`;
    console.log(JSON.stringify(row));
  } else {
    const status = cmd === "retire" ? "retired" : "revoked";
    // revoked is final; retire never reactivates a revoked key
    const rows = await sql`update authz.principal_keys set status = ${status}, status_changed_at = now()
      where kid = ${kid!} and status <> 'revoked' returning kid, principal_slug, status`;
    if (rows.length === 0) throw new Error(`no active or retired key ${kid}`);
    console.log(JSON.stringify(rows[0]));
  }
} finally {
  await end();
}
