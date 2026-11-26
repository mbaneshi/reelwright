import { defineTool } from "eve/tools";
import { z } from "zod";
import { listScenes } from "@reelwright/obs";

export default defineTool({
  description: "List OBS scenes and which one is currently active.",
  inputSchema: z.object({}),
  label: {
    start: () => "List OBS scenes",
  },
  async execute() {
    return listScenes();
  },
});
