-- R2b.2c deletion: fresh request read.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local function tools(comp) local t = {}; for _, x in pairs(comp:GetToolList(false) or {}) do t[#t + 1] = x:GetAttrs().TOOLS_Name end; table.sort(t); return t end
return { tools = tools(X.comp), exists = X.comp:FindTool("R2bDel") ~= nil }
