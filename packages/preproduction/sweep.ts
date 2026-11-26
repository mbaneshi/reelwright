import { rwEnv } from "@reelwright/media";
import type { Store } from "./types";

// #296: recovery for runs left `running` by a process that died mid-stage (reboot, power loss,
// kill -9). `locked()` only marks a run failed from inside the running process, so nothing else ever
// would; the run then refuses advance/regenerate and the web UI shows no Retry. The sweep marks such
// runs failed, which makes Retry appear.
//
// "Stale" = still `running` with no update for longer than any healthy stage can take. updatedAt is
// bumped when a stage starts; one stage is at most MAX_ATTEMPTS (2) LLM calls of up to 600 s each,
// i.e. 20 min, so the default is 45 min. Override with MYTODO_RUN_STALE_MIN.

export const STALE_RUN_ERROR = "interrupted (process died) — Retry available";
export const DEFAULT_STALE_MIN = 45;

export function staleAfterMs(env: Record<string, string | undefined> = process.env): number {
  const raw = rwEnv("RUN_STALE_MIN", env);
  if (raw === undefined || raw === "") return DEFAULT_STALE_MIN * 60_000;
  const min = Number(raw);
  if (!Number.isFinite(min) || min < 21) throw new Error(`REELWRIGHT_RUN_STALE_MIN (legacy MYTODO_RUN_STALE_MIN) must be a number ≥ 21 (a healthy stage can take 20 min), got "${raw}"`);
  return min * 60_000;
}

/** Marks stale `running` runs failed. Returns the ids it changed. */
export async function sweepStaleRuns(store: Store, opts: { now?: Date; afterMs?: number } = {}): Promise<string[]> {
  const now = opts.now ?? new Date();
  const cutoff = new Date(+now - (opts.afterMs ?? staleAfterMs()));
  return store.failStaleRunning(cutoff, STALE_RUN_ERROR);
}
