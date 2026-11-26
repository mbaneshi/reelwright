import { z } from "zod";
import type { DocKind } from "./index";

// Reference study: what strong posts in this format do, before we storyboard our own (d-014 §5).
const schema = z.object({
  format: z.enum(["carousel", "reel", "post"]),
  items: z.array(z.object({
    source: z.string().min(3),
    platform: z.string().min(2),
    hook: z.string().min(1),
    device: z.string().min(1),
    whyItWorks: z.string().min(1),
  })).min(6).max(20),
  patterns: z.array(z.string().min(1)).min(3).max(8),
});

export const references: DocKind<z.infer<typeof schema>> = { kind: "references", schema };
