-- R2.8 connect: Merge R2Merge (bg = MediaIn1, fg = R2Bg) -> MediaOut1. Read wiring back.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local comp = c.assert(X.comp, "no comp")
local mi = c.assert(comp:FindTool("MediaIn1"), "no MediaIn1")
local mo = c.assert(comp:FindTool("MediaOut1"), "no MediaOut1")
local bg = c.assert(comp:FindTool("R2Bg"), "no R2Bg")
local m = comp:FindTool("R2Merge")
if not m then
  comp:Lock()
  m = comp:AddTool("Merge", -32768, -32768)
  comp:Unlock()
  c.assert(m, "AddTool Merge returned nil")
  m:SetAttrs({ TOOLS_Name = "R2Merge" })
end
local r1 = m:ConnectInput("Background", mi)
local r2 = m:ConnectInput("Foreground", bg)
local r3 = mo:ConnectInput("Input", m)
local function src(tool, inp) local o = tool[inp] and tool[inp]:GetConnectedOutput(); return o and o:GetTool():GetAttrs().TOOLS_Name or nil end
return { returned = { bg = r1, fg = r2, out = r3 }, wiring = { merge_bg = src(m, "Background"), merge_fg = src(m, "Foreground"), mediaout_in = src(mo, "Input") } }
