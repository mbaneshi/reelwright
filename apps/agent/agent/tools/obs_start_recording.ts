import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { startRecording } from "@reelwright/obs";

export default defineTool({
  description: "Start recording in OBS Studio.",
  inputSchema: z.object({}),
  label: {
    start: () => "Start OBS recording",
  },
  // #284 risk class: R3 physical (starts a real OBS recording) -> once(): a person approves the first call in a session.
  approval: once(),
  async execute() {
    await startRecording();
    return { started: true };
  },
});
