// The whole discovery run, in order (#107):
//   inventory (offline) -> reset + setup scratch -> presence -> getters -> mutation groups -> registry.
// usage: bun run scripts/discover.ts [--skip-risky]
// Needs the bridge running in the scratch project rr-scratch-107. The risky group runs last, one
// case per request; if Resolve shows a modal it stops there (resume: run-probes.ts m_risky --from <id> --no-reset).
import { buildInventory } from "./inventory.ts";
import { writeFileSync } from "node:fs";
import { GROUPS, fresh, runGroup } from "./run-probes.ts";
import { sweepPresence } from "./sweep-presence.ts";
import { sweepGetters } from "./sweep-getters.ts";

const skipRisky = process.argv.includes("--skip-risky");
writeFileSync(new URL("../capabilities/resolve-api.json", import.meta.url), `${JSON.stringify(buildInventory(), null, 2)}\n`);
await fresh();
await sweepPresence();
await Bun.write(new URL("../capabilities/raw/getters.json", import.meta.url), JSON.stringify(await sweepGetters(), null, 1));
for (const g of GROUPS) {
  if (skipRisky && g === "m_risky") continue;
  if (g !== GROUPS[0]) await fresh();
  const res = await runGroup(g);
  console.log(`${g}: verified ${res.filter((x) => x.verified).length}/${res.length}`);
}
await import("./registry.ts").then(async (m) => {
  const { entries, cases } = m.buildRegistry();
  const cap = new URL("../capabilities/", import.meta.url);
  await Bun.write(new URL("registry.json", cap), `${JSON.stringify(entries, null, 1)}\n`);
  await Bun.write(new URL("test-results.json", cap), `${JSON.stringify({ generated_at: new Date().toISOString(), resolve: "21.1.0.17 Free (macOS)", cases }, null, 1)}\n`);
  await Bun.write(new URL("free-21.1-capabilities.md", cap), `${m.renderMarkdown(entries)}\n`);
});
