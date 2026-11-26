import { Lottie, type LottieAnimationData } from "@remotion/lottie";
import { AbsoluteFill } from "remotion";
import * as B from "./brand";
import pulse from "../data/pulse.lottie.json";

// Lottie probe: a JSON animation (gold pulse) composited over the brand ground.
export const LottieProbe: React.FC = () => (
  <AbsoluteFill style={{ background: `${B.wash}, ${B.ink}`, alignItems: "center", justifyContent: "center" }}>
    <div style={{ width: 600, height: 600 }}><Lottie animationData={pulse as LottieAnimationData} /></div>
  </AbsoluteFill>
);
