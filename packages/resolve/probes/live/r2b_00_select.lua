-- R2b.0 make r2-fusion current (scratch only); report its comp state.
local c = rr.core
local p = c.project()
c.assert(p and p:GetName() == SCRATCH, "not scratch")
local before = p:GetCurrentTimeline():GetName()
local t = c.assert(c.timeline_by_name("r2-fusion"), "r2-fusion missing")
local set = p:SetCurrentTimeline(t)
local item = t:GetItemListInTrack("video", 1)[1]
local comp = item:GetFusionCompByIndex(1)
local tools = {}
for _, x in pairs(comp:GetToolList(false) or {}) do tools[#tools + 1] = x:GetAttrs().TOOLS_Name end
table.sort(tools)
return { before = before, set = set, current = p:GetCurrentTimeline():GetName(), comps = item:GetFusionCompCount(), tools = tools }
