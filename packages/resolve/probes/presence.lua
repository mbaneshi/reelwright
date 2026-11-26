-- PRESENT check (#107): for every documented Class.Method, is the method readable on a live
-- instance? Also a control (a made-up name must read as absent, or the check proves nothing) and
-- the userdata metatables, to catch undocumented methods. Read-only except ensuring a ColorGroup.
-- Expects global API = { [class] = { method, ... } }.
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "not in the scratch project")
local mp = p:GetMediaPool()
local tl = p:GetCurrentTimeline()
local item = (tl:GetItemListInTrack("video", 1) or {})[1]
local clips = mp:GetRootFolder():GetSubFolderList()[1]:GetClipList()
local gallery = p:GetGallery()
local groups = p:GetColorGroupsList() or {}
local group = groups[1] or p:AddColorGroup("probe-group")

local inst = {
  Resolve = resolve,
  ProjectManager = c.pm(),
  Project = p,
  MediaPool = mp,
  Folder = mp:GetRootFolder(),
  MediaPoolItem = clips[1],
  Timeline = tl,
  TimelineItem = item,
  Graph = item and item:GetNodeGraph(),
  Gallery = gallery,
  GalleryStillAlbum = gallery and gallery:GetCurrentStillAlbum(),
  ColorGroup = group,
  MediaStorage = resolve:GetMediaStorage(),
}

local out = { instances = {}, present = {}, control = {}, metatable = {} }
for cls, obj in pairs(inst) do
  out.instances[cls] = obj ~= nil
  if obj ~= nil then
    out.control[cls] = c.has(obj, "DefinitelyNotAResolveMethod")
    local mt = getmetatable(obj)
    if type(mt) == "table" then
      local keys = {}
      local idx = rawget(mt, "__index")
      if type(idx) == "table" then for k in pairs(idx) do keys[#keys + 1] = tostring(k) end end
      for k in pairs(mt) do keys[#keys + 1] = "mt:" .. tostring(k) end
      table.sort(keys)
      out.metatable[cls] = keys
    else
      out.metatable[cls] = type(mt)
    end
  end
end
for cls, methods in pairs(API) do
  local obj = inst[cls]
  out.present[cls] = {}
  for i = 1, #methods do
    local m = methods[i]
    if obj == nil then out.present[cls][m] = "no-instance"
    else out.present[cls][m] = c.has(obj, m) end
  end
end
return out
