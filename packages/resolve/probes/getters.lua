-- EXECUTED check for read-only methods (#107). Expects CLASS and METHODS (names). Zero-arg
-- methods are called bare; the ones that need arguments get them from ARGS below.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local inst = {
  Resolve = resolve, ProjectManager = ctx.pm, Project = ctx.p, MediaPool = ctx.mp, Folder = ctx.root,
  MediaPoolItem = ctx.clip, Timeline = ctx.tl, TimelineItem = ctx.item, Graph = ctx.graph,
  Gallery = ctx.gallery, GalleryStillAlbum = ctx.album, ColorGroup = ctx.group, MediaStorage = ctx.storage,
}
local ARGS = {
  ["ProjectManager.GetProjectLastModifiedTime"] = function() return { SCRATCH } end,
  ["Project.GetTimelineByIndex"] = function() return { 1 } end,
  ["Project.GetRenderJobStatus"] = function() return { "no-such-job" } end,
  ["Project.GetRenderCodecs"] = function() return { "mp4" } end,
  ["Project.GetAudioRenderCodecs"] = function() return { "wav" } end,
  ["MediaPool.GetClipMatteList"] = function() return { ctx.clip } end,
  ["MediaPool.GetTimelineMatteList"] = function() return { ctx.root } end,
  ["MediaPoolItem.GetMarkerByCustomData"] = function() return { "probe" } end,
  ["MediaPoolItem.GetMarkerCustomData"] = function() return { 0 } end,
  ["Timeline.GetTrackCount"] = function() return { "video" } end,
  ["Timeline.GetItemListInTrack"] = function() return { "video", 1 } end,
  ["Timeline.GetMarkerByCustomData"] = function() return { "probe" } end,
  ["Timeline.GetMarkerCustomData"] = function() return { 0 } end,
  ["Timeline.GetTrackSubType"] = function() return { "audio", 1 } end,
  ["Timeline.GetIsTrackEnabled"] = function() return { "video", 1 } end,
  ["Timeline.GetIsTrackLocked"] = function() return { "video", 1 } end,
  ["Timeline.GetTrackName"] = function() return { "video", 1 } end,
  ["Timeline.GetVoiceIsolationState"] = function() return { 1 } end,
  ["TimelineItem.GetFusionCompByIndex"] = function() return { 1 } end,
  ["TimelineItem.GetFusionCompByName"] = function() return { "Composition 1" } end,
  ["TimelineItem.GetMarkerByCustomData"] = function() return { "probe" } end,
  ["TimelineItem.GetMarkerCustomData"] = function() return { 0 } end,
  ["TimelineItem.GetVersionNameList"] = function() return { 0 } end,
  ["TimelineItem.GetTakeByIndex"] = function() return { 1 } end,
  ["Gallery.GetAlbumName"] = function() return { ctx.album } end,
  ["GalleryStillAlbum.GetLabel"] = function() local s = ctx.album and ctx.album:GetStills() or {}; return { s[1] } end,
  ["Graph.GetLUT"] = function() return { 1 } end,
  ["Graph.GetNodeCacheMode"] = function() return { 1 } end,
  ["Graph.GetNodeLabel"] = function() return { 1 } end,
  ["Graph.GetToolsInNode"] = function() return { 1 } end,
  ["MediaStorage.GetSubFolderList"] = function() return { FIX.renderDir:match("^(.*)/") } end,
  ["MediaStorage.GetFileList"] = function() return { FIX.renderDir:match("^(.*)/") } end,
}
local function summary(v)
  local t = type(v)
  if t == "table" then return { type = "table", n = c.count(v), sample = c.plain(v, 2) } end
  if t == "userdata" then return { type = "userdata" } end
  return { type = t, value = v }
end
local obj = inst[CLASS]
local out = {}
for i = 1, #METHODS do
  local m = METHODS[i]
  local key = CLASS .. "." .. m
  local args = ARGS[key] and ARGS[key]() or {}
  local r = c.call(obj, m, unpack(args))
  local s = r.ok and summary(r.value) or nil
  -- keep payloads small: big tables keep only their size
  if s and s.type == "table" and s.n > 12 then s.sample = nil end
  out[m] = { ok = r.ok, error = r.error, result = s, args = #args }
end
return out
