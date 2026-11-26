import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { failure, type Check, type MediaFailure, type MediaFile, type MediaSuccess } from "./contract";

const inFlight = new Map<string, Promise<any>>();

/**
 * Runs a content-addressed job: one directory per identity (`dir`), so a repeat request is a
 * cache hit; concurrent identical requests in this process share one run; another process
 * running the same identity holds `.lock`; a `result.json` is only ever complete (atomic rename).
 *   revalidate — re-check the files of a previous result (cache hits are validated, not trusted)
 *   produce    — make the files; return the success (without `cached`) or a failure
 */
export async function contentAddressedJob<S extends MediaSuccess>(o: {
  template: string;
  key: string;
  dir: string;
  force?: boolean;
  lockStaleAfterS: number;
  revalidate: () => Promise<{ outputs: MediaFile[]; checks: Check[] }>;
  produce: () => Promise<S | MediaFailure>;
}): Promise<S | MediaFailure> {
  const t0 = Date.now();
  const running = inFlight.get(o.key);
  if (running) return running;
  const job = (async (): Promise<S | MediaFailure> => {
    const resultPath = join(o.dir, "result.json");
    if (!o.force && existsSync(resultPath)) {
      const prev = JSON.parse(readFileSync(resultPath, "utf8")) as S;
      const { outputs, checks } = await o.revalidate();
      if (checks.every((c) => c.ok)) {
        return { ...prev, outputs, checks, cached: true, timings: { total: (Date.now() - t0) / 1000 } };
      }
      // Files gone or damaged since: fall through and produce again.
    }
    mkdirSync(o.dir, { recursive: true });
    const lock = join(o.dir, ".lock");
    let fd: number;
    try {
      fd = openSync(lock, "wx");
    } catch {
      const age = (Date.now() - statSync(lock).mtimeMs) / 1000;
      if (age < o.lockStaleAfterS) {
        return failure(o.template, "setup", `Another process is producing this exact job (${o.dir}); retry shortly.`, { key: o.key, dir: o.dir });
      }
      unlinkSync(lock); // stale: its owner died
      fd = openSync(lock, "wx");
    }
    try {
      for (const f of ["result.json", "failure.json"]) rmSync(join(o.dir, f), { force: true });
      const r = await o.produce();
      if (!r.ok) {
        writeFileSync(join(o.dir, "failure.json"), JSON.stringify(r, null, 2));
        return r;
      }
      const result = { ...r, cached: false };
      const tmp = `${resultPath}.tmp`;
      writeFileSync(tmp, JSON.stringify(result, null, 2));
      renameSync(tmp, resultPath);
      return result;
    } finally {
      closeSync(fd);
      rmSync(lock, { force: true });
    }
  })();
  inFlight.set(o.key, job);
  try {
    return await job;
  } catch (e) {
    return failure(o.template, "setup", `Unexpected error: ${(e as Error).stack ?? e}`, { key: o.key, dir: o.dir });
  } finally {
    inFlight.delete(o.key);
  }
}
