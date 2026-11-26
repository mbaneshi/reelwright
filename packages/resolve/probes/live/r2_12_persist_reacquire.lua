-- R2.12 persistence across requests: re-acquire comp from the timeline item and re-read the graph.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local comp = c.assert(X.comp, "no comp after save")
local names = {}
for _, t in pairs(comp:GetToolList(false) or {}) do names[#names + 1] = t:GetAttrs().TOOLS_Name end
table.sort(names)
local bg = comp:FindTool("R2Bg")
local txt = comp:FindTool("R2Text")
local mo = comp:FindTool("MediaOut1")
local o = mo and mo.Input:GetConnectedOutput()
return { comps = X.item:GetFusionCompCount(), tools = names, bg_red = bg and bg:GetInput("TopLeftRed"), text = txt and txt:GetInput("StyledText"), mediaout_from = o and o:GetTool():GetAttrs().TOOLS_Name }
