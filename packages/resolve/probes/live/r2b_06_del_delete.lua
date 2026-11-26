-- R2b.2b deletion: Delete() R2bDel; verify gone.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local function tools(comp) local t = {}; for _, x in pairs(comp:GetToolList(false) or {}) do t[#t + 1] = x:GetAttrs().TOOLS_Name end; table.sort(t); return t end
local comp = X.comp
local before = tools(comp)
local t = rr.core.assert(comp:FindTool("R2bDel"), "no R2bDel")
local r = t:Delete()
return { returned = r, before = before, after = tools(comp), exists = comp:FindTool("R2bDel") ~= nil }
