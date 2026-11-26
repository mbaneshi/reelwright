// Offline (luajit): the probe harness must execute NOTHING unless told to run. A version that read
// the request's LIST/ONLY globals from a dofile'd file ran every case in "list" mode and crashed
// Resolve (project-delete hazard, 2026-10-01). This pins the fix.
import { describe, expect, test } from "bun:test";
import { join } from "node:path";

const LUAJIT = Bun.which("luajit");
const HARNESS = join(import.meta.dir, "..", "probes", "harness.lua");
const CORE = join(import.meta.dir, "..", "lua", "core.lua");

function runLua(mode: string): { ran: string[]; results: { id: string; listed?: boolean }[] } {
  const src = `
    resolve = {}; fusion = {}
    local rr = {}
    rr.core = dofile(${JSON.stringify(CORE)})(rr)
    LIST = true -- a request-level global the harness must ignore
    local T = dofile(${JSON.stringify(HARNESS)})(rr, ${mode})
    local ran = {}
    T.case("a", {}, "reversible", function() ran[#ran + 1] = "a"; return { verified = true } end)
    T.case("b", {}, "destructive", function() ran[#ran + 1] = "b"; return { verified = true } end)
    local out = { '{"ran":[' }
    for i, x in ipairs(ran) do out[#out + 1] = (i > 1 and "," or "") .. '"' .. x .. '"' end
    out[#out + 1] = '],"results":['
    for i, r in ipairs(T.results) do out[#out + 1] = (i > 1 and "," or "") .. '{"id":"' .. r.id .. '","listed":' .. tostring(r.listed == true) .. '}' end
    out[#out + 1] = "]}"
    io.write(table.concat(out))
  `;
  const p = Bun.spawnSync([LUAJIT!, "-e", src]);
  if (p.exitCode !== 0) throw new Error(p.stderr.toString());
  return JSON.parse(p.stdout.toString());
}

describe.skipIf(!LUAJIT)("probe harness modes", () => {
  test("no mode = list only, nothing executes", () => {
    const r = runLua("nil");
    expect(r.ran).toEqual([]);
    expect(r.results.every((x) => x.listed)).toBe(true);
  });
  test("run = false = list only, even with a LIST/ONLY global around", () => {
    expect(runLua("{ run = false }").ran).toEqual([]);
  });
  test("run = true executes every case", () => {
    expect(runLua("{ run = true }").ran).toEqual(["a", "b"]);
  });
  test("run + only executes exactly one case", () => {
    expect(runLua('{ run = true, only = "b" }').ran).toEqual(["b"]);
  });
});
