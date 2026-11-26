import { defineTool } from "eve/tools";
import { z } from "zod";
import { finishEdit, stepSchema } from "@reelwright/filmcraft";
import { eveContext } from "../../adapters/context";
import { FINISHED_EDIT, finishMedia, resolveMedia } from "../../adapters/media-assets";

// Issue #362 — finish an edit with FilmCraft (open-source Premiere clone, spike #358): clips back
// to back, then allow-listed steps (ripple trims, Lumetri grades) → an H.264 video plus the edited
// timeline as OTIO for Resolve (d-009). Local and deterministic: a repeat request is a cache hit.
export default defineTool({
  description:
    "Finish an edit with FilmCraft: put video clips back to back, then apply finishing steps — `trim` (remove frames from a clip's in or out edge; the timeline closes up) and `grade` (Lumetri: exposure, contrast, highlights, shadows, temperature, tint, saturation 0–200 where 100 is unchanged, vibrance). Each clip's `media` is a file path, a content_assets id, or \"latest\" for the newest OBS recording, with in_s/out_s in seconds (max 120 s each). `clip` in a step is the clip's index (0-based). Returns an H.264 video (picture only, 30 fps), the edited timeline as OTIO for DaVinci Resolve, and the content_assets id.",
  inputSchema: z.object({
    clips: z.array(z.object({
      media: z.string().min(1).describe("File path, content_assets id, or \"latest\"."),
      in_s: z.number().min(0),
      out_s: z.number().positive(),
    })).min(1).max(24),
    steps: z.array(stepSchema).max(64).optional(),
    parents: z.array(z.string().uuid()).optional().describe("Other content_assets ids this edit is made for."),
  }),
  label: {
    start: ({ clips, steps }) => `Finish edit: ${clips.length} clip(s), ${steps?.length ?? 0} step(s)`,
  },
  async execute({ clips, steps, parents }, ctx) {
    const exec = eveContext(ctx.callId); // eve@system in the configured org, under RLS (P1.6)
    const resolved = [];
    for (const [i, c] of clips.entries()) {
      const m = await resolveMedia(exec, c.media);
      if ("error" in m) {
        return { ok: false as const, template: "filmcraft_finish", stage: "validate_params" as const, retryable: false, error: `clips.${i}: ${m.error}` };
      }
      resolved.push(m);
    }
    const r = await finishEdit(
      { clips: clips.map((c, i) => ({ ...c, media: resolved[i].path })), steps: steps ?? [] },
      { trustedInputs: resolved.filter((m) => m.trusted).map((m) => m.path) },
    );
    const sources = resolved.flatMap((m) => (m.assetId ? [m.assetId] : []));
    return finishMedia(exec, r, FINISHED_EDIT, [...new Set([...sources, ...(parents ?? [])])]);
  },
});
