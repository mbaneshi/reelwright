-- R4-A.3 settings + job: 90 frames (3 s) from the start of clip-a, video + audio, to fixtures/renders.
local X = dofile(rr.dir .. "/../probes/live/_r3_ctx.lua")(rr, SCRATCH)
local p = X.p
p:DeleteAllRenderJobs()
local s = X.a:GetStart()
local settings = { SelectAllFrames = false, MarkIn = s, MarkOut = s + 89, TargetDir = FIX.renderDir, CustomName = "r4a-audio", ExportVideo = true, ExportAudio = true }
local r = p:SetRenderSettings(settings)
local id = p:AddRenderJob()
local job
for _, j in ipairs(p:GetRenderJobList() or {}) do if j.JobId == id then job = rr.core.plain(j) end end
return { settings_returned = r, job_id = id, job = job, page = resolve:GetCurrentPage() }
