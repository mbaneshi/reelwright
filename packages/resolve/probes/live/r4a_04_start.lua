-- R4-A.4 start the single job (non-interactive). Returns immediately.
local p = rr.core.project()
assert(p:GetName() == SCRATCH, "not scratch")
local job = (p:GetRenderJobList() or {})[1]
assert(job and job.OutputFilename and job.OutputFilename:match("^r4a%-audio"), "expected the r4a-audio job only")
local r = p:StartRendering({ job.JobId }, false)
return { returned = r, job_id = job.JobId, in_progress = p:IsRenderingInProgress() }
