import type { z } from "zod";
import { idea } from "./idea";
import { angles } from "./angles";
import { research } from "./research";
import { brief } from "./brief";
import { script } from "./script";
import { shotList } from "./shot_list";
import { stepMap } from "./step_map";
import { references } from "./references";
import { storyboard } from "./storyboard";
import { critique } from "./critique";
import { storyCandidate } from "./story_candidate";
import { storyResearch } from "./story_research";
import { verification } from "./verification";
import { story } from "./story";
import { filmScript } from "./film_script";
import { artDirection } from "./art_direction";
import { filmShotList } from "./film_shot_list";
import { editPlan } from "./edit_plan";
import { filmCritique } from "./film_critique";

export interface DocKind<T = any> {
  kind: string;
  schema: z.ZodType<T>;
  /** Cross-document checks; return human-readable error strings (empty = ok). */
  check?(doc: T, inputsByKind: Record<string, unknown>): string[];
  /** Non-fatal flags; any flag forces the next stage's gate to "approve". */
  flags?(doc: T): string[];
  /** For critic kinds: the revision note to send back to the maker, or null when no revision is needed. */
  reviseNote?(doc: T): string | null;
}

const registry = new Map<string, DocKind>();

export function registerKind(k: DocKind): void {
  registry.set(k.kind, k);
}

export function getKind(kind: string): DocKind {
  const k = registry.get(kind);
  if (!k) throw new Error(`unknown document kind "${kind}"`);
  return k;
}

export function listKinds(): string[] {
  return [...registry.keys()];
}

export function validateDoc(
  kind: string,
  raw: unknown,
  inputsByKind: Record<string, unknown>,
): { ok: true; doc: unknown; flags: string[] } | { ok: false; errors: string[] } {
  const k = getKind(kind);
  const parsed = k.schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  const errors = k.check?.(parsed.data, inputsByKind) ?? [];
  if (errors.length) return { ok: false, errors };
  return { ok: true, doc: parsed.data, flags: k.flags?.(parsed.data) ?? [] };
}

for (const k of [idea, angles, research, brief, script, shotList, stepMap, references, storyboard, critique]) registerKind(k);
// story_film (IStoryForge lane, d-020)
for (const k of [storyCandidate, storyResearch, verification, story, filmScript, artDirection, filmShotList, editPlan, filmCritique]) registerKind(k);
