import OBSWebSocket from "obs-websocket-js";
import { eq } from "drizzle-orm";
import { contentAssets, withDb, writeStatus } from "@reelwright/db";
import { sessionFromPath } from "@reelwright/session";
import { watcherContext } from "../adapters/context";

// Thumbnails live outside both apps' own trees — a plain shared directory on
// disk, since the watcher (apps/agent) and the web app (apps/web) are
// separate processes on the same machine, not containers. apps/web serves
// them via an API route reading straight from this path.
const THUMBNAIL_DIR = `${process.env.HOME}/.mytodo/thumbnails`;
await Bun.$`mkdir -p ${THUMBNAIL_DIR}`.quiet();

// RFC #37 / discussion #38 — the eve-tool call-and-return shape (see
// agent/tools/*.ts) doesn't fit a persistent OBS WebSocket subscription, so
// this is a standalone process instead: the simplest option from #37's Q1
// ("a small standalone Bun service"), not folded into eve's own runtime.
// Start alongside OBS: `bun run watchers/obs-recording-watcher.ts`.
//
// On every RecordStateChanged(stopped) event, runs ffprobe on the output
// file and writes one row to content.content_assets (asset_type
// 'obs_recording') — the same live-tested extraction from tonight's
// research, now automatic instead of a manual one-off command.
// A take inside <data dir>/sessions/<id>/ also gets payload.session = <id> (#190).

// Writes as watcher@system in the configured org, through withDb (app_rls, RLS) — P1.6, #366.
const ctx = watcherContext("obs");

const password = process.env.OBS_WS_PASSWORD;
if (!password) throw new Error("OBS_WS_PASSWORD is not set");

const obs = new OBSWebSocket();

async function extractFfprobe(path: string) {
  const proc = Bun.spawn([
    "ffprobe",
    "-v", "quiet",
    "-print_format", "json",
    "-show_format",
    "-show_streams",
    path,
  ], { stdout: "pipe", stderr: "pipe" });
  const output = await new Response(proc.stdout).text();
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new Error(`ffprobe failed (${exitCode}): ${stderr}`);
  }
  return JSON.parse(output);
}

async function generateThumbnail(sourcePath: string, id: string) {
  const thumbnailPath = `${THUMBNAIL_DIR}/${id}.jpg`;
  // Seek 10% into the clip (falls back to 0s via ffmpeg's own clamping on
  // very short clips) rather than always grabbing frame 0, which is often a
  // blank/transition frame right as OBS starts capturing.
  const proc = Bun.spawn([
    "ffmpeg", "-y",
    "-ss", "00:00:00.5",
    "-i", sourcePath,
    "-frames:v", "1",
    "-update", "1",
    "-vf", "scale=480:-1",
    thumbnailPath,
  ], { stdout: "pipe", stderr: "pipe" });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new Error(`ffmpeg thumbnail failed (${exitCode}): ${stderr}`);
  }
  return thumbnailPath;
}

async function handleRecordingStopped(outputPath: string) {
  const session = sessionFromPath(outputPath);
  console.log(`[obs-recording-watcher] recording stopped: ${outputPath}${session ? ` (session ${session})` : ""}`);
  try {
    const [ffprobe, { currentSceneCollectionName }, { sceneName }] = await Promise.all([
      extractFfprobe(outputPath),
      obs.call("GetSceneCollectionList"),
      obs.call("GetCurrentProgramScene"),
    ]);

    const [row] = await withDb(ctx, (tx) => tx
      .insert(contentAssets)
      .values({
        orgId: ctx.orgId,
        createdBy: ctx.userId,
        actor: ctx.actor,
        assetType: "obs_recording",
        payload: {
          status: writeStatus(),
          path: outputPath,
          ...(session ? { session } : {}),
          sceneCollection: currentSceneCollectionName,
          sceneName,
          ffprobe,
        },
      })
      .returning());

    console.log(`[obs-recording-watcher] logged content_assets row ${row!.id}`);

    try {
      const thumbnailPath = await generateThumbnail(outputPath, row!.id);
      await withDb(ctx, (tx) => tx
        .update(contentAssets)
        .set({ payload: { ...(row!.payload as object), thumbnailPath } })
        .where(eq(contentAssets.id, row!.id)));
      console.log(`[obs-recording-watcher] thumbnail saved: ${thumbnailPath}`);
    } catch (thumbErr) {
      // Thumbnail failure shouldn't undo the metadata row that already
      // landed — log and move on, the UI just shows no image for this one.
      console.error(`[obs-recording-watcher] thumbnail generation failed for ${row!.id}:`, thumbErr);
    }
  } catch (err) {
    console.error(`[obs-recording-watcher] failed to process ${outputPath}:`, err);
  }
}

obs.on("RecordStateChanged", (data) => {
  if (!data.outputActive && data.outputPath) {
    void handleRecordingStopped(data.outputPath);
  }
});

obs.on("ConnectionClosed", () => {
  console.error("[obs-recording-watcher] OBS WebSocket connection closed — is OBS running?");
});

await obs.connect("ws://127.0.0.1:4455", password);
console.log("[obs-recording-watcher] connected, watching for recordings to stop");
