import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { stopRecording } from "@reelwright/obs";

export default defineTool({
  description: "Stop recording in OBS Studio.",
  inputSchema: z.object({}),
  label: {
    start: () => "Stop OBS recording",
  },
  // #284 risk class: R3 physical (stops a real OBS recording) -> once(): a person approves the first call in a session.
  approval: once(),
  async execute() {
    const { outputPath } = await stopRecording();
    return { stopped: true, outputPath };
  },
});
