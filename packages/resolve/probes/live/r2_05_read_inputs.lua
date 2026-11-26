-- R2.5 read input values on MediaIn1 (scalar inputs only, first 15 by ID).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
c.assert(X.comp, "no comp")
local t = c.assert(X.comp:FindTool("MediaIn1"), "no MediaIn1")
local vals = {}
local n = 0
local ids = {}
for _, inp in pairs(t:GetInputList() or {}) do ids[#ids + 1] = inp:GetAttrs().INPS_ID end
table.sort(ids)
for _, id in ipairs(ids) do
  local ok, v = pcall(function() return t:GetInput(id) end)
  if ok and (type(v) == "number" or type(v) == "string" or type(v) == "boolean") then vals[id] = v; n = n + 1 end
  if n >= 15 then break end
end
return { inputs_total = #ids, scalar_sample = vals }
