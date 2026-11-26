-- R2b.3b undo: comp:Undo(1); compare tool list (only R2bUndo may disappear).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local function tools(comp) local t = {}; for _, x in pairs(comp:GetToolList(false) or {}) do t[#t + 1] = x:GetAttrs().TOOLS_Name end; table.sort(t); return t end
local comp = X.comp
local before = tools(comp)
local r = comp:Undo(1)
return { returned = r, before = before, after = tools(comp), exists = comp:FindTool("R2bUndo") ~= nil, bg_red = comp:FindTool("R2Bg") and comp:FindTool("R2Bg"):GetInput("TopLeftRed") }
