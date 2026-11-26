-- Timeline, track, marker, timecode and export mutations, all on a duplicate of probe-main so the
-- fixture timeline itself stays intact.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, mp, base = ctx.p, ctx.mp, ctx.tl

local work
T.case("timeline.duplicate", { "Timeline.DuplicateTimeline" }, "reversible", function()
  work = base:DuplicateTimeline("probe-work")
  p:SetCurrentTimeline(work)
  return { returned = work ~= nil, verified = work ~= nil and p:GetCurrentTimeline():GetName() == "probe-work" }
end)
c.assert(work, "DuplicateTimeline failed; cannot continue timeline probes")

T.case("timeline.set_name", { "Timeline.SetName", "Timeline.GetName" }, "reversible", function()
  local r1 = work:SetName("probe-work-renamed")
  local ok = work:GetName() == "probe-work-renamed"
  work:SetName("probe-work")
  return { returned = r1, verified = ok, cleanup = work:GetName() == "probe-work" }
end)

T.case("timeline.empty_create", { "MediaPool.CreateEmptyTimeline", "MediaPool.DeleteTimelines" }, "reversible", function()
  local e = mp:CreateEmptyTimeline("probe-empty")
  local ok = e ~= nil and e:GetName() == "probe-empty" and e:GetTrackCount("video") >= 1
  local d = e and mp:DeleteTimelines({ e })
  p:SetCurrentTimeline(work)
  return { returned = e ~= nil, verified = ok, cleanup = d }
end)

T.case("timeline.start_timecode", { "Timeline.SetStartTimecode", "Timeline.GetStartTimecode" }, "reversible", function()
  local before = work:GetStartTimecode()
  local r1 = work:SetStartTimecode("00:00:10:00")
  local after = work:GetStartTimecode()
  work:SetStartTimecode(before)
  return { returned = r1, verified = after == "00:00:10:00", cleanup = work:GetStartTimecode() == before, note = before .. " -> " .. tostring(after) }
end)

T.case("timeline.playhead", { "Timeline.SetCurrentTimecode", "Timeline.GetCurrentTimecode" }, "reversible", function()
  local r1 = work:SetCurrentTimecode("01:00:02:00")
  local now = work:GetCurrentTimecode()
  return { returned = r1, verified = now == "01:00:02:00", note = "now " .. tostring(now) }
end)

T.case("timeline.settings_deprecated", { "Timeline.SetSetting", "Timeline.GetSetting" }, "reversible", function()
  local before = work:GetSetting("useCustomSettings")
  local r1 = work:SetSetting("useCustomSettings", "1")
  local after = work:GetSetting("useCustomSettings")
  work:SetSetting("useCustomSettings", tostring(before))
  return { returned = r1, verified = tostring(after) == "1", note = tostring(before) .. " -> " .. tostring(after) }
end)

T.case("timeline.settings_canonical", { "Timeline.SetSettings", "Timeline.GetSettings" }, "reversible", function()
  local r1 = work:SetSettings({ useCustomSettings = "1" })
  local all = work:GetSettings()
  return { returned = r1, verified = type(all) == "table" and tostring(all.useCustomSettings) == "1", note = "GetSettings keys=" .. c.count(all) }
end)

T.case("tracks.add_name_delete", { "Timeline.AddTrack", "Timeline.SetTrackName", "Timeline.GetTrackName", "Timeline.DeleteTrack", "Timeline.GetTrackCount" }, "reversible", function()
  local n0 = work:GetTrackCount("video")
  local a = work:AddTrack("video")
  local n1 = work:GetTrackCount("video")
  local s = work:SetTrackName("video", n1, "probe-track")
  local name = work:GetTrackName("video", n1)
  local d = work:DeleteTrack("video", n1)
  return { returned = { add = a, name = s, delete = d }, verified = n1 == n0 + 1 and name == "probe-track", cleanup = work:GetTrackCount("video") == n0 }
end)

T.case("tracks.audio_add_subtype", { "Timeline.AddTrack", "Timeline.GetTrackSubType" }, "reversible", function()
  local n0 = work:GetTrackCount("audio")
  local a = work:AddTrack("audio", "stereo")
  local n1 = work:GetTrackCount("audio")
  local st = work:GetTrackSubType("audio", n1)
  work:DeleteTrack("audio", n1)
  return { returned = a, verified = n1 == n0 + 1 and st == "stereo", note = "subtype " .. tostring(st), cleanup = work:GetTrackCount("audio") == n0 }
end)

T.case("tracks.subtitle_add", { "Timeline.AddTrack" }, "reversible", function()
  local n0 = work:GetTrackCount("subtitle")
  local a = work:AddTrack("subtitle")
  local n1 = work:GetTrackCount("subtitle")
  if n1 > n0 then work:DeleteTrack("subtitle", n1) end
  return { returned = a, verified = n1 == n0 + 1, cleanup = work:GetTrackCount("subtitle") == n0 }
end)

T.case("tracks.enable_lock", { "Timeline.SetTrackEnable", "Timeline.GetIsTrackEnabled", "Timeline.SetTrackLock", "Timeline.GetIsTrackLocked" }, "reversible", function()
  local e = work:SetTrackEnable("video", 1, false)
  local disabled = work:GetIsTrackEnabled("video", 1) == false
  work:SetTrackEnable("video", 1, true)
  local l = work:SetTrackLock("video", 1, true)
  local locked = work:GetIsTrackLocked("video", 1) == true
  work:SetTrackLock("video", 1, false)
  return { returned = { enable = e, lock = l }, verified = disabled and locked, cleanup = work:GetIsTrackEnabled("video", 1) and not work:GetIsTrackLocked("video", 1) }
end)

T.case("markers.timeline_crud", { "Timeline.AddMarker", "Timeline.GetMarkers", "Timeline.GetMarkerByCustomData", "Timeline.UpdateMarkerCustomData", "Timeline.GetMarkerCustomData", "Timeline.DeleteMarkerAtFrame", "Timeline.DeleteMarkersByColor", "Timeline.DeleteMarkerByCustomData" }, "reversible", function()
  local a = work:AddMarker(10, "Red", "probe", "note", 1, "probe-cd")
  local m = work:GetMarkers() or {}
  local found = m[10] ~= nil and m[10].name == "probe" and m[10].color == "Red"
  local byCd = work:GetMarkerByCustomData("probe-cd")
  local u = work:UpdateMarkerCustomData(10, "probe-cd2")
  local cd = work:GetMarkerCustomData(10)
  local a2 = work:AddMarker(20, "Blue", "probe2", "", 1)
  local d1 = work:DeleteMarkerAtFrame(10)
  local d2 = work:DeleteMarkersByColor("Blue")
  local left = c.count(work:GetMarkers())
  local a3 = work:AddMarker(30, "Green", "p3", "", 1, "cd3")
  local d3 = work:DeleteMarkerByCustomData("cd3")
  return {
    returned = { add = a, update = u, del_frame = d1, del_color = d2, add3 = a3, del_cd = d3 },
    verified = found and c.count(byCd) > 0 and cd == "probe-cd2" and left == 0 and c.count(work:GetMarkers()) == 0,
    note = "byCustomData n=" .. c.count(byCd) .. " customData=" .. tostring(cd),
  }
end)

T.case("markin_out.timeline", { "Timeline.SetMarkInOut", "Timeline.GetMarkInOut", "Timeline.ClearMarkInOut" }, "reversible", function()
  local s = work:SetMarkInOut(5, 50)
  local g = work:GetMarkInOut()
  local cl = work:ClearMarkInOut()
  local after = work:GetMarkInOut()
  local okv = type(g) == "table" and g.video and g.video["in"] == 5 and g.video.out == 50
  local cleared = type(after) ~= "table" or not (after.video and after.video["in"])
  return { returned = { set = s, clear = cl, after_clear = after }, verified = okv and cleared }
end)

local function exportCase(id, constName, ext)
  T.case("export." .. id, { "Timeline.Export" }, "reversible", function()
    local path = FIX.exportDir .. "/probe-" .. id .. "." .. ext
    local sub = resolve.EXPORT_NONE
    if constName == "EXPORT_AAF" then sub = resolve.EXPORT_AAF_NEW end
    local r1 = work:Export(path, resolve[constName], sub)
    -- FCPXML 1.10 is written as a bundle *directory* at the given path (measured), so check both.
    return { returned = r1, verified = r1 == true and (bmd.fileexists(path) or bmd.direxists(path)), note = path }
  end)
end
exportCase("fcpxml_1_10", "EXPORT_FCPXML_1_10", "fcpxml")
exportCase("fcpxml_1_9", "EXPORT_FCPXML_1_9", "fcpxml")
exportCase("fcpxml_1_8", "EXPORT_FCPXML_1_8", "fcpxml")
exportCase("edl", "EXPORT_EDL", "edl")
exportCase("otio", "EXPORT_OTIO", "otio")
exportCase("csv", "EXPORT_TEXT_CSV", "csv")
exportCase("fcp7xml", "EXPORT_FCP_7_XML", "xml")
exportCase("drt", "EXPORT_DRT", "drt")
exportCase("aaf", "EXPORT_AAF", "aaf")

local function importCase(id, file)
  T.case("timeline.import_" .. id, { "MediaPool.ImportTimelineFromFile" }, "reversible", function()
    local t = mp:ImportTimelineFromFile(FIX.exportDir .. "/" .. file, { timelineName = "probe-imported-" .. id })
    local ok = t ~= nil and #(t:GetItemListInTrack("video", 1) or {}) > 0
    local d = t and mp:DeleteTimelines({ t })
    p:SetCurrentTimeline(work)
    return { returned = t ~= nil, verified = ok, cleanup = d }
  end)
end
importCase("fcpxml_1_10", "probe-fcpxml_1_10.fcpxml")
importCase("fcpxml_1_9", "probe-fcpxml_1_9.fcpxml")
importCase("edl", "probe-edl.edl")
importCase("otio", "probe-otio.otio")
importCase("fcp7xml", "probe-fcp7xml.xml")
importCase("aaf", "probe-aaf.aaf")
importCase("drt", "probe-drt.drt")

T.case("timeline.import_srt_subtitles", { "MediaPool.ImportMedia", "MediaPool.AppendToTimeline", "Timeline.AddTrack" }, "reversible", function()
  mp:SetCurrentFolder(ctx.bin)
  local got = mp:ImportMedia({ FIX.srt })
  local n = got and #got or 0
  if work:GetTrackCount("subtitle") == 0 then work:AddTrack("subtitle") end
  local appended
  if n > 0 then appended = mp:AppendToTimeline({ { mediaPoolItem = got[1] } }) end
  if n > 0 and (not appended or #appended == 0) then appended = mp:AppendToTimeline({ got[1] }) end
  local subs = #(work:GetItemListInTrack("subtitle", 1) or {})
  local typ = n > 0 and got[1]:GetClipProperty()["Type"] or nil
  return { returned = { imported = n, appended = appended and #appended or 0, type = typ }, verified = n > 0 and subs > 0, note = "subtitle items on track 1: " .. subs }
end)

T.case("timeline.generator_insert", { "Timeline.InsertGeneratorIntoTimeline" }, "reversible", function()
  work:SetCurrentTimecode("01:00:00:00")
  local before = #(work:GetItemListInTrack("video", 1) or {}) + #(work:GetItemListInTrack("video", 2) or {})
  local it = work:InsertGeneratorIntoTimeline("10 Step")
  local after = 0
  for t = 1, work:GetTrackCount("video") do after = after + #(work:GetItemListInTrack("video", t) or {}) end
  return { returned = it ~= nil, verified = it ~= nil and after > before, note = it and it:GetName() or "nil" }
end)

T.case("timeline.title_insert", { "Timeline.InsertTitleIntoTimeline" }, "reversible", function()
  local it = work:InsertTitleIntoTimeline("Text")
  return { returned = it ~= nil, verified = it ~= nil and it:GetName() ~= nil, note = it and it:GetName() or "nil" }
end)

T.case("timeline.fusion_title_insert", { "Timeline.InsertFusionTitleIntoTimeline" }, "reversible", function()
  local it = work:InsertFusionTitleIntoTimeline("Text+")
  return { returned = it ~= nil, verified = it ~= nil and it:GetFusionCompCount() >= 1, note = it and (it:GetName() .. " comps=" .. it:GetFusionCompCount()) or "nil" }
end)

T.case("timeline.fusion_composition_insert", { "Timeline.InsertFusionCompositionIntoTimeline" }, "reversible", function()
  local it = work:InsertFusionCompositionIntoTimeline()
  return { returned = it ~= nil, verified = it ~= nil and it:GetFusionCompCount() >= 1, note = it and it:GetName() or "nil" }
end)

T.case("timeline.fusion_generator_insert", { "Timeline.InsertFusionGeneratorIntoTimeline" }, "reversible", function()
  local it = work:InsertFusionGeneratorIntoTimeline("Noise Gradient")
  return { returned = it ~= nil, verified = it ~= nil, note = it and it:GetName() or "nil" }
end)

-- The OFX generator name list is not exposed by the API; these are guesses from the Effects panel.
T.case("timeline.ofx_generator_insert", { "Timeline.InsertOFXGeneratorIntoTimeline" }, "reversible", function()
  local tried = {}
  for _, n in ipairs({ "Solid Color", "Color Generator", "Color Bars", "Grid", "Gradient" }) do
    local it = work:InsertOFXGeneratorIntoTimeline(n)
    tried[n] = it ~= nil
    if it then return { returned = tried, verified = true, note = n } end
  end
  return { returned = tried, verified = false, note = "no guessed OFX generator name was accepted" }
end)

-- Measured 2026-10-01: Get returns capitalised edge *coordinates* in pixels (an unblanked
-- 1080x1920 timeline reads Top=0 Bottom=1920 Left=0 Right=1080), not margins, and Set accepts the
-- same shape. Setting margins (bottom=10) blanks almost the whole frame.
T.case("timeline.output_blanking_21_1", { "Timeline.SetOutputBlanking", "Timeline.GetOutputBlanking" }, "reversible", function()
  local before = work:GetOutputBlanking()
  local want = { Top = 100, Bottom = before.Bottom - 100, Left = before.Left, Right = before.Right }
  local r1 = work:SetOutputBlanking(want)
  local after = work:GetOutputBlanking()
  local r2 = work:SetOutputBlanking(before)
  local back = work:GetOutputBlanking()
  return { returned = { set = r1, restore = r2, before = before, after = after }, verified = math.abs(after.Top - 100) < 0.01 and math.abs(after.Bottom - want.Bottom) < 0.01, cleanup = math.abs(back.Top - before.Top) < 0.01 }
end)

T.case("timeline.compound_clip", { "Timeline.CreateCompoundClip" }, "reversible", function()
  local items = work:GetItemListInTrack("video", 1) or {}
  local cc = items[1] and work:CreateCompoundClip({ items[1] }, { name = "probe-compound" })
  return { returned = cc ~= nil, verified = cc ~= nil and (work:GetItemListInTrack("video", 1)[1]:GetName() == "probe-compound"), note = cc and cc:GetName() or "nil" }
end)

T.case("timeline.fusion_clip", { "Timeline.CreateFusionClip" }, "reversible", function()
  local items = work:GetItemListInTrack("video", 1) or {}
  local fc = items[2] and work:CreateFusionClip({ items[2] })
  return { returned = fc ~= nil, verified = fc ~= nil, note = fc and fc:GetName() or "nil" }
end)

T.case("timeline.delete_clips", { "Timeline.DeleteClips" }, "destructive", function()
  local function count() local n = 0; for t = 1, work:GetTrackCount("video") do n = n + #(work:GetItemListInTrack("video", t) or {}) end; return n end
  local items = work:GetItemListInTrack("video", 1) or {}
  local victim = items[#items]
  local before = count()
  local r1 = victim and work:DeleteClips({ victim }, false)
  local after = count()
  return { returned = r1, verified = victim ~= nil and after == before - 1, note = before .. " -> " .. after }
end)

T.case("timeline.delete", { "MediaPool.DeleteTimelines" }, "destructive", function()
  p:SetCurrentTimeline(base)
  local d = mp:DeleteTimelines({ work })
  local still = false
  for i = 1, p:GetTimelineCount() do if p:GetTimelineByIndex(i):GetName() == "probe-work" then still = true end end
  return { returned = d, verified = d == true and not still }
end)

return T.results
