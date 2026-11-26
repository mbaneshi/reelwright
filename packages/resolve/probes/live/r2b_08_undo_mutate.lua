-- R2b.3a undo: one undo event wrapping one AddTool (R2bUndo).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local function tools(comp) local t = {}; for _, x in pairs(comp:GetToolList(false) or {}) do t[#t + 1] = x:GetAttrs().TOOLS_Name end; table.sort(t); return t end
local comp = X.comp
local before = tools(comp)
comp:StartUndo("r2b-undo")
comp:Lock(); local t = comp:AddTool("Background", -32768, -32768); comp:Unlock()
if t then t:SetAttrs({ TOOLS_Name = "R2bUndo" }) end
comp:EndUndo(true)
return { before = before, after = tools(comp), exists = comp:FindTool("R2bUndo") ~= nil }
