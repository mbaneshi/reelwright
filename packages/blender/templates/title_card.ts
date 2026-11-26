import { z } from "zod";

// Bump when the template's output changes in a way its source hash wouldn't show (it rarely
// should — editing title_card.py already changes every render's identity). Recorded in
// content_assets so a render says which template version made it.
export const version = 2;

export const inputs = { logo: { kind: "png" } } as const;

const hex = z
  .string()
  .regex(/^#?[0-9a-fA-F]{6}$/, "a 6-digit hex colour like FF7A1A")
  .transform((s) => s.replace(/^#/, "").toUpperCase());

const text = (max: number) =>
  z.string()
    // Models sometimes send a line break as the two characters `\n` (seen from the eve router
    // with gemma4: it rendered as a literal "n\" in the title). Treat it as the break it meant.
    .transform((s) => s.replace(/\\n/g, "\n").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n"))
    .pipe(z.string().min(1, "can't be empty or only whitespace").max(max));

// Params for templates/title_card.py. Defaults are the mbaneshi navy/orange until the unified
// brand kit (mbaneshi-assets#28) settles the tokens.
export const schema = z.object({
  title: text(140).describe("The title text exactly as the user gave it — Persian, English or mixed. Don't add line breaks: wrapping into balanced lines is automatic. Only include a newline if the user asked for a specific break."),
  eyebrow: text(60).optional().describe("Small label above the title"),
  subtitle: text(120).optional().describe("Smaller line(s) under the accent bar"),
  aspect: z.enum(["9:16", "1:1", "4:5", "16:9"]).default("9:16"),
  duration_s: z.number().min(1).max(15).default(3),
  background: hex.default("1E2A44"),
  foreground: hex.default("FFFFFF"),
  accent: hex.default("FF7A1A"),
  title_size: z.number().min(0.2).max(1).default(0.5),
  digits: z.enum(["persian", "latin"]).default("persian").describe("Digits inside Persian words; Latin words keep theirs"),
  logo: z.string().optional().describe("Absolute path to a PNG logo, shown above the eyebrow"),
  transparent: z.boolean().default(false).describe("Alpha background, for overlaying on footage"),
}).strict();
