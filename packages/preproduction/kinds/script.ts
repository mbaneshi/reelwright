import { z } from "zod";
import type { DocKind } from "./index";

const bi = z.object({ en: z.string().min(1), fa: z.string().min(1) });
const factIds = z.array(z.string());

const schema = z.object({
  hook: bi,
  carousel: z.object({
    slides: z.array(z.object({ title: bi, body: bi, factIds })).min(5).max(8),
  }),
  reel: z.object({
    beats: z.array(z.object({
      startSec: z.number().min(0),
      durationSec: z.number().positive(),
      text: bi,
      visualIntent: z.string().min(3),
      factIds,
    })).min(1),
  }),
  post: z.object({ headline: bi }),
  caption: bi,
  hashtags: z.object({ en: z.array(z.string()).min(1), fa: z.array(z.string()).min(1) }),
  altText: bi,
});

type Script = z.infer<typeof schema>;

export const script: DocKind<Script> = {
  kind: "script",
  schema,
  check: (doc, inputsByKind) => {
    const errors: string[] = [];
    const research = inputsByKind.research as { facts: { id: string }[] } | undefined;
    const known = new Set(research?.facts.map((f) => f.id) ?? []);
    const cited = [...doc.carousel.slides.flatMap((s) => s.factIds), ...doc.reel.beats.flatMap((b) => b.factIds)];
    for (const id of cited) if (!known.has(id)) errors.push(`cites fact ${id}, which is not in the research`);
    const total = doc.reel.beats.reduce((t, b) => t + b.durationSec, 0);
    if (total < 15 || total > 30) errors.push(`reel runs ${total}s; it must be 15–30s`);
    return errors;
  },
};
