import { defineTool } from "eve/tools";
import { z } from "zod";
import { PRESET_NAMES, PRESETS, polishImage } from "@reelwright/photocraft";
import { eveContext } from "../../adapters/context";
import { POLISHED_IMAGE, finishMedia, resolveMedia } from "../../adapters/media-assets";

// Issue #364 — polish a still with PhotoCraft (open-source Photoshop clone, spike #358): fill one
// platform's frame (cover + centre crop) and apply a reviewed grade. The model picks a preset; the
// presets themselves are checked-in code. Local and deterministic: a repeat request is a cache hit.
const presetList = PRESET_NAMES.map((n) => `\`${n}\` ${PRESETS[n].width}×${PRESETS[n].height} (${PRESETS[n].use})`).join(", ");

export default defineTool({
  description:
    `Polish a still image for one platform with PhotoCraft: scale it to fill the frame, crop the overflow from the centre, then apply a reviewed grade (vibrance + light sharpening). Presets: ${presetList}. The image is a file path or a content_assets id (e.g. a generated_image). It may be enlarged at most 2×. Returns an opaque PNG at exactly the preset's size and the content_assets id. Use for a full-bleed post or thumbnail, not for video frames (those keep the whole picture).`,
  inputSchema: z.object({
    image: z.string().min(1).describe("File path or content_assets id."),
    preset: z.enum(PRESET_NAMES),
    parents: z.array(z.string().uuid()).optional().describe("Other content_assets ids this image is made for."),
  }),
  label: {
    start: ({ preset }) => `Polish image: ${preset}`,
  },
  async execute({ image, preset, parents }, ctx) {
    const exec = eveContext(ctx.callId); // eve@system in the configured org, under RLS (P1.6)
    const m = await resolveMedia(exec, image);
    if ("error" in m) {
      return { ok: false as const, template: "photocraft_polish", stage: "validate_params" as const, retryable: false, error: `image: ${m.error}` };
    }
    const r = await polishImage({ image: m.path, preset }, { trustedInputs: m.trusted ? [m.path] : [] });
    return finishMedia(exec, r, POLISHED_IMAGE, [...new Set([...(m.assetId ? [m.assetId] : []), ...(parents ?? [])])]);
  },
});
