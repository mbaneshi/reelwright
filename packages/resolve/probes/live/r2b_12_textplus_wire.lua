-- R2b.5 Text+ wired to output: R2TextMerge (bg = R2Merge, fg = R2Text) -> MediaOut1; big white text.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local comp = X.comp
local txt = c.assert(comp:FindTool("R2Text"), "no R2Text")
local m1 = c.assert(comp:FindTool("R2Merge"), "no R2Merge")
local mo = c.assert(comp:FindTool("MediaOut1"), "no MediaOut1")
local m = comp:FindTool("R2TextMerge")
if not m then comp:Lock(); m = comp:AddTool("Merge", -32768, -32768); comp:Unlock(); c.assert(m, "AddTool Merge nil"); m:SetAttrs({ TOOLS_Name = "R2TextMerge" }) end
txt:SetInput("StyledText", "R2B TEXT")
txt:SetInput("Size", 0.2)
local a = m:ConnectInput("Background", m1)
local b = m:ConnectInput("Foreground", txt)
local o = mo:ConnectInput("Input", m)
local function src(tool, inp) local x = tool[inp] and tool[inp]:GetConnectedOutput(); return x and x:GetTool():GetAttrs().TOOLS_Name end
return { returned = { bg = a, fg = b, out = o }, wiring = { mediaout = src(mo, "Input"), bg = src(m, "Background"), fg = src(m, "Foreground") }, text = txt:GetInput("StyledText"), size = txt:GetInput("Size") }
