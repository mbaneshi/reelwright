import { routeContext } from "@/lib/auth/context";
import { loadArtifact } from "@/lib/data/content";
import { thumbnailResponse } from "./thumbnail";

// GET /api/content/thumbnail/:id — signed-in context first (P1.4), then the artifact row under RLS
// (P1.5, #357): bytes are served only for an asset this caller's org owns. Another org's id gives the
// same 404 as an id that doesn't exist — status, headers and empty body identical.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await routeContext();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  if (!(await loadArtifact(auth.ctx, id))) return new Response(null, { status: 404 });
  return thumbnailResponse(id);
}
