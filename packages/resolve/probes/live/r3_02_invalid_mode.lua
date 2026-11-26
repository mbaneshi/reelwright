-- R3.2 argument acceptance: an invalid mode name. Expect false and no state change.
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
local before = X.a:GetProperties().AudioVolume
local r = X.tl:NormalizeAudioLevel({ X.a }, { normalizationMode = "NoSuchMode" })
local after = X.a:GetProperties().AudioVolume
return { returned = r, before = before, after = after }
