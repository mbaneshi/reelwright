-- Media Pool, bins, import forms, clip metadata/properties/markers/flags/colors, MediaStorage.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, mp, root, bin, clip = ctx.p, ctx.mp, ctx.root, ctx.bin, ctx.clip
local storage = ctx.storage

-- A private copy of a fixture in its own bin, for cases that move, replace or delete media: the
-- shared fixture clips must survive every case (a first draft lost them).
local function own(path, name)
  local f = mp:AddSubFolder(root, name or "probe-own")
  mp:SetCurrentFolder(f)
  local got = mp:ImportMedia({ path }) or {}
  mp:SetCurrentFolder(bin)
  return got[1], f
end

local function findBin(parent, name)
  for _, f in ipairs(parent:GetSubFolderList() or {}) do if f:GetName() == name then return f end end
end

T.case("bins.add_rename_delete", { "MediaPool.AddSubFolder", "Folder.GetName", "MediaPool.DeleteFolders" }, "reversible", function()
  local f = mp:AddSubFolder(root, "probe-bin")
  local ok = f ~= nil and findBin(root, "probe-bin") ~= nil
  local d = f and mp:DeleteFolders({ f })
  return { returned = { add = f ~= nil, delete = d }, verified = ok and findBin(root, "probe-bin") == nil }
end)

T.case("bins.current_folder", { "MediaPool.SetCurrentFolder", "MediaPool.GetCurrentFolder" }, "reversible", function()
  local s = mp:SetCurrentFolder(root)
  local ok = mp:GetCurrentFolder():GetName() == root:GetName()
  mp:SetCurrentFolder(bin)
  return { returned = s, verified = ok and mp:GetCurrentFolder():GetName() == bin:GetName() }
end)

T.case("bins.move_clips_and_folders", { "MediaPool.MoveClips", "MediaPool.MoveFolders" }, "reversible", function()
  local item, src = own(FIX.tone, "probe-src")
  local a = mp:AddSubFolder(root, "probe-a")
  local b = mp:AddSubFolder(root, "probe-b")
  local mc = mp:MoveClips({ item }, a)
  local inA = #(a:GetClipList() or {}) == 1 and #(src:GetClipList() or {}) == 0
  local mf = mp:MoveFolders({ b }, a)
  local nested = findBin(a, "probe-b") ~= nil
  mp:DeleteFolders({ a, src })
  return { returned = { move_clips = mc, move_folders = mf }, verified = inA and nested }
end)

T.case("import.canonical_dict_form", { "MediaPool.ImportMedia" }, "reversible", function()
  local f = mp:AddSubFolder(root, "probe-import")
  mp:SetCurrentFolder(f)
  local got = mp:ImportMedia({ { FilePath = FIX.tone } })
  local n = got and #got or 0
  mp:SetCurrentFolder(bin)
  mp:DeleteFolders({ f })
  return { returned = n, verified = n == 1, note = "README canonical [{FilePath=...}] form" }
end)

T.case("import.deprecated_paths_form", { "MediaPool.ImportMedia" }, "reversible", function()
  local f = mp:AddSubFolder(root, "probe-import2")
  mp:SetCurrentFolder(f)
  local got = mp:ImportMedia({ FIX.tone })
  local n = got and #got or 0
  mp:SetCurrentFolder(bin)
  mp:DeleteFolders({ f })
  return { returned = n, verified = n == 1, note = "deprecated list-of-paths form" }
end)

T.case("import.media_storage_dict", { "MediaStorage.AddItemListToMediaPool" }, "reversible", function()
  local f = mp:AddSubFolder(root, "probe-import3")
  mp:SetCurrentFolder(f)
  local got = storage:AddItemListToMediaPool({ { media = FIX.tone } })
  local n = got and #got or 0
  mp:SetCurrentFolder(bin)
  mp:DeleteFolders({ f })
  return { returned = n, verified = n == 1 }
end)

T.case("import.image_sequence_range", { "MediaPool.ImportMedia" }, "reversible", function()
  local f = mp:AddSubFolder(root, "probe-import4")
  mp:SetCurrentFolder(f)
  local got = mp:ImportMedia({ { FilePath = FIX.still, StartIndex = 0, EndIndex = 0 } })
  local n = got and #got or 0
  mp:SetCurrentFolder(bin)
  mp:DeleteFolders({ f })
  return { returned = n, verified = n == 1, note = "dict form with StartIndex/EndIndex" }
end)

T.case("storage.browse", { "MediaStorage.GetMountedVolumeList", "MediaStorage.GetSubFolderList", "MediaStorage.GetFileList" }, "read-only", function()
  -- Measured: browsing is scoped to the volumes configured in Preferences > Media Storage; any
  -- other path (even an existing one) lists as empty. So browse the first mounted volume, and
  -- record that the fixture dir is invisible.
  local vols = storage:GetMountedVolumeList() or {}
  local subs = vols[1] and storage:GetSubFolderList(vols[1]) or {}
  local files = vols[1] and storage:GetFileList(vols[1]) or {}
  local outside = storage:GetFileList(FIX.renderDir:match("^(.*)/")) or {}
  return { returned = { volumes = #vols, subfolders = #subs, files = #files, outside_volume = #outside }, verified = #vols > 0 and (#subs + #files) > 0, note = "paths outside Media Storage volumes list as empty" }
end)

T.case("clip.metadata_canonical", { "MediaPoolItem.SetMetadata", "MediaPoolItem.GetMetadata" }, "reversible", function()
  local s = clip:SetMetadata({ Description = "probe-desc", Scene = "42" })
  local m = clip:GetMetadata() or {}
  return { returned = s, verified = m.Description == "probe-desc" and m.Scene == "42", note = "keys=" .. c.count(m) }
end)

T.case("clip.metadata_deprecated", { "MediaPoolItem.SetMetadata", "MediaPoolItem.GetMetadata" }, "reversible", function()
  local s = clip:SetMetadata("Shot", "7")
  local v = clip:GetMetadata("Shot")
  return { returned = s, verified = v == "7" }
end)

T.case("clip.third_party_metadata", { "MediaPoolItem.SetThirdPartyMetadata", "MediaPoolItem.GetThirdPartyMetadata" }, "reversible", function()
  local s = clip:SetThirdPartyMetadata({ ["rr.probe"] = "yes" })
  local m = clip:GetThirdPartyMetadata() or {}
  return { returned = s, verified = m["rr.probe"] == "yes" }
end)

T.case("clip.clip_property", { "MediaPoolItem.SetClipProperty", "MediaPoolItem.GetClipProperty" }, "reversible", function()
  local before = clip:GetClipProperty()["Comments"]
  local s = clip:SetClipProperty("Comments", "probe-comment")
  local after = clip:GetClipProperty()["Comments"]
  clip:SetClipProperty("Comments", before or "")
  return { returned = s, verified = after == "probe-comment", note = "GetClipProperty() keys=" .. c.count(clip:GetClipProperty()) }
end)

T.case("clip.color", { "MediaPoolItem.SetClipColor", "MediaPoolItem.GetClipColor", "MediaPoolItem.ClearClipColor" }, "reversible", function()
  local s = clip:SetClipColor("Orange")
  local v = clip:GetClipColor()
  local cl = clip:ClearClipColor()
  return { returned = { set = s, clear = cl }, verified = v == "Orange" and (clip:GetClipColor() or "") == "" }
end)

T.case("clip.flags", { "MediaPoolItem.AddFlag", "MediaPoolItem.GetFlagList", "MediaPoolItem.ClearFlags" }, "reversible", function()
  local a = clip:AddFlag("Green")
  local l = clip:GetFlagList() or {}
  local cl = clip:ClearFlags("All")
  return { returned = { add = a, clear = cl }, verified = l[1] == "Green" and #(clip:GetFlagList() or {}) == 0 }
end)

T.case("clip.markers", { "MediaPoolItem.AddMarker", "MediaPoolItem.GetMarkers", "MediaPoolItem.UpdateMarkerCustomData", "MediaPoolItem.GetMarkerCustomData", "MediaPoolItem.DeleteMarkerAtFrame", "MediaPoolItem.DeleteMarkersByColor" }, "reversible", function()
  local a = clip:AddMarker(12, "Yellow", "pm", "n", 1, "cd")
  local m = clip:GetMarkers() or {}
  local u = clip:UpdateMarkerCustomData(12, "cd2")
  local cd = clip:GetMarkerCustomData(12)
  local d = clip:DeleteMarkerAtFrame(12)
  clip:AddMarker(14, "Cyan", "pm2", "", 1)
  local dc = clip:DeleteMarkersByColor("All")
  return { returned = { add = a, update = u, del = d, del_all = dc }, verified = m[12] ~= nil and cd == "cd2" and c.count(clip:GetMarkers()) == 0 }
end)

T.case("clip.mark_in_out", { "MediaPoolItem.SetMarkInOut", "MediaPoolItem.GetMarkInOut", "MediaPoolItem.ClearMarkInOut" }, "reversible", function()
  local s = clip:SetMarkInOut(10, 40)
  local g = clip:GetMarkInOut()
  local cl = clip:ClearMarkInOut()
  return { returned = { set = s, clear = cl, got = g }, verified = type(g) == "table" and g.video ~= nil and g.video["in"] == 10 }
end)

T.case("clip.name", { "MediaPoolItem.SetName", "MediaPoolItem.GetName" }, "reversible", function()
  if not c.has(clip, "SetName") then return { executed = false, note = "no SetName" } end
  local before = clip:GetName()
  local s = clip:SetName("probe-renamed.mov")
  local after = clip:GetName()
  clip:SetName(before)
  return { returned = s, verified = after == "probe-renamed.mov", cleanup = clip:GetName() == before }
end)

T.case("clip.audio_mapping_21_1", { "MediaPoolItem.GetAudioMapping", "MediaPoolItem.SetAudioMapping" }, "reversible", function()
  local before = clip:GetAudioMapping()
  local s = clip:SetAudioMapping(before)
  return { returned = { set = s, type = type(before) }, verified = s == true and clip:GetAudioMapping() == before, note = tostring(before):sub(1, 200) }
end)

T.case("clip.proxy_link", { "MediaPoolItem.LinkProxyMedia", "MediaPoolItem.UnlinkProxyMedia" }, "reversible", function()
  local item, f = own(FIX.clipA, "probe-proxy")
  local l = item:LinkProxyMedia(FIX.clipAProxy)
  local prox = item:GetClipProperty()["Proxy Media Path"]
  local u = item:UnlinkProxyMedia()
  mp:DeleteFolders({ f })
  return { returned = { link = l, unlink = u }, verified = l == true and prox ~= nil and prox ~= "", note = "proxy path=" .. tostring(prox) }
end)

T.case("clip.replace", { "MediaPoolItem.ReplaceClip" }, "reversible", function()
  local item, f = own(FIX.clipA, "probe-replace")
  local r1 = item and item:ReplaceClip(FIX.clipACopy)
  local path = item and item:GetClipProperty()["File Path"]
  mp:DeleteFolders({ f })
  return { returned = r1, verified = r1 == true and path == FIX.clipACopy, note = tostring(path) }
end)

T.case("clip.unique_id_and_select", { "MediaPoolItem.GetUniqueId", "MediaPool.SetSelectedClip", "MediaPool.GetSelectedClips" }, "reversible", function()
  local s = mp:SetSelectedClip(clip)
  local sel = mp:GetSelectedClips()
  local id = clip:GetUniqueId()
  local found = false
  if type(sel) == "table" then for _, x in pairs(sel) do if type(x) == "userdata" and x:GetUniqueId() == id then found = true end end end
  return { returned = { set = s, selected_type = type(sel), id = id }, verified = found, note = "GetSelectedClips returned " .. type(sel) .. " (selection may need the Media page in focus)" }
end)

T.case("pool.export_metadata", { "MediaPool.ExportMetadata" }, "reversible", function()
  local path = FIX.exportDir .. "/probe-metadata.csv"
  local r1 = mp:ExportMetadata(path, { clip })
  return { returned = r1, verified = r1 == true and bmd.fileexists(path) }
end)

T.case("pool.folder_export_drb", { "Folder.Export" }, "reversible", function()
  local path = FIX.exportDir .. "/probe-bin.drb"
  local r1 = bin:Export(path)
  return { returned = r1, verified = r1 == true and bmd.fileexists(path) }
end)

T.case("pool.import_folder_drb", { "MediaPool.ImportFolderFromFile" }, "reversible", function()
  local path = FIX.exportDir .. "/probe-bin.drb"
  -- Measured: the .drb lands as a subfolder of the *current* folder, not of the root.
  local host = mp:AddSubFolder(root, "probe-drb-host")
  mp:SetCurrentFolder(host)
  local r1 = mp:ImportFolderFromFile(path)
  local subs = host:GetSubFolderList() or {}
  local clips = subs[1] and #(subs[1]:GetClipList() or {}) or 0
  mp:SetCurrentFolder(bin)
  mp:DeleteFolders({ host })
  return { returned = r1, verified = r1 == true and #subs == 1 and clips >= 4, note = "imported bin clips=" .. clips }
end)

T.case("pool.refresh", { "MediaPool.RefreshFolders", "Folder.GetIsFolderStale" }, "read-only", function()
  local r1 = mp:RefreshFolders()
  return { returned = r1, verified = r1 == true }
end)

T.case("pool.unlink_relink", { "MediaPool.UnlinkClips", "MediaPool.RelinkClips" }, "reversible", function()
  local f = mp:AddSubFolder(root, "probe-link")
  mp:SetCurrentFolder(f)
  local got = mp:ImportMedia({ FIX.tone })
  local item = got and got[1]
  local u = item and mp:UnlinkClips({ item })
  local offline = item and item:GetClipProperty()["File Path"]
  local r = item and mp:RelinkClips({ item }, FIX.tone:match("^(.*)/"))
  local back = item and item:GetClipProperty()["File Path"]
  mp:SetCurrentFolder(bin)
  mp:DeleteFolders({ f })
  return { returned = { unlink = u, relink = r }, verified = u == true and r == true and back == FIX.tone, note = "after unlink=" .. tostring(offline) }
end)

T.case("pool.matte_lists", { "MediaPool.GetClipMatteList", "MediaPool.GetTimelineMatteList" }, "read-only", function()
  local a = mp:GetClipMatteList(clip)
  local b = mp:GetTimelineMatteList(root)
  return { returned = { clip = type(a), timeline = type(b) }, verified = type(a) == "table" and type(b) == "table" }
end)

T.case("pool.append_to_timeline_dict", { "MediaPool.AppendToTimeline" }, "reversible", function()
  local t = mp:CreateEmptyTimeline("probe-append")
  p:SetCurrentTimeline(t)
  local a = mp:AppendToTimeline({ { mediaPoolItem = clip, startFrame = 0, endFrame = 29, trackIndex = 1, recordFrame = t:GetStartFrame() } })
  local n = #(t:GetItemListInTrack("video", 1) or {})
  local dur = n > 0 and t:GetItemListInTrack("video", 1)[1]:GetDuration() or 0
  p:SetCurrentTimeline(ctx.tl)
  mp:DeleteTimelines({ t })
  -- Measured: startFrame 0, endFrame 29 gives a 29-frame item, i.e. endFrame is exclusive.
  return { returned = a and #a or 0, verified = n == 1 and dur == 29, note = "duration=" .. dur .. " (endFrame exclusive)" }
end)

T.case("pool.append_to_timeline_list", { "MediaPool.AppendToTimeline" }, "reversible", function()
  local t = mp:CreateEmptyTimeline("probe-append2")
  p:SetCurrentTimeline(t)
  local a = mp:AppendToTimeline({ clip })
  local n = #(t:GetItemListInTrack("video", 1) or {})
  p:SetCurrentTimeline(ctx.tl)
  mp:DeleteTimelines({ t })
  return { returned = a and #a or 0, verified = n == 1, note = "deprecated list form" }
end)

T.case("pool.stereo_and_multicam_21_1", { "MediaPool.CreateMulticamClip" }, "reversible", function()
  local a, fa = own(FIX.clipA, "probe-mc-a")
  local b, fb = own(FIX.clipACopy, "probe-mc-b")
  local f = mp:AddSubFolder(root, "probe-mc")
  mp:SetCurrentFolder(f)
  local nret = select("#", mp:CreateMulticamClip({ a, b }, { name = "probe-multicam" }))
  local n = #(f:GetClipList() or {})
  mp:SetCurrentFolder(bin)
  mp:DeleteFolders({ f, fa, fb })
  return { returned = { values_returned = nret }, verified = n >= 1, note = "clips created in bin=" .. n }
end)

T.case("storage.mattes_to_pool", { "MediaStorage.AddClipMattesToMediaPool" }, "reversible", function()
  local item, f = own(FIX.clipA, "probe-matte")
  local r1 = storage:AddClipMattesToMediaPool(item, { FIX.still })
  local n = c.count(mp:GetClipMatteList(item))
  mp:DeleteFolders({ f })
  return { returned = r1, verified = r1 == true and n > 0 }
end)

T.case("storage.clone_settings_21_1", { "MediaStorage.SetCloneToolSettings", "MediaStorage.GetCloneStatus" }, "read-only", function()
  local st = storage:GetCloneStatus()
  return { returned = { status = st }, verified = st ~= nil, note = "clone not started (copies files); only status read" }
end)

return T.results
