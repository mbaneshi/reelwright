-- R2.13 behaviour check: park playhead inside the comp-bearing item and export the current frame
-- as a still (no Composition:Render). The pixel colour is checked outside Lua (expected R2Bg colour,
-- since an opaque Background is the Merge foreground). Restores the page afterwards.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
local page = resolve:GetCurrentPage()
local start = X.item:GetStart()
local fps = tonumber(X.tl:GetSetting("timelineFrameRate")) or 30
local tc = nil
X.tl:SetCurrentTimecode(X.tl:GetStartTimecode())
local frames = start - X.tl:GetStartFrame() + 10
-- move playhead 10 frames into the item using frame arithmetic on the timecode
local h, m, s, f = X.tl:GetStartTimecode():match("(%d+):(%d+):(%d+):(%d+)")
local total = ((tonumber(h) * 60 + tonumber(m)) * 60 + tonumber(s)) * fps + tonumber(f) + frames
local function tcOf(n) local ff = n % fps; n = (n - ff) / fps; local ss = n % 60; n = (n - ss) / 60; local mm = n % 60; local hh = (n - mm) / 60; return string.format("%02d:%02d:%02d:%02d", hh, mm, ss, ff) end
tc = tcOf(total)
local moved = X.tl:SetCurrentTimecode(tc)
local path = FIX.exportDir .. "/r2-frame.png"
local ok = X.p:ExportCurrentFrameAsStill(path)
local page_after = resolve:GetCurrentPage()
if page_after ~= page then resolve:OpenPage(page) end
return { page_before = page, page_after = page_after, playhead = X.tl:GetCurrentTimecode(), target = tc, moved = moved, exported = ok, exists = bmd.fileexists(path), path = path }
