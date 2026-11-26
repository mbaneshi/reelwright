import { z } from "zod";
import type { DocKind } from "./index";
import type { Story } from "./story";

// How the film looks and sounds. The grade can carry the argument (Reference Film #001: warm = easy, cold = hard).
const schema = z.object({
  look: z.enum(["mbaneshi", "istoryforge"]),
  visualLanguage: z.string().min(10),
  palette: z.array(z.object({ role: z.string().min(2), colour: z.string().min(3) })).min(2),
  gradeByBeat: z.array(z.object({ beatId: z.string(), grade: z.string().min(3), why: z.string().min(3) })).min(1),
  typography: z.string().min(5),
  captionStyle: z.string().min(5),
  motion: z.string().min(5),
  sound: z.string().min(5),
  music: z.string().min(5),
  references: z.array(z.object({ what: z.string().min(3), why: z.string().min(3) })),
});
export type ArtDirection = z.infer<typeof schema>;

export const artDirection: DocKind<ArtDirection> = {
  kind: "art_direction",
  schema,
  check: (d, inputs) => {
    const s = inputs.story as Story | undefined;
    if (!s) return [];
    const beats = new Set(s.beats.map((b) => b.id));
    return d.gradeByBeat.filter((g) => !beats.has(g.beatId)).map((g) => `gradeByBeat names ${g.beatId}, which is not a story beat`);
  },
};
