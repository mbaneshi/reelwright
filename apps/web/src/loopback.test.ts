import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// P0.3 invariant (#291, regression fixed in #301; kept after P1 by owner decision 2026-10-07, #378, until
// the owner explicitly lifts it): the dashboard and eve listen on loopback only — every way they are started must bind 127.0.0.1, and Next must not
// allow a tailnet dev origin. A later operational change (the always-on launchd service, #299)
// silently re-bound the dashboard to *:47913; this test fails if any start path does that again.
const repo = join(import.meta.dir, "../../..");
const read = (p: string) => readFileSync(join(repo, p), "utf8");

test("web package scripts bind next to 127.0.0.1", () => {
  const { scripts } = JSON.parse(read("apps/web/package.json"));
  for (const name of ["dev", "start"]) expect(scripts[name]).toMatch(/-H 127\.0\.0\.1\b/);
});

test("eve package scripts bind to 127.0.0.1", () => {
  const { scripts } = JSON.parse(read("apps/agent/package.json"));
  for (const name of ["dev", "start"]) expect(scripts[name]).toMatch(/--host 127\.0\.0\.1\b/);
});

test("launchd service scripts bind to 127.0.0.1", () => {
  const web = read("infra/launchd/web-service.sh").split("\n").filter((l) => /^\s*exec\b.*next (dev|start)/.test(l));
  expect(web.length).toBeGreaterThan(0);
  for (const line of web) expect(line).toMatch(/-H 127\.0\.0\.1\b/);
  const eve = read("infra/launchd/eve-service.sh").split("\n").filter((l) => /^\s*exec\b.*eve (dev|start)/.test(l));
  expect(eve.length).toBeGreaterThan(0);
  for (const line of eve) expect(line).toMatch(/--host 127\.0\.0\.1\b/);
});

test("next.config allows no tailnet dev origin", () => {
  const config = read("apps/web/next.config.ts");
  expect(config).not.toMatch(/ts\.net/);
  expect(config).not.toMatch(/^\s*allowedDevOrigins\s*:/m);
});

// P1.0 (#325): the Supabase pooler (5432/6543) and API gateway (8000) were published on 0.0.0.0, so
// Postgres and Auth answered on the LAN and the tailnet. Every port any compose file publishes must
// be bound to 127.0.0.1 — checked on the raw `ports:` entries, so a new service can't slip through.
test("every compose port mapping is bound to 127.0.0.1", () => {
  const { readdirSync } = require("node:fs") as typeof import("node:fs");
  const files = readdirSync(join(repo, "infra")).filter((f) => /^docker-compose.*\.ya?ml$/.test(f));
  expect(files.length).toBeGreaterThan(0);
  let mappings = 0;
  for (const f of files) {
    const lines = read(`infra/${f}`).split("\n");
    let inPorts = false;
    let indent = 0;
    for (const line of lines) {
      const ports = line.match(/^(\s*)ports:\s*$/);
      if (ports) { inPorts = true; indent = ports[1]!.length; continue; }
      if (!inPorts) continue;
      if (/^\s*#/.test(line) || line.trim() === "") continue;
      const item = line.match(/^(\s*)-\s*(.+)$/);
      if (!item || item[1]!.length <= indent) { inPorts = false; continue; }
      mappings++;
      const spec = item[2]!.replace(/^["']|["']$/g, "");
      expect(`${f}: ${spec}`).toMatch(new RegExp(`^${f.replace(/\./g, "\\.")}: 127\\.0\\.0\\.1:`));
    }
  }
  expect(mappings).toBeGreaterThan(0);
});
