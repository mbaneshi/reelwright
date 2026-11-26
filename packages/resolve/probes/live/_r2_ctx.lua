-- shared R2 context, loaded with dofile(...)(rr, SCRATCH). Refuses outside the scratch project and
-- outside timeline "r2-fusion". Returns p, tl, item (V1 item 1), comp (index 1 or nil).
return function(rr, SCRATCH)
  local c = rr.core
  local p = c.project()
  c.assert(p and p:GetName() == SCRATCH, "not in scratch project: " .. tostring(p and p:GetName()))
  local tl = p:GetCurrentTimeline()
  c.assert(tl and tl:GetName() == "r2-fusion", "current timeline is not r2-fusion: " .. tostring(tl and tl:GetName()))
  local item = (tl:GetItemListInTrack("video", 1) or {})[1]
  c.assert(item, "no V1 item")
  local comp = item:GetFusionCompCount() >= 1 and item:GetFusionCompByIndex(1) or nil
  return { p = p, tl = tl, item = item, comp = comp }
end
