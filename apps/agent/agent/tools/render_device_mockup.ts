import { defineTool } from "eve/tools";
import { renderTemplate } from "@reelwright/blender";
import { schema } from "@reelwright/blender/templates/device_mockup";
import { BLENDER_RENDER, finishMedia, resolveMedia } from "../../adapters/media-assets";
import { eveContext } from "../../adapters/context";

// Issue #117 — a screen recording presented on a phone, laptop or browser window with a camera
// move, rendered by packages/blender/templates/device_mockup.py. The recording can be named by
// path, content_assets id, or "latest"; the source asset becomes the render's parent.
export default defineTool({
  description:
    "Present a screen recording inside a 3D device mockup with Blender — phone, laptop or browser window, with a slow camera move — for product demos, app walkthroughs and Reels. `recording` is a file path, a content_assets id, or \"latest\" for the newest OBS recording. Trim with trim_start_s / trim_end_s (seconds or m:ss, max 20 s). Returns the video files, a poster PNG and the content_assets id.",
  inputSchema: schema,
  label: {
    start: ({ recording, device }) => `Render ${device ?? "device"} mockup of ${recording}`,
  },
  async execute(params, ctx) {
    const exec = eveContext(ctx.callId);
    const media = await resolveMedia(exec, params.recording);
    if ("error" in media) {
      return { ok: false as const, template: "device_mockup", stage: "validate_params" as const, retryable: false, error: media.error };
    }
    const r = await renderTemplate("device_mockup", { ...params, recording: media.path },
      { trustedInputs: media.trusted ? [media.path] : [] });
    return finishMedia(exec, r, BLENDER_RENDER, media.assetId ? [media.assetId] : []);
  },
});
