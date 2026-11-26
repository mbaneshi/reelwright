import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";

// Animated bar chart from data rows (values come from the repo's own sources, passed as props).
export const chartSchema = z.strictObject({
  title: z.string(), note: z.string(),
  rows: z.array(z.strictObject({ label: z.string(), value: z.number().nonnegative(), chip: z.enum(["intro", "edit", "fusion", "color", "fairlight", "deliver"]) })).min(1).max(8),
});
export const Chart: React.FC<z.infer<typeof chartSchema>> = ({ title, note, rows }) => {
  loadFonts();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <AbsoluteFill style={{ background: `${B.wash}, ${B.ink}`, padding: "260px 90px", direction: "rtl" }}>
      <div style={{ fontFamily: B.fa, fontWeight: 900, fontSize: 84, backgroundImage: B.candy, WebkitBackgroundClip: "text", color: "transparent", marginBottom: 70 }}>{title}</div>
      {rows.map((r, i) => {
        const t = spring({ frame: f - 10 - i * 8, fps, config: { damping: 18 } });
        const w = (r.value / max) * 820 * t;
        return (
          <div key={r.label} style={{ marginBottom: 46 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: B.fa, fontSize: 40, color: B.paper, marginBottom: 12 }}>
              <span>{r.label}</span><span style={{ fontFamily: B.mono, color: B.gold }}>{Math.round(r.value * t)}</span>
            </div>
            <div style={{ height: 54, width: w, background: B.chips[r.chip].bg, borderRadius: 10, boxShadow: B.chip3dShadow }} />
          </div>
        );
      })}
      <div style={{ position: "absolute", bottom: 400, right: 90, fontFamily: B.fa, fontSize: 30, color: "rgba(242,240,234,0.6)", opacity: interpolate(f, [60, 80], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>{note}</div>
    </AbsoluteFill>
  );
};
