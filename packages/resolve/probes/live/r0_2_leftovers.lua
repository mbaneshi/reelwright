-- R0.2 read-only: leftovers from crash #2 (presets named rr-probe*, project rr-throwaway-107,
-- scratch project contents). Lists only; nothing is changed.
local c = rr.core
local function match(list)
  local hit = {}
  for _, v in pairs(list or {}) do
    local s = type(v) == "table" and (v.Name or v.name or "") or tostring(v)
    if s:find("rr%-") or s:find("probe") then hit[#hit + 1] = s end
  end
  return hit
end
local pm = c.pm()
local p = c.project()
local out = {
  layout = match(resolve:GetLayoutPresetList()),
  keyboard = match(resolve:GetKeyboardPresetList()),
  user_prefs = match(resolve:GetUserPreferencesPresetList()),
  burnin = match(resolve:GetBurnInPresetList()),
  render = match(p:GetRenderPresetList()),
  project_settings = match(p:GetProjectSettingsPresetList()),
  projects = match(pm:GetProjectListInCurrentFolder()),
  project_folders = match(pm:GetFolderListInCurrentFolder()),
  render_jobs = #(p:GetRenderJobList() or {}),
  color_groups = c.count(p:GetColorGroupsList()),
  albums = #(p:GetGallery():GetGalleryStillAlbums() or {}),
}
local tls = {}
for i = 1, p:GetTimelineCount() do tls[i] = p:GetTimelineByIndex(i):GetName() end
out.timelines = tls
local bins = {}
for _, f in ipairs(p:GetMediaPool():GetRootFolder():GetSubFolderList() or {}) do bins[#bins + 1] = f:GetName() .. "(" .. #(f:GetClipList() or {}) .. ")" end
out.bins = bins
return out
