import { z } from "zod";
import type { DocKind } from "./index";

const schema = z.object({
  text: z.string().trim().min(3, "Describe the idea in at least a few words"),
  notes: z.string().optional(),
  links: z.array(z.string().url()).optional(),
});

export const idea: DocKind<z.infer<typeof schema>> = { kind: "idea", schema };
