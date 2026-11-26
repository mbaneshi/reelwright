import { describe, expect, test } from "bun:test";
import { dataRoot } from "./data-root";

const home = "/h";
const none = () => false;
const legacy = (p: string) => p === "/h/mytodo-data";

describe("dataRoot", () => {
  test("REELWRIGHT_DATA_DIR wins over every legacy name", () => {
    const env = { REELWRIGHT_DATA_DIR: "/r", MYTODO_DATA_ROOT: "/a", MYTODO_DATA_DIR: "/b" };
    expect(dataRoot({ env, home, exists: legacy })).toBe("/r");
  });
  test("legacy MYTODO_DATA_ROOT then MYTODO_DATA_DIR still work", () => {
    expect(dataRoot({ env: { MYTODO_DATA_ROOT: "/a", MYTODO_DATA_DIR: "/b" }, home, exists: none })).toBe("/a");
    expect(dataRoot({ env: { MYTODO_DATA_DIR: "/b" }, home, exists: none })).toBe("/b");
  });
  test("an existing ~/mytodo-data is kept (no move)", () => {
    expect(dataRoot({ env: {}, home, exists: legacy })).toBe("/h/mytodo-data");
  });
  test("fresh machine defaults to ~/.reelwright", () => {
    expect(dataRoot({ env: {}, home, exists: none })).toBe("/h/.reelwright");
  });
  test("empty env values are ignored", () => {
    expect(dataRoot({ env: { REELWRIGHT_DATA_DIR: "" }, home, exists: none })).toBe("/h/.reelwright");
  });
});
