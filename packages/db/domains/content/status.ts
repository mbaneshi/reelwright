import { sql, type SQL } from "drizzle-orm";
import { contentAssets } from "./schema";

// Decision D2 (ledger d-007, issue #138): content_assets is the production record. Each row's
// lifecycle lives in payload.status — no schema change; rows written before #138 have no status
// and count as "ok".
//   ok          produced for real use
//   test        produced by a test suite or eval run (REELWRIGHT_ASSET_STATUS=test; legacy MYTODO_ASSET_STATUS)
//   superseded  replaced by a later version of the same thing
//   defective   produced, but wrong (kept as evidence)
export const ASSET_STATUSES = ["ok", "test", "superseded", "defective"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

const testMode = () => (process.env.REELWRIGHT_ASSET_STATUS || process.env.MYTODO_ASSET_STATUS) === "test";

/** The status a producer writes on a new row. */
export function writeStatus(): AssetStatus {
  return testMode() ? "test" : "ok";
}

/** The statuses a reader sees by default: production sees only "ok"; test runs see their own rows too. */
export function visibleStatuses(): AssetStatus[] {
  return testMode() ? ["ok", "test"] : ["ok"];
}

/** SQL condition for `visibleStatuses()`, treating a missing status as "ok". */
export function visibleStatus(): SQL {
  return sql`coalesce(${contentAssets.payload}->>'status', 'ok') in (${sql.join(visibleStatuses().map((s) => sql`${s}`), sql`, `)})`;
}
