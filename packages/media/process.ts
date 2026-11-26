import { spawn } from "node:child_process";

export type RunResult = { code: number | null; signal: string | null; stdout: string; raw: Buffer; timedOut: boolean };

/** Runs a command in its own process group; on timeout the whole group is killed. */
export function run(cmd: string, args: string[], cwd: string, timeoutMs: number, childEnv?: NodeJS.ProcessEnv): Promise<RunResult> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"], detached: true, env: childEnv ?? process.env });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let timedOut = false;
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    const timer = setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid!, "SIGKILL"); } catch { /* already gone */ }
    }, timeoutMs);
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      const raw = Buffer.concat(out);
      resolvePromise({ code, signal, raw, stdout: raw.toString("utf8") + Buffer.concat(err).toString("utf8"), timedOut });
    });
  });
}

export const tail = (s: string, n = 30) => s.trimEnd().split("\n").slice(-n).join("\n");
