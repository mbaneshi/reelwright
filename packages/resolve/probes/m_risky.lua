-- Studio-gated, AI and long-running calls (#107), one per request, LAST in the suite. Any of
-- them may raise Resolve's "limitation" modal (which blocks the bridge until dismissed) or run
-- for a long time. The runner stops at the first hazard and records it; resume with --from.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, mp, tl, it, clip, bin = ctx.p, ctx.mp, ctx.tl, ctx.item, ctx.clip, ctx.bin

local function one(id, api, fn) T.case(id, { api }, "studio-gated", fn) end

one("risky.validate_dctl_21_1", "Resolve.ValidateDCTL", function()
  local src = "__DEVICE__ float3 transform(int p_Width, int p_Height, int p_X, int p_Y, float p_R, float p_G, float p_B) { return make_float3(p_R, p_G, p_B); }"
  local okv = resolve:ValidateDCTL(src)
  local bad = resolve:ValidateDCTL("this is not dctl")
  return { returned = { good = okv, bad = bad }, verified = okv == nil and type(bad) == "string", note = "nil = valid; string = error" }
end)
one("risky.encrypt_dctl_21_1", "Resolve.EncryptDCTL", function()
  local s = resolve:EncryptDCTL(FIX.dctl, { outputFolder = FIX.exportDir })
  return { returned = s, verified = s == true }
end)
one("risky.grab_all_stills", "Timeline.GrabAllStills", function()
  resolve:OpenPage("color")
  local s = tl:GrabAllStills(2)
  resolve:OpenPage("edit")
  return { returned = c.count(s), verified = c.count(s) >= 1 }
end)
one("risky.detect_scene_cuts", "Timeline.DetectSceneCuts", function()
  local w = tl:DuplicateTimeline("probe-scenecut")
  p:SetCurrentTimeline(w)
  local n0 = #(w:GetItemListInTrack("video", 1) or {})
  local s = w:DetectSceneCuts()
  local n1 = #(w:GetItemListInTrack("video", 1) or {})
  p:SetCurrentTimeline(tl)
  mp:DeleteTimelines({ w })
  return { returned = s, verified = s == true, note = n0 .. " -> " .. n1 .. " items" }
end)
one("risky.create_subtitles_from_audio", "Timeline.CreateSubtitlesFromAudio", function()
  local s = tl:CreateSubtitlesFromAudio({ [resolve.SUBTITLE_LANGUAGE] = resolve.AUTO_CAPTION_ENGLISH })
  return { returned = s, verified = s == true }
end)
one("risky.transcribe_audio", "MediaPoolItem.TranscribeAudio", function()
  local s = clip:TranscribeAudio()
  return { returned = s, verified = s == true }
end)
one("risky.get_transcription_21_1", "MediaPoolItem.GetTranscription", function()
  local t = clip:GetTranscription()
  return { returned = t ~= nil and c.count(t) or nil, verified = t ~= nil }
end)
one("risky.clear_transcription", "MediaPoolItem.ClearTranscription", function()
  local s = clip:ClearTranscription()
  return { returned = s, verified = s == true }
end)
one("risky.stabilize", "TimelineItem.Stabilize", function()
  local s = it:Stabilize()
  return { returned = s, verified = s == true }
end)
one("risky.smart_reframe", "TimelineItem.SmartReframe", function()
  local s = it:SmartReframe()
  return { returned = s, verified = s == true }
end)
one("risky.magic_mask", "TimelineItem.CreateMagicMask", function()
  local s = it:CreateMagicMask("F")
  return { returned = s, verified = s == true }
end)
one("risky.voice_isolation_item", "TimelineItem.SetVoiceIsolationState", function()
  local a = (tl:GetItemListInTrack("audio", 1) or {})[1]
  local s = a and a:SetVoiceIsolationState({ isEnabled = true, amount = 50 })
  local g = a and a:GetVoiceIsolationState()
  if a then a:SetVoiceIsolationState({ isEnabled = false, amount = 0 }) end
  return { returned = { set = s, got = g }, verified = s == true and type(g) == "table" and g.isEnabled == true }
end)
one("risky.voice_isolation_track", "Timeline.SetVoiceIsolationState", function()
  local s = tl:SetVoiceIsolationState(1, { isEnabled = true, amount = 50 })
  local g = tl:GetVoiceIsolationState(1)
  tl:SetVoiceIsolationState(1, { isEnabled = false, amount = 0 })
  return { returned = { set = s, got = g }, verified = s == true and type(g) == "table" and g.isEnabled == true }
end)
one("risky.intellisearch", "MediaPoolItem.AnalyzeForIntellisearch", function()
  local s = clip:AnalyzeForIntellisearch(false, false)
  return { returned = s, verified = s == true }
end)
one("risky.slate", "MediaPoolItem.AnalyzeForSlate", function()
  local s = clip:AnalyzeForSlate(resolve.MARKER_BLUE)
  return { returned = s, verified = s == true }
end)
one("risky.reset_intellisearch", "Project.ResetIntellisearchAnalysis", function()
  local s = p:ResetIntellisearchAnalysis()
  return { returned = s, verified = s == true }
end)
one("risky.generate_speech", "Project.GenerateSpeech", function()
  local m = p:GenerateSpeech({ text = "probe" })
  return { returned = m ~= nil, verified = m ~= nil }
end)
one("risky.auto_sync_audio", "MediaPool.AutoSyncAudio", function()
  local tone = ctx.clips["tone-1k-3s.wav"]
  local s = mp:AutoSyncAudio({ clip, tone }, { [resolve.AUDIO_SYNC_MODE] = resolve.AUDIO_SYNC_WAVEFORM })
  return { returned = s, verified = s == true }
end)
one("risky.dolby_vision", "Timeline.AnalyzeDolbyVision", function()
  local s = tl:AnalyzeDolbyVision({ it }, resolve.DLB_BLEND_SHOTS)
  return { returned = s, verified = s == true }
end)
one("risky.arri_cdl_lut", "Graph.ApplyArriCdlLut", function()
  local s = it:GetNodeGraph():ApplyArriCdlLut()
  return { returned = s, verified = s == true, note = "needs ARRI clip metadata; fixture has none" }
end)
one("risky.quick_export", "Project.RenderWithQuickExport", function()
  local presets = p:GetQuickExportRenderPresets() or {}
  local st = p:RenderWithQuickExport(presets[1], { TargetDir = FIX.renderDir, CustomName = "rr-quick-probe", EnableUpload = false })
  return { returned = { preset = presets[1], status = st }, verified = type(st) == "table" and (st.JobStatus == "Complete" or st.Status == "Complete"), note = "blocks the bridge until finished" }
end)

return T.results
