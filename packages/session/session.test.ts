import { test, expect } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  LAYOUT, buildManifest, isSessionId, linkedIssues, parseIssues, readmeAdopted, readmeNew, sessionFromPath, sessionId,
} from "./session";

test("sessionId joins date and kebab slug, and rejects anything else", () => {
  expect(sessionId("ai-provider-choice", "2026-10-05")).toBe("2026-10-05-ai-provider-choice");
  expect(() => sessionId("AI Provider", "2026-10-05")).toThrow("kebab-case");
  expect(() => sessionId("x", "05-10-2026")).toThrow("YYYY-MM-DD");
  expect(isSessionId("2026-10-06-cc-shorts-ep01")).toBe(true);
  expect(isSessionId("next-wordpress")).toBe(false);
});

test("parseIssues: no issue, no session", () => {
  expect(parseIssues("255")).toEqual([255]);
  expect(parseIssues("#196,#203")).toEqual([196, 203]);
  expect(parseIssues("196 203")).toEqual([196, 203]);
  expect(() => parseIssues(undefined)).toThrow("issue number is required");
  expect(() => parseIssues("")).toThrow("issue number is required");
  expect(() => parseIssues("ai-provider")).toThrow("issue number is required");
});

test("sessionFromPath finds the session a take belongs to", () => {
  const root = "/data/sessions";
  expect(sessionFromPath("/data/sessions/2026-10-05-ai-provider-choice/1-raw/2026-10-07 13-03-13.mov", root))
    .toBe("2026-10-05-ai-provider-choice");
  expect(sessionFromPath("/home/user/Movies/color-studio/take.mov", root)).toBeUndefined();
  expect(sessionFromPath("/data/sessions/next-wordpress/x.mov", root)).toBeUndefined();
  expect(sessionFromPath("/data/sessions/2026-10-05-x", root)).toBeUndefined(); // the folder itself
  expect(sessionFromPath("/data/sessions-old/2026-10-05-x/a.mov", root)).toBeUndefined();
});

test("readmeNew links the issue and lists every layout folder", () => {
  const md = readmeNew("2026-10-07-x", [{ number: 255, title: "How I picked" }], "2026-10-07");
  expect(md).toContain('Issue: https://github.com/mbaneshi/mytodo/issues/255 — "How I picked"');
  for (const [f] of LAYOUT) expect(md).toContain(`| ${f}/ |`);
});

test("readmeAdopted lists several issues and the folder's contents", () => {
  const md = readmeAdopted("2026-10-04-eve-video", [{ number: 196 }, { number: 203 }], ["1-raw", "bin"], "A note.", "2026-10-07");
  expect(md).toContain("Issues:\n- https://github.com/mbaneshi/mytodo/issues/196\n- https://github.com/mbaneshi/mytodo/issues/203");
  expect(md).toContain("- `1-raw`\n- `bin`");
  expect(md).toContain("A note.");
  expect(readmeAdopted("x", [{ number: 1 }], [])).toContain("- (empty)");
});

test("buildManifest hashes files, skips dotfiles, 3-resolve/ and assets.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "session-"));
  mkdirSync(join(dir, "1-raw"));
  mkdirSync(join(dir, "3-resolve"));
  mkdirSync(join(dir, "1-raw/.gallery"));
  writeFileSync(join(dir, "1-raw/take.mov"), "abc");
  writeFileSync(join(dir, "1-raw/.DS_Store"), "x");
  writeFileSync(join(dir, "1-raw/.gallery/t.jpg"), "x");
  writeFileSync(join(dir, "3-resolve/cache.bin"), "x");
  writeFileSync(join(dir, "assets.json"), "{}");
  writeFileSync(join(dir, "README.md"), "# x");
  expect(buildManifest(dir)).toEqual([
    { path: "1-raw/take.mov", bytes: 3, sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" },
    { path: "README.md", bytes: 3, sha256: expect.any(String) },
  ]);
});

test("linkedIssues reads header URLs, ignoring #NNN in notes; falls back to #NNN for hand-written READMEs", () => {
  const adopted = readmeAdopted("x", [{ number: 196 }, { number: 203 }], [], "Docs from PRs #197, #204.");
  expect(linkedIssues(adopted)).toEqual([196, 203]);
  expect(linkedIssues("issues: [\"#282 (this)\", \"#118\"]")).toEqual([282, 118]);
  expect(linkedIssues("# nothing")).toEqual([]);
});
