import { defineTool } from "eve/tools";
import { renderTemplate } from "@reelwright/blender";
import { schema } from "@reelwright/blender/templates/title_card";
import { BLENDER_RENDER, finishMedia } from "../../adapters/media-assets";
import { eveContext } from "../../adapters/context";

// Issue #111 — the model supplies text and colours; the scene is fixed repo code
// (packages/blender/templates/title_card.py), rendered headlessly in a sandbox. Idempotent: the
// same request returns the existing files and content_assets row (adapters/media-assets.ts).
export default defineTool({
  description:
    "Render an animated title card with Blender — Persian, English or mixed text — as the hook frame of a Reel/Short/video, or as a transparent overlay to put on footage. Use for title cards, hook frames, intro titles, lower-third style text animations. Returns the video files, a poster PNG and the content_assets id.",
  inputSchema: schema,
  label: {
    start: ({ title }) => `Render title card "${title}"`,
  },
  async execute(params, ctx) {
    return finishMedia(eveContext(ctx.callId), await renderTemplate("title_card", params), BLENDER_RENDER);
  },
});
