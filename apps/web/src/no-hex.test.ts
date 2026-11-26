import { test, expect } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// d-013: colours come only from the generated tokens.css. Any other literal hex is brand drift.
const SRC = import.meta.dir;
const HEX = /#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?\b/;

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(css|tsx?)$/.test(name) && !name.endsWith(".test.ts") && name !== "tokens.css") yield p;
  }
}

test("no literal hex colours in apps/web/src outside tokens.css", () => {
  const offenders = [...files(SRC)].filter((f) => HEX.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});
