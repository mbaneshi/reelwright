import { z } from "zod";
import type { DocKind } from "./index";
import { BEAT_TYPES, dupes } from "./film_common";
import { usableClaims } from "./verification";

// The story before the script: the six questions (constitution §2) and a beat sheet.
const schema = z.object({
  questions: z.object({
    whyThisStory: z.string().min(10),
    whatIsInteresting: z.string().min(10),
    /** null = no authentic human/business mechanism. Flagged for the owner, never invented. */
    mechanismRevealed: z.string().min(10).nullable(),
    howTheViewerFeelsIt: z.string().min(10),
    showNotTell: z.array(z.string().min(3)).min(2),
    whereWeCut: z.array(z.string().min(3)).min(2),
  }),
  premise: z.string().min(10),
  tension: z.string().min(10),
  reveal: z.string().min(10),
  meaning: z.string().min(10),
  /** The one earned meaning line, said only after the mechanism is shown; null to leave it unsaid. */
  meaningLine: z.string().min(5).nullable(),
  beats: z.array(z.object({
    id: z.string().regex(/^b\d+$/, "beat ids look like b1, b2, …"),
    type: z.enum(BEAT_TYPES),
    purpose: z.string().min(5),
    emotion: z.string().min(3),
    claimIds: z.array(z.string()),
  })).min(4),
});
export type Story = z.infer<typeof schema>;

export const story: DocKind<Story> = {
  kind: "story",
  schema,
  check: (d, inputs) => {
    const errors = dupes(d.beats.map((b) => b.id)).map((id) => `beat id ${id} is used twice`);
    if (d.beats[0]?.type !== "hook") errors.push("the first beat must be the hook");
    const usable = usableClaims(inputs);
    if (usable) for (const b of d.beats) for (const id of b.claimIds) if (!usable.has(id)) errors.push(`${b.id} cites ${id}, which is not a verified claim`);
    return errors;
  },
  flags: (d) => (d.questions.mechanismRevealed === null ? ["no_mechanism"] : []),
};
