import { expect, test } from "bun:test";
import { parseNewRunForm } from "./preproduction-forms";

test("parses idea, notes and gate overrides", () => {
  const fd = new FormData();
  fd.set("idea", "  Why side projects die  ");
  fd.set("notes", "");
  fd.set("gate:research", "approve");
  fd.set("gate:script", "auto");
  expect(parseNewRunForm(fd)).toEqual({ recipe: "instagram_set", idea: "Why side projects die", gates: { research: "approve", script: "auto" } });
});

test("ignores invalid gate values and rejects a too-short idea", () => {
  const fd = new FormData();
  fd.set("idea", "ok");
  fd.set("gate:research", "sometimes");
  expect(() => parseNewRunForm(fd)).toThrow("Describe the idea");
});

test("carries the picked recipe", () => {
  const fd = new FormData();
  fd.set("recipe", "story_film");
  fd.set("idea", "Physarum: memory without a brain");
  expect(parseNewRunForm(fd).recipe).toBe("story_film");
});
