-- R4-A.2 render format/codec: mp4 / H264. Records the page before and after (setters may switch page).
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
local p = X.p
local page0 = resolve:GetCurrentPage()
local before = rr.core.plain(p:GetCurrentRenderFormatAndCodec())
local r = p:SetCurrentRenderFormatAndCodec("mp4", "H264")
local after = rr.core.plain(p:GetCurrentRenderFormatAndCodec())
return { returned = r, before = before, after = after, page_before = page0, page_after = resolve:GetCurrentPage() }
