-- R2.10 Text+ node: create R2Text (TextPlus), set StyledText and Size, read back. Not wired.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local comp = c.assert(X.comp, "no comp")
local t = comp:FindTool("R2Text")
local created = false
if not t then
  comp:Lock()
  t = comp:AddTool("TextPlus", -32768, -32768)
  comp:Unlock()
  c.assert(t, "AddTool TextPlus returned nil")
  t:SetAttrs({ TOOLS_Name = "R2Text" })
  created = true
end
t:SetInput("StyledText", "R2 TEXT 21.1 FREE")
t:SetInput("Size", 0.12)
return { created = created, regid = t:GetAttrs().TOOLS_RegID, text = t:GetInput("StyledText"), size = t:GetInput("Size") }
