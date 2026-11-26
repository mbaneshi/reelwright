-- R3.5 persistence: SaveProject, then read the property in this same request after save.
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
local saved = rr.core.pm():SaveProject()
return { saved = saved, volume_after_save = X.a:GetProperties().AudioVolume }
