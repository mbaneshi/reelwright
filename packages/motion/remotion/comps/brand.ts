import { CANDY_CSS } from "../../frame";
// Brand recipes for Remotion compositions. Values mirror apps/web/src/app/tokens.css, which is generated
// from the vendored tokens v3 (packages/preproduction/brand.ts). Keep in sync until a shared generator
// emits a TS module for both (noted in docs/motion-engines/remotion.md).
export const ink = "#1A1A1A";
export const ink2 = "#2A2A2A";
export const gold = "#E5B53B";
export const paper = "#F2F0EA";
export const candy = CANDY_CSS;
export const wash =
  "radial-gradient(60rem 40rem at 15% -10%, rgba(74,134,197,0.22), transparent 60%), radial-gradient(50rem 36rem at 95% 10%, rgba(138,111,181,0.2), transparent 60%), radial-gradient(48rem 40rem at 80% 70%, rgba(79,174,154,0.14), transparent 60%)";
export const pillGlow = "0 0 18px rgba(229,181,59,0.35), 0 2px 6px rgba(26,26,26,0.6)";
export const chips: Record<string, { bg: string; text: string }> = {
  intro: { bg: "linear-gradient(90deg, #F2C95A 0%, #E5B53B 35%, #C39A30 100%)", text: ink },
  edit: { bg: "linear-gradient(90deg, #6BA2DA 0%, #4A86C5 35%, #3A6CA5 100%)", text: "#fff" },
  fusion: { bg: "linear-gradient(90deg, #A48BCE 0%, #8A6FB5 35%, #6E5896 100%)", text: "#fff" },
  color: { bg: "linear-gradient(90deg, #E47A5B 0%, #D45B3F 35%, #B0482F 100%)", text: "#fff" },
  fairlight: { bg: "linear-gradient(90deg, #6CC5B2 0%, #4FAE9A 35%, #3E8E7E 100%)", text: ink },
  deliver: { bg: "linear-gradient(90deg, #C97FB6 0%, #B863A0 35%, #964F83 100%)", text: "#fff" },
};
export const chip3dShadow =
  "inset 1px 0 0 rgba(255,255,255,.45), inset -1px 0 0 rgba(0,0,0,.30), inset 0 1px 0 rgba(255,255,255,.18), 0 4px 8px rgba(0,0,0,.55)";
export const fa = "Vazirmatn, sans-serif";
export const display = "Fraunces, serif";
export const ui = "Inter, sans-serif";
export const mono = "JetBrains Mono, monospace";
