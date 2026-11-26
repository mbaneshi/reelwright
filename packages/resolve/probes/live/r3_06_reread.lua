-- R3.6 re-read in a fresh request (read-only).
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
return { volume = X.a:GetProperties().AudioVolume, props = rr.core.plain(X.a:GetProperties()) }
