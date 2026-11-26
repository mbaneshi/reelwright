import { z } from "zod";
import type { DocKind } from "./index";
import { FILM, NARRATIVE_JOBS, bi, dupes } from "./film_common";
import { TEXT_IN_VISUAL } from "./shot_list";
import type { Story } from "./story";
import { usableClaims } from "./verification";

/** TEXT_IN_VISUAL's Persian half (#391: story_film prose is Persian by default). Whole words (plus the
 *  plural / indefinite suffixes "تیتری", "متن‌ها"), so "متناسب" doesn't match "متن"; `\b` is
 *  ASCII-only, hence the lookarounds. */
export const TEXT_IN_VISUAL_FA = /(?<![\p{L}\p{M}])(متن|نوشته|کپشن|زیرنویس|لوگو|تیتر|حروف|تایپوگرافی|برچسب)(?:\u200C?(?:هایی|های|ها|ی))?(?![\p{L}\p{M}])/u;

// The redefined shot (lane spec §1a): every asset has a narrative job, every cut a reason,
// every shot an attention hypothesis we can later check against real attention data.
const shot = z.object({
  shotId: z.string().regex(/^s\d+$/, "shot ids look like s1, s2, …"),
  beatId: z.string(),
  narrativeJob: z.enum(NARRATIVE_JOBS),
  /** What the viewer knows after this shot that they didn't before; "nothing" is allowed for pure emotion or rhythm shots. */
  informationJob: z.string().min(3),
  psychologicalJob: z.string().optional(),
  visualJob: z.string().min(5),
  evidence: z.array(z.string()),
  source: z.object({
    strategy: z.enum(["own-capture", "archive", "stock", "2d", "3d", "generated"]),
    licence: z.enum(["owned", "licensed", "cleared", "unknown", "editorial-only"]),
    notes: z.string().optional(),
  }),
  asset: z.string().optional(),
  framing: z.string().optional(),
  durationSec: z.object({ fa: z.number().positive(), en: z.number().positive() }),
  cutLogic: z.string().min(3),
  sound: z.string().optional(),
  caption: bi,
  attentionHypothesis: z.string().min(5),
});
const schema = z.object({
  shots: z.array(shot).min(4),
  outro: z.object({ enabled: z.boolean(), notes: z.string() }),
});
export type FilmShotList = z.infer<typeof schema>;

export const filmShotList: DocKind<FilmShotList> = {
  kind: "film_shot_list",
  schema,
  check: (d, inputs) => {
    const errors = dupes(d.shots.map((s) => s.shotId)).map((id) => `shot id ${id} is used twice`);
    const story = inputs.story as Story | undefined;
    const outroBeats = new Set(story?.beats.filter((b) => b.type === "outro").map((b) => b.id));
    if (story) {
      const beats = new Set(story.beats.map((b) => b.id));
      for (const s of d.shots) if (!beats.has(s.beatId)) errors.push(`${s.shotId}: ${s.beatId} is not a story beat`);
      const shown = new Set(d.shots.map((s) => s.beatId));
      for (const b of story.beats) if (b.type !== "outro" && !shown.has(b.id)) errors.push(`beat ${b.id} (${b.type}) has no shot`);
    }
    const usable = usableClaims(inputs);
    for (const s of d.shots) {
      if (s.narrativeJob === "prove" && s.evidence.length === 0) errors.push(`${s.shotId}: a "prove" shot must cite the claim it proves`);
      if (usable) for (const id of s.evidence) if (!usable.has(id)) errors.push(`${s.shotId}: evidence ${id} is not a verified claim`);
      if (s.source.licence === "editorial-only") errors.push(`${s.shotId}: editorial-only footage is never used in branded content`);
      if (s.source.strategy === "generated" && (TEXT_IN_VISUAL.test(s.visualJob) || TEXT_IN_VISUAL_FA.test(s.visualJob))) errors.push(`${s.shotId}: a generated shot asks for text ("${s.visualJob}"); words go in the caption`);
    }
    // Guard against form-filling: generic, copy-pasted jobs are a failure, not a pass.
    if (d.shots.length >= 5) {
      for (const job of NARRATIVE_JOBS) {
        const n = d.shots.filter((s) => s.narrativeJob === job).length;
        if (n / d.shots.length > 0.6) errors.push(`${n} of ${d.shots.length} shots have the job "${job}"; give each shot the job it really does`);
      }
    }
    const info = d.shots.map((s) => s.informationJob.trim().toLowerCase()).filter((t) => t !== "nothing");
    for (const t of dupes(info)) errors.push(`informationJob "${t}" is repeated; each shot must add something specific`);
    for (const lang of ["fa", "en"] as const) {
      const sec = Math.round(d.shots.filter((s) => !outroBeats.has(s.beatId)).reduce((t, s) => t + s.durationSec[lang], 0));
      if (sec < FILM.minSec || sec > FILM.maxSec) errors.push(`the ${lang} cut runs ${sec}s before the outro; it must be ${FILM.minSec}–${FILM.maxSec}s`);
    }
    return errors;
  },
  flags: (d) => (d.shots.some((s) => s.source.licence === "unknown") ? ["licence_unresolved"] : []),
};
