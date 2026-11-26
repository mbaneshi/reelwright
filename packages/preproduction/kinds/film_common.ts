import { z } from "zod";

// Shared vocabulary for the story_film recipe (IStoryForge lane, spec docs/superpowers/specs/2026-10-07-istoryforge-lane.md §1a).

export const bi = z.object({ en: z.string().min(1), fa: z.string().min(1) });

/** What an image does for the viewer (constitution principle 6). */
export const NARRATIVE_JOBS = ["teach", "prove", "explain", "direct-attention", "clarify", "emotion", "metaphor", "memory"] as const;

/** Beat types; `rehook` is the second hook ~20 s in that Reference Film #001 showed. */
export const BEAT_TYPES = ["hook", "setup", "rehook", "evidence", "contrast", "escalation", "reveal", "mechanism", "meaning", "payoff", "outro"] as const;

export const CLAIM_KINDS = ["fact", "interpretation", "analogy", "speculation"] as const;
export const REPLICATION = ["not-applicable", "replicated", "mixed", "failed", "unknown"] as const;

/** Film #1 constraints (lane spec §7), not the definition of the lane: change here, not in the kinds. */
export const FILM = {
  minSec: 60,
  maxSec: 90,
  /** Narration pace. FA from the reference films (~175–190 words/min, docs/istoryforge/reference-films/001-north-face.md). */
  wordsPerMin: { fa: 180, en: 160 },
} as const;

export const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
export const spokenSec = (text: string, lang: "fa" | "en") => (words(text) / FILM.wordsPerMin[lang]) * 60;

export function dupes(ids: string[]): string[] {
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}
