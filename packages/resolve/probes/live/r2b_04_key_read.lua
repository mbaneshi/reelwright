-- R2b.1d keyframes: read keyframe table and evaluate at 0, 15, 30.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local t = rr.core.assert(X.comp:FindTool("R2bKey"), "no R2bKey")
local kf = t.TopLeftRed:GetKeyFrames() or {}
local times = {}
for k, v in pairs(kf) do times[#times + 1] = (type(k) == "number" and k or v) end
table.sort(times)
local tk = t:GetKeyFrames() or {}
local ttimes = {}
for _, v in pairs(tk) do ttimes[#ttimes + 1] = v end
table.sort(ttimes)
return { input_keyframes = times, tool_keyframes = ttimes, v0 = t:GetInput("TopLeftRed", 0), v15 = t:GetInput("TopLeftRed", 15), v30 = t:GetInput("TopLeftRed", 30) }
