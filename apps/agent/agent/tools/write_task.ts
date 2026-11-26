import { defineTool } from "eve/tools";
import { z } from "zod";
import { tasks, withDb } from "@reelwright/db";
import { eveContext } from "../../adapters/context";

// Create a task (issue #10 / RFC #8). Since P1.3 (#341) this is the first application path through the
// enforced boundary: withDb connects as app_rls and runs the insert under RLS as eve's service principal,
// in the org from eve's configuration. The row is attributed (created_by = eve@system, actor 'agent:eve');
// RLS refuses it otherwise.
export default defineTool({
  description: "Create a new task in the Tasks domain.",
  inputSchema: z.object({
    title: z.string().min(1),
    notes: z.string().optional(),
  }),
  label: {
    start: ({ title }) => `Create task: ${title}`,
  },
  async execute({ title, notes }, ctx) {
    const exec = eveContext(ctx.callId);
    const [row] = await withDb(exec, (tx) =>
      tx
        .insert(tasks)
        .values({ orgId: exec.orgId, title, notes, source: "eve", createdBy: exec.userId, actor: exec.actor })
        .returning({ id: tasks.id, title: tasks.title }),
    );
    return { id: row!.id, title: row!.title };
  },
});
