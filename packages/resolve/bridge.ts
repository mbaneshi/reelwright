// Bun-side client for the in-Resolve Lua bridge (saadk408/davinci-resolve-lua-mcp, the MCP server
// registered as `resolve`). It does not re-implement the file-mailbox protocol: it imports the
// reviewed BridgeClient from the pinned clone, so this client and the MCP server share one lock and
// can never interleave requests. Probes and live tests run through here, outside Claude.
import { homedir } from "node:os";
import { join } from "node:path";

export const BRIDGE_REPO = process.env.RLB_REPO ?? join(homedir(), "cod/ship/davinci-resolve-lua-mcp");
export const STATE_DIR = process.env.RLB_STATE_DIR ?? join(homedir(), ".davinci-resolve-lua-mcp");
export const PREFS_DIR =
  process.env.RLB_PREFS_DIR ?? join(homedir(), "Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Profiles");
/** Absolute path of this package's Lua modules, handed to rr.lua's loader inside Resolve. */
export const LUA_DIR = join(import.meta.dir, "lua");

export interface LuaResult<T = unknown> {
  ok: boolean;
  result: T;
  error?: unknown;
  prints: string[];
  ms: number;
  truncated: boolean;
}

interface UpstreamClient {
  run(code: string, timeoutMs: number): Promise<{ ok: boolean; result?: unknown; error?: unknown; prints?: string[]; ms?: number; truncated?: boolean }>;
  status(): Promise<{ alive: boolean; reason?: string; detail?: string }>;
}

let client: UpstreamClient | undefined;

async function upstream(): Promise<UpstreamClient> {
  if (client) return client;
  const mod = (await import(join(BRIDGE_REPO, "src/protocol.ts"))) as {
    BridgeClient: new (o: { stateDir: string; prefsDir: string; maxResponseKb: number }) => UpstreamClient;
  };
  client = new mod.BridgeClient({ stateDir: STATE_DIR, prefsDir: PREFS_DIR, maxResponseKb: 192 });
  return client;
}

export async function bridgeStatus(): Promise<{ alive: boolean; reason?: string; detail?: string }> {
  try {
    return await (await upstream()).status();
  } catch (e) {
    return { alive: false, reason: "client_error", detail: String(e) };
  }
}

/**
 * Run a Lua chunk in Resolve. A timeout most often means a modal dialog is open in Resolve (the
 * scripting API blocks until it is dismissed), so the error says so.
 */
export async function runLua<T = unknown>(code: string, timeoutMs = 30_000): Promise<LuaResult<T>> {
  try {
    const env = await (await upstream()).run(code, timeoutMs);
    return {
      ok: env.ok,
      result: (env.result ?? null) as T,
      error: env.error,
      prints: env.prints ?? [],
      ms: env.ms ?? 0,
      truncated: env.truncated ?? false,
    };
  } catch (e) {
    const kind = (e as { kind?: string }).kind;
    const hint = kind === "timeout" ? " (is a modal dialog open in Resolve? dismiss it, then retry)" : "";
    throw new Error(`bridge ${kind ?? "error"}: ${(e as Error).message}${hint}`);
  }
}

/** Prefix that loads the module set inside Resolve as `rr` (sandbox has dofile, not require). */
export function withModules(body: string): string {
  return `local rr = dofile(${JSON.stringify(join(LUA_DIR, "rr.lua"))})(${JSON.stringify(LUA_DIR)})\n${body}`;
}

/** Run `body` with `rr` in scope. */
export function rr<T = unknown>(body: string, timeoutMs?: number): Promise<LuaResult<T>> {
  return runLua<T>(withModules(body), timeoutMs);
}
