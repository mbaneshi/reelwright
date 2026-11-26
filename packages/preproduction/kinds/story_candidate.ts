import { z } from "zod";
import type { DocKind } from "./index";

// One discovered story, scored BEFORE Pick on truth, story and visual potential: a story with
// nothing we can show fails Pick, however good it reads (lane spec §1a).
const score = z.number().int().min(1).max(5);
const schema = z.object({
  title: z.string().min(3),
  phenomenon: z.string().min(10),
  whatHappened: z.string().min(10),
  primarySource: z.object({ citation: z.string().min(5), url: z.string().url() }),
  surprise: z.string().min(5),
  mechanism: z.string().min(5),
  /** The human or business mechanism it reveals; null when there is no authentic one (never manufacture it). */
  businessMechanism: z.string().min(5).nullable(),
  visualPotential: z.object({
    whatWeCanShow: z.array(z.string().min(3)).min(3),
    ownCaptureOpening: z.string().min(5),
    canRecreate: z.string().min(3),
    licensableBroll: z.enum(["yes", "partial", "no", "unknown"]),
    score,
  }),
  storyPotential: score,
  truthRisk: z.string().min(3),
});

export const storyCandidate: DocKind<z.infer<typeof schema>> = {
  kind: "story_candidate",
  schema,
  flags: (d) => [
    ...(d.visualPotential.score <= 2 ? ["low_visual_potential"] : []),
    ...(d.businessMechanism === null ? ["no_business_mechanism"] : []),
  ],
};
