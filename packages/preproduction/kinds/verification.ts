import { z } from "zod";
import type { DocKind } from "./index";
import type { StoryResearch } from "./story_research";

// The Skeptic's verdict on every research claim; the Truth gate approves this document.
const schema = z.object({
  verdicts: z.array(z.object({
    claimId: z.string(),
    verdict: z.enum(["verified", "qualified", "rejected"]),
    boundary: z.string().min(3),
    note: z.string().min(3),
  })).min(1),
  summary: z.string().min(10),
});
export type Verification = z.infer<typeof schema>;

export const verification: DocKind<Verification> = {
  kind: "verification",
  schema,
  check: (d, inputs) => {
    const research = inputs.story_research as StoryResearch | undefined;
    if (!research) return [];
    const known = new Set(research.claims.map((c) => c.id));
    const seen = new Set(d.verdicts.map((v) => v.claimId));
    return [
      ...d.verdicts.filter((v) => !known.has(v.claimId)).map((v) => `verdict for ${v.claimId}, which is not a research claim`),
      ...[...known].filter((id) => !seen.has(id)).map((id) => `claim ${id} has no verdict`),
    ];
  },
  flags: (d) => (d.verdicts.some((v) => v.verdict === "rejected") ? ["claims_rejected"] : []),
};

/** Claims a later stage may cite: verified or qualified. */
export function usableClaims(inputs: Record<string, unknown>): Set<string> | undefined {
  const v = inputs.verification as Verification | undefined;
  return v ? new Set(v.verdicts.filter((x) => x.verdict !== "rejected").map((x) => x.claimId)) : undefined;
}
