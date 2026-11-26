import { z } from "zod";
import type { DocKind } from "./index";
import type { Story } from "./story";

// Editing is attention architecture: tempo per beat, where silence lands, how music and voice share the mix.
const schema = z.object({
  pacing: z.array(z.object({ beatId: z.string(), tempo: z.enum(["slow", "medium", "fast"]), why: z.string().min(3) })).min(2),
  silences: z.array(z.object({ beatId: z.string(), why: z.string().min(3) })),
  music: z.string().min(5),
  voiceMix: z.string().min(5),
  loudnessLufs: z.number().max(-9).min(-24),
  captionRules: z.string().min(5),
});

export const editPlan: DocKind<z.infer<typeof schema>> = {
  kind: "edit_plan",
  schema,
  check: (d, inputs) => {
    const s = inputs.story as Story | undefined;
    if (!s) return [];
    const beats = new Set(s.beats.map((b) => b.id));
    return [...d.pacing, ...d.silences].filter((p) => !beats.has(p.beatId)).map((p) => `${p.beatId} is not a story beat`);
  },
};
