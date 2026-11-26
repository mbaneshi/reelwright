import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { generateImage } from "@reelwright/generate";
import { finishMedia, GENERATED_IMAGE } from "../../adapters/media-assets";
import { eveContext } from "../../adapters/context";

// Issue #233 — on-demand images through the AvalAI API (gpt-image-2.5-flare, fallback
// gemini-3.1-flash-image), replacing the shelved ChatGPT browser route. A named style block
// (packages/generate/styles/<name>.txt) is prepended to the prompt; the result is normalized to
// 1080×1920 on its own background and recorded in content_assets with the prompt and the
// provider's request id (for exact cost). Each new image is a paid call (~0.0115 units at medium).
export default defineTool({
  description:
    "Generate an image with AI (paid API call) from an English prompt — diagrams, infographics, illustrations for Shorts, Reels and carousels. Set style to \"shorts-infographic\" for the series' fixed infographic look (dark background, one gold accent, empty top band for a Persian title). Never put Persian text in the prompt; titles are added later as overlays. Returns a 1080×1920 PNG (normalize, default on), the raw master and the content_assets id. Asking again for the exact same prompt returns the same image at no cost.",
  inputSchema: z.object({
    prompt: z.string().min(1).describe("What to draw, in English: layout, elements and short labels."),
    style: z.string().optional().describe("Style block name, e.g. \"shorts-infographic\"."),
    normalize: z.boolean().optional().describe("Fit into 1080×1920 (default true)."),
    quality: z.enum(["low", "medium", "high"]).optional().describe("Default medium; high costs ~4× more."),
    parents: z.array(z.string().uuid()).optional().describe("content_assets ids this image is made for or from."),
  }),
  label: {
    start: ({ prompt }) => `Generate image: ${prompt.slice(0, 60)}`,
  },
  // #284 risk class: R2 paid (AvalAI image call) -> once(): a person approves the first call in a session.
  approval: once(),
  async execute({ parents, ...params }, ctx) {
    return finishMedia(eveContext(ctx.callId), await generateImage(params), GENERATED_IMAGE, parents ?? []);
  },
});
