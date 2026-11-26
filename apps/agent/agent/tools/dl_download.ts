import { defineTool } from "eve/tools";
import { z } from "zod";
import { download, parseTimestamp } from "@reelwright/dl";

export default defineTool({
  description:
    "Download a URL with DL Sidecar (best quality by default). Optionally audio only, a specific resource id from dl_inspect, or just a clip between start and end (e.g. 10:00 to 12:00). Returns immediately with the job; use dl_jobs for progress.",
  inputSchema: z.object({
    url: z.string().url(),
    resource_id: z.string().optional().describe("An id from dl_inspect, e.g. r1b3e2c"),
    audio_only: z.boolean().optional(),
    start: z.string().optional().describe("Clip start, e.g. 10:00 or 1:02:03"),
    end: z.string().optional().describe("Clip end, e.g. 12:00"),
  }),
  label: {
    start: ({ url, start, end }) => (start || end ? `Download clip ${start ?? "0:00"}–${end} of ${url}` : `Download ${url}`),
  },
  async execute({ url, resource_id, audio_only, start, end }) {
    let clip: { start: number; end: number } | undefined;
    if (start || end) {
      if (!end) throw new Error("A clip needs an end time, e.g. end: 12:00.");
      clip = { start: start ? parseTimestamp(start) : 0, end: parseTimestamp(end) };
      if (clip.end <= clip.start) throw new Error("The clip's end must be after its start.");
    }
    const job = await download({ url, resourceId: resource_id, audioOnly: audio_only, clip });
    return {
      job_id: job.id,
      status: job.status,
      file: job.filename,
      folder: job.destination,
    };
  },
});
