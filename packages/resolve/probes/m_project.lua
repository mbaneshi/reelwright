-- Application, ProjectManager and Project-level mutations (#107). Anything that would change the
-- user's environment beyond a named, deleted-again "rr-probe" preset is left out on purpose and
-- recorded as not tested (Quit, CloseProject, SetCurrentDatabase, Load* of user/keyboard presets,
-- SetHighPriority, DisableBackgroundTasksForCurrentResolveSession, cloud projects).
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local pm, p = ctx.pm, ctx.p
local X = FIX.exportDir

T.case("app.pages", { "Resolve.OpenPage", "Resolve.GetCurrentPage" }, "reversible", function()
  local seen = {}
  local all = true
  for _, pg in ipairs({ "media", "cut", "edit", "fusion", "color", "fairlight", "deliver", "photo" }) do
    local s = resolve:OpenPage(pg)
    local cur = resolve:GetCurrentPage()
    seen[pg] = { set = s, now = cur }
    if cur ~= pg then all = false end
  end
  resolve:OpenPage("edit")
  return { returned = seen, verified = all, cleanup = resolve:GetCurrentPage() == "edit" }
end)

T.case("app.product_version", { "Resolve.GetProductName", "Resolve.GetVersion", "Resolve.GetVersionString", "Resolve.IsStudio" }, "read-only", function()
  return { returned = { name = resolve:GetProductName(), v = resolve:GetVersion(), s = resolve:GetVersionString(), studio = resolve:IsStudio() }, verified = resolve:GetVersionString() == "21.1.0.17" and resolve:IsStudio() == false }
end)

T.case("app.keyframe_mode", { "Resolve.SetKeyframeMode", "Resolve.GetKeyframeMode" }, "reversible", function()
  local before = resolve:GetKeyframeMode()
  local s = resolve:SetKeyframeMode(resolve.KEYFRAME_MODE_COLOR)
  local now = resolve:GetKeyframeMode()
  if before ~= nil then resolve:SetKeyframeMode(before) else resolve:SetKeyframeMode(resolve.KEYFRAME_MODE_ALL) end
  return { returned = { set = s, before = before, now = now }, verified = now == resolve.KEYFRAME_MODE_COLOR }
end)

T.case("app.layout_presets", { "Resolve.SaveLayoutPreset", "Resolve.ExportLayoutPreset", "Resolve.ImportLayoutPreset", "Resolve.UpdateLayoutPreset", "Resolve.DeleteLayoutPreset" }, "reversible", function()
  local s = resolve:SaveLayoutPreset("rr-probe")
  local u = resolve:UpdateLayoutPreset("rr-probe")
  local path = X .. "/rr-probe.layout"
  local e = resolve:ExportLayoutPreset("rr-probe", path)
  local i = resolve:ImportLayoutPreset(path, "rr-probe-imported")
  local d1 = resolve:DeleteLayoutPreset("rr-probe")
  local d2 = resolve:DeleteLayoutPreset("rr-probe-imported")
  return { returned = { save = s, update = u, export = e, import = i, del = d1, del2 = d2 }, verified = s and e and bmd.fileexists(path) and i and d1 and d2, note = "Load not tested: would change the user's UI layout" }
end)

T.case("app.render_presets_io", { "Resolve.ExportRenderPreset", "Resolve.ImportRenderPreset", "Project.SaveAsNewRenderPreset", "Project.DeleteRenderPreset", "Project.GetRenderPresetList" }, "reversible", function()
  local s = p:SaveAsNewRenderPreset("rr-probe-render")
  local path = X .. "/rr-probe-render.xml"
  local e = resolve:ExportRenderPreset("rr-probe-render", path)
  local d = p:DeleteRenderPreset("rr-probe-render")
  local i = resolve:ImportRenderPreset(path)
  local list = p:GetRenderPresetList() or {}
  local back = false
  for _, n in ipairs(list) do if n == "rr-probe-render" then back = true end end
  p:DeleteRenderPreset("rr-probe-render")
  return { returned = { save = s, export = e, delete = d, import = i }, verified = s and e and bmd.fileexists(path) and d and i and back }
end)

T.case("app.burnin_presets_io", { "Resolve.ExportBurnInPreset", "Resolve.ImportBurnInPreset", "Resolve.DeleteBurnInPreset" }, "reversible", function()
  local path = X .. "/rr-probe-burnin.xml"
  local e = resolve:ExportBurnInPreset("Default", path)
  local i = e and resolve:ImportBurnInPreset(path)
  return { returned = { export = e, import = i }, verified = e == true and bmd.fileexists(path), note = "no burn-in list getter; import not verifiable" }
end)

T.case("app.keyboard_presets_21_1", { "Resolve.GetCurrentKeyboardPreset", "Resolve.GetKeyboardPresetList", "Resolve.ExportKeyboardPreset", "Resolve.ImportKeyboardPreset", "Resolve.DeleteKeyboardPreset" }, "reversible", function()
  local cur = resolve:GetCurrentKeyboardPreset()
  local path = X .. "/rr-probe.keyboard"
  local e = resolve:ExportKeyboardPreset(cur, path)
  local i = resolve:ImportKeyboardPreset(path, "rr-probe-kb")
  local list = resolve:GetKeyboardPresetList() or {}
  local has = false
  for _, n in pairs(list) do if n == "rr-probe-kb" then has = true end end
  local d = resolve:DeleteKeyboardPreset("rr-probe-kb")
  return { returned = { current = cur, export = e, import = i, delete = d, n = c.count(list) }, verified = e and bmd.fileexists(path) and i and has and d, note = "Load not tested: would change the user's shortcuts" }
end)

T.case("app.user_prefs_presets", { "Resolve.SaveUserPreferencesPreset", "Resolve.ExportUserPreferencesPreset", "Resolve.DeleteUserPreferencesPreset", "Resolve.GetUserPreferencesPresetList" }, "reversible", function()
  if not c.has(resolve, "SaveUserPreferencesPreset") then return { executed = false, note = "absent" } end
  local s = resolve:SaveUserPreferencesPreset("rr-probe-prefs")
  local path = X .. "/rr-probe.prefs"
  local e = resolve:ExportUserPreferencesPreset("rr-probe-prefs", path)
  local d = resolve:DeleteUserPreferencesPreset("rr-probe-prefs")
  return { returned = { save = s, export = e, delete = d }, verified = s and e and bmd.fileexists(path) and d, note = "Load not tested: would change the user's preferences" }
end)

T.case("app.fusion_object", { "Resolve.Fusion" }, "read-only", function()
  local f = resolve:Fusion()
  return { returned = f ~= nil, verified = f ~= nil, note = "the object only; UIManager on it is forbidden on Free" }
end)

T.case("pm.project_folders", { "ProjectManager.CreateFolder", "ProjectManager.OpenFolder", "ProjectManager.GetCurrentFolder", "ProjectManager.GotoParentFolder", "ProjectManager.GotoRootFolder", "ProjectManager.DeleteFolder", "ProjectManager.GetFolderListInCurrentFolder" }, "reversible", function()
  pm:GotoRootFolder()
  local cf = pm:CreateFolder("rr-probe-folder")
  local o = pm:OpenFolder("rr-probe-folder")
  local inside = pm:GetCurrentFolder()
  local up = pm:GotoParentFolder()
  local d = pm:DeleteFolder("rr-probe-folder")
  local still = false
  for _, n in ipairs(pm:GetFolderListInCurrentFolder() or {}) do if n == "rr-probe-folder" then still = true end end
  return { returned = { create = cf, open = o, parent = up, delete = d }, verified = cf and o and inside == "rr-probe-folder" and d and not still }
end)

T.case("pm.export_import_delete_project", { "ProjectManager.ExportProject", "ProjectManager.ImportProject", "ProjectManager.DeleteProject", "ProjectManager.GetProjectListInCurrentFolder" }, "destructive", function()
  pm:SaveProject()
  local path = X .. "/rr-scratch-107.drp"
  local e = pm:ExportProject(SCRATCH, path, false)
  local i = pm:ImportProject(path, "rr-imported-107")
  local listed = false
  for _, n in ipairs(pm:GetProjectListInCurrentFolder() or {}) do if n == "rr-imported-107" then listed = true end end
  local d = pm:DeleteProject("rr-imported-107")
  return { returned = { export = e, import = i, delete = d }, verified = e and bmd.fileexists(path) and i and listed and d }
end)

-- CRASH HAZARD (measured 2026-10-01, 21.1.0.17 Free): CreateProject -> LoadProject(back) ->
-- DeleteProject(the one just left), all in one request, crashed Resolve (SIGSEGV in
-- ProjectManager::UiProjectManagerBinView, right after "Deleting project ... took 52 ms").
-- The switch is now split from the delete: this case only creates and switches back; the
-- throwaway is deleted by the next case, in its own request.
T.case("pm.create_load_project", { "ProjectManager.CreateProject", "ProjectManager.LoadProject", "ProjectManager.SaveProject" }, "reversible", function()
  pm:SaveProject()
  local np = pm:CreateProject("rr-throwaway-107")
  local switched = np ~= nil and pm:GetCurrentProject():GetName() == "rr-throwaway-107"
  local back = pm:LoadProject(SCRATCH)
  return { returned = { create = np ~= nil, load = back ~= nil }, verified = switched and back ~= nil and pm:GetCurrentProject():GetName() == SCRATCH, note = "the bridge survives project switches" }
end)

T.case("pm.delete_project_later_request", { "ProjectManager.DeleteProject" }, "destructive", function()
  local d = pm:DeleteProject("rr-throwaway-107")
  local still = false
  for _, n in ipairs(pm:GetProjectListInCurrentFolder() or {}) do if n == "rr-throwaway-107" then still = true end end
  return { returned = d, verified = d == true and not still, note = "separate request from the project switch (see crash hazard above)" }
end)

T.case("project.rename", { "Project.SetName", "Project.GetName" }, "reversible", function()
  local s = p:SetName("rr-scratch-107-renamed")
  local n = p:GetName()
  p:SetName(SCRATCH)
  return { returned = s, verified = n == "rr-scratch-107-renamed", cleanup = p:GetName() == SCRATCH }
end)

T.case("project.settings_canonical", { "Project.SetSettings", "Project.GetSettings" }, "reversible", function()
  local all = p:GetSettings() or {}
  local before = all.timelinePlaybackFrameRate
  local s1 = p:SetSettings({ videoMonitorFormat = all.videoMonitorFormat })
  local s2 = p:SetSettings({ colorScienceMode = "davinciYRGBColorManagedv2" })
  local cs = (p:GetSettings() or {}).colorScienceMode
  p:SetSettings({ colorScienceMode = all.colorScienceMode })
  return { returned = { same_value = s1, color_science = s2, now = cs, before = all.colorScienceMode, keys = c.count(all) }, verified = s2 == true and cs == "davinciYRGBColorManagedv2" }
end)

T.case("project.settings_deprecated", { "Project.SetSetting", "Project.GetSetting" }, "reversible", function()
  local before = p:GetSetting("colorScienceMode")
  local s = p:SetSetting("colorScienceMode", "davinciYRGBColorManagedv2")
  local now = p:GetSetting("colorScienceMode")
  p:SetSetting("colorScienceMode", before)
  return { returned = { set = s, before = before, now = now }, verified = now == "davinciYRGBColorManagedv2" }
end)

T.case("project.settings_presets_21_1", { "Project.SaveCurrentProjectSettingsAsNewPreset", "Project.GetProjectSettingsPresetList", "Project.ExportProjectSettingsPreset", "Project.ImportProjectSettingsPreset", "Project.UpdateProjectSettingsPreset", "Project.SetProjectSettingsPreset", "Project.DeleteProjectSettingsPreset" }, "reversible", function()
  local s = p:SaveCurrentProjectSettingsAsNewPreset("rr-probe-ps")
  local list = p:GetProjectSettingsPresetList() or {}
  local has = false
  for _, x in pairs(list) do if x == "rr-probe-ps" or (type(x) == "table" and x.Name == "rr-probe-ps") then has = true end end
  local u = p:UpdateProjectSettingsPreset("rr-probe-ps")
  local path = X .. "/rr-probe-ps.preset"
  local e = p:ExportProjectSettingsPreset("rr-probe-ps", path)
  local set = p:SetProjectSettingsPreset("rr-probe-ps")
  local d = p:DeleteProjectSettingsPreset("rr-probe-ps")
  local i = p:ImportProjectSettingsPreset(path, "rr-probe-ps2")
  local d2 = p:DeleteProjectSettingsPreset("rr-probe-ps2")
  return { returned = { save = s, update = u, export = e, set = set, delete = d, import = i, delete2 = d2, sample = list[1] }, verified = s and has and e and bmd.fileexists(path) and d and i and d2 }
end)

T.case("project.export_frame_as_still", { "Project.ExportCurrentFrameAsStill" }, "reversible", function()
  resolve:OpenPage("color")
  local path = X .. "/rr-frame.png"
  local s = p:ExportCurrentFrameAsStill(path)
  resolve:OpenPage("edit")
  return { returned = s, verified = s == true and bmd.fileexists(path), note = "needs the Color page open" }
end)

T.case("project.burnin_load", { "Project.LoadBurnInPreset" }, "reversible", function()
  local s = p:LoadBurnInPreset("Default")
  return { returned = s, verified = false, unverifiable = true, note = "no burn-in state getter" }
end)

T.case("project.unique_id_and_mediapool", { "Project.GetUniqueId", "Project.GetMediaPool", "Project.GetGallery", "Resolve.GetCurrentProject", "Resolve.GetCurrentTimeline", "Resolve.GetMediaPool", "Resolve.GetGallery" }, "read-only", function()
  local r = { id = p:GetUniqueId() }
  for _, m in ipairs({ "GetCurrentProject", "GetCurrentTimeline", "GetMediaPool", "GetGallery" }) do
    local x = c.call(resolve, m)
    r[m] = x.ok and x.value ~= nil
  end
  return { returned = r, verified = r.id ~= nil and r.GetCurrentProject and r.GetCurrentTimeline and r.GetMediaPool and r.GetGallery, note = "21.1 resolve.* shortcuts" }
end)

return T.results
