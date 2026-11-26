import { test, expect } from "bun:test";
import { templateInputSchema, parseTemplateRow } from "./template-schema";

test("accepts a well-formed template input", () => {
  const result = templateInputSchema.safeParse({
    name: "Podcast",
    description: "Two-person talking-head setup",
    targetScene: "Podcast Scene",
    sourceOverrides: [{ sourceName: "Webcam", visible: true }],
    autoStartRecording: true,
  });
  expect(result.success).toBe(true);
});

test("rejects an empty name", () => {
  const result = templateInputSchema.safeParse({
    name: "",
    targetScene: "Podcast Scene",
    sourceOverrides: [],
    autoStartRecording: false,
  });
  expect(result.success).toBe(false);
});

test("rejects a missing targetScene", () => {
  const result = templateInputSchema.safeParse({
    name: "Podcast",
    targetScene: "",
    sourceOverrides: [],
    autoStartRecording: false,
  });
  expect(result.success).toBe(false);
});

test("rejects a source override with no source chosen, with a helpful message", () => {
  const result = templateInputSchema.safeParse({
    name: "Podcast",
    targetScene: "Podcast Scene",
    sourceOverrides: [{ sourceName: "", visible: true }],
    autoStartRecording: false,
  });
  expect(result.success).toBe(false);
  if (!result.success) {
    expect(result.error.issues[0].message).toBe("Choose a source");
  }
});

const row = (sourceOverrides: unknown) => ({
  id: "t1",
  orgId: "org",
  name: "Podcast",
  description: null,
  targetScene: "Podcast Scene",
  sourceOverrides,
  autoStartRecording: true,
  createdAt: new Date(),
  updatedAt: new Date(),
});

test("parseTemplateRow validates the jsonb overrides and drops DB-only columns", () => {
  expect(parseTemplateRow(row([{ sourceName: "Webcam", visible: false }]))).toEqual({
    id: "t1",
    name: "Podcast",
    description: null,
    targetScene: "Podcast Scene",
    sourceOverrides: [{ sourceName: "Webcam", visible: false }],
    autoStartRecording: true,
  });
});

test("parseTemplateRow rejects malformed overrides with a readable error", () => {
  expect(() => parseTemplateRow(row({ not: "an array" }))).toThrow(
    'Template "Podcast" has malformed source overrides',
  );
  expect(() => parseTemplateRow(row([{ sourceName: "Webcam", visible: "yes" }]))).toThrow(
    'Template "Podcast" has malformed source overrides',
  );
});
