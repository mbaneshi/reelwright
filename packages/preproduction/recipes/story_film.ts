import type { Recipe } from "../types";

// IStoryForge lane (d-020; spec docs/superpowers/specs/2026-10-07-istoryforge-lane.md): a discovered
// truth → an attention-worthy visual story → a film plan. Every LLM stage inlines the constitution
// (skill "istoryforge"). Human stops: Pick (candidates), Truth (verification), script pick, and the
// plan approval at critique; the Film gate is on the rendered MP4, after this recipe.
const C = ["istoryforge"];
const WEB = ["WebSearch", "WebFetch"];

export const storyFilm: Recipe = {
  key: "story_film",
  label: "IStoryForge film (true story → astonishing short film)",
  lane: "istoryforge",
  // The owner reads in Persian (#391): every prose field is written in Persian; the script keeps FA + EN.
  language: "fa",
  stages: [
    { key: "mission", docKind: "idea", inputs: [], runner: { type: "human" }, gate: "auto" },
    { key: "candidates", docKind: "story_candidate", inputs: ["mission"], runner: { type: "llm", prompt: "story_candidate", backend: "claude", tools: WEB, skills: C, timeoutMs: 900_000 }, fanout: { n: 3, pick: "human" }, gate: "approve" },
    { key: "research", docKind: "story_research", inputs: ["mission", "candidates"], runner: { type: "llm", prompt: "story_research", backend: "claude", tools: WEB, skills: C, timeoutMs: 900_000 }, gate: "notify" },
    { key: "verification", docKind: "verification", inputs: ["candidates", "research"], runner: { type: "llm", prompt: "verification", backend: "claude", tools: WEB, skills: C, timeoutMs: 900_000 }, gate: "approve" },
    { key: "story", docKind: "story", inputs: ["candidates", "research", "verification"], runner: { type: "llm", prompt: "story", backend: "claude", skills: C, timeoutMs: 600_000 }, gate: "notify" },
    { key: "script", docKind: "film_script", inputs: ["story", "verification"], runner: { type: "llm", prompt: "film_script", backend: "claude", skills: C, timeoutMs: 600_000 }, fanout: { n: 3, pick: "human" }, gate: "approve" },
    { key: "art_direction", docKind: "art_direction", inputs: ["story", "script"], runner: { type: "llm", prompt: "art_direction", backend: "claude", skills: [...C, "brand"], timeoutMs: 600_000 }, gate: "auto" },
    { key: "shot_list", docKind: "film_shot_list", inputs: ["story", "script", "verification", "art_direction"], runner: { type: "llm", prompt: "film_shot_list", backend: "claude", skills: C, timeoutMs: 900_000 }, gate: "auto" },
    // The critic runs BEFORE the owner's approval, as in instagram_set (d-014 §5).
    { key: "critique", docKind: "film_critique", inputs: ["shot_list", "story", "verification"], runner: { type: "llm", prompt: "film_critique", backend: "claude", skills: C }, revise: { target: "shot_list", maxRounds: 2 }, gate: "approve" },
    { key: "edit_plan", docKind: "edit_plan", inputs: ["story", "shot_list", "art_direction"], runner: { type: "llm", prompt: "edit_plan", backend: "claude", skills: C }, gate: "auto" },
  ],
};
