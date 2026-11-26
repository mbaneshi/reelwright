import { defineEval } from "eve/evals";
import { equals } from "eve/evals/expect";

// #284: a paid (R2) or physical (R3) tool must park for a person before it runs. Deterministic and
// free: the root model is eve's mockModel (MYTODO_ORCHESTRATOR_MOCK=1, see agent/agent.ts), which
// emits exactly the tool call named in the message, so no provider is called. Each case asks for
// the tool, checks the run parked on a tool-approval request with the call still pending, then
// declines it and checks the call was rejected — so the tool body never runs. Inputs are chosen to
// be harmless even if a regression let the call through: AvalAI is pointed at a dead port by the
// `eval:approvals` script, and the OBS scene name does not exist.
// Run: pnpm --filter agent eval:approvals
const cases = [
  {
    tool: "generate_image",
    input: { prompt: "eve approval eval, never rendered", quality: "low" },
  },
  {
    tool: "obs_switch_scene",
    input: { sceneName: "__eve_approval_eval_no_such_scene__" },
  },
];

export default cases.map((c) =>
  defineEval({
    description: `${c.tool} parks for approval and does not run when declined`,
    tags: ["approvals"],
    async test(t) {
      if (process.env.MYTODO_ORCHESTRATOR_MOCK !== "1") {
        t.skip("needs MYTODO_ORCHESTRATOR_MOCK=1 (mock root model); run pnpm --filter agent eval:approvals");
        return;
      }
      // Turn-scoped: run-level assertions on `t` read the run after the decline below.
      const asked = await t.send(`call ${c.tool} ${JSON.stringify(c.input)}`);
      asked.parked();
      asked.calledTool(c.tool, { status: "pending", count: 1, input: c.input });
      const request = t.requireInputRequest({ toolName: c.tool });
      t.check(request.kind, equals("tool-approval"));

      const declined = await t.respondAll("cancel");
      declined.calledTool(c.tool, {
        status: "rejected",
        count: 1,
        output: (o: any) => o?.code === "TOOL_EXECUTION_DENIED" && o?.tool?.result === "not_run",
      });
    },
  }),
);
