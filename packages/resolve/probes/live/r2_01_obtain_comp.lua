-- R2.1 obtain a composition: AddFusionComp on V1 item 1 (only if it has none).
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local before = X.item:GetFusionCompCount()
local comp = X.comp
local added = false
if not comp then comp = X.item:AddFusionComp(); added = comp ~= nil end
local after = X.item:GetFusionCompCount()
local a = comp and comp:GetAttrs() or {}
return { before = before, after = after, added = added, tostring = tostring(comp), name = a.COMPS_Name, render_start = a.COMPN_RenderStart, render_end = a.COMPN_RenderEnd, names = rr.core.plain(X.item:GetFusionCompNameList()) }
