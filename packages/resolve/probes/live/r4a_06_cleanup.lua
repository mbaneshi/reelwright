-- R4-A.6 cleanup: delete the job; restore the Edit page if a render call moved us.
local p = rr.core.project()
assert(p:GetName() == SCRATCH, "not scratch")
local page = resolve:GetCurrentPage()
local d = p:DeleteAllRenderJobs()
if page ~= "edit" then resolve:OpenPage("edit") end
return { deleted = d, jobs_left = #(p:GetRenderJobList() or {}), page_before = page, page_after = resolve:GetCurrentPage() }
