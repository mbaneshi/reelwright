-- rr: the Resolve Free automation core (#107). Loaded inside Resolve's Lua 5.1 sandbox, where
-- `require` is nil, so modules are plain files pulled in with dofile:
--   local rr = dofile("<dir>/rr.lua")("<dir>")
-- Each module file returns function(rr) -> table and may use the modules loaded before it.
-- `resolve` and `fusion` are the bridge's injected globals.
local MODULES = {
  "core", "json", "inspect", "project", "timeline", "media_pool", "markers",
  "items", "render", "fusion_comp", "fusion_kit", "color", "audio", "diagnostics",
}

return function(dir)
  local rr = { dir = dir }
  for i = 1, #MODULES do
    local name = MODULES[i]
    local path = dir .. "/" .. name .. ".lua"
    if bmd.fileexists(path) then
      local mod = dofile(path)
      rr[name] = mod(rr)
    end
  end
  return rr
end
