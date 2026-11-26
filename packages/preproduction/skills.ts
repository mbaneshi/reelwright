import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brandDir } from "@reelwright/media";

/** Bundled skills shared by the engine, Claude Code (symlinked) and eve (d-014 §6). */
export const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "skills");

/**
 * Where skills are looked up (#420): the colon-separated REELWRIGHT_SKILLS_DIR overlay dirs first, then
 * the bundled SKILLS_DIR. An overlay is how a private instance supplies skills that are not shipped
 * (e.g. its own creative-realm constitution) without the engine knowing about them.
 */
export function skillDirs(env: Record<string, string | undefined> = process.env): string[] {
  return [...(env.REELWRIGHT_SKILLS_DIR?.split(":").filter(Boolean) ?? []), SKILLS_DIR];
}

/**
 * The SKILL.md body (frontmatter stripped), which a stage's prompt inlines. With no `dir` it searches
 * the overlay dirs then the bundled dir; an explicit `dir` is searched alone. "brand" is the one generic
 * name resolved through the brand dir (#419).
 */
export function loadSkill(name: string, dir?: string): string {
  const candidates = dir
    ? [join(dir, name, "SKILL.md")]
    : name === "brand" ? [join(brandDir(), "SKILL.md")] : skillDirs().map((d) => join(d, name, "SKILL.md"));
  const path = candidates.find((p) => existsSync(p));
  if (!path) {
    const hint = dir ? "" : `; add a ${name}/SKILL.md to a directory listed in REELWRIGHT_SKILLS_DIR`;
    throw new Error(`unknown skill "${name}" (looked for ${candidates.join(", ")}${hint})`);
  }
  return readFileSync(path, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").trim();
}
