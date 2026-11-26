import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { AbsoluteFill, Audio, OffthreadVideo, Series, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";
import { Hook } from "./Hook";

// Transparent lower-third (render as ProRes 4444 / VP9 alpha) for the Resolve or ffmpeg hand-off.
export const lowerThirdSchema = z.strictObject({ name: z.string(), role: z.string() });
export const LowerThird: React.FC<z.infer<typeof lowerThirdSchema>> = ({ name, role }) => {
  loadFonts();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = spring({ frame: f, fps, config: { damping: 16 } });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", padding: "0 0 420px 80px" }}>
      <div dir="rtl" style={{ transform: `translateX(${(1 - t) * -400}px)`, opacity: t, display: "inline-flex", flexDirection: "column", alignSelf: "flex-start", gap: 8 }}>
        <div style={{ background: B.chips.intro.bg, color: B.ink, boxShadow: B.pillGlow, borderRadius: 14, padding: "12px 28px", fontFamily: B.fa, fontWeight: 900, fontSize: 52 }}>{name}</div>
        <div style={{ background: "rgba(26,26,26,0.85)", color: B.paper, borderRadius: 10, padding: "8px 22px", fontFamily: B.fa, fontSize: 32, alignSelf: "flex-start" }}>{role}</div>
      </div>
    </AbsoluteFill>
  );
};


// Episode composition: hook → Blender loop → VHS demo → end card, with transitions and the real EP02 voice.
export const EndCard: React.FC<{ next: string }> = ({ next }) => {
  loadFonts();
  return (
    <AbsoluteFill dir="rtl" style={{ background: `${B.wash}, ${B.ink}`, alignItems: "center", justifyContent: "center", gap: 40, fontFamily: B.fa }}>
      <div style={{ background: B.chips.intro.bg, color: B.ink, padding: "10px 30px", borderRadius: 999, fontWeight: 800, fontSize: 34 }}>قسمت بعد</div>
      <div style={{ fontWeight: 900, fontSize: 96, backgroundImage: B.candy, WebkitBackgroundClip: "text", color: "transparent" }}>{next}</div>
    </AbsoluteFill>
  );
};
export const episodeSchema = z.strictObject({ pill: z.string(), title: z.string(), next: z.string() });
export const Episode: React.FC<z.infer<typeof episodeSchema>> = ({ pill, title, next }) => (
  <AbsoluteFill style={{ background: B.ink }}>
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={120}><Hook pill={pill} title={title} dir="rtl" /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={slide({ direction: "from-bottom" })} timing={linearTiming({ durationInFrames: 12 })} />
      <TransitionSeries.Sequence durationInFrames={240}><OffthreadVideo src={staticFile("ep02-loop.mp4")} muted /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 12 })} />
      <TransitionSeries.Sequence durationInFrames={240}><OffthreadVideo src={staticFile("ep02-demo.mp4")} muted /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 12 })} />
      <TransitionSeries.Sequence durationInFrames={90}><EndCard next={next} /></TransitionSeries.Sequence>
    </TransitionSeries>
    <Audio src={staticFile("ep02-voice.wav")} />
  </AbsoluteFill>
);

// Long-form scaling probe: the episode repeated N times in a <Series> (≈21.8 s each), to measure render
// time per finished minute, memory and audio sync at minutes-long durations.
export const longSchema = z.strictObject({ repeats: z.number().int().min(1).max(100), pill: z.string(), title: z.string(), next: z.string() });
export const Long: React.FC<z.infer<typeof longSchema>> = ({ repeats, pill, title, next }) => (
  <Series>
    {Array.from({ length: repeats }, (_, i) => (
      <Series.Sequence key={i} durationInFrames={654}><Episode pill={pill} title={title} next={next} /></Series.Sequence>
    ))}
  </Series>
);
