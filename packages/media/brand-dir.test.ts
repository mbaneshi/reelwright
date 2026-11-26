import { describe, expect, test } from "bun:test";
import { brandDir } from "./brand-dir";

const root = "/r";
const has = (p: string) => p === "/r/skills/brand-mbaneshi/tokens.json";
const none = () => false;

describe("brandDir", () => {
  test("REELWRIGHT_BRAND_DIR wins over everything", () => {
    expect(brandDir({ env: { REELWRIGHT_BRAND_DIR: "/mine" }, root, exists: has })).toBe("/mine");
  });
  test("a private instance with its own brand dir keeps using it (no config needed)", () => {
    expect(brandDir({ env: {}, root, exists: has })).toBe("/r/skills/brand-mbaneshi");
  });
  test("a clean clone falls back to the bundled default theme", () => {
    expect(brandDir({ env: {}, root, exists: none })).toBe("/r/brand/default");
  });
  test("an empty override is ignored", () => {
    expect(brandDir({ env: { REELWRIGHT_BRAND_DIR: "" }, root, exists: none })).toBe("/r/brand/default");
  });
});
