import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateDoc } from "../kinds";
import { storyboardErrors } from "../kinds/storyboard";

const dir = join(import.meta.dir, "..", "evals", "geo-part-1");
const read = (p: string) => JSON.parse(readFileSync(join(dir, p), "utf8"));

test("the frozen inputs are valid documents of their kinds", () => {
  expect(validateDoc("research", read("inputs/research.json"), {}).ok).toBe(true);
  expect(validateDoc("brief", read("inputs/brief.json"), {}).ok).toBe(true);
  expect(validateDoc("script", read("inputs/script.json"), { research: read("inputs/research.json") }).ok).toBe(true);
});

test("the failed storyboard is schema-valid, and its hard-check outcome is the one expect.json records", () => {
  const failed = read("failed-storyboard.json");
  const research = read("inputs/research.json");
  const exp = read("expect.json");
  const parsed = validateDoc("storyboard", failed, { research });
  // schema must hold; hard checks may or may not fire — expect.json records which, with the errors
  const errors = storyboardErrors(failed, research);
  expect(errors.length > 0).toBe(exp.failed.hardChecksFail);
  for (const e of exp.failed.hardErrorsInclude) expect(errors.join("\n")).toContain(e);
  expect(parsed.ok).toBe(!exp.failed.hardChecksFail);
  expect(slidesOf(failed)).toBe(7);
});

const slidesOf = (d: { slides: unknown[] }) => d.slides.length;
