-- TimelineItem mutations (#107): properties, transform, fades/speed/transitions (21.1), markers,
-- flags, colours, enable, takes, Fusion comps on items, audio mapping, caches. Works on a
-- duplicate of probe-main, deleted at the end.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, mp = ctx.p, ctx.mp
local work = ctx.tl:DuplicateTimeline("probe-items")
c.assert(work, "DuplicateTimeline failed")
p:SetCurrentTimeline(work)
local v = work:GetItemListInTrack("video", 1)
local it, it2 = v[1], v[2]
local au = (work:GetItemListInTrack("audio", 1) or {})[1]

T.case("item.properties_canonical", { "TimelineItem.SetProperties", "TimelineItem.GetProperties" }, "reversible", function()
  local before = it:GetProperties() or {}
  local s = it:SetProperties({ ZoomX = 1.5, ZoomY = 1.5, Pan = 40, RotationAngle = 5, Opacity = 80 })
  local a = it:GetProperties() or {}
  it:SetProperties({ ZoomX = before.ZoomX, ZoomY = before.ZoomY, Pan = before.Pan, RotationAngle = before.RotationAngle, Opacity = before.Opacity })
  return { returned = s, verified = a.ZoomX == 1.5 and a.Pan == 40 and a.RotationAngle == 5 and a.Opacity == 80, note = "property keys=" .. c.count(a) }
end)

T.case("item.properties_deprecated", { "TimelineItem.SetProperty", "TimelineItem.GetProperty" }, "reversible", function()
  local s = it:SetProperty("Tilt", 25)
  local g = it:GetProperty("Tilt")
  it:SetProperty("Tilt", 0)
  return { returned = s, verified = g == 25 }
end)

T.case("item.crop_flip_composite", { "TimelineItem.SetProperties" }, "reversible", function()
  local s = it:SetProperties({ CropLeft = 20, FlipX = true, CompositeMode = resolve.COMPOSITE_SCREEN, RetimeProcess = resolve.RETIME_FRAME_BLEND, Scaling = resolve.SCALE_FILL })
  local a = it:GetProperties()
  it:SetProperties({ CropLeft = 0, FlipX = false, CompositeMode = resolve.COMPOSITE_NORMAL, RetimeProcess = resolve.RETIME_USE_PROJECT, Scaling = resolve.SCALE_USE_PROJECT })
  return { returned = s, verified = a.CropLeft == 20 and a.FlipX == true and a.CompositeMode == resolve.COMPOSITE_SCREEN and a.Scaling == resolve.SCALE_FILL }
end)

T.case("item.audio_properties_21_1", { "TimelineItem.SetProperties", "TimelineItem.GetProperties" }, "reversible", function()
  if not au then return { executed = false, note = "no audio item" } end
  local before = au:GetProperties() or {}
  local keys = {}
  for k in pairs(before) do keys[#keys + 1] = k end
  table.sort(keys)
  local s = au:SetProperties({ AudioVolume = -6, AudioPan = 20 })
  local a = au:GetProperties() or {}
  au:SetProperties({ AudioVolume = before.AudioVolume or 0, AudioPan = before.AudioPan or 0 })
  return { returned = { set = s, keys = keys }, verified = a.AudioVolume == -6 and a.AudioPan == 20, note = "AudioVolume " .. tostring(before.AudioVolume) .. " -> " .. tostring(a.AudioVolume) }
end)

T.case("item.name", { "TimelineItem.SetName", "TimelineItem.GetName" }, "reversible", function()
  local before = it:GetName()
  local s = it:SetName("probe-item")
  local a = it:GetName()
  it:SetName(before)
  return { returned = s, verified = a == "probe-item", cleanup = it:GetName() == before }
end)

T.case("item.fades_21_1", { "TimelineItem.SetFades", "TimelineItem.GetFades" }, "reversible", function()
  local s = it:SetFades({ FadeIn = 10, FadeOut = 15 })
  local f = it:GetFades() or {}
  it:SetFades({ FadeIn = 0, FadeOut = 0 })
  return { returned = { set = s, got = f }, verified = (f.FadeIn == 10 and f.FadeOut == 15) or (type(f.video) == "table" and f.video.FadeIn == 10) }
end)

T.case("item.speed_21_1", { "TimelineItem.SetSpeed", "TimelineItem.GetSpeed" }, "reversible", function()
  local before = it:GetSpeed()
  local s = it:SetSpeed({ Percentage = 50.0 })
  local a = it:GetSpeed()
  it:SetSpeed({ Percentage = 100.0 })
  local pct = type(a) == "table" and (a.Percentage or a.percentage) or a
  return { returned = { set = s, before = before, after = a }, verified = tonumber(pct) == 50 }
end)

T.case("item.transition_21_1", { "TimelineItem.AddTransition" }, "reversible", function()
  local tried = {}
  local variants = {
    { it2, { type = "Cross Dissolve", category = "simple", position = "start", alignment = "center", duration = 10 } },
    { it2, { type = "Cross Dissolve", category = "simple", position = "start" } },
    { it, { type = "Cross Dissolve", category = "simple", position = "end", alignment = "center", duration = 10 } },
    { it, { type = "Cross Dissolve", position = "end" } },
    { it, { type = "Dip To Color Dissolve", category = "simple", position = "start", alignment = "right", duration = 10 } },
  }
  for i, vv in ipairs(variants) do
    local tr = vv[1]:AddTransition(vv[2])
    tried[i] = tr ~= nil
    if tr then return { returned = tried, verified = true, note = "variant " .. i .. ": " .. tostring(tr:GetName()) .. " dur=" .. tostring(tr:GetDuration()) } end
  end
  return { returned = tried, verified = false, note = "no variant accepted (both edges, with/without duration/alignment)" }
end)

T.case("item.type_21_1", { "TimelineItem.GetType" }, "read-only", function()
  local t = it:GetType()
  return { returned = t, verified = t == "video" }
end)

T.case("item.markers", { "TimelineItem.AddMarker", "TimelineItem.GetMarkers", "TimelineItem.UpdateMarkerCustomData", "TimelineItem.GetMarkerByCustomData", "TimelineItem.DeleteMarkerByCustomData", "TimelineItem.DeleteMarkersByColor" }, "reversible", function()
  local a = it:AddMarker(5, "Pink", "im", "n", 1, "icd")
  local m = it:GetMarkers() or {}
  local u = it:UpdateMarkerCustomData(5, "icd2")
  local by = it:GetMarkerByCustomData("icd2")
  local d = it:DeleteMarkerByCustomData("icd2")
  it:AddMarker(6, "Sky", "im2", "", 1)
  local dc = it:DeleteMarkersByColor("All")
  return { returned = { add = a, update = u, del = d, del_all = dc }, verified = m[5] ~= nil and c.count(by) > 0 and c.count(it:GetMarkers()) == 0 }
end)

T.case("item.flags_color_enable", { "TimelineItem.AddFlag", "TimelineItem.GetFlagList", "TimelineItem.ClearFlags", "TimelineItem.SetClipColor", "TimelineItem.GetClipColor", "TimelineItem.ClearClipColor", "TimelineItem.SetClipEnabled", "TimelineItem.GetClipEnabled" }, "reversible", function()
  local f = it:AddFlag("Red")
  local fl = it:GetFlagList() or {}
  it:ClearFlags("All")
  local cc = it:SetClipColor("Teal")
  local col = it:GetClipColor()
  it:ClearClipColor()
  local e = it:SetClipEnabled(false)
  local dis = it:GetClipEnabled() == false
  it:SetClipEnabled(true)
  return { returned = { flag = f, color = cc, enable = e }, verified = fl[1] == "Red" and col == "Teal" and dis and it:GetClipEnabled() }
end)

T.case("item.linked_items", { "TimelineItem.GetLinkedItems", "Timeline.SetClipsLinked" }, "reversible", function()
  local linked = it:GetLinkedItems() or {}
  local un = work:SetClipsLinked({ it, au }, false)
  local after = #(it:GetLinkedItems() or {})
  local re = work:SetClipsLinked({ it, au }, true)
  return { returned = { unlink = un, relink = re }, verified = #linked >= 1 and after == 0 and #(it:GetLinkedItems() or {}) >= 1, note = #linked .. " -> " .. after }
end)

T.case("item.takes", { "TimelineItem.AddTake", "TimelineItem.GetTakesCount", "TimelineItem.SelectTakeByIndex", "TimelineItem.GetSelectedTakeIndex", "TimelineItem.DeleteTakeByIndex", "TimelineItem.FinalizeTake" }, "reversible", function()
  local a = it:AddTake(ctx.clips["clip-b-1080x1920-30p-4s.mov"])
  local n = it:GetTakesCount()
  local s = it:SelectTakeByIndex(2)
  local sel = it:GetSelectedTakeIndex()
  local d = it:DeleteTakeByIndex(2)
  local f = it:FinalizeTake()
  return { returned = { add = a, select = s, delete = d, finalize = f }, verified = a == true and n == 2 and sel == 2, note = "takes=" .. tostring(n) }
end)

T.case("item.fusion_comps", { "TimelineItem.AddFusionComp", "TimelineItem.GetFusionCompCount", "TimelineItem.GetFusionCompNameList", "TimelineItem.RenameFusionCompByName", "TimelineItem.ExportFusionComp", "TimelineItem.ImportFusionComp", "TimelineItem.LoadFusionCompByName", "TimelineItem.DeleteFusionCompByName" }, "reversible", function()
  local n0 = it2:GetFusionCompCount()
  local comp = it2:AddFusionComp()
  local n1 = it2:GetFusionCompCount()
  local names = it2:GetFusionCompNameList() or {}
  local last = names[#names]
  local rn = it2:RenameFusionCompByName(last, "probe-comp")
  local path = FIX.exportDir .. "/probe-comp.comp"
  local ex = it2:ExportFusionComp(path, n1)
  local names1 = it2:GetFusionCompNameList() or {}
  local imp = it2:ImportFusionComp(path)
  local n2 = it2:GetFusionCompCount()
  local names2 = it2:GetFusionCompNameList() or {}
  local ld = it2:LoadFusionCompByName("probe-comp")
  local del = it2:DeleteFusionCompByName(names2[#names2])
  local n3 = it2:GetFusionCompCount()
  return {
    returned = { add = comp ~= nil, rename = rn, export = ex, import = imp ~= nil, load = ld ~= nil, delete = del, names_after_rename = names1, names_after_import = names2 },
    verified = comp ~= nil and n1 == n0 + 1 and rn and ex and bmd.fileexists(path),
    note = "comps " .. n0 .. " -> " .. n1 .. " -> import " .. n2 .. " -> delete " .. n3,
  }
end)

T.case("item.output_blanking_21_1", { "TimelineItem.SetOutputBlanking", "TimelineItem.GetOutputBlanking", "TimelineItem.SetUseTimelineForOutputBlanking", "TimelineItem.GetUseTimelineForOutputBlanking" }, "reversible", function()
  local u = it:SetUseTimelineForOutputBlanking(false)
  local flag = it:GetUseTimelineForOutputBlanking()
  local before = it:GetOutputBlanking()
  local want = { Top = 50, Bottom = before.Bottom, Left = before.Left, Right = before.Right }
  local s = it:SetOutputBlanking(want)
  local after = it:GetOutputBlanking()
  it:SetOutputBlanking(before)
  it:SetUseTimelineForOutputBlanking(true)
  return { returned = { use_tl = u, set = s, before = before, after = after }, verified = flag == false and math.abs((after.Top or -1) - 50) < 0.01 }
end)

T.case("item.audio_channel_mapping_21_1", { "TimelineItem.GetSourceAudioChannelMapping", "TimelineItem.SetSourceAudioChannelMapping" }, "reversible", function()
  local m = au and au:GetSourceAudioChannelMapping()
  local s = m and au:SetSourceAudioChannelMapping(m)
  return { returned = { set = s }, verified = s == true and au:GetSourceAudioChannelMapping() == m, note = tostring(m):sub(1, 160) }
end)

T.case("item.caches", { "TimelineItem.SetColorOutputCache", "TimelineItem.GetIsColorOutputCacheEnabled", "TimelineItem.SetFusionOutputCache", "TimelineItem.GetIsFusionOutputCacheEnabled" }, "reversible", function()
  local s1 = it:SetColorOutputCache(true)
  local g1 = it:GetIsColorOutputCacheEnabled()
  it:SetColorOutputCache(false)
  local s2 = it2:SetFusionOutputCache("Enabled")
  local g2 = it2:GetIsFusionOutputCacheEnabled()
  it2:SetFusionOutputCache("Auto")
  return { returned = { color = s1, fusion = s2, g1 = g1, g2 = g2 }, verified = s1 == true and s2 == true, note = "both setters return false on Free 21.1 with project cache mode at default" }
end)

T.case("item.media_pool_item_and_source", { "TimelineItem.GetMediaPoolItem", "TimelineItem.GetSourceStartFrame", "TimelineItem.GetSourceEndFrame" }, "read-only", function()
  local m = it:GetMediaPoolItem()
  return { returned = { name = m and m:GetName(), s = it:GetSourceStartFrame(), e = it:GetSourceEndFrame() }, verified = m ~= nil and m:GetName() == "clip-a-1080x1920-30p-6s.mov" }
end)

T.case("item.update_sidecar_non_braw", { "TimelineItem.UpdateSidecar" }, "reversible", function()
  local s = it:UpdateSidecar()
  return { returned = s, verified = false, unverifiable = true, note = "only meaningful for BRAW/R3D; fixture is H.264 (not applicable)" }
end)

p:SetCurrentTimeline(ctx.tl)
mp:DeleteTimelines({ work })
return T.results
