import { z } from "zod";
import type { DocKind } from "./index";

// One candidate angle; the angles stage fans out to several and the user picks one.
const schema = z.object({
  title: z.string().min(3),
  audience: z.string().min(3),
  promise: z.string().min(3),
  hook: z.string().min(3),
  whyNow: z.string().min(3),
  formatFit: z.string().min(3),
});

export const angles: DocKind<z.infer<typeof schema>> = { kind: "angles", schema };
