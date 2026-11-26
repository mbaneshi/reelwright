-- R3.3 Sample Peak Program to -3 dBFS, independent. Fixture tone peaks near -18 dBFS
-- (ffmpeg sine default amplitude 1/8), so the expected gain is about +15 dB.
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
local before = rr.core.plain(X.a:GetProperties())
local r = X.tl:NormalizeAudioLevel({ X.a }, { normalizationMode = "Sample Peak Program", targetLevel = -3.0, setLevelMode = resolve.NORMALIZE_AUDIO_SET_LEVEL_INDEPENDENT })
local after = rr.core.plain(X.a:GetProperties())
return { returned = r, before = before, after = after }
