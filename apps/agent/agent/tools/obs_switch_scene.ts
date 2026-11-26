import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { switchScene } from "@reelwright/obs";

export default defineTool({
  description: "Switch OBS's current program scene.",
  inputSchema: z.object({
    sceneName: z.string().min(1),
  }),
  label: {
    start: ({ sceneName }) => `Switch OBS scene to ${sceneName}`,
  },
  // #284 risk class: R3 physical (changes the live OBS program scene) -> once(): a person approves the first call in a session.
  approval: once(),
  async execute({ sceneName }) {
    await switchScene(sceneName);
    return { switchedTo: sceneName };
  },
});
