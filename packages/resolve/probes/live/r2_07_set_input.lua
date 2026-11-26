-- R2.7 change inputs on R2Bg and read back: colour (TopLeftRed/Green/Blue/Alpha).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local bg = c.assert(X.comp and X.comp:FindTool("R2Bg"), "no R2Bg")
local before = { r = bg:GetInput("TopLeftRed"), g = bg:GetInput("TopLeftGreen"), b = bg:GetInput("TopLeftBlue"), a = bg:GetInput("TopLeftAlpha") }
bg:SetInput("TopLeftRed", 0.25)
bg:SetInput("TopLeftGreen", 0.5)
bg:SetInput("TopLeftBlue", 0.75)
bg:SetInput("TopLeftAlpha", 1.0)
local after = { r = bg:GetInput("TopLeftRed"), g = bg:GetInput("TopLeftGreen"), b = bg:GetInput("TopLeftBlue"), a = bg:GetInput("TopLeftAlpha") }
return { before = before, after = after }
