import { z } from "zod";
import type { DocKind } from "./index";

// The attention critic for story_film: scores the shot plan against the constitution. It never approves.
export const FILM_SCORE_KEYS = ["hook", "curiosity", "payoff", "truth", "showNotTell", "astonishment", "businessAuthenticity", "cognitiveLoad"] as const;
const score = z.object({ score: z.number().int().min(1).max(5), reason: z.string().min(3) });
const schema = z.object({
  scores: z.object(Object.fromEntries(FILM_SCORE_KEYS.map((k) => [k, score])) as Record<(typeof FILM_SCORE_KEYS)[number], typeof score>),
  issues: z.array(z.object({
    shotId: z.string().nullable(),
    severity: z.enum(["block", "fix", "nit"]),
    problem: z.string().min(3),
    fix: z.string().min(3),
  })),
  verdict: z.enum(["pass", "revise"]),
}).overwrite((d) => {
  // Hard floors: any score ≤ 2, any block issue, or astonishment ≤ 3 (a quality requirement, principle 10) forces "revise".
  const forced = FILM_SCORE_KEYS.some((k) => d.scores[k].score <= 2) || d.scores.astonishment.score <= 3 || d.issues.some((i) => i.severity === "block");
  return forced ? { ...d, verdict: "revise" as const } : d;
});
export type FilmCritique = z.infer<typeof schema>;

export const filmCritique: DocKind<FilmCritique> = {
  kind: "film_critique",
  schema,
  flags: (d) => (d.verdict === "revise" ? ["critic_revise"] : []),
  reviseNote: (d) => {
    if (d.verdict !== "revise") return null;
    const low = FILM_SCORE_KEYS.filter((k) => d.scores[k].score <= 3).map((k) => `${k} ${d.scores[k].score}/5: ${d.scores[k].reason}`);
    const todo = d.issues.filter((i) => i.severity !== "nit").map((i) => `- [${i.severity}] ${i.shotId ?? "whole film"}: ${i.problem} → ${i.fix}`);
    return [
      'The critic returned "revise". Fix every block and fix issue below; keep what already works. Return a complete film shot list.',
      ...(low.length ? ["Weak scores:", ...low.map((l) => `- ${l}`)] : []),
      "Issues:", ...todo,
    ].join("\n");
  },
};
