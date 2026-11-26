import type { Recipe } from "../types";

// The default pre-production recipe for one Instagram set (spec §4). Every field is data:
// swap a runner, a gate or a backend here, or per run via PlanOverrides.
export const instagramSet: Recipe = {
  key: "instagram_set",
  label: "Instagram set (caption, post, carousel, reel)",
  stages: [
    { key: "idea", docKind: "idea", inputs: [], runner: { type: "human" }, gate: "auto" },
    { key: "angles", docKind: "angles", inputs: ["idea"], runner: { type: "llm", prompt: "angles", backend: "claude" }, fanout: { n: 4, pick: "human" }, gate: "approve" },
    { key: "research", docKind: "research", inputs: ["idea", "angles"], runner: { type: "llm", prompt: "research", backend: "claude", tools: ["WebSearch", "WebFetch"], timeoutMs: 600_000 }, gate: "notify" },
    { key: "brief", docKind: "brief", inputs: ["angles", "research"], runner: { type: "llm", prompt: "brief", backend: "claude" }, gate: "auto" },
    { key: "script", docKind: "script", inputs: ["brief", "research"], runner: { type: "llm", prompt: "script", backend: "claude", timeoutMs: 600_000 }, fanout: { n: 3, pick: "human" }, gate: "approve" },
    { key: "references", docKind: "references", inputs: ["brief"], runner: { type: "llm", prompt: "references", backend: "claude", tools: ["WebSearch", "WebFetch"], timeoutMs: 600_000 }, gate: "notify" },
    { key: "storyboard", docKind: "storyboard", inputs: ["brief", "script", "research", "references"], runner: { type: "llm", prompt: "storyboard", promptVersion: 2, backend: "claude", skills: ["brand"], timeoutMs: 600_000 }, gate: "auto" },
    // The critic runs BEFORE the owner's approval: approving here approves the storyboard, seen with its critique (d-014 §5).
    { key: "critique", docKind: "critique", inputs: ["storyboard", "brief", "research"], runner: { type: "llm", prompt: "critique", promptVersion: 2, backend: "claude", skills: ["brand"] }, revise: { target: "storyboard", maxRounds: 2 }, gate: "approve" },
    { key: "shot_list", docKind: "shot_list", inputs: ["script"], runner: { type: "llm", prompt: "shot_list", backend: "claude" }, gate: "auto" },
    { key: "step_map", docKind: "step_map", inputs: ["shot_list"], runner: { type: "llm", prompt: "step_map", promptVersion: 2, backend: "claude" }, gate: "notify" },
  ],
};
