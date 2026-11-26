import { z } from "zod";
export const version = 1;
export const schema = z.object({
  mode: z.string(),
  home: z.string().optional(),
  secret_file: z.string().optional(),
  aspect: z.enum(["9:16", "1:1", "4:5", "16:9"]).default("1:1"),
  duration_s: z.number().default(1),
  background: z.string().default("123456"),
  transparent: z.boolean().default(false),
});
