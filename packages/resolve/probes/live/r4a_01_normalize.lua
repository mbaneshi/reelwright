-- R4-A.1 exactly one known normalization: Sample Peak Program, -3 dBFS, independent.
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
local before = X.a:GetProperties().AudioVolume
local r = X.tl:NormalizeAudioLevel({ X.a }, { normalizationMode = "Sample Peak Program", targetLevel = -3.0, setLevelMode = resolve.NORMALIZE_AUDIO_SET_LEVEL_INDEPENDENT })
return { returned = r, before = before, after = X.a:GetProperties().AudioVolume }
