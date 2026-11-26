import { expect, test } from "bun:test";
import { extractJson } from "../json";

test("plain JSON", () => expect(extractJson('{"a":1}')).toEqual({ a: 1 }));
test("fenced JSON with prose around it", () =>
  expect(extractJson('Here you go:\n```json\n{"a":[1,2]}\n```\nHope that helps')).toEqual({ a: [1, 2] }));
test("JSON followed by trailing prose", () => expect(extractJson('{"a":{"b":2}} — done')).toEqual({ a: { b: 2 } }));
test("no JSON at all throws a readable error", () =>
  expect(() => extractJson("I cannot help with that")).toThrow("no JSON"));
