import { defineTool } from "eve/tools";
import { z } from "zod";
import { RlsStore, stageView } from "@reelwright/preproduction";
import { eveContext } from "../../adapters/context";

export default defineTool({
  description: "Show where a pre-production run is: its current stage, status, and which stages are done, stale or waiting.",
  inputSchema: z.object({ runId: z.string().uuid() }),
  label: { start: ({ runId }) => `Run status ${runId.slice(0, 8)}` },
  async execute({ runId }, ctx) {
    const v = await stageView(runId, { store: new RlsStore(eveContext(ctx.callId)) });
    return {
      title: v.run.title, stage: v.run.stage, status: v.run.status, error: v.run.error,
      stages: v.stages.map((s) => ({ key: s.stage.key, settled: s.settled, gate: s.gate, stale: s.doc?.stale ?? false, version: s.doc?.version ?? 0 })),
    };
  },
});
