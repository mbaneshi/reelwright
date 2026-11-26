import { test, expect } from "bun:test";
import { splitRegistry } from "./registry";

const row = (domainKey: string, kind: string) => ({ domainKey, label: domainKey, kind, embedUrl: null });

test("domains go to Workspace, pages and embeds to Platform, order preserved", () => {
  const { workspace, platform } = splitRegistry([
    row("tasks", "domain"), row("database", "page"), row("chat", "domain"), row("studio", "embed"),
  ]);
  expect(workspace.map((r) => r.domainKey)).toEqual(["tasks", "chat"]);
  expect(platform.map((r) => r.domainKey)).toEqual(["database", "studio"]);
});

test("an unknown kind is not shown anywhere rather than crashing the shell", () => {
  const { workspace, platform } = splitRegistry([row("odd", "widget")]);
  expect([...workspace, ...platform]).toEqual([]);
});
