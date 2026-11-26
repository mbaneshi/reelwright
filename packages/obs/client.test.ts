import { test, expect } from "bun:test";
import { findSceneItemId } from "./client";

test("findSceneItemId returns the matching item's id", () => {
  const items = [
    { sourceName: "Webcam", sceneItemId: 3 },
    { sourceName: "Screen", sceneItemId: 7 },
  ];
  expect(findSceneItemId(items, "Screen")).toBe(7);
});

test("findSceneItemId throws a clear error when the source isn't in the scene", () => {
  const items = [{ sourceName: "Webcam", sceneItemId: 3 }];
  expect(() => findSceneItemId(items, "Missing")).toThrow(
    '"Missing" is not a source in this scene'
  );
});
