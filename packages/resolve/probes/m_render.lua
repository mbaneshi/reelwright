-- Deliver-page automation (#107), one case per request (ISOLATED group). The render itself is
-- split: render.start queues and starts a 1-second job and returns at once; render.wait polls it
-- in a later request. Output goes to the fixtures render dir.
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, tl = ctx.p, ctx.tl
local NAME = "rr-render-probe"

local function findJob()
  for _, j in ipairs(p:GetRenderJobList() or {}) do if j.OutputFilename and j.OutputFilename:match("^" .. NAME) then return j end end
end

T.case("render.formats_codecs", { "Project.GetRenderFormats", "Project.GetRenderCodecs", "Project.SetCurrentRenderFormatAndCodec", "Project.GetCurrentRenderFormatAndCodec" }, "reversible", function()
  local formats = p:GetRenderFormats() or {}
  local codecs = p:GetRenderCodecs("mp4") or {}
  local before = p:GetCurrentRenderFormatAndCodec()
  local s = p:SetCurrentRenderFormatAndCodec("mp4", "H264")
  local now = p:GetCurrentRenderFormatAndCodec()
  return { returned = { formats = c.count(formats), mp4_codecs = codecs, before = before, set = s, now = now }, verified = s == true and now.format == "mp4" and now.codec == "H264" }
end)

T.case("render.audio_formats_21_1", { "Project.GetAudioRenderFormats", "Project.GetAudioRenderCodecs" }, "read-only", function()
  local f = p:GetAudioRenderFormats() or {}
  local cw = p:GetAudioRenderCodecs("wav") or {}
  return { returned = { formats = f, wav = cw }, verified = c.count(f) > 0 and c.count(cw) > 0 }
end)

T.case("render.mode", { "Project.SetCurrentRenderMode", "Project.GetCurrentRenderMode" }, "reversible", function()
  local before = p:GetCurrentRenderMode()
  local s = p:SetCurrentRenderMode(0)
  local now = p:GetCurrentRenderMode()
  p:SetCurrentRenderMode(1)
  local single = p:GetCurrentRenderMode()
  p:SetCurrentRenderMode(before)
  return { returned = { before = before, set = s, individual = now, single = single }, verified = now == 0 and single == 1 }
end)

T.case("render.presets", { "Project.GetRenderPresetList", "Project.LoadRenderPreset", "Project.SaveAsNewRenderPreset", "Project.UpdateRenderPreset", "Project.SetQuickExportEnabledForRenderPreset", "Project.DeleteRenderPreset" }, "reversible", function()
  local list = p:GetRenderPresetList() or {}
  local l = p:LoadRenderPreset(list[1])
  local s = p:SaveAsNewRenderPreset("rr-probe-preset")
  local u = p:UpdateRenderPreset("rr-probe-preset")
  local q = p:SetQuickExportEnabledForRenderPreset("rr-probe-preset", true)
  local d = p:DeleteRenderPreset("rr-probe-preset")
  return { returned = { first = list[1], load = l, save = s, update = u, quick = q, delete = d, n = #list }, verified = l and s and u and d }
end)

T.case("render.quick_export_presets", { "Project.GetQuickExportRenderPresets" }, "read-only", function()
  local q = p:GetQuickExportRenderPresets() or {}
  return { returned = q, verified = c.count(q) > 0 }
end)

T.case("render.settings_and_job", { "Project.SetRenderSettings", "Project.AddRenderJob", "Project.GetRenderJobList", "Project.GetRenderJobStatus" }, "reversible", function()
  p:DeleteAllRenderJobs()
  p:SetCurrentRenderFormatAndCodec("mp4", "H264")
  local start = tl:GetStartFrame()
  local s = p:SetRenderSettings({ SelectAllFrames = false, MarkIn = start, MarkOut = start + 29, TargetDir = FIX.renderDir, CustomName = NAME, ExportVideo = true, ExportAudio = true, FormatWidth = 1080, FormatHeight = 1920 })
  local id = p:AddRenderJob()
  local job = findJob()
  local st = id and p:GetRenderJobStatus(id)
  return { returned = { set = s, job_id = id, job = job, status = st }, verified = s == true and id ~= nil and job ~= nil and job.TargetDir == FIX.renderDir }
end)

T.case("render.start", { "Project.StartRendering", "Project.IsRenderingInProgress" }, "long-running", function()
  local job = findJob()
  if not job then return { executed = false, note = "no job from render.settings_and_job" } end
  local s = p:StartRendering({ job.JobId }, false)
  return { returned = { start = s, in_progress = p:IsRenderingInProgress() }, verified = s == true, note = "returns immediately; completion checked by render.wait" }
end)

T.case("render.wait", { "Project.IsRenderingInProgress", "Project.GetRenderJobStatus" }, "long-running", function()
  local job = findJob()
  if not job then return { executed = false, note = "no job" } end
  local waited = 0
  while p:IsRenderingInProgress() and waited < 90 do bmd.wait(0.5); waited = waited + 0.5 end
  local st = p:GetRenderJobStatus(job.JobId) or {}
  local file = FIX.renderDir .. "/" .. NAME .. ".mp4"
  return { returned = { status = st, waited_s = waited }, verified = st.JobStatus == "Complete" and bmd.fileexists(file), note = file }
end)

T.case("render.stop", { "Project.StartRendering", "Project.StopRendering", "Project.DeleteRenderJob" }, "long-running", function()
  local start = tl:GetStartFrame()
  p:SetRenderSettings({ SelectAllFrames = true, TargetDir = FIX.renderDir, CustomName = NAME .. "-stop" })
  local id = p:AddRenderJob()
  p:StartRendering({ id }, false)
  local was = p:IsRenderingInProgress()
  p:StopRendering()
  local waited = 0
  while p:IsRenderingInProgress() and waited < 10 do bmd.wait(0.25); waited = waited + 0.25 end
  local st = p:GetRenderJobStatus(id) or {}
  local d = p:DeleteRenderJob(id)
  return { returned = { was_rendering = was, status = st, delete = d }, verified = not p:IsRenderingInProgress() and d == true, note = "status after stop: " .. tostring(st.JobStatus) }
end)

T.case("render.delete_all", { "Project.DeleteAllRenderJobs" }, "destructive", function()
  local d = p:DeleteAllRenderJobs()
  return { returned = d, verified = d == true and #(p:GetRenderJobList() or {}) == 0 }
end)

return T.results
