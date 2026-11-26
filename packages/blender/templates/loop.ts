import { readFileSync } from "node:fs";
import { join } from "node:path";
import { brandDir } from "@reelwright/media";
import { z } from "zod";

// The `loop` diagram (issue #282, under #118): THINK → TASK → ACT → OBSERVE → TASK, then REPEAT →
// DONE, animated per the approved storyboard (<data dir>/sessions/2026-10-06-blender-loop/
// storyboard.md, v2). An experiment: one archetype, EP02 first. The model only ever sends these
// labels; geometry, motion and colours are fixed in templates/loop.py.
// v2 (polish pass 1): dark satin cards with the brand card-ring edge, line icons, two-line labels
// that wrap inside a column, ↻ moved into the REPEAT plate, a streak trail.
export const version = 2;

// Colours come from the brand tokens (v3), never from the caller (d-013). Read once, at load.
const TOKENS = join(brandDir(), "tokens.json");
function brand() {
  const t = JSON.parse(readFileSync(TOKENS, "utf8"));
  if (!(t.version >= 3) || !t.scales?.dark?.gold) throw new Error(`loop needs brand tokens v3 with scales (${TOKENS})`);
  const strip = (h: string) => h.replace(/^#/, "").toUpperCase();
  const glow = (hue: string) => t.wash.page.glows.find((g: { hue: string }) => g.hue === hue);
  const [gold, purple] = [glow("intro"), glow("fusion")];
  if (!gold || !purple) throw new Error("tokens.json wash.page has no intro/fusion glow");
  // The card-ring edge (site global.css .card-ring): warm stops along the top, cool along the bottom,
  // divider grey on the sides. Stops are "#HEX" or "#HEX 50%".
  const stops = (a: string[]) => a.map((x) => strip(x.split(" ")[0]));
  if (!t.ring?.edge?.top?.stops || !t.ring?.edge?.bottom?.stops) throw new Error("tokens.json has no ring.edge stops");
  return {
    background: strip(t.neutrals.ink),
    card: strip(t.neutrals.ink2),
    divider: strip(t.neutrals.divider),
    text: strip(t.neutrals.text),
    ring_top: stops(t.ring.edge.top.stops),
    ring_bottom: stops(t.ring.edge.bottom.stops),
    idle: strip(t.scales.dark.gray["700"]),
    accent: strip(t.accent.gold),
    wash: [
      { hex: strip(gold.hex), alpha: gold.alpha },
      { hex: strip(purple.hex), alpha: purple.alpha },
    ],
  };
}
export const BRAND = brand();

// Latin only: Blender's text here is English labels; Persian titles are overlays in the edit (#119).
// Up to 16 characters; a label that doesn't fit its column on one line wraps at a space onto two
// (the source-correct EP02 labels are "GATHER CONTEXT" / "TAKE ACTION" / "VERIFY RESULTS").
const label = (max: number) =>
  z.string()
    .transform((s) => s.replace(/\s+/g, " ").trim().toUpperCase())
    .pipe(z.string().min(1).max(max).regex(/^[A-Z0-9 .'&-]+$/, "Latin letters, digits, spaces and . ' & - only"));

export const schema = z.object({
  top: label(16).default("GATHER CONTEXT").describe("The node above the centre box (feeds into it)"),
  center: label(12).default("TASK").describe("The centre box"),
  left: label(16).default("TAKE ACTION").describe("Left column: the loop leaves the centre here"),
  right: label(16).default("VERIFY RESULTS").describe("Right column: the loop returns to the centre here"),
  repeat: label(16).default("REPEAT").describe("Below the return bar"),
  exit: label(16).default("DONE").describe("The end condition, last to appear"),
  laps: z.number().int().min(1).max(3).default(2),
  duration_s: z.number().min(6).max(12).default(8),
  aspect: z.literal("9:16").default("9:16"),
  transparent: z.literal(false).default(false),
}).strict().transform((p) => ({ ...p, ...BRAND }));
