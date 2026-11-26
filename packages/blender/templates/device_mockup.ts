import { z } from "zod";

// Bump when output changes in a way the source hash of device_mockup.py wouldn't show. Device
// geometry lives in that file, so phone/laptop/browser changes already change every identity.
export const version = 1;

// The recording is probed, trimmed (ffmpeg, exact frame count) and copied into the job by
// client.ts; its bytes and the resolved trim are part of the render's identity.
export const inputs = {
  recording: { kind: "video", trimStart: "trim_start_s", trimEnd: "trim_end_s", maxSeconds: 20 },
} as const;

const hex = z
  .string()
  .regex(/^#?[0-9a-fA-F]{6}$/, "a 6-digit hex colour like FF7A1A")
  .transform((s) => s.replace(/^#/, "").toUpperCase());

// "1:05", "65", 65 → 65 seconds
const seconds = z.union([z.number(), z.string()]).transform((v, ctx) => {
  if (typeof v === "number") return v;
  const parts = v.trim().split(":").map(Number);
  if (!parts.length || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    ctx.addIssue({ code: "custom", message: `"${v}" isn't a time (use seconds or m:ss)` });
    return z.NEVER;
  }
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}).pipe(z.number().min(0));

const text = (max: number) =>
  z.string()
    .transform((s) => s.replace(/\\n/g, "\n").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n"))
    .pipe(z.string().min(1, "can't be empty or only whitespace").max(max));

export const schema = z.object({
  recording: z.string().min(1).describe("Absolute path of the screen recording (MP4/MOV)"),
  trim_start_s: seconds.optional().describe("Start of the clip in the recording, seconds or m:ss (default 0)"),
  trim_end_s: seconds.optional().describe("End of the clip, seconds or m:ss (default: 20 s after the start, or the recording's end)"),
  device: z.enum(["auto", "phone", "laptop", "browser"]).default("auto")
    .describe("auto: phone for portrait recordings, laptop for landscape"),
  camera: z.enum(["hero", "push_in", "static"]).default("hero").describe("hero: slow orbit; push_in: straight-on zoom; static"),
  aspect: z.enum(["9:16", "1:1", "4:5", "16:9"]).default("9:16"),
  finish: z.enum(["dark", "light"]).default("dark").describe("Colour of the device body"),
  background: hex.default("1E2A44"),
  foreground: hex.default("FFFFFF").describe("Title colour"),
  accent: hex.default("FF7A1A"),
  title: text(100).optional().describe("Optional title above the device, Persian or English. Wrapping is automatic."),
  digits: z.enum(["persian", "latin"]).default("persian"),
  transparent: z.boolean().default(false).describe("Alpha background, for overlaying on other footage"),
}).strict();
