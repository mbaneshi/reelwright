import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";

// Kinetic hook title: gold series pill fades/rises in, candy Persian title pops (spring overshoot).
// One schema, any canvas: sizes derive from the frame so 9:16, 1:1 and 16:9 all work.
export const hookSchema = z.strictObject({
  pill: z.string().max(80),
  title: z.string().max(60),
  dir: z.enum(["rtl", "ltr"]),
});
export type HookProps = z.infer<typeof hookSchema>;

// Multi-format probe: same props plus a format that calculateMetadata (Root.tsx) maps to the canvas size.
export const formatSchema = hookSchema.extend({ format: z.enum(["story", "square", "wide"]) });

export const Hook: React.FC<HookProps> = ({ pill, title, dir }) => {
  loadFonts();
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const portrait = height > width;
  const u = Math.min(width, height); // unit = short side
  const pillIn = spring({ frame: f, fps, config: { damping: 200 } });
  const pop = spring({ frame: f - 8, fps, config: { damping: 9, stiffness: 120, mass: 0.6 } });
  const top = portrait ? height * 0.1 : height * 0.3;
  return (
    <AbsoluteFill style={{ background: `${B.wash}, ${B.ink}`, direction: dir }}>
      <div style={{ position: "absolute", top, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: u * 0.04 }}>
        <div dir={dir} style={{
          opacity: pillIn, transform: `translateY(${interpolate(pillIn, [0, 1], [u * 0.03, 0])}px)`,
          background: B.chips.intro.bg, color: B.chips.intro.text, boxShadow: B.pillGlow,
          fontFamily: B.fa, fontWeight: 700, fontSize: u * 0.034, padding: `${u * 0.012}px ${u * 0.035}px`, borderRadius: 9999,
        }}>{pill}</div>
        <div dir={dir} style={{
          transform: `scale(${interpolate(pop, [0, 1], [0.6, 1])})`, opacity: Math.min(1, Math.max(0, pop * 1.5)),
          fontFamily: B.fa, fontWeight: 900, fontSize: u * 0.105, lineHeight: 1.25, textAlign: "center",
          backgroundImage: B.candy, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
          padding: `0 ${u * 0.04}px`,
        }}>{title}</div>
      </div>
    </AbsoluteFill>
  );
};
