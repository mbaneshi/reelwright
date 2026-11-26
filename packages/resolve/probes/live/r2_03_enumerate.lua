-- R2.3 enumerate tools in the composition.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
rr.core.assert(X.comp, "no comp")
local out = {}
for _, t in pairs(X.comp:GetToolList(false) or {}) do local a = t:GetAttrs(); out[#out + 1] = { name = a.TOOLS_Name, id = a.TOOLS_RegID } end
table.sort(out, function(a, b) return a.name < b.name end)
return out
