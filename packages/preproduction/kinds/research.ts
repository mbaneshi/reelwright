import { z } from "zod";
import type { DocKind } from "./index";

const fact = z.object({
  id: z.string().regex(/^f\d+$/, "fact ids look like f1, f2, …"),
  claim: z.string().min(3),
  source: z.string().url(),
  confidence: z.enum(["high", "medium", "low"]),
});

const schema = z.object({
  facts: z.array(fact).min(1),
  examples: z.array(z.string()),
  alreadyPosted: z.array(z.string()),
  gaps: z.array(z.string()),
});

export const research: DocKind<z.infer<typeof schema>> = {
  kind: "research",
  schema,
  check: (doc) => {
    const ids = doc.facts.map((f) => f.id);
    return ids.length === new Set(ids).size ? [] : ["facts: fact ids must be unique"];
  },
  flags: (doc) => (doc.facts.length < 3 ? ["thin_research"] : []),
};
