-- R4-A.5 status poll (read-only; called repeatedly from the runner, one request each).
local p = rr.core.project()
local job = (p:GetRenderJobList() or {})[1]
if not job then return { none = true } end
local st = rr.core.plain(p:GetRenderJobStatus(job.JobId)) or {}
return { status = st, in_progress = p:IsRenderingInProgress(), file = job.TargetDir .. "/" .. job.OutputFilename, page = resolve:GetCurrentPage() }
