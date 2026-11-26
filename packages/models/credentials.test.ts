import { expect, test } from "bun:test";
import { credentialFor } from "./credentials";

test("credentialFor returns the host key for the org (single-org passthrough)", () => {
  expect(credentialFor("00000000-0000-4000-8000-000000000001", "avalai", { AVALAI_API_KEY: "k" })).toBe("k");
  expect(credentialFor("00000000-0000-4000-8000-000000000001", "gemini", {})).toBeUndefined();
});

test("credentialFor refuses a call with no org", () => {
  expect(() => credentialFor("", "avalai", { AVALAI_API_KEY: "k" })).toThrow(/org/);
});
