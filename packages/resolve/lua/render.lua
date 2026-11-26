-- render: format/codec, settings, jobs, start + poll. Verified on Free 21.1.0.17.
-- start() returns immediately; call status() from later requests rather than waiting in one long
-- request (a blocked bridge cannot answer anything else).
return function(rr)
  local c = rr.core
  local M = {}

  function M.formats() local p = c.project(); return { formats = c.plain(p:GetRenderFormats()), current = c.plain(p:GetCurrentRenderFormatAndCodec()), presets = c.plain(p:GetRenderPresetList()) } end

  -- settings: RenderSettings dict (TargetDir, CustomName, MarkIn/MarkOut or SelectAllFrames, ...).
  function M.queue(format, codec, settings, opts)
    local p = c.project()
    local id
    return c.mutate({
      read = function() return { jobs = #(p:GetRenderJobList() or {}) } end,
      plan = function() return { format = format, codec = codec, settings = settings } end,
      apply = function()
        c.assert(p:SetCurrentRenderFormatAndCodec(format, codec), "format/codec rejected: " .. format .. "/" .. codec)
        c.assert(p:SetRenderSettings(settings), "render settings rejected")
        id = p:AddRenderJob()
        return id
      end,
      check = function(b, a, r) return r ~= nil and a.jobs == b.jobs + 1 end,
    }, opts)
  end

  function M.start(jobId) local p = c.project(); return { started = p:StartRendering({ jobId }, false), in_progress = p:IsRenderingInProgress() } end

  function M.status(jobId)
    local p = c.project()
    local st = c.plain(p:GetRenderJobStatus(jobId)) or {}
    local job
    for _, j in ipairs(p:GetRenderJobList() or {}) do if j.JobId == jobId then job = c.plain(j) end end
    local file = job and (job.TargetDir .. "/" .. job.OutputFilename)
    return { status = st, in_progress = p:IsRenderingInProgress(), file = file, file_exists = file and bmd.fileexists(file) or false }
  end

  function M.stop() local p = c.project(); p:StopRendering(); return { in_progress = p:IsRenderingInProgress() } end

  function M.clear(opts)
    local p = c.project()
    return c.mutate({
      destructive = true,
      read = function() return { jobs = #(p:GetRenderJobList() or {}) } end,
      apply = function() return p:DeleteAllRenderJobs() end,
      check = function(_, a) return a.jobs == 0 end,
    }, opts)
  end

  return M
end
