import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";

// Terminal demo: types the command, then phase-tagged lines appear on cue (deterministic, no real CLI).
export const terminalSchema = z.strictObject({
  command: z.string().max(120),
  lines: z.array(z.strictObject({ at: z.number().int().min(0), phase: z.enum(["gather", "action", "verify", "result"]), text: z.string().max(80) })).max(20),
});
const phaseColor = { gather: "#6BA2DA", action: B.gold, verify: "#6CC5B2", result: "#6CC5B2" } as const;
export const Terminal: React.FC<z.infer<typeof terminalSchema>> = ({ command, lines }) => {
  loadFonts();
  const f = useCurrentFrame();
  const typed = command.slice(0, Math.max(0, Math.floor((f - 6) / 1.5)));
  const cursor = Math.floor(f / 15) % 2 === 0;
  return (
    <AbsoluteFill style={{ background: B.ink, padding: "420px 60px", fontFamily: B.mono, fontSize: 34, color: B.paper, lineHeight: 1.6 }}>
      <div style={{ background: "#141414", borderRadius: 18, padding: 36, boxShadow: "0 0 0 1px rgba(255,255,255,0.06), 0 20px 50px rgba(0,0,0,.5)" }}>
        <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>{["#D45B3F", B.gold, "#4FAE9A"].map((c) => <span key={c} style={{ width: 18, height: 18, borderRadius: 9, background: c }} />)}</div>
        <div><span style={{ color: "#6BA2DA" }}>&gt; </span>{typed}{typed.length < command.length && cursor ? "▍" : ""}</div>
        {lines.filter((l) => f >= l.at).map((l, i) => (
          <div key={i}>{l.phase === "result" ? "  " : <span style={{ color: phaseColor[l.phase] }}>[{l.phase}] </span>}<span style={{ color: l.phase === "result" ? phaseColor.result : B.paper }}>{l.text}</span></div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
