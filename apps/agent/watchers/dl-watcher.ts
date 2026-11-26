import { and, eq, sql } from "drizzle-orm";
import { contentAssets, withDb, writeStatus } from "@reelwright/db";
import { watcherContext } from "../adapters/context";
import { listJobs, streamEvents, type Job, type SidecarEvent } from "@reelwright/dl";

// Issue #71 — records every completed DL Sidecar download (started from mytodo chat, the
// `dl` CLI, or the Chrome extension) as a content.content_assets row with asset_type
// 'dl_download'. Same standalone-process shape as obs-recording-watcher.ts (RFC #37: an
// event subscription doesn't fit eve's call-and-return tools).
// Start it with: `just dl-watcher` (or `bun run watchers/dl-watcher.ts` from apps/agent).
//
// Idempotent by job id: on every (re)connect it backfills completed jobs it hasn't
// recorded yet, so downloads that finish while it's down aren't lost. The backfill starts only
// once the event stream is open (a job finishing in between would otherwise be missed), and
// every write goes through one queue — the dedupe check isn't atomic, so a job arriving via
// backfill and a live event at once would otherwise be inserted twice.

// Writes as watcher@system in the configured org, through withDb (app_rls, RLS) — P1.6, #366.
const ctx = watcherContext("dl");
const ASSET_TYPE = "dl_download";

async function alreadyRecorded(jobId: string): Promise<boolean> {
  const rows = await withDb(ctx, (tx) => tx
    .select({ id: contentAssets.id })
    .from(contentAssets)
    .where(and(eq(contentAssets.assetType, ASSET_TYPE), sql`${contentAssets.payload}->>'jobId' = ${jobId}`))
    .limit(1));
  return rows.length > 0;
}

async function record(job: Job): Promise<void> {
  if (job.status !== "completed" || !job.output_path) return;
  if (await alreadyRecorded(job.id)) return;
  const [row] = await withDb(ctx, (tx) => tx
    .insert(contentAssets)
    .values({
      orgId: ctx.orgId,
      createdBy: ctx.userId,
      actor: ctx.actor,
      assetType: ASSET_TYPE,
      payload: {
        status: writeStatus(),
        jobId: job.id,
        url: job.url,
        title: job.title,
        filename: job.filename,
        path: job.output_path,
        kind: job.kind,
        engine: job.engine,
        bytes: job.bytes_downloaded,
        discoveryId: job.discovery_id,
        completedAt: job.finished_at,
      },
    })
    .returning());
  console.log(`[dl-watcher] recorded ${job.kind} "${job.filename}" → content_assets ${row!.id}`);
}

async function backfill(): Promise<void> {
  const jobs = await listJobs();
  for (const job of jobs.filter((j) => j.status === "completed").reverse()) {
    try {
      await record(job);
    } catch (err) {
      console.error(`[dl-watcher] backfill failed for ${job.id}:`, err);
    }
  }
}

let delay = 1_000;
let queue: Promise<void> = Promise.resolve();
function enqueue(work: () => Promise<void>, what: string): void {
  queue = queue.then(work).catch((err) => console.error(`[dl-watcher] ${what} failed:`, err));
}

function onEvent(e: SidecarEvent): void {
  const job = e.job;
  if (e.type !== "job_completed" || !job) return;
  enqueue(() => record(job), `recording ${job.id}`);
}

function onOpen(): void {
  console.log("[dl-watcher] connected to DL Sidecar — listening for completed downloads");
  delay = 1_000;
  enqueue(backfill, "backfill");
}

for (;;) {
  try {
    await streamEvents(onEvent, { onOpen });
    console.log("[dl-watcher] event stream ended — reconnecting");
  } catch (err) {
    console.error(`[dl-watcher] ${err instanceof Error ? err.message : err} — retrying in ${delay / 1000}s`);
  }
  await new Promise((r) => setTimeout(r, delay));
  delay = Math.min(delay * 2, 60_000);
}
