import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { RlsStore, startRun } from "@reelwright/preproduction";
import { spawnCli } from "../../adapters/preproduction-spawn";
import { eveContext } from "../../adapters/context";

export default defineTool({
  description:
    "Start pre-production for a content idea: develops angles, researches, writes a brief, a bilingual script, a shot list, a step map, references, a bilingual storyboard and an AI critique of that storyboard (the critic runs before the owner approves it). Runs in the background and stops at approval gates. Use when the user wants to turn an idea into Instagram content.",
  inputSchema: z.object({ idea: z.string().min(3), notes: z.string().optional() }),
  label: { start: ({ idea }) => `Start pre-production: ${idea.slice(0, 40)}` },
  // #284 risk class: R2 paid (starts a background run of paid model stages) -> once(): a person approves the first call in a session.
  approval: once(),
  async execute({ idea, notes }, ctx) {
    const exec = eveContext(ctx.callId);
    const run = await startRun({ recipe: "instagram_set", seed: { idea: { text: idea, ...(notes ? { notes } : {}) } } }, { store: new RlsStore(exec) });
    spawnCli(["advance", run.id], exec.orgId);
    return { runId: run.id, title: run.title, next: "Angles are being developed; review them in the dashboard under Content › Runs." };
  },
});
