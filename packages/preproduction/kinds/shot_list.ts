import { z } from "zod";
import type { DocKind } from "./index";

// Words, numbers-as-text, logos and captions never go inside AI pixels — they belong in `overlay`.
export const TEXT_IN_VISUAL = /["\u201C\u201D«»]|\b(text|caption|captions|logo|title|titles|words?|letters?|typography|label|labels|says|written|headline)\b/i;

const shot = z.object({
  shotId: z.string().min(1),
  format: z.enum(["reel", "carousel", "post"]),
  index: z.number().int().min(0),
  startSec: z.number().min(0).optional(),
  durationSec: z.number().positive().optional(),
  aspect: z.enum(["9:16", "4:5", "1:1"]),
  visual: z.object({
    type: z.enum(["image", "video", "animation", "card", "footage"]),
    description: z.string().min(3),
    mood: z.string().optional(),
  }),
  overlay: z.object({ en: z.string(), fa: z.string() }).nullable(),
  notes: z.string().optional(),
});

const schema = z.object({ shots: z.array(shot).min(1) });

export const shotList: DocKind<z.infer<typeof schema>> = {
  kind: "shot_list",
  schema,
  check: (doc) => {
    const errors: string[] = [];
    for (const s of doc.shots) {
      if (TEXT_IN_VISUAL.test(s.visual.description)) {
        errors.push(`${s.shotId}: visual.description asks for text ("${s.visual.description}"); put words in overlay`);
      }
    }
    const ids = doc.shots.map((s) => s.shotId);
    if (ids.length !== new Set(ids).size) errors.push("shot ids must be unique");
    return errors;
  },
};
