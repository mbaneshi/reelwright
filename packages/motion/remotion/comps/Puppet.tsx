import { useAudioData, visualizeAudio } from "@remotion/media-utils";
import { AbsoluteFill, Audio, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";

// A recurring illustrated character as a persistent 2D asset (R1's "persistent asset beats per-shot
// generation"). The same SVG puppet renders in every shot; only pose, ground chip, caption and the audio
// window change per JSON row. Mouth opening follows the voice amplitude (visualizeAudio), eyes blink on a
// fixed rhythm, and the arm pose is a parameter. Identity is constant by construction.
export const puppetSchema = z.strictObject({
  pose: z.enum(["wave", "think", "point"]),
  chip: z.enum(["intro", "edit", "fusion", "color", "fairlight", "deliver"]),
  caption: z.string().max(80),
  audioFromSec: z.number().min(0).max(40),
});
const VOICE = staticFile("ep02-voice.wav");

const Character: React.FC<{ mouth: number; blink: boolean; pose: "wave" | "think" | "point"; t: number; sway: number }> = ({ mouth, blink, pose, t, sway }) => {
  const arm = pose === "wave" ? -60 + 25 * Math.sin(t * 0.35) : pose === "think" ? -125 : -10;
  const hand = pose === "think" ? { x: 610, y: 690 } : null;
  return (
    <svg width={1080} height={1300} viewBox="0 0 1080 1300">
      <g transform={`rotate(${sway} 540 1100)`}>
        {/* body + gold scarf */}
        <path d="M 360 1300 Q 360 900 540 880 Q 720 900 720 1300 Z" fill="#2A2A2A" stroke={B.gold} strokeWidth={6} />
        <path d="M 440 900 Q 540 960 640 900 L 630 950 Q 540 1000 450 950 Z" fill={B.gold} />
        {/* arm (right side of the character) */}
        <g transform={`rotate(${arm} 700 960)`}>
          <rect x={690} y={950} width={44} height={230} rx={22} fill="#2A2A2A" stroke={B.gold} strokeWidth={4} />
          <circle cx={712} cy={1190} r={34} fill={B.paper} />
        </g>
        {/* head */}
        <circle cx={540} cy={620} r={230} fill={B.paper} stroke="#1A1A1A" strokeWidth={8} />
        <path d="M 330 560 Q 360 360 540 370 Q 720 360 750 560 Q 680 470 540 480 Q 400 470 330 560 Z" fill="#1A1A1A" />
        {/* eyes */}
        {blink ? (
          <g stroke="#1A1A1A" strokeWidth={10} strokeLinecap="round"><line x1={445} y1={620} x2={495} y2={620} /><line x1={585} y1={620} x2={635} y2={620} /></g>
        ) : (
          <g fill="#1A1A1A"><ellipse cx={470} cy={620} rx={22} ry={30} /><ellipse cx={610} cy={620} rx={22} ry={30} /></g>
        )}
        {/* mouth: height follows voice amplitude */}
        <ellipse cx={540} cy={735} rx={60} ry={6 + mouth * 46} fill="#7a2f2f" stroke="#1A1A1A" strokeWidth={6} />
        {hand ? <circle cx={hand.x + 40} cy={hand.y + 150} r={38} fill={B.paper} stroke="#1A1A1A" strokeWidth={6} /> : null}
      </g>
    </svg>
  );
};

export const Puppet: React.FC<z.infer<typeof puppetSchema>> = ({ pose, chip, caption, audioFromSec }) => {
  loadFonts();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const audioData = useAudioData(VOICE);
  let mouth = 0;
  if (audioData) {
    const bins = visualizeAudio({ fps, frame: f + Math.round(audioFromSec * fps), audioData, numberOfSamples: 32 });
    mouth = Math.min(1, (bins.slice(0, 12).reduce((a, b) => a + b, 0) / 12) * 6);
  }
  const blink = f % 84 < 4;
  const enter = spring({ frame: f, fps, config: { damping: 15 } });
  return (
    <AbsoluteFill style={{ background: `${B.wash}, ${B.ink}` }}>
      <Sequence from={0}><Audio src={VOICE} startFrom={Math.round(audioFromSec * fps)} /></Sequence>
      <div style={{ position: "absolute", top: 180, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ width: 760, height: 120, borderRadius: 30, background: B.chips[chip].bg, boxShadow: B.chip3dShadow, opacity: 0.9 }} />
      </div>
      <div style={{ position: "absolute", top: 320, width: "100%", transform: `translateY(${(1 - enter) * 120}px)` }}>
        <Character mouth={mouth} blink={blink} pose={pose} t={f} sway={interpolate(Math.sin(f / 20), [-1, 1], [-1.5, 1.5])} />
      </div>
      <div dir="rtl" style={{ position: "absolute", bottom: 150, left: 80, right: 80, textAlign: "center", fontFamily: B.fa, fontWeight: 800, fontSize: 54, color: B.paper,
        background: "rgba(26,26,26,0.75)", borderRadius: 22, padding: "18px 26px" }}>{caption}</div>
    </AbsoluteFill>
  );
};
