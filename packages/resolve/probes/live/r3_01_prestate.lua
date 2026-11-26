-- R3.1 pre-state (read-only): A1 item audio properties, modes list.
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
return { item = X.a:GetName(), props = rr.core.plain(X.a:GetProperties()), modes = rr.core.plain(X.tl:GetNormalizeAudioModes()) }
