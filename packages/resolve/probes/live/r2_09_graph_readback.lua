-- R2.9 read the whole graph back: tools and, for every input, its connected upstream tool.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local comp = c.assert(X.comp, "no comp")
local graph = {}
for _, t in pairs(comp:GetToolList(false) or {}) do
  local a = t:GetAttrs()
  local edges = {}
  for _, inp in pairs(t:GetInputList() or {}) do
    local o = inp:GetConnectedOutput()
    if o then edges[inp:GetAttrs().INPS_ID] = o:GetTool():GetAttrs().TOOLS_Name end
  end
  graph[a.TOOLS_Name] = { id = a.TOOLS_RegID, inputs_from = edges }
end
return graph
