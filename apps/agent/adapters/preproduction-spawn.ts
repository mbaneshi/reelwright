import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export function cliPath(): string {
  return fileURLToPath(new URL("../../../packages/preproduction/cli.ts", import.meta.url));
}

/**
 * Run a pre-production CLI command detached: LLM stages take minutes; the caller must not wait.
 * The worker acts as worker@system in `orgId` — the org of the caller that queued the run (P1.6,
 * #366); RLS confines it there.
 */
export function spawnCli(args: string[], orgId: string): void {
  const child = spawn("bun", ["run", cliPath(), "--org", orgId, ...args], { detached: true, stdio: "ignore", env: process.env });
  child.on("error", (e) => console.error(`[preproduction] could not start CLI: ${e.message}`));
  child.unref();
}
