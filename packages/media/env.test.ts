import { expect, test } from "bun:test";
import { rwEnv } from "./env";

test("the new name wins over the legacy one", () => {
  expect(rwEnv("X", { REELWRIGHT_X: "new", MYTODO_X: "old" })).toBe("new");
});
test("the legacy name still works on its own", () => {
  expect(rwEnv("X", { MYTODO_X: "old" })).toBe("old");
});
test("neither set -> undefined so the caller's default applies", () => {
  expect(rwEnv("X", {})).toBeUndefined();
});
test("an empty string counts as unset, falling through to the legacy name", () => {
  expect(rwEnv("X", { REELWRIGHT_X: "", MYTODO_X: "old" })).toBe("old");
  expect(rwEnv("X", { REELWRIGHT_X: "", MYTODO_X: "" })).toBeUndefined();
});
test("reads process.env by default", () => {
  process.env.REELWRIGHT_RWENV_PROBE = "p";
  try { expect(rwEnv("RWENV_PROBE")).toBe("p"); } finally { delete process.env.REELWRIGHT_RWENV_PROBE; }
});
