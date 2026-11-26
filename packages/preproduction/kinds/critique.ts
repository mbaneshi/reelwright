import { z } from "zod";
import type { DocKind } from "./index";

// The critic scores and flags; it never approves (d-014 §5). Hard rubric floors override its verdict.
export const SCORE_KEYS = ["hook", "concept", "flow", "evidence", "brand", "clarity"] as const;
const score = z.object({ score: z.number().int().min(1).max(5), reason: z.string().min(3) });
const schema = z.object({
  scores: z.object(Object.fromEntries(SCORE_KEYS.map((k) => [k, score])) as Record<(typeof SCORE_KEYS)[number], typeof score>),
  issues: z.array(z.object({
    slide: z.number().int().min(0).nullable(),
    severity: z.enum(["block", "fix", "nit"]),
    problem: z.string().min(3),
    fix: z.string().min(3),
  })),
  verdict: z.enum(["pass", "revise"]),
}).overwrite((d) => {
  // The rubric overrides the critic's own verdict (spec §D): a low score or a block issue forces "revise".
  const forced = SCORE_KEYS.some((k) => d.scores[k].score <= 2) || d.issues.some((i) => i.severity === "block");
  return forced ? { ...d, verdict: "revise" as const } : d;
});
export type Critique = z.infer<typeof schema>;

export const critique: DocKind<Critique> = {
  kind: "critique",
  schema,
  flags: (doc) => (doc.verdict === "revise" ? ["critic_revise"] : []),
  reviseNote: (doc) => {
    if (doc.verdict !== "revise") return null;
    const low = SCORE_KEYS.filter((k) => doc.scores[k].score <= 3).map((k) => `${k} ${doc.scores[k].score}/5: ${doc.scores[k].reason}`);
    const todo = doc.issues.filter((i) => i.severity !== "nit").map((i) => `- [${i.severity}] slide ${i.slide ?? "all"}: ${i.problem} → ${i.fix}`);
    return [
      'The critic returned "revise". Fix every block and fix issue below; keep what already works. Return a complete storyboard.',
      ...(low.length ? ["Weak scores:", ...low.map((l) => `- ${l}`)] : []),
      "Issues:", ...todo,
    ].join("\n");
  },
};
