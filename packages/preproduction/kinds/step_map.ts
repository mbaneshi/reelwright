import { z } from "zod";
import type { DocKind } from "./index";

export const STEPS = ["image", "video", "animation", "card", "footage", "overlay", "stitch", "caption", "music", "export"] as const;
const step = z.enum(STEPS);

// Which step may produce each kind of visual. An animation can start from a generated still.
const FIRST_STEP: Record<string, string[]> = {
  image: ["image"], video: ["video"], animation: ["animation", "image"], card: ["card"], footage: ["footage"],
};

const schema = z.object({
  shots: z.array(z.object({ shotId: z.string().min(1), steps: z.array(step).min(1) })).min(1),
  set: z.object({ reel: z.array(step), carousel: z.array(step), post: z.array(step) }),
});

export const stepMap: DocKind<z.infer<typeof schema>> = {
  kind: "step_map",
  schema,
  check: (doc, inputsByKind) => {
    const shotList = inputsByKind.shot_list as { shots: { shotId: string; visual: { type: string } }[] } | undefined;
    const visualOf = new Map(shotList?.shots.map((s) => [s.shotId, s.visual.type]) ?? []);
    const errors: string[] = [];
    for (const s of doc.shots) {
      const visual = visualOf.get(s.shotId);
      if (!visual) {
        errors.push(`${s.shotId} is not in the shot list`);
        continue;
      }
      // The first step produces the shot's visual, so it must be the step that makes that kind of visual.
      const allowed = FIRST_STEP[visual] ?? [visual];
      if (!allowed.includes(s.steps[0])) {
        errors.push(`${s.shotId} is a ${visual} shot, so its first step must be ${allowed.join(" or ")}, not ${s.steps[0]}`);
      }
    }
    const mapped = new Set(doc.shots.map((s) => s.shotId));
    for (const id of visualOf.keys()) if (!mapped.has(id)) errors.push(`${id} is not mapped`);
    return errors;
  },
};
