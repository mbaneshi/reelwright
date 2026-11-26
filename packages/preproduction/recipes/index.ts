import { getKind } from "../kinds";
import { LANGUAGES, type Language, type Plan, type PlanOverrides, type Recipe, type Stage } from "../types";
import { instagramSet } from "./instagram_set";
import { storyFilm } from "./story_film";

const registry = new Map<string, Recipe>();

export function registerRecipe(r: Recipe): void {
  registry.set(r.key, r);
}

export function getRecipe(key: string): Recipe {
  const r = registry.get(key);
  if (!r) throw new Error(`unknown recipe "${key}"`);
  return r;
}

export function listRecipes(): Recipe[] {
  return [...registry.values()];
}

/** `language` overrides the recipe's default prose language for this one run (#391). */
export function resolvePlan(recipeKey: string, overrides: PlanOverrides = {}, language?: Language): Plan {
  const recipe = getRecipe(recipeKey);
  if (language !== undefined && !LANGUAGES.includes(language)) throw new Error(`unknown language "${language}"; use one of ${LANGUAGES.join(", ")}`);
  const lang = language ?? recipe.language;
  let stages: Stage[] = structuredClone(recipe.stages);

  for (const key of overrides.skip ?? []) {
    const skipped = stages.find((s) => s.key === key);
    if (!skipped) throw new Error(`cannot skip "${key}": no such stage`);
    stages = stages.filter((s) => s.key !== key);
    // whoever read the skipped stage now reads what the skipped stage read
    for (const s of stages) {
      if (s.inputs.includes(key)) {
        s.inputs = [...new Set(s.inputs.flatMap((i) => (i === key ? skipped.inputs : [i])))];
      }
    }
  }
  for (const [key, runner] of Object.entries(overrides.runner ?? {})) {
    const s = stages.find((x) => x.key === key);
    if (!s) throw new Error(`cannot override runner of "${key}": no such stage`);
    s.runner = runner;
  }
  for (const [key, gate] of Object.entries(overrides.gate ?? {})) {
    const s = stages.find((x) => x.key === key);
    if (!s) throw new Error(`cannot override gate of "${key}": no such stage`);
    s.gate = gate;
  }
  for (const { after, stage } of overrides.insert ?? []) {
    const i = stages.findIndex((s) => s.key === after);
    if (i < 0) throw new Error(`cannot insert after "${after}": no such stage`);
    stages.splice(i + 1, 0, structuredClone(stage));
  }

  const seen = new Set<string>();
  for (const s of stages) {
    getKind(s.docKind);
    if (seen.has(s.key)) throw new Error(`duplicate stage key "${s.key}"`);
    if (s.revise && !seen.has(s.revise.target)) throw new Error(`stage "${s.key}" revises "${s.revise.target}", which is not an earlier stage`);
    for (const input of s.inputs) {
      if (!seen.has(input)) throw new Error(`stage "${s.key}" reads "${input}", which is not an earlier stage`);
    }
    seen.add(s.key);
  }
  return { recipe: recipeKey, ...(recipe.lane ? { lane: recipe.lane } : {}), ...(lang ? { language: lang } : {}), stages };
}

/** The stage a new run is seeded from: the recipe's first human stage of kind "idea" (idea, mission…). */
export function seedStage(recipeKey: string): string {
  const s = getRecipe(recipeKey).stages.find((x) => x.docKind === "idea" && x.runner.type === "human");
  if (!s) throw new Error(`recipe "${recipeKey}" has no human idea stage to seed`);
  return s.key;
}

registerRecipe(instagramSet);
registerRecipe(storyFilm);
