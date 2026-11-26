-- R0.3 read-only: exact key names returned by settings/property getters (names only).
local c = rr.core
local function keys(t) local k = {}; for n in pairs(t or {}) do k[#k + 1] = tostring(n) end; table.sort(k); return k end
local p = c.project()
local tl = p:GetCurrentTimeline()
local out = { project_settings = keys(p:GetSettings()) }
if tl then
  out.timeline = tl:GetName()
  out.timeline_settings = keys(tl:GetSettings())
  local v = (tl:GetItemListInTrack("video", 1) or {})[1]
  local a = (tl:GetItemListInTrack("audio", 1) or {})[1]
  if v then out.video_item_properties = keys(v:GetProperties()); local m = v:GetMediaPoolItem(); if m then out.clip_properties = keys(m:GetClipProperty()) end end
  if a then out.audio_item_properties = keys(a:GetProperties()) end
end
return out
