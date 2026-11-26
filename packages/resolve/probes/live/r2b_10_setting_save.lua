-- R2b.4a .setting fixture: create Background R2bSet (TopLeftGreen 0.6) and SaveSettings() to a file.
-- The fixture is produced by Resolve itself (known-good, not third-party).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local function tools(comp) local t = {}; for _, x in pairs(comp:GetToolList(false) or {}) do t[#t + 1] = x:GetAttrs().TOOLS_Name end; table.sort(t); return t end
local comp = X.comp
comp:Lock(); local t = comp:AddTool("Background", -32768, -32768); comp:Unlock()
rr.core.assert(t, "AddTool returned nil")
t:SetAttrs({ TOOLS_Name = "R2bSet" })
t:SetInput("TopLeftGreen", 0.6)
local path = FIX.exportDir .. "/r2b-fixture.setting"
local r = t:SaveSettings(path)
return { returned = r, exists = bmd.fileexists(path), path = path, green = t:GetInput("TopLeftGreen"), tools = tools(comp) }
