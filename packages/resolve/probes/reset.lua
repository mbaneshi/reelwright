-- Empties the scratch project (timelines, clips, bins) so every probe run starts from the same
-- state. Refuses outside SCRATCH: this is the one deliberately destructive probe.
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "reset refused: not in the scratch project")
local mp = p:GetMediaPool()
local root = mp:GetRootFolder()
local tls = {}
for i = 1, p:GetTimelineCount() do tls[#tls + 1] = p:GetTimelineByIndex(i) end
local out = { timelines = #tls }
if #tls > 0 then out.del_timelines = mp:DeleteTimelines(tls) end
local clips = root:GetClipList() or {}
if #clips > 0 then out.del_root_clips = mp:DeleteClips(clips) end
local subs = root:GetSubFolderList() or {}
out.bins = #subs
if #subs > 0 then out.del_bins = mp:DeleteFolders(subs) end
local groups = p:GetColorGroupsList() or {}
for i = 1, #groups do p:DeleteColorGroup(groups[i]) end
mp:SetCurrentFolder(root)
out.left = { timelines = p:GetTimelineCount(), clips = #(root:GetClipList() or {}), bins = #(root:GetSubFolderList() or {}) }
return out
