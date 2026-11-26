-- R0.4 read-only: Fusion app object surface that does not touch UI. UIManager is never read
-- (rr.core.has refuses it); GetRegList is reduced to a count + class histogram.
local c = rr.core
local out = {}
local function try(name, f) local ok, v = pcall(f); out[name] = ok and v or ("ERR " .. tostring(v)) end
try("GetVersion", function() return c.plain(fusion:GetVersion()) end)
try("GetAppInfo", function() return c.plain(fusion:GetAppInfo()) end)
try("reglist_count", function() return c.count(fusion:GetRegList()) end)
try("has_methods", function()
  local h = {}
  for _, m in ipairs({ "GetCurrentComp", "GetCompList", "GetRegList", "GetRegAttrs", "GetToolList", "GetPrefs", "MapPath" }) do h[m] = c.has(fusion, m) end
  return h
end)
return out
