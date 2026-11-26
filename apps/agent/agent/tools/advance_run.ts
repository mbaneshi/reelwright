import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { RlsStore } from "@reelwright/preproduction";
import { spawnCli } from "../../adapters/preproduction-spawn";
import { eveContext } from "../../adapters/context";

export default defineTool({
  description: "Continue a pre-production run after the user picked or approved something. Runs in the background.",
  inputSchema: z.object({ runId: z.string().uuid() }),
  label: { start: ({ runId }) => `Advance run ${runId.slice(0, 8)}` },
  // #284 risk class: R2 paid (continues paid model stages) -> once(): a person approves the first call in a session.
  approval: once(),
  async execute({ runId }, ctx) {
    const exec = eveContext(ctx.callId);
    const run = await new RlsStore(exec).getRun(runId);
    if (!run) return { runId, started: false, error: "no such run" };
    if (run.status === "running") return { runId, started: false, error: "run is busy; try again when the current stage finishes" };
    spawnCli(["advance", runId], exec.orgId);
    return { runId, started: true };
  },
});
