import { z } from "zod";
import type { DocKind } from "./index";
import { FILM, bi, spokenSec } from "./film_common";
import type { Story } from "./story";

// Narration in the owner's voice, one line per beat, Persian and English written for each language (not translated).
const schema = z.object({
  title: bi,
  lines: z.array(z.object({ beatId: z.string(), fa: z.string().min(1), en: z.string().min(1) })).min(4),
  signOff: bi,
});
export type FilmScript = z.infer<typeof schema>;

export const filmScript: DocKind<FilmScript> = {
  kind: "film_script",
  schema,
  check: (d, inputs) => {
    const errors: string[] = [];
    const s = inputs.story as Story | undefined;
    if (s) {
      const beats = new Set(s.beats.map((b) => b.id));
      for (const l of d.lines) if (!beats.has(l.beatId)) errors.push(`a line is for ${l.beatId}, which is not a story beat`);
      const voiced = new Set(d.lines.map((l) => l.beatId));
      for (const b of s.beats) if (b.type !== "outro" && !voiced.has(b.id)) errors.push(`beat ${b.id} (${b.type}) has no narration`);
    }
    for (const lang of ["fa", "en"] as const) {
      const sec = Math.round(spokenSec(d.lines.map((l) => l[lang]).join(" "), lang));
      if (sec < FILM.minSec || sec > FILM.maxSec) errors.push(`${lang} narration runs ~${sec}s at ${FILM.wordsPerMin[lang]} words/min; it must be ${FILM.minSec}–${FILM.maxSec}s`);
    }
    return errors;
  },
};
