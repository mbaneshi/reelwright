import { AbsoluteFill } from "remotion";
import { z } from "zod";
import * as B from "./brand";
import { loadFonts } from "./fonts";

// Carousel slide (still, 1080×1350): gold pill eyebrow, candy title, body, numbered footer.
export const slideSchema = z.strictObject({ index: z.number().int().min(1), total: z.number().int().min(1), eyebrow: z.string(), title: z.string(), body: z.string() });
export const Slide: React.FC<z.infer<typeof slideSchema>> = ({ index, total, eyebrow, title, body }) => {
  loadFonts();
  return (
    <AbsoluteFill dir="rtl" style={{ background: `${B.wash}, ${B.ink}`, padding: 96, fontFamily: B.fa, color: B.paper }}>
      <div style={{ alignSelf: "flex-start", background: B.chips.intro.bg, color: B.ink, boxShadow: B.pillGlow, padding: "10px 28px", borderRadius: 999, fontWeight: 800, fontSize: 30 }}>{eyebrow}</div>
      <div style={{ marginTop: 80, fontWeight: 900, fontSize: 92, lineHeight: 1.3, backgroundImage: B.candy, WebkitBackgroundClip: "text", color: "transparent" }}>{title}</div>
      <div style={{ marginTop: 40, fontSize: 42, lineHeight: 1.7, color: "rgba(242,240,234,0.85)" }}>{body}</div>
      <div style={{ position: "absolute", bottom: 80, left: 96, right: 96, display: "flex", justifyContent: "space-between", fontFamily: B.mono, fontSize: 26, color: "rgba(242,240,234,0.55)" }}>
        <span>mbaneshi.ir</span><span dir="ltr">{index} / {total}</span>
      </div>
    </AbsoluteFill>
  );
};
