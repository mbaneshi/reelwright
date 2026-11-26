import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { generateSpeech } from "@reelwright/generate";
import { finishMedia, GENERATED_SPEECH } from "../../adapters/media-assets";
import { eveContext } from "../../adapters/context";

// Issue #233 — Persian (or other) narration through the AvalAI API with Gemini TTS, voice Algenib
// by default (owner-approved 2026-10-04). Every take passes the whisper leak guard before it's
// accepted; the WAV is recorded in content_assets with its transcript and request id.
export default defineTool({
  description:
    "Turn a narration script into a voiceover WAV with AI text-to-speech (paid API call, cheap). Default voice Algenib in Persian (fa-IR). Pass only the words to be spoken — no stage directions. Returns the WAV, what a speech recogniser heard (as a check), and the content_assets id.",
  inputSchema: z.object({
    text: z.string().min(1).describe("Exactly the words to speak."),
    voice: z.string().optional().describe("Gemini voice name, default Algenib."),
    language: z.string().optional().describe("BCP-47 code, default fa-IR."),
    parents: z.array(z.string().uuid()).optional().describe("content_assets ids this voiceover belongs to."),
  }),
  label: {
    start: ({ text }) => `Synthesize speech: ${text.slice(0, 40)}`,
  },
  // #284 risk class: R2 paid (AvalAI TTS call) -> once(): a person approves the first call in a session.
  approval: once(),
  async execute({ parents, ...params }, ctx) {
    return finishMedia(eveContext(ctx.callId), await generateSpeech(params), GENERATED_SPEECH, parents ?? []);
  },
});
