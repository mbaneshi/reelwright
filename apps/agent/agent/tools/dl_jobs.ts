import { defineTool } from "eve/tools";
import { z } from "zod";
import { listJobs } from "@reelwright/dl";

export default defineTool({
  description: "Show DL Sidecar downloads: status, progress, where finished files were saved, and errors.",
  inputSchema: z.object({
    active_only: z.boolean().optional().describe("Only queued/running/paused downloads"),
  }),
  label: {
    start: () => "Check downloads",
  },
  async execute({ active_only }) {
    const jobs = (await listJobs(active_only ?? false)).slice(0, 15);
    return {
      jobs: jobs.map((j) => ({
        id: j.id,
        status: j.status,
        file: j.filename,
        progress: j.progress == null ? null : `${Math.round(j.progress * 100)}%`,
        path: j.status === "completed" ? j.output_path : null,
        error: j.error ? [j.error.message, j.error.hint].filter(Boolean).join(" ") : null,
      })),
    };
  },
});
