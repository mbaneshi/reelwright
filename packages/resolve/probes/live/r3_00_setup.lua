-- R3.0 (mutation, scratch only): save; duplicate probe-main -> r3-audio (or reuse); make it current.
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "not in scratch project: " .. tostring(p and p:GetName()))
local saved = c.pm():SaveProject()
local t = c.timeline_by_name("r3-audio")
local created = false
if not t then
  local base = c.assert(c.timeline_by_name("probe-main"), "probe-main missing")
  p:SetCurrentTimeline(base)
  t = base:DuplicateTimeline("r3-audio")
  created = t ~= nil
end
p:SetCurrentTimeline(t)
local cur = p:GetCurrentTimeline()
local a = {}
for i, it in ipairs(cur:GetItemListInTrack("audio", 1) or {}) do a[i] = it:GetName() end
return { saved = saved, created = created, current = cur:GetName(), a1 = a }
