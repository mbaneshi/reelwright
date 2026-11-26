// Per-engine evidence against CAPABILITIES. One file per engine: evidence/<engine>.json.
import { z } from "zod";

export const Status = z.enum(["proven", "partial", "not-possible", "untested"]);
export type Status = z.infer<typeof Status>;

export const Entry = z
  .object({
    id: z.string(),
    status: Status,
    how: z.string().default(""), // the mechanism: API, component, CSS feature
    effort: z.enum(["S", "M", "L"]).optional(), // to productionise
    evidence: z.array(z.string()).default([]), // render/strip paths, ~-relative to <data dir> or repo-relative
    render_s: z.number().positive().optional(), // wall-clock seconds for the evidence render
    limits: z.string().default(""),
  })
  .refine((e) => e.status === "untested" || e.how.length > 0, { message: "a tested entry needs `how`" })
  .refine((e) => e.status !== "proven" || e.evidence.length > 0, { message: "`proven` needs at least one evidence path" });
export type Entry = z.infer<typeof Entry>;

export const EngineEvidence = z.object({
  engine: z.string(),
  version: z.string(),
  updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entries: z.array(Entry),
});
export type EngineEvidence = z.infer<typeof EngineEvidence>;
