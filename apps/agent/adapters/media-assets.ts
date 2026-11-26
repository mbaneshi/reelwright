import { and, desc, eq, sql } from "drizzle-orm";
import { contentAssets, visibleStatus, withDb, writeStatus, type AssetStatus, type ExecutionContext } from "@reelwright/db";
import type { MediaOutcome, MediaSuccess } from "@reelwright/media";

// The agent side of the shared media contract (D1, #137), used by every media tool: resolve input
// assets, and record successes as content_assets rows — the one provenance store (D2 status, D3
// parents). One row per identity (`key`) per asset type; a producer passes its asset type.
// Since P1.6 (#366) every read and write runs through withDb(ctx) as app_rls under RLS, for the
// context the caller passes (eve's tools: eve@system in eve's org). No org constant — RLS scopes.
export const BLENDER_RENDER = "blender_render";
export const CAROUSEL = "carousel"; // packages/carousel (#199, #206)
export const GENERATED_IMAGE = "generated_image"; // packages/generate image (#233)
export const GENERATED_SPEECH = "generated_speech"; // packages/generate speech (#233)
export const FINISHED_EDIT = "finished_edit"; // packages/filmcraft (#362)
export const POLISHED_IMAGE = "polished_image"; // packages/photocraft (#364)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where an asset's media file lives, whatever kind of asset it is. */
function mediaPath(payload: any): string | null {
  return payload?.path ?? payload?.outputPath
    ?? payload?.outputs?.find((o: any) => o.role === "deliverable")?.path ?? null;
}

/**
 * A recording reference from the model → a file path plus the asset it came from.
 *   "latest"        the newest OBS recording
 *   <uuid>          a content_assets id (obs_recording, dl_download, blender_render, …)
 *   /abs/path.mp4   a file; linked to its asset when one records that path
 */
// `trusted`: the path came from a row this system wrote (watcher, adapter, render), so it may live
// outside the input roots — e.g. OBS's own recording folder.
export async function resolveMedia(ctx: ExecutionContext, ref: string): Promise<{ path: string; assetId: string | null; trusted: boolean } | { error: string }> {
  const ref_ = ref.trim();
  if (ref_ === "latest") {
    const [row] = await withDb(ctx, (tx) => tx.select().from(contentAssets)
      .where(and(eq(contentAssets.assetType, "obs_recording"), visibleStatus()))
      .orderBy(desc(contentAssets.createdAt)).limit(1));
    const path = row && mediaPath(row.payload);
    return path ? { path, assetId: row.id, trusted: true } : { error: "There's no OBS recording in content_assets yet." };
  }
  if (UUID.test(ref_)) {
    const [row] = await withDb(ctx, (tx) => tx.select().from(contentAssets).where(eq(contentAssets.id, ref_)).limit(1));
    if (!row) return { error: `No content_assets row ${ref_}.` };
    const path = mediaPath(row.payload);
    return path ? { path, assetId: row.id, trusted: true } : { error: `Asset ${ref_} (${row.assetType}) has no media file path.` };
  }
  // A file some row points at: a recording/download (`path`) or a render's output (`outputs[].path`).
  const [row] = await withDb(ctx, (tx) => tx.select({ id: contentAssets.id }).from(contentAssets)
    .where(and(visibleStatus(),
      sql`(${contentAssets.payload}->>'path' = ${ref_} OR ${contentAssets.payload}->'outputs' @> ${JSON.stringify([{ path: ref_ }])}::jsonb)`))
    .orderBy(desc(contentAssets.createdAt)).limit(1));
  return { path: ref_, assetId: row?.id ?? null, trusted: Boolean(row) };
}

// One record at a time per key, so two identical concurrent calls can't both insert.
type Recorded = { id: string; created: boolean; parents: string[]; status: AssetStatus };
const recording = new Map<string, Promise<Recorded>>();

/**
 * Idempotent: the same render identity (`key`) always maps to one row. A repeat request may know
 * a parent the first one didn't (the same bytes asked for by asset id instead of by an unknown
 * path) — lineage only grows, so new parents are merged into the existing row, and the row's
 * parents are what's returned.
 */
export function recordMedia(ctx: ExecutionContext, r: MediaSuccess, assetType: string, parents: string[] = []): Promise<Recorded> {
  const slot = `${ctx.orgId}:${assetType}:${r.key}`;
  const prev = recording.get(slot) ?? Promise.resolve(null);
  const next = prev.catch(() => null).then(() => withDb(ctx, async (tx) => {
    const [existing] = await tx
      .select({ id: contentAssets.id, payload: contentAssets.payload })
      .from(contentAssets)
      .where(and(eq(contentAssets.assetType, assetType), sql`${contentAssets.payload}->>'key' = ${r.key}`))
      .limit(1);
    if (existing) {
      const had: string[] = (existing.payload as any)?.parents ?? [];
      const merged = [...new Set([...had, ...parents])];
      // A render that only a test made, now asked for for real: same bytes, now a production
      // asset (D2). Other statuses are never changed here.
      const was: AssetStatus = (existing.payload as any)?.status ?? "ok";
      const status: AssetStatus = was === "test" && writeStatus() === "ok" ? "ok" : was;
      if (merged.length !== had.length || status !== was) {
        await tx.update(contentAssets)
          .set({ payload: sql`${contentAssets.payload} || ${JSON.stringify({ parents: merged, status })}::jsonb` })
          .where(eq(contentAssets.id, existing.id));
      }
      return { id: existing.id, created: false, parents: merged, status };
    }
    const [row] = await tx
      .insert(contentAssets)
      .values({
        orgId: ctx.orgId,
        createdBy: ctx.userId,
        actor: ctx.actor,
        assetType,
        payload: {
          status: writeStatus(),
          generator: r.runtime.split(" ")[0], // "blender", "ffmpeg", …
          template: r.template,
          templateVersion: r.template_version,
          key: r.key,
          runtime: r.runtime,
          ...("blender" in r ? { blender: (r as any).blender } : {}), // kept for rows/readers from before #137
          params: r.params,
          inputs: r.inputs, // input name → { sha256, source path, trim }
          parents, // content_assets ids this render was made from
          outputs: r.outputs, // role, path, mime, codec, size, fps, frames, duration, alpha
          lines: r.info.lines,
          // A paid API call (#233): model, avalai-request-id (exact cost via
          // /user/v1/transactions/lookup), usage, attempts. The prompt is in params.
          ...(r.info.provider ? { provider: r.info.provider } : {}),
          ...(r.info.prompt_full ? { promptFull: r.info.prompt_full } : {}),
          ...(r.info.transcript ? { transcript: r.info.transcript } : {}),
          renderSeconds: r.timings.total,
        },
      })
      .returning();
    return { id: row!.id, created: true, parents, status: (row!.payload as any).status };
  }));
  recording.set(slot, next);
  return next.finally(() => { if (recording.get(slot) === next) recording.delete(slot); });
}

/** The tool result shared by every media tool: success with the output contract, or a stage failure. */
export async function finishMedia(ctx: ExecutionContext, r: MediaOutcome, assetType: string, parents: string[] = []) {
  if (!r.ok) return r;
  let asset: Recorded;
  try {
    asset = await recordMedia(ctx, r, assetType, parents);
  } catch (err) {
    return {
      ok: false as const, template: r.template, stage: "record" as const, retryable: true,
      error: `Rendered, but recording it in content_assets failed: ${(err as Error).message}`,
      key: r.key, outputs: r.outputs,
    };
  }
  return {
    ok: true as const,
    asset_id: asset.id,
    asset_created: asset.created,
    asset_status: asset.status,
    cached: r.cached,
    template: r.template,
    template_version: r.template_version,
    key: r.key,
    parents: asset.parents, // what the row records, which may include parents from earlier requests
    outputs: r.outputs,
    lines: r.info.lines,
    checks_passed: r.checks.length,
    seconds: r.timings.total,
  };
}
