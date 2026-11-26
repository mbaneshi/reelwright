import { rwEnv } from "@reelwright/media";
import { defineAgent } from "eve";
import { mockModel } from "eve/evals";
import { contextWindowTokens, languageModel } from "@reelwright/models";

// Root model = the `orchestrator` job from @reelwright/models (issue #232, owner decision 2026-10-05):
// AvalAI first (OpenAI-compatible, key AVALAI_API_KEY from ~/.secrets), local Ollama gemma4:26b
// as the fallback when AvalAI fails, has no key, or the monthly budget guard says so; a loud
// error when neither answers. This agent's job is still only routing each message to a tool
// (write_task vs ask_claude_code vs render_*), so a small, cheap model is right for it. Change the
// chain without code: MYTODO_MODEL_ORCHESTRATOR="avalai:<model>,ollama:gemma4:26b".
//
// MYTODO_ORCHESTRATOR_MOCK=1 swaps in eve's deterministic mockModel — no provider call — for the
// approval evals (#284, evals/approvals/). It obeys "call <tool> <json input>" literally and
// otherwise just replies, so an eval can drive one exact tool call. Never set it on the live agent.
const scriptedRouter = mockModel({
  modelId: "scripted-router",
  provider: "mytodo-evals",
  respond: ({ lastUserMessage, toolResults }) => {
    if (toolResults.length > 0) return `done: ${JSON.stringify(toolResults.at(-1)?.output)}`;
    const m = lastUserMessage?.match(/^call (\w+)(?:\s+(\{[\s\S]*\}))?\s*$/);
    if (!m) return "ok";
    return { toolCalls: [{ name: m[1]!, input: m[2] ? JSON.parse(m[2]) : {} }] };
  },
});

export default defineAgent({
  model: rwEnv("ORCHESTRATOR_MOCK") === "1" ? scriptedRouter : languageModel("orchestrator"),
  // eve can't look up non-Gateway models; declare the smallest window in the chain (gemma4:26b,
  // `ollama show`: 262144) so compaction keeps a conversation that still fits the fallback.
  modelContextWindowTokens: contextWindowTokens("orchestrator")!,
  // #284 (risk table, target architecture §A.10): no eve default tools — no bash, read_file,
  // write_file, web_fetch, web_search, agent, todo, load_skill, ask_question or task_cancel. The
  // only tools are the ones authored in agent/tools/. Add one back deliberately (eve add tool/<x>)
  // with its own risk class, never by flipping this.
  defaultTools: false,
});
