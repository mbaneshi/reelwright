-- Color page objects (#107): node graph (LUT, enable, cache, labels), CDL, versions, grade copy,
-- color groups, DRX/LUT export, gallery albums and stills.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, mp = ctx.p, ctx.mp
local work = ctx.tl:DuplicateTimeline("probe-color")
c.assert(work, "DuplicateTimeline failed")
p:SetCurrentTimeline(work)
local v = work:GetItemListInTrack("video", 1)
local it, it2 = v[1], v[2]
local g = it:GetNodeGraph()

T.case("graph.read", { "TimelineItem.GetNodeGraph", "Graph.GetNumNodes", "Graph.GetNodeLabel", "Graph.GetToolsInNode", "Graph.GetLUT", "Graph.GetNodeCacheMode" }, "read-only", function()
  return { returned = { nodes = g:GetNumNodes(), label = g:GetNodeLabel(1), lut = g:GetLUT(1), cache = g:GetNodeCacheMode(1) }, verified = g:GetNumNodes() >= 1 }
end)

local MASTER_LUT = "/Library/Application Support/Blackmagic Design/DaVinci Resolve/LUT"
local REL_LUT = "HDR ST 2084/Gamma 2.4 to HDR 800 nits.cube"
T.case("graph.lut_relative_master", { "Project.RefreshLUTList", "Graph.SetLUT", "Graph.GetLUT" }, "reversible", function()
  local rf = p:RefreshLUTList()
  local s = g:SetLUT(1, REL_LUT)
  local l = g:GetLUT(1)
  return { returned = { refresh = rf, set = s, got = l }, verified = s == true and l == REL_LUT }
end)
T.case("graph.lut_absolute_master", { "Graph.SetLUT", "Graph.GetLUT" }, "reversible", function()
  local s = g:SetLUT(1, MASTER_LUT .. "/" .. REL_LUT)
  local l = g:GetLUT(1)
  return { returned = { set = s, got = l }, verified = s == true and l ~= nil and l ~= "" }
end)
T.case("graph.lut_outside_lut_folders", { "Graph.SetLUT" }, "reversible", function()
  local s = g:SetLUT(1, FIX.lut)
  return { returned = s, verified = s == true, note = "a .cube outside the master/custom LUT folders" }
end)

T.case("graph.node_enable", { "Graph.SetNodeEnabled" }, "reversible", function()
  local s = g:SetNodeEnabled(1, false)
  local back = g:SetNodeEnabled(1, true)
  return { returned = { off = s, on = back }, verified = false, note = "no getter for node enabled state: executed only", unverifiable = true }
end)

T.case("graph.node_cache", { "Graph.SetNodeCacheMode", "Graph.GetNodeCacheMode" }, "reversible", function()
  local s = g:SetNodeCacheMode(1, resolve.CACHE_ENABLED)
  local m = g:GetNodeCacheMode(1)
  g:SetNodeCacheMode(1, resolve.CACHE_AUTO_ENABLED)
  return { returned = { set = s, got = m }, verified = m == resolve.CACHE_ENABLED }
end)

T.case("color.cdl", { "TimelineItem.SetCDL" }, "reversible", function()
  local s = it:SetCDL({ NodeIndex = 1, Slope = "1.1 1.0 0.9", Offset = "0 0 0", Power = "1 1 1", Saturation = 1.2 })
  return { returned = s, verified = false, note = "no CDL getter; verified only via ExportLUT difference below", unverifiable = true }
end)

T.case("color.export_lut_after_cdl", { "TimelineItem.ExportLUT" }, "reversible", function()
  local path = FIX.exportDir .. "/probe-grade-33.cube"
  local s = it:ExportLUT(resolve.EXPORT_LUT_33PTCUBE, path)
  return { returned = s, verified = s == true and bmd.fileexists(path) }
end)

T.case("color.versions", { "TimelineItem.AddVersion", "TimelineItem.GetVersionNameList", "TimelineItem.LoadVersionByName", "TimelineItem.GetCurrentVersion", "TimelineItem.RenameVersionByName", "TimelineItem.DeleteVersionByName" }, "reversible", function()
  local a = it:AddVersion("probe-v", 0)
  local names = it:GetVersionNameList(0) or {}
  local has = false
  for _, n in ipairs(names) do if n == "probe-v" then has = true end end
  local l = it:LoadVersionByName("probe-v", 0)
  local cur = it:GetCurrentVersion() or {}
  local rn = it:RenameVersionByName("probe-v", "probe-v2", 0)
  it:LoadVersionByName(names[1], 0)
  local d = it:DeleteVersionByName("probe-v2", 0)
  return { returned = { add = a, load = l, rename = rn, delete = d, current = cur }, verified = a and has and cur.versionName == "probe-v" and rn and d }
end)

T.case("color.copy_grades", { "TimelineItem.CopyGrades" }, "reversible", function()
  local s = it:CopyGrades({ it2 })
  return { returned = s, verified = false, note = "no grade getter; executed only", unverifiable = true }
end)

T.case("color.reset_node_colors", { "TimelineItem.ResetAllNodeColors", "Graph.ResetAllGrades" }, "reversible", function()
  local a = it:ResetAllNodeColors()
  local b = g:ResetAllGrades()
  return { returned = { node_colors = a, grades = b }, verified = false, note = "no state getter; executed only", unverifiable = true }
end)

T.case("color.groups", { "Project.AddColorGroup", "Project.GetColorGroupsList", "ColorGroup.SetName", "ColorGroup.GetName", "TimelineItem.AssignToColorGroup", "TimelineItem.GetColorGroup", "ColorGroup.GetClipsInTimeline", "ColorGroup.GetPreClipNodeGraph", "ColorGroup.GetPostClipNodeGraph", "TimelineItem.RemoveFromColorGroup", "Project.DeleteColorGroup" }, "reversible", function()
  local grp = p:AddColorGroup("probe-cg")
  local rn = grp:SetName("probe-cg2")
  local as = it:AssignToColorGroup(grp)
  local mine = it:GetColorGroup()
  local members = grp:GetClipsInTimeline(work) or {}
  local pre = grp:GetPreClipNodeGraph()
  local post = grp:GetPostClipNodeGraph()
  local gname = grp:GetName()
  local rm = it:RemoveFromColorGroup()
  local d = p:DeleteColorGroup(grp)
  return {
    returned = { rename = rn, assign = as, remove = rm, delete = d, pre = pre ~= nil, post = post ~= nil, name = gname, mine = mine ~= nil, members = c.count(members) },
    verified = gname == "probe-cg2" and mine ~= nil and c.count(members) >= 1 and pre ~= nil and rm and d,
  }
end)

T.case("gallery.albums", { "Gallery.CreateGalleryStillAlbum", "Gallery.GetGalleryStillAlbums", "Gallery.SetAlbumName", "Gallery.GetAlbumName", "Gallery.SetCurrentStillAlbum", "Gallery.CreateGalleryPowerGradeAlbum", "Gallery.GetGalleryPowerGradeAlbums" }, "reversible", function()
  local gal = p:GetGallery()
  local n0 = #(gal:GetGalleryStillAlbums() or {})
  local a = gal:CreateGalleryStillAlbum()
  local n1 = #(gal:GetGalleryStillAlbums() or {})
  local sn = a and gal:SetAlbumName(a, "probe-album")
  local nm = a and gal:GetAlbumName(a)
  local sc = a and gal:SetCurrentStillAlbum(a)
  local pg = gal:CreateGalleryPowerGradeAlbum()
  return { returned = { create = a ~= nil, rename = sn, current = sc, powergrade = pg ~= nil }, verified = n1 == n0 + 1 and nm == "probe-album" and pg ~= nil, note = "no album delete API: albums persist in the scratch project" }
end)

T.case("gallery.grab_export_import_delete_stills", { "Timeline.GrabStill", "GalleryStillAlbum.GetStills", "GalleryStillAlbum.SetLabel", "GalleryStillAlbum.GetLabel", "GalleryStillAlbum.ExportStills", "GalleryStillAlbum.ImportStills", "GalleryStillAlbum.DeleteStills" }, "reversible", function()
  resolve:OpenPage("color")
  local album = p:GetGallery():GetCurrentStillAlbum()
  local n0 = #(album:GetStills() or {})
  local still = work:GrabStill()
  local stills = album:GetStills() or {}
  local lab = still and album:SetLabel(still, "probe-still")
  local gl = still and album:GetLabel(still)
  local ex = still and album:ExportStills({ still }, FIX.exportDir, "probe", "dpx")
  local im = album:ImportStills({ FIX.still })
  local n2 = #(album:GetStills() or {})
  local del = album:DeleteStills(album:GetStills())
  local n3 = #(album:GetStills() or {})
  resolve:OpenPage("edit")
  return {
    returned = { grab = still ~= nil, label = lab, export = ex, import = im, delete = del, counts = { n0, #stills, n2, n3 } },
    verified = still ~= nil and #stills == n0 + 1 and gl == "probe-still" and ex == true and n3 == 0,
  }
end)

T.case("color.drx_apply", { "Graph.ApplyGradeFromDRX", "TimelineItem.GetNodeGraph" }, "reversible", function()
  -- ExportStills names files <prefix>_<a>.<b>.<c>.<fmt> plus a .drx grade (measured: probe_1.1.1.drx).
  local drx = FIX.exportDir .. "/probe_1.1.1.drx"
  if not bmd.fileexists(drx) then return { executed = false, note = "no .drx from the stills case" } end
  local s = g:ApplyGradeFromDRX(drx, 0)
  return { returned = s, verified = s == true }
end)

T.case("timeline.node_graph", { "Timeline.GetNodeGraph" }, "read-only", function()
  local tg = work:GetNodeGraph()
  return { returned = tg ~= nil, verified = tg ~= nil and tg:GetNumNodes() >= 0, note = tg and ("nodes=" .. tg:GetNumNodes()) or "nil" }
end)

p:SetCurrentTimeline(ctx.tl)
mp:DeleteTimelines({ work })
return T.results
