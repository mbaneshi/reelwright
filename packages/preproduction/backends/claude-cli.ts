import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Backend } from "../types";

const NEVER = ["Bash", "Write", "Edit", "NotebookEdit"];
const WEB = ["WebSearch", "WebFetch"];

// Empty, dedicated cwd so no project CLAUDE.md / auto-memory is picked up. Created once per process.
let isolatedCwd: string | undefined;
const cwd = () => (isolatedCwd ??= mkdtempSync(join(tmpdir(), "preprod-claude-")));

/** Same subprocess mechanism as apps/agent's ask_claude_code: read-only, web only when the stage asks. */
export function claudeArgs(prompt: string, tools: string[]): string[] {
  const allowed = tools.filter((t) => WEB.includes(t));
  const disallowed = [...NEVER, ...WEB.filter((t) => !allowed.includes(t))];
  // Allowlist: exactly the stage's web tools ("" = no built-in tools) and zero MCP servers; denylist kept as defense-in-depth.
  const args = [
    "-p", prompt, "--output-format", "json", "--permission-mode", "default",
    "--safe-mode", "--strict-mcp-config",
    "--tools", allowed.join(","),
    "--disallowedTools", disallowed.join(","),
  ];
  if (allowed.length) args.push("--allowedTools", allowed.join(","));
  return args;
}

export function claudeCli(opts: { bin?: string } = {}): Backend {
  const bin = opts.bin ?? "claude";
  return {
    name: "claude",
    model: "claude-cli-default",
    complete: ({ prompt, tools, timeoutMs }) =>
      new Promise((resolve, reject) => {
        let out = "";
        let err = "";
        const child = spawn(bin, claudeArgs(prompt, tools), { cwd: cwd(), env: process.env, stdio: ["ignore", "pipe", "pipe"] });
        const timer = setTimeout(() => {
          child.kill("SIGTERM");
          reject(new Error(`claude backend timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);
        child.stdout.on("data", (d: Buffer) => (out += d.toString("utf8")));
        child.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
        child.on("error", (e) => {
          clearTimeout(timer);
          reject(new Error(`claude backend could not start "${bin}": ${e.message}`));
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          if (code !== 0) return reject(new Error(`claude backend exited ${code}: ${(err || out).slice(0, 500)}`));
          try {
            const parsed = JSON.parse(out) as { result?: string; is_error?: boolean };
            if (parsed.is_error) return reject(new Error(`claude backend error: ${String(parsed.result).slice(0, 500)}`));
            resolve(String(parsed.result ?? ""));
          } catch {
            reject(new Error(`claude backend returned non-JSON envelope: ${out.slice(0, 300)}`));
          }
        });
      }),
  };
}
