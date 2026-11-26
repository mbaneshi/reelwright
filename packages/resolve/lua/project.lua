-- project: pages, settings, project-settings presets (21.1) and project switching.
-- Verified on Free 21.1.0.17 (see capabilities/registry.json).
return function(rr)
  local c = rr.core
  local M = {}

  function M.open_page(page)
    return c.mutate({
      read = function() return { page = resolve:GetCurrentPage() } end,
      plan = function(b) return { from = b.page, to = page } end,
      apply = function() return resolve:OpenPage(page) end,
      check = function(_, a) return a.page == page end,
    }, { apply = true })
  end

  -- settings: { key = value, ... } (strings, as Resolve stores them). Canonical SetSettings.
  function M.set_settings(settings, opts)
    local p = c.project()
    return c.mutate({
      read = function()
        local all = p:GetSettings() or {}
        local sub = {}
        for k in pairs(settings) do sub[k] = all[k] end
        return sub
      end,
      plan = function(b) return { before = b, after = settings } end,
      apply = function() return p:SetSettings(settings) end,
      check = function(_, a) for k, v in pairs(settings) do if tostring(a[k]) ~= tostring(v) then return false end end return true end,
    }, opts)
  end

  function M.save() return c.pm():SaveProject() end

  -- Switch project (saves the current one first). Never delete a project in the same request as
  -- a switch: that crashed 21.1.0.17 (HAZARD in the registry).
  function M.load(name, opts)
    local pm = c.pm()
    return c.mutate({
      read = function() return { project = pm:GetCurrentProject():GetName() } end,
      plan = function(b) return { from = b.project, to = name, saves_current = true } end,
      apply = function() pm:SaveProject(); return pm:LoadProject(name) ~= nil end,
      check = function(_, a) return a.project == name end,
    }, opts)
  end

  function M.settings_preset_save(name, opts)
    local p = c.project()
    return c.mutate({
      read = function() return { presets = c.plain(p:GetProjectSettingsPresetList()) } end,
      apply = function() return p:SaveCurrentProjectSettingsAsNewPreset(name) end,
      check = function(_, a) for _, x in pairs(a.presets or {}) do if x == name or (type(x) == "table" and x.Name == name) then return true end end return false end,
    }, opts)
  end

  return M
end
