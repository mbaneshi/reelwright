-- R2b.2a deletion: create disposable Background R2bDel.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local function tools(comp) local t = {}; for _, x in pairs(comp:GetToolList(false) or {}) do t[#t + 1] = x:GetAttrs().TOOLS_Name end; table.sort(t); return t end
local comp = X.comp
local before = tools(comp)
comp:Lock(); local t = comp:AddTool("Background", -32768, -32768); comp:Unlock()
rr.core.assert(t, "AddTool returned nil")
t:SetAttrs({ TOOLS_Name = "R2bDel" })
return { before = before, after = tools(comp), exists = comp:FindTool("R2bDel") ~= nil }
