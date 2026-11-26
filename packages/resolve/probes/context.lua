-- Shared probe context (#107): the live objects every probe works on, all inside the scratch
-- project. dofile'd chunks see _G, not the request's env, so it is a function of (rr, scratch).
-- Refuses to run outside the scratch project.
return function(rr, SCRATCH)
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "not in the scratch project: " .. tostring(p and p:GetName()))
local mp = p:GetMediaPool()
local root = mp:GetRootFolder()
local bin = (root:GetSubFolderList() or {})[1]
local clips = bin and bin:GetClipList() or {}
local byname = {}
for i = 1, #clips do byname[clips[i]:GetName()] = clips[i] end
local tl = p:GetCurrentTimeline()
local item = tl and (tl:GetItemListInTrack("video", 1) or {})[1]
local gallery = p:GetGallery()
local groups = p:GetColorGroupsList() or {}
return {
  pm = c.pm(), p = p, mp = mp, root = root, bin = bin, clips = byname,
  clip = byname["clip-a-1080x1920-30p-6s.mov"], tl = tl, item = item,
  graph = item and item:GetNodeGraph(), gallery = gallery,
  album = gallery and gallery:GetCurrentStillAlbum(), group = groups[1],
  storage = resolve:GetMediaStorage(),
}
end
