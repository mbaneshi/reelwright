import { defineTool } from "eve/tools";
import { z } from "zod";
import { transcript } from "@reelwright/dl";

// Returns the text itself so the conversation can summarise, quote or search a talk
// without anyone opening a file. Capped so a 3-hour podcast can't flood the context.
const MAX_CHARS = 60_000;

export default defineTool({
  description:
    "Get the transcript (subtitles/captions) of a video via DL Sidecar and return its text. Also saves .txt and timestamped .srt files.",
  inputSchema: z.object({
    url: z.string().url(),
    language: z.string().optional().describe("Language code, e.g. en, de, fa"),
  }),
  label: {
    start: ({ url }) => `Transcript of ${url}`,
  },
  async execute({ url, language }) {
    const t = await transcript({ url, language });
    const truncated = t.text.length > MAX_CHARS;
    return {
      language: t.language,
      text: truncated ? `${t.text.slice(0, MAX_CHARS)}\n…[truncated — full text in ${t.txtPath}]` : t.text,
      txt_path: t.txtPath,
      srt_path: t.srtPath,
    };
  },
});
