// Offline tests: no Resolve needed. Inventory parsing, Lua literal encoding, registry status rules.
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { ADDED_IN_21_1, DOCS_DIR, buildInventory, checkChangelog211, parsePyi } from "../scripts/inventory.ts";
import { luaLiteral } from "../scripts/lib.ts";

describe("inventory", () => {
  test("parsePyi reads classes, methods, signatures and docstrings; skips TypedDicts", () => {
    const pyi = [
      "class Opts(TypedDict, total=False):",
      "\tname: str",
      "class Timeline:",
      '\t"""A timeline."""',
      "\tdef GetName(self) -> str:",
      '\t\t"""Returns the name."""',
      "\t\t...",
      "\tdef AddMarker(self, frameId: int, color: str, customData: str | None = None) -> bool:",
      '\t\t"""Adds a marker',
      '\t\tat a frame."""',
      "\t\t...",
    ].join("\n");
    const { classes, methods } = parsePyi(pyi);
    expect(Object.keys(classes)).toEqual(["Timeline"]);
    expect(methods.map((m) => m.method)).toEqual(["GetName", "AddMarker"]);
    expect(methods[1]!.signature).toBe("AddMarker(frameId: int, color: str, customData: str | None = None) -> bool");
    expect(methods[1]!.doc).toBe("Adds a marker at a frame.");
  });

  test("checkChangelog211 accepts the 15-line 21.1 Added section and rejects a changed one", () => {
    const sec = (n: number) => `## 21.1\n\nAdded:\n\n${Array.from({ length: n }, (_, i) => `- Line ${i}`).join("\n")}\n\n## 21.0.4\n`;
    expect(() => checkChangelog211(sec(15))).not.toThrow();
    expect(() => checkChangelog211(sec(16))).toThrow(/re-read/);
  });

  // QUARANTINED (#292): machine-state dependent. It reads the Scripting docs of whatever Resolve is
  // INSTALLED on this machine, and 410 is the 21.1.0 count. After the Mac auto-updated to 21.1.1 the
  // same docs parse to 416, so this fails on a fully correct checkout; on CI there is no Resolve at
  // all. Opt in with RR_DOCS=1 (and RESOLVE_DOCS_DIR pointing at 21.1.0 docs) to run it.
  test.skipIf(process.env.RR_DOCS !== "1" || !existsSync(DOCS_DIR))("the shipped 21.1 docs parse to 410 methods and every 21.1 addition exists", () => {
    const inv = buildInventory();
    expect(inv.methods.length).toBe(410);
    const names = new Set(inv.methods.map((m) => `${m.class}.${m.method}`));
    for (const a of ADDED_IN_21_1) expect(names.has(a)).toBe(true);
    expect(inv.deprecated.some((d) => d.method === "GetItemsInTrack")).toBe(true);
  });
});

describe("luaLiteral", () => {
  test("encodes nested tables, strings with quotes, booleans and nil", () => {
    expect(luaLiteral({ a: [1, "x\"y"], b: true, c: null })).toBe('{["a"]={1,"x\\"y"},["b"]=true,["c"]=nil}');
  });
});
