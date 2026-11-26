-- R2b.4b LoadSettings: new Background R2bLoad (green 0) loads the fixture; green should become 0.6.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local function tools(comp) local t = {}; for _, x in pairs(comp:GetToolList(false) or {}) do t[#t + 1] = x:GetAttrs().TOOLS_Name end; table.sort(t); return t end
local comp = X.comp
comp:Lock(); local t = comp:AddTool("Background", -32768, -32768); comp:Unlock()
rr.core.assert(t, "AddTool returned nil")
t:SetAttrs({ TOOLS_Name = "R2bLoad" })
local before = t:GetInput("TopLeftGreen")
local r = t:LoadSettings(FIX.exportDir .. "/r2b-fixture.setting")
local t2 = comp:FindTool("R2bLoad")
return { returned = r, green_before = before, green_after = t2 and t2:GetInput("TopLeftGreen"), name_after = t2 and t2:GetAttrs().TOOLS_Name, tools = tools(comp) }
