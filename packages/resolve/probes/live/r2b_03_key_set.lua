-- R2b.1c keyframes: two values at two frames via SetInput(id, value, time).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local t = rr.core.assert(X.comp:FindTool("R2bKey"), "no R2bKey")
local a = t:SetInput("TopLeftRed", 0.1, 0)
local b = t:SetInput("TopLeftRed", 0.9, 30)
return { set0 = a, set30 = b }
