-- R2.11 persistence: SaveProject, then ExportFusionComp to a file (contents checked outside Lua).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local saved = c.pm():SaveProject()
local path = FIX.exportDir .. "/r2-fusion-comp.comp"
local ok = X.item:ExportFusionComp(path, 1)
return { saved = saved, exported = ok, exists = bmd.fileexists(path), path = path }
