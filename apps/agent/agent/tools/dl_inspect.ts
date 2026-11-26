import { defineTool } from "eve/tools";
import { z } from "zod";
import { inspect, summarizeResources } from "@reelwright/dl";

export default defineTool({
  description:
    "List what can be downloaded from a URL via DL Sidecar: video qualities, audio, transcripts, images, files. Returns resource ids usable with dl_download.",
  inputSchema: z.object({
    url: z.string().url(),
  }),
  label: {
    start: ({ url }) => `Inspect ${url}`,
  },
  async execute({ url }) {
    const d = await inspect(url);
    return {
      title: d.target.title ?? d.target.host,
      resources: summarizeResources(d.resources),
    };
  },
});
