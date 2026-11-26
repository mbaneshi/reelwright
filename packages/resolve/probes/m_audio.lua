-- Audio / Fairlight automation (#107): 21.1 loudness normalization, auto-align, audio insert,
-- Fairlight presets. Works on a duplicate timeline.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, mp = ctx.p, ctx.mp
local work = ctx.tl:DuplicateTimeline("probe-audio")
c.assert(work, "DuplicateTimeline failed")
p:SetCurrentTimeline(work)
local a = work:GetItemListInTrack("audio", 1) or {}

local function vol(it) return (it:GetProperties() or {}).AudioVolume end

T.case("audio.normalize_modes_21_1", { "Timeline.GetNormalizeAudioModes" }, "read-only", function()
  local m = work:GetNormalizeAudioModes() or {}
  local yt = false
  for _, x in ipairs(m) do if x == "YouTube" then yt = true end end
  return { returned = m, verified = yt }
end)

T.case("audio.normalize_youtube_21_1", { "Timeline.NormalizeAudioLevel" }, "reversible", function()
  local before = vol(a[1])
  local s = work:NormalizeAudioLevel({ a[1] }, { normalizationMode = "YouTube", setLevelMode = resolve.NORMALIZE_AUDIO_SET_LEVEL_INDEPENDENT })
  local after = vol(a[1])
  return { returned = { set = s, before = before, after = after }, verified = s == true and before ~= after, note = "clip gain " .. tostring(before) .. " -> " .. tostring(after) }
end)

T.case("audio.normalize_sample_peak_21_1", { "Timeline.NormalizeAudioLevel" }, "reversible", function()
  local before = vol(a[2] or a[1])
  local s = work:NormalizeAudioLevel({ a[2] or a[1] }, { normalizationMode = "Sample Peak Program", targetLevel = -3.0 })
  local after = vol(a[2] or a[1])
  return { returned = { set = s, before = before, after = after }, verified = s == true and before ~= after, note = "clip gain " .. tostring(before) .. " -> " .. tostring(after) }
end)

T.case("audio.auto_align_21_1", { "Timeline.AutoAlignClips" }, "reversible", function()
  local s = work:AutoAlignClips({ a[1], a[2] }, { syncUsing = resolve.AUTO_ALIGN_CLIPS_USING_WAVEFORM })
  return { returned = s, verified = false, unverifiable = s ~= true, note = "fixture tones differ (440/880 Hz); a real pair would need matching audio" }
end)

T.case("audio.insert_at_playhead", { "Project.InsertAudioToCurrentTrackAtPlayhead" }, "reversible", function()
  resolve:OpenPage("fairlight")
  local n0 = 0
  for t = 1, work:GetTrackCount("audio") do n0 = n0 + #(work:GetItemListInTrack("audio", t) or {}) end
  local s = p:InsertAudioToCurrentTrackAtPlayhead(FIX.tone, 0, 48000)
  local n1 = 0
  for t = 1, work:GetTrackCount("audio") do n1 = n1 + #(work:GetItemListInTrack("audio", t) or {}) end
  resolve:OpenPage("edit")
  return { returned = s, verified = s == true and n1 == n0 + 1, note = n0 .. " -> " .. n1 .. " audio items (Fairlight page)" }
end)

T.case("audio.fairlight_preset", { "Project.ApplyFairlightPresetToCurrentTimeline" }, "reversible", function()
  local s = p:ApplyFairlightPresetToCurrentTimeline("Default")
  return { returned = s, verified = s == true, note = "preset names are not listable through the API; tried 'Default'" }
end)

T.case("audio.track_subtype_read", { "Timeline.GetTrackSubType" }, "read-only", function()
  local st = work:GetTrackSubType("audio", 1)
  return { returned = st, verified = st ~= nil and st ~= "" }
end)

p:SetCurrentTimeline(ctx.tl)
mp:DeleteTimelines({ work })
return T.results
