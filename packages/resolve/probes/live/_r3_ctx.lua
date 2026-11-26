-- shared R3 context: scratch project, timeline r3-audio, A1 item 1.
return function(rr, SCRATCH)
  local c = rr.core
  local p = c.project()
  c.assert(p and p:GetName() == SCRATCH, "not in scratch project: " .. tostring(p and p:GetName()))
  local tl = p:GetCurrentTimeline()
  c.assert(tl and tl:GetName() == "r3-audio", "current timeline is not r3-audio: " .. tostring(tl and tl:GetName()))
  local a = (tl:GetItemListInTrack("audio", 1) or {})[1]
  c.assert(a, "no A1 item")
  return { p = p, tl = tl, a = a }
end
