import { evolvePath, getLength, getPointAtLength } from "@remotion/paths";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";

// Animated agentic-loop diagram (labels from the docs: gather context / take action / verify results).
// Connectors draw on (evolvePath), a gold pulse laps the loop (getPointAtLength), DONE lands last.
export const loopSchema = z.strictObject({
  top: z.string(), center: z.string(), left: z.string(), right: z.string(), repeat: z.string(), done: z.string(),
  laps: z.number().int().min(1).max(4),
});

const Node: React.FC<{ x: number; y: number; w: number; h: number; label: string; t: number; gold?: boolean; big?: boolean }> =
  ({ x, y, w, h, label, t, gold, big }) => (
    <div style={{ position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h, opacity: t,
      transform: `translateY(${(1 - t) * 30}px) scale(${0.9 + 0.1 * t})`, borderRadius: big ? 28 : 999,
      background: big ? B.ink2 : "rgba(42,42,42,0.92)", boxShadow: gold ? `0 0 0 3px ${B.gold}, 0 0 28px rgba(229,181,59,.5)` : B.chip3dShadow,
      display: "flex", alignItems: "center", justifyContent: "center", color: B.paper, fontFamily: B.ui, fontWeight: 800,
      fontSize: big ? 64 : 38, letterSpacing: "0.04em", textAlign: "center", lineHeight: 1.1 }}>{label}</div>
  );

export const Loop: React.FC<z.infer<typeof loopSchema>> = (p) => {
  loadFonts();
  const f = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const s = (d: number) => spring({ frame: f - d, fps, config: { damping: 14 } });
  const loopPath = "M 330 1010 L 330 1260 L 750 1260 L 750 1010"; // ACT down → bar → OBSERVE up
  const draw = (d: number, path: string) => evolvePath(interpolate(f, [d, d + 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), path);
  const len = getLength(loopPath);
  const lapStart = 75, lapEnd = 75 + 50 * p.laps;
  const prog = interpolate(f, [lapStart, lapEnd], [0, p.laps], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) % 1;
  const pulse = getPointAtLength(loopPath, prog * len);
  const doneIn = s(lapEnd + 10);
  const edges: [number, string][] = [[20, "M 540 600 L 540 700"], [45, "M 400 860 L 330 940"], [45, "M 750 940 L 680 860"], [50, loopPath], [lapEnd, "M 540 1260 L 540 1330"], [lapEnd + 6, "M 540 1410 L 540 1460"]];
  return (
    <AbsoluteFill style={{ background: `${B.wash}, ${B.ink}` }}>
      <svg width={1080} height={1920} style={{ position: "absolute" }}>
        {edges.map(([d, path], i) => {
          const e = draw(d, path);
          return <path key={i} d={path} fill="none" stroke={i === 3 ? B.gold : "#8a8a8a"} strokeWidth={i === 3 ? 8 : 6} strokeLinecap="round" strokeDasharray={e.strokeDasharray} strokeDashoffset={e.strokeDashoffset} />;
        })}
        {f >= lapStart && f <= lapEnd ? <circle cx={pulse.x} cy={pulse.y} r={18} fill={B.gold} style={{ filter: "drop-shadow(0 0 14px rgba(229,181,59,.9))" }} /> : null}
      </svg>
      <Node x={540} y={560} w={560} h={96} label={p.top} t={s(5)} />
      <Node x={540} y={780} w={460} h={180} label={p.center} t={s(0)} big gold={f > lapStart && f < lapEnd} />
      <Node x={330} y={980} w={360} h={130} label={p.left} t={s(35)} />
      <Node x={750} y={980} w={360} h={130} label={p.right} t={s(40)} />
      <Node x={540} y={1370} w={340} h={90} label={p.repeat} t={s(lapEnd)} />
      <Node x={540} y={1500} w={300} h={90} label={p.done} t={doneIn} gold={doneIn > 0.5} />
    </AbsoluteFill>
  );
};
