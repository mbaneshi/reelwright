-- diagnostics: environment facts for the bridge and this core — versions, sandbox globals, the
-- forbidden list. Read-only, safe to call any time.
return function(rr)
  local c = rr.core
  local M = {}
  function M.env()
    local g = {}
    for _, n in ipairs({ "dofile", "loadfile", "loadstring", "require", "io", "os", "debug", "ffi", "jit", "bit", "setfenv" }) do g[n] = type(_G[n]) end
    local p = c.project()
    return {
      resolve = resolve:GetVersionString(), studio = resolve:IsStudio(), product = resolve:GetProductName(),
      page = resolve:GetCurrentPage(), project = p and p:GetName(), lua = _VERSION,
      jit = type(jit) == "table" and jit.version or nil, sandbox = g, forbidden = c.plain(c.FORBIDDEN),
      modules = (function() local m = {}; for k, v in pairs(rr) do if type(v) == "table" then m[#m + 1] = k end end; table.sort(m); return m end)(),
    }
  end
  return M
end
