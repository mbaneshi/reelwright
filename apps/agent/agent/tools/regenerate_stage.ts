import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";
import { RlsStore } from "@reelwright/preproduction";
import { spawnCli } from "../../adapters/preproduction-spawn";
import { eveContext } from "../../adapters/context";

export default defineTool({
  description: "Redo one stage of a pre-production run (e.g. angles, research, script) with an optional note on what to change. Later stages are marked stale and redone.",
  inputSchema: z.object({ runId: z.string().uuid(), stage: z.string().regex(/^[a-z][a-z0-9_]*$/, "stage keys look like research or shot_list"), note: z.string().optional() }),
  label: { start: ({ stage }) => `Regenerate ${stage}` },
  // #284 risk class R2 (paid), gated always(): every redo re-runs paid stages and marks every
  // later stage stale, so a person approves each call, not just the first.
  approval: always(),
  async execute({ runId, stage, note }, ctx) {
    const exec = eveContext(ctx.callId);
    const run = await new RlsStore(exec).getRun(runId);
    if (!run) return { runId, stage, started: false, error: "no such run" };
    if (run.status === "running") return { runId, stage, started: false, error: "run is busy; try again when the current stage finishes" };
    const keys = run.plan.stages.map((s) => s.key);
    if (!keys.includes(stage)) return { runId, stage, started: false, error: `run has no stage "${stage}"; stages: ${keys.join(", ")}` };
    spawnCli(["regenerate", runId, stage, ...(note ? [note] : [])], exec.orgId);
    return { runId, stage, started: true };
  },
});
