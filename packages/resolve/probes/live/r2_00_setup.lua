-- R2.0 (mutation, scratch only): save; duplicate probe-main -> r2-fusion (or reuse); make it current.
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "not in scratch project: " .. tostring(p and p:GetName()))
local saved = c.pm():SaveProject()
local t = c.timeline_by_name("r2-fusion")
local created = false
if not t then
  local base = c.timeline_by_name("probe-main")
  c.assert(base, "probe-main missing")
  p:SetCurrentTimeline(base)
  t = base:DuplicateTimeline("r2-fusion")
  created = t ~= nil
end
local set = p:SetCurrentTimeline(t)
local cur = p:GetCurrentTimeline()
local items = {}
for i, it in ipairs(cur:GetItemListInTrack("video", 1) or {}) do items[i] = { name = it:GetName(), comps = it:GetFusionCompCount() } end
return { saved = saved, created = created, set = set, current = cur:GetName(), v1 = items }
