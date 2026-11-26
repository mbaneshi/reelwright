import { expect, test } from "bun:test";
import { parseCli } from "../cli";

test("parses each command", () => {
  expect(parseCli(["advance", "r1"])).toEqual({ cmd: "advance", runId: "r1", force: false });
  expect(parseCli(["advance", "r1", "--force"])).toEqual({ cmd: "advance", runId: "r1", force: true });
  expect(parseCli(["regenerate", "r1", "angles", "more", "contrarian"])).toEqual({ cmd: "regenerate", runId: "r1", stage: "angles", note: "more contrarian" });
  expect(parseCli(["status", "r1"])).toEqual({ cmd: "status", runId: "r1" });
  expect(parseCli(["start", "Why", "side", "projects", "die"])).toEqual({ cmd: "start", recipe: "instagram_set", idea: "Why side projects die" });
});

test("parses the gate and inspection commands", () => {
  expect(parseCli(["pick", "r1", "angles", "2"])).toEqual({ cmd: "pick", runId: "r1", stage: "angles", index: 2 });
  expect(parseCli(["approve", "r1", "brief"])).toEqual({ cmd: "approve", runId: "r1", stage: "brief" });
  expect(parseCli(["show", "r1", "script"])).toEqual({ cmd: "show", runId: "r1", stage: "script" });
  expect(parseCli(["export", "r1"])).toEqual({ cmd: "export", runId: "r1" });
  expect(parseCli(["start", "Measure", "GEO", "--notes", "Part", "5/6"])).toEqual({ cmd: "start", recipe: "instagram_set", idea: "Measure GEO", notes: "Part 5/6" });
});

test("start takes a leading --recipe", () => {
  expect(parseCli(["start", "--recipe", "story_film", "Physarum", "--notes", "film", "#1"])).toEqual({ cmd: "start", recipe: "story_film", idea: "Physarum", notes: "film #1" });
  expect(() => parseCli(["start", "--recipe", "story_film"])).toThrow("usage:");
});

test("pick needs a whole-number index", () => {
  expect(() => parseCli(["pick", "r1", "angles", "x"])).toThrow("usage:");
  expect(() => parseCli(["pick", "r1", "angles", "1.5"])).toThrow("usage:");
});

test("rejects unknown commands and missing ids", () => {
  expect(() => parseCli(["nope"])).toThrow("usage:");
  expect(() => parseCli(["advance"])).toThrow("usage:");
});
