-- R0.1 read-only: environment, edition, current project/timeline/page.
local c = rr.core
local p = c.project()
local tl = p and p:GetCurrentTimeline()
return {
  version = resolve:GetVersionString(), studio = resolve:IsStudio(), product = resolve:GetProductName(),
  page = resolve:GetCurrentPage(), project = p and p:GetName(), timeline = tl and tl:GetName(),
  timeline_count = p and p:GetTimelineCount(), is_scratch = p ~= nil and p:GetName() == SCRATCH,
  lua = _VERSION, jit = type(jit) == "table" and jit.version or nil,
}
