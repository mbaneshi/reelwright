-- R3.4 EBU R128 to -23 LUFS, independent. Expected: a different gain from R3.3.
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
local before = X.a:GetProperties().AudioVolume
local r = X.tl:NormalizeAudioLevel({ X.a }, { normalizationMode = "EBU R128", targetLoudness = -23.0, setLevelMode = resolve.NORMALIZE_AUDIO_SET_LEVEL_INDEPENDENT })
local after = X.a:GetProperties().AudioVolume
return { returned = r, before = before, after = after }
