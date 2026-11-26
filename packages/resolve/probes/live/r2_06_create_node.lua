-- R2.6 create a node: Background tool, named R2Bg (idempotent: reuses if present).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
c.assert(X.comp, "no comp")
local before = c.count(X.comp:GetToolList(false))
local bg = X.comp:FindTool("R2Bg")
local created = false
if not bg then
  X.comp:Lock()
  bg = X.comp:AddTool("Background", -32768, -32768)
  X.comp:Unlock()
  if bg then bg:SetAttrs({ TOOLS_Name = "R2Bg" }); created = true end
end
local after = c.count(X.comp:GetToolList(false))
local found = X.comp:FindTool("R2Bg")
return { created = created, returned = bg ~= nil, before = before, after = after, found_by_name = found ~= nil, regid = found and found:GetAttrs().TOOLS_RegID }
