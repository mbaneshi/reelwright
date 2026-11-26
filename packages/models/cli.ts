#!/usr/bin/env bun
// The spend log's command line (#266).
//   bun packages/models/cli.ts reconcile   fill exact AvalAI costs for this month's logged calls
//   bun packages/models/cli.ts summary     this month's totals as JSON (what the Spend page shows)
// The key is read from AVALAI_API_KEY and only ever sent in the Authorization header.
import { budgetUnits, monthKey, readMonth, reconcile } from "./spend";
import { summarize } from "./summary";

const [cmd] = process.argv.slice(2);

if (cmd === "reconcile") {
  try {
    const r = await reconcile();
    console.log(`${new Date().toISOString()} reconcile: looked up ${r.looked_up}, filled ${r.filled}`);
  } catch (e) {
    console.error(`${new Date().toISOString()} reconcile failed: ${(e as Error).message}`);
    process.exit(1);
  }
} else if (cmd === "summary") {
  const now = new Date();
  const month = monthKey(now);
  console.log(JSON.stringify(summarize(readMonth(month), { month, budget: budgetUnits(), now }), null, 2));
} else {
  console.error("usage: bun packages/models/cli.ts reconcile | summary");
  process.exit(2);
}
