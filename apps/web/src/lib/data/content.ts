import { contentAssets, visibleStatus, withDb, type ExecutionContext } from "@reelwright/db";
import { and, desc, eq } from "drizzle-orm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function listRecordings(ctx: ExecutionContext) {
  return withDb(ctx, (tx) => tx.select().from(contentAssets)
    .where(and(eq(contentAssets.assetType, "obs_recording"), visibleStatus()))
    .orderBy(desc(contentAssets.createdAt)));
}

/**
 * The artifact row, if it exists for this caller. The one loader every artifact surface uses —
 * metadata, thumbnails/previews, file reads (P1.5, #357): another org's id and a missing id both give
 * undefined, so callers answer both with the same 404 and never reveal which it was.
 */
export async function loadArtifact(ctx: ExecutionContext, id: string) {
  if (!UUID.test(id)) return undefined;
  const [row] = await withDb(ctx, (tx) => tx.select().from(contentAssets).where(eq(contentAssets.id, id)));
  return row;
}
