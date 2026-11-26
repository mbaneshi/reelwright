import { z } from "zod";
import type { DocKind } from "./index";

const schema = z.object({
  audience: z.string().min(3),
  message: z.string().min(3),
  tone: z.string().min(3),
  cta: z.string().min(3),
  brandRules: z.array(z.string()),
  formats: z.array(z.enum(["carousel", "reel", "post"])).min(1),
});

export const brief: DocKind<z.infer<typeof schema>> = { kind: "brief", schema };
