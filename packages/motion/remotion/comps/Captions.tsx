import { createTikTokStyleCaptions, type Caption } from "@remotion/captions";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";
import ep02 from "../data/ep02-captions.json";

// Word-level Persian karaoke captions from whisper word timings (script spelling, aligned 27/27).
export const captionsSchema = z.strictObject({ combineMs: z.number().min(200).max(3000) });
export const Captions: React.FC<z.infer<typeof captionsSchema>> = ({ combineMs }) => {
  loadFonts();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (f / fps) * 1000;
  const { pages } = createTikTokStyleCaptions({ captions: ep02 as Caption[], combineTokensWithinMilliseconds: combineMs });
  const page = pages.find((p) => ms >= p.startMs && ms < p.startMs + p.durationMs) ?? pages[pages.length - 1];
  return (
    <AbsoluteFill style={{ background: `${B.wash}, ${B.ink}` }}>
      <Audio src={staticFile("ep02-voice.wav")} />
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 520 }}>
        <div dir="rtl" style={{ maxWidth: 900, textAlign: "center", fontFamily: B.fa, fontWeight: 800, fontSize: 64, lineHeight: 1.5,
          background: "rgba(26,26,26,0.72)", border: "1px solid rgba(229,181,59,0.35)", borderRadius: 24, padding: "24px 36px" }}>
          {page.tokens.map((t) => {
            const active = ms >= t.fromMs && ms < t.toMs;
            const spoken = ms >= t.toMs;
            return (
              <span key={t.fromMs} style={{ color: active ? B.gold : spoken ? B.paper : "rgba(242,240,234,0.45)",
                textShadow: active ? "0 0 18px rgba(229,181,59,0.55)" : "none" }}>{t.text}</span>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
