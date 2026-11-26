-- R2.2 composition surface: attribute keys and presence of the methods R2 uses. Render, Execute,
-- RunScript, AskUser and anything UI-related are deliberately NOT read.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
c.assert(X.comp, "no comp")
local attrs = {}
for k in pairs(X.comp:GetAttrs() or {}) do attrs[#attrs + 1] = k end
table.sort(attrs)
local has = {}
for _, m in ipairs({ "AddTool", "FindTool", "FindToolByID", "GetToolList", "Lock", "Unlock", "StartUndo", "EndUndo", "GetAttrs", "SetAttrs", "Save", "Copy", "Paste", "GetPrevKeyTime", "GetNextKeyTime" }) do has[m] = c.has(X.comp, m) end
has.__control = c.has(X.comp, "DefinitelyNotAFusionMethod")
return { attr_keys = attrs, has = has }
