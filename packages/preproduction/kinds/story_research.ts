import { z } from "zod";
import type { DocKind } from "./index";
import { CLAIM_KINDS, REPLICATION, dupes } from "./film_common";

// Research means understanding, in layers (constitution §2). Every claim is typed, sourced and bounded.
const claim = z.object({
  id: z.string().regex(/^c\d+$/, "claim ids look like c1, c2, …"),
  text: z.string().min(5),
  kind: z.enum(CLAIM_KINDS),
  confidence: z.enum(["very-high", "high", "medium", "low"]),
  source: z.object({
    title: z.string().min(3),
    url: z.string().url(),
    tier: z.enum(["primary", "secondary", "tertiary"]),
    quote: z.string().optional(),
    locator: z.string().optional(),
  }),
  boundary: z.string().optional(),
  replication: z.enum(REPLICATION),
});
const layer = z.object({ findings: z.array(z.string().min(3)), claimIds: z.array(z.string()) });
const LAYERS = ["facts", "psychology", "behaviour", "behaviouralEconomics", "mechanism", "pattern", "connection", "businessRelevance"] as const;
const schema = z.object({
  claims: z.array(claim).min(1),
  layers: z.object(Object.fromEntries(LAYERS.map((l) => [l, layer])) as Record<(typeof LAYERS)[number], typeof layer>),
  gaps: z.array(z.string()),
});
export type StoryResearch = z.infer<typeof schema>;

export const storyResearch: DocKind<StoryResearch> = {
  kind: "story_research",
  schema,
  check: (d) => {
    const errors = dupes(d.claims.map((c) => c.id)).map((id) => `claim id ${id} is used twice`);
    const known = new Set(d.claims.map((c) => c.id));
    for (const l of LAYERS) for (const id of d.layers[l].claimIds) if (!known.has(id)) errors.push(`layers.${l} cites ${id}, which is not a claim`);
    for (const c of d.claims) {
      if (c.kind === "fact" && c.source.tier === "tertiary") errors.push(`${c.id}: a tertiary source can't back a fact on its own`);
    }
    return errors;
  },
  flags: (d) => {
    const f: string[] = [];
    if (d.claims.filter((c) => c.kind === "fact").length < 3) f.push("thin_research");
    // Psychology and behavioural-economics claims get the strictest Truth gate (constitution §3).
    const behavioural = new Set([...d.layers.psychology.claimIds, ...d.layers.behaviouralEconomics.claimIds]);
    if (d.claims.some((c) => behavioural.has(c.id) && (c.replication === "unknown" || c.replication === "failed"))) f.push("replication_risk");
    return f;
  },
};
