-- R2b.1b keyframes: animate TopLeftRed with a BezierSpline modifier.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local t = rr.core.assert(X.comp:FindTool("R2bKey"), "no R2bKey")
local r = t:AddModifier("TopLeftRed", "BezierSpline")
local o = t.TopLeftRed:GetConnectedOutput()
return { returned = r, connected_to = o and o:GetTool():GetAttrs().TOOLS_RegID or nil }
