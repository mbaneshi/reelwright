-- R4-A.0 make r3-audio current; report A1 item state and the current page.
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "not scratch")
local t = c.assert(c.timeline_by_name("r3-audio"), "r3-audio missing")
local set = p:SetCurrentTimeline(t)
local a = t:GetItemListInTrack("audio", 1)[1]
return { set = set, current = p:GetCurrentTimeline():GetName(), page = resolve:GetCurrentPage(), item = a:GetName(), volume = a:GetProperties().AudioVolume, start = a:GetStart(), ["end"] = a:GetEnd(), tl_start = t:GetStartFrame() }
