-- Scratch fixture state for probes (#107). Runs only in the project named SCRATCH; refuses
-- anywhere else so a probe can never mutate a real editing project. Idempotent.
-- Expects globals: SCRATCH (project name), FIX (fixture paths table).
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "not in the scratch project: " .. tostring(p and p:GetName()))
local mp = p:GetMediaPool()
local root = mp:GetRootFolder()
local out = { project = p:GetName() }

local function sub(name)
  local subs = root:GetSubFolderList() or {}
  for i = 1, #subs do if subs[i]:GetName() == name then return subs[i] end end
  return mp:AddSubFolder(root, name)
end

local bin = sub("fixtures")
mp:SetCurrentFolder(bin)
local clips = bin:GetClipList() or {}
out.forms = {}
if #clips == 0 then
  -- Canonical (README) form first; on 21.1.0.17 Free Lua it returns nil, so fall back and record it.
  local got = mp:ImportMedia({ { FilePath = FIX.clipA }, { FilePath = FIX.clipB }, { FilePath = FIX.tone }, { FilePath = FIX.still } })
  out.forms.ImportMedia_dict = got ~= nil and #got or 0
  if not got or #got == 0 then
    got = mp:ImportMedia({ FIX.clipA, FIX.clipB, FIX.tone, FIX.still })
    out.forms.ImportMedia_paths = got ~= nil and #got or 0
  end
  clips = bin:GetClipList() or {}
end
out.clips = {}
for i = 1, #clips do out.clips[#out.clips + 1] = clips[i]:GetName() end

local tl
for i = 1, p:GetTimelineCount() do
  local t = p:GetTimelineByIndex(i)
  if t:GetName() == "probe-main" then tl = t end
end
if not tl then
  local vids = {}
  for i = 1, #clips do
    if clips[i]:GetName():match("^clip%-") then vids[#vids + 1] = clips[i] end
  end
  table.sort(vids, function(a, b) return a:GetName() < b:GetName() end)
  local infos = {}
  for i = 1, #vids do infos[i] = { mediaPoolItem = vids[i] } end
  tl = mp:CreateTimelineFromClips("probe-main", infos)
  out.forms.CreateTimelineFromClips_dict = tl ~= nil
  if not tl then
    tl = mp:CreateTimelineFromClips("probe-main", vids)
    out.forms.CreateTimelineFromClips_list = tl ~= nil
  end
end
c.assert(tl, "could not create probe-main")
p:SetCurrentTimeline(tl)
out.timeline = tl:GetName()
out.items_v1 = #(tl:GetItemListInTrack("video", 1) or {})
out.settings = { w = tl:GetSetting("timelineResolutionWidth"), h = tl:GetSetting("timelineResolutionHeight"), fps = tl:GetSetting("timelineFrameRate") }
return out
