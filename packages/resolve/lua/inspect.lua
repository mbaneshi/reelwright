-- inspect: read-only snapshots an agent can reason over ("what is in this edit?"). Only
-- VERIFIED_ON_FREE getters. Nothing here changes Resolve.
return function(rr)
  local c = rr.core
  local M = {}

  function M.item(it, detail)
    local s = {
      name = it:GetName(), type = it.GetType and it:GetType() or nil,
      start = it:GetStart(), ["end"] = it:GetEnd(), duration = it:GetDuration(),
      source_start = it:GetSourceStartFrame(), source_end = it:GetSourceEndFrame(),
      enabled = it:GetClipEnabled(), color = it:GetClipColor(),
      markers = c.count(it:GetMarkers()), fusion_comps = it:GetFusionCompCount(),
    }
    local mpi = it:GetMediaPoolItem()
    if mpi then s.media = mpi:GetName(); s.path = mpi:GetClipProperty()["File Path"] end
    if detail then
      s.properties = c.plain(it:GetProperties())
      s.fades = c.plain(it:GetFades())
      s.speed = c.plain(it:GetSpeed())
    end
    return s
  end

  -- Whole-timeline snapshot. detail = true adds per-item properties.
  function M.timeline(tl, detail)
    tl = tl or c.timeline()
    if not tl then return nil end
    local s = tl:GetSettings() or {}
    local out = {
      name = tl:GetName(), start_frame = tl:GetStartFrame(), end_frame = tl:GetEndFrame(),
      start_timecode = tl:GetStartTimecode(), playhead = tl:GetCurrentTimecode(),
      width = s.timelineResolutionWidth, height = s.timelineResolutionHeight, fps = s.timelineFrameRate,
      markers = c.plain(tl:GetMarkers()), tracks = {},
    }
    for _, kind in ipairs({ "video", "audio", "subtitle" }) do
      local n = tl:GetTrackCount(kind)
      out.tracks[kind] = {}
      for i = 1, n do
        local items = {}
        for _, it in ipairs(tl:GetItemListInTrack(kind, i) or {}) do items[#items + 1] = M.item(it, detail) end
        out.tracks[kind][i] = {
          name = tl:GetTrackName(kind, i), enabled = tl:GetIsTrackEnabled(kind, i), locked = tl:GetIsTrackLocked(kind, i),
          subtype = kind == "audio" and tl:GetTrackSubType(kind, i) or nil, items = items,
        }
      end
    end
    return out
  end

  function M.project()
    local p = c.project()
    local tls = {}
    for i = 1, p:GetTimelineCount() do tls[i] = p:GetTimelineByIndex(i):GetName() end
    local cur = p:GetCurrentTimeline()
    return {
      name = p:GetName(), id = p:GetUniqueId(), timelines = tls, current_timeline = cur and cur:GetName(),
      render = c.plain(p:GetCurrentRenderFormatAndCodec()), render_jobs = #(p:GetRenderJobList() or {}),
      page = resolve:GetCurrentPage(), version = resolve:GetVersionString(), studio = resolve:IsStudio(),
    }
  end

  -- Media Pool tree: bins and clips with type/duration/path.
  function M.media_pool(folder, depth)
    folder = folder or c.media_pool():GetRootFolder()
    depth = depth or 4
    local out = { name = folder:GetName(), clips = {}, bins = {} }
    for _, cl in ipairs(folder:GetClipList() or {}) do
      local pr = cl:GetClipProperty() or {}
      out.clips[#out.clips + 1] = { name = cl:GetName(), type = pr["Type"], duration = pr["Duration"], fps = pr["FPS"], resolution = pr["Resolution"], path = pr["File Path"] }
    end
    if depth > 0 then for _, sub in ipairs(folder:GetSubFolderList() or {}) do out.bins[#out.bins + 1] = M.media_pool(sub, depth - 1) end end
    return out
  end

  -- Pre-publish checks for a vertical short: facts, not opinions. Each finding names what was
  -- measured so a human decides. Read-only.
  function M.preflight(tl, want)
    tl = tl or c.timeline()
    want = want or { width = "1080", height = "1920" }
    local snap = M.timeline(tl, false)
    local findings = {}
    local function add(kind, msg, at) findings[#findings + 1] = { kind = kind, msg = msg, at = at } end
    if tostring(snap.width) ~= want.width or tostring(snap.height) ~= want.height then
      add("format", "timeline is " .. tostring(snap.width) .. "x" .. tostring(snap.height) .. ", expected " .. want.width .. "x" .. want.height)
    end
    local vEnd, aEnd = 0, 0
    for _, tr in ipairs(snap.tracks.video) do for _, it in ipairs(tr.items) do if it["end"] > vEnd then vEnd = it["end"] end end end
    for _, tr in ipairs(snap.tracks.audio) do for _, it in ipairs(tr.items) do if it["end"] > aEnd then aEnd = it["end"] end end end
    if aEnd > 0 and aEnd < vEnd then add("audio", "audio ends " .. (vEnd - aEnd) .. " frames before the last video frame", aEnd) end
    for ti, tr in ipairs(snap.tracks.video) do
      if not tr.enabled then add("track", "video track " .. ti .. " is disabled") end
      for i = 2, #tr.items do
        local gap = tr.items[i].start - tr.items[i - 1]["end"]
        if gap > 0 and ti == 1 then add("gap", "gap of " .. gap .. " frames on V1 before " .. tr.items[i].name, tr.items[i - 1]["end"]) end
        if gap < 0 then add("overlap", "items overlap on V" .. ti .. ": " .. tr.items[i - 1].name .. " / " .. tr.items[i].name, tr.items[i].start) end
      end
      for _, it in ipairs(tr.items) do if it.enabled == false then add("item", "disabled item " .. it.name .. " on V" .. ti, it.start) end end
    end
    if #snap.tracks.subtitle == 0 or #(snap.tracks.subtitle[1] and snap.tracks.subtitle[1].items or {}) == 0 then add("captions", "no subtitle items") end
    local fps = tonumber(snap.fps) or 30
    local firstCut = snap.tracks.video[1] and snap.tracks.video[1].items[2]
    if firstCut and (firstCut.start - snap.start_frame) / fps > 3 then add("hook", string.format("first cut at %.1f s (viewers decide in ~1-3 s)", (firstCut.start - snap.start_frame) / fps), firstCut.start) end
    return { timeline = snap.name, duration_s = (snap.end_frame - snap.start_frame) / fps, findings = findings }
  end

  return M
end
