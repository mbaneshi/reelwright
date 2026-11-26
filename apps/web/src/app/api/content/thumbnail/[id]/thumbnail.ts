import { readFile } from "node:fs/promises";

// Thumbnails live outside both apps' trees (~/.mytodo/thumbnails), written
// by apps/agent's obs-recording-watcher — see its own comment for why.
// apps/web doesn't generate images, it just serves what the watcher already produced.
//
// Thumbnails are named by content_assets id (a UUID). Anything else is refused before it can reach
// the filesystem path, so a crafted id can't walk out of the thumbnails dir (#293). Served `private`:
// since P1.4 (#347) only a signed-in session reaches this, so no shared cache may keep a copy.
const ASSET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function thumbnailResponse(id: string): Promise<Response> {
  if (!ASSET_ID.test(id)) return new Response(null, { status: 404 });
  try {
    const file = await readFile(`${process.env.HOME}/.mytodo/thumbnails/${id}.jpg`);
    return new Response(new Uint8Array(file), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
