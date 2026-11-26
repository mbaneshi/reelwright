import { defineTool } from "eve/tools";
import { z } from "zod";
import { listSources } from "@reelwright/obs";

export default defineTool({
  description: "List the sources in OBS's current scene.",
  inputSchema: z.object({}),
  label: {
    start: () => "List OBS sources in the current scene",
  },
  async execute() {
    return listSources();
  },
});
