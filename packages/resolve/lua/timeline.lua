-- timeline: create/duplicate/select timelines, tracks, playhead, in/out, settings, exchange
-- formats. Verified on Free 21.1.0.17. Notes from probing:
--   * Export FCPXML 1.10 writes a bundle directory; 1.8/1.9 write a file. 1.10 does not re-import.
--   * ImportTimelineFromFile works for FCPXML 1.9, EDL, OTIO, FCP7 XML, AAF, DRT.
--   * Output blanking get/set uses edge COORDINATES (Top/Bottom/Left/Right), not margins.
return function(rr)
  local c = rr.core
  local M = {}

  function M.current() return c.timeline() end

  function M.select(name, opts)
    local p = c.project()
    return c.mutate({
      read = function() local t = p:GetCurrentTimeline(); return { current = t and t:GetName() } end,
      apply = function() local t = c.timeline_by_name(name); return t and p:SetCurrentTimeline(t) end,
      check = function(_, a) return a.current == name end,
    }, opts or { apply = true })
  end

  function M.create_empty(name, opts)
    local mp = c.media_pool()
    return c.mutate({
      read = function() return { exists = c.timeline_by_name(name) ~= nil } end,
      plan = function(b) return { create = name, already_exists = b.exists } end,
      apply = function() return mp:CreateEmptyTimeline(name) ~= nil end,
      check = function(b, a) return not b.exists and a.exists end,
    }, opts)
  end

  -- clips: list of { name = <media pool clip name>, start = f, ["end"] = f (exclusive) }.
  function M.create_from_clips(name, clips, opts)
    local mp = c.media_pool()
    local function find(n)
      local hit
      local function walk(f) for _, cl in ipairs(f:GetClipList() or {}) do if cl:GetName() == n then hit = hit or cl end end; for _, s in ipairs(f:GetSubFolderList() or {}) do walk(s) end end
      walk(mp:GetRootFolder())
      return hit
    end
    return c.mutate({
      read = function() return { exists = c.timeline_by_name(name) ~= nil } end,
      plan = function() return { create = name, clips = clips } end,
      apply = function()
        local infos = {}
        for i, x in ipairs(clips) do
          local cl = c.assert(find(x.name), "clip not in media pool: " .. tostring(x.name))
          infos[i] = { mediaPoolItem = cl, startFrame = x.start, endFrame = x["end"] }
        end
        return mp:CreateTimelineFromClips(name, infos) ~= nil
      end,
      check = function(_, a) return a.exists end,
    }, opts)
  end

  function M.duplicate(name, opts)
    local tl = c.timeline()
    return c.mutate({
      read = function() return { exists = c.timeline_by_name(name) ~= nil } end,
      apply = function() return tl:DuplicateTimeline(name) ~= nil end,
      check = function(b, a) return not b.exists and a.exists end,
    }, opts)
  end

  function M.add_track(kind, subtype, opts)
    local tl = c.timeline()
    return c.mutate({
      read = function() return { n = tl:GetTrackCount(kind) } end,
      apply = function() return tl:AddTrack(kind, subtype) end,
      check = function(b, a) return a.n == b.n + 1 end,
    }, opts)
  end

  function M.set_track(kind, index, fields, opts)
    local tl = c.timeline()
    return c.mutate({
      read = function() return { name = tl:GetTrackName(kind, index), enabled = tl:GetIsTrackEnabled(kind, index), locked = tl:GetIsTrackLocked(kind, index) } end,
      plan = function(b) return { before = b, after = fields } end,
      apply = function()
        local r = {}
        if fields.name ~= nil then r.name = tl:SetTrackName(kind, index, fields.name) end
        if fields.enabled ~= nil then r.enabled = tl:SetTrackEnable(kind, index, fields.enabled) end
        if fields.locked ~= nil then r.locked = tl:SetTrackLock(kind, index, fields.locked) end
        return r
      end,
      check = function(_, a) for k, v in pairs(fields) do if a[k] ~= v then return false end end return true end,
    }, opts)
  end

  function M.playhead(timecode, opts)
    local tl = c.timeline()
    return c.mutate({
      read = function() return { tc = tl:GetCurrentTimecode() } end,
      apply = function() return tl:SetCurrentTimecode(timecode) end,
      check = function(_, a) return a.tc == timecode end,
    }, opts or { apply = true })
  end

  function M.set_in_out(inF, outF, opts)
    local tl = c.timeline()
    return c.mutate({
      read = function() return c.plain(tl:GetMarkInOut()) or {} end,
      apply = function() return tl:SetMarkInOut(inF, outF) end,
      check = function(_, a) return a.video and a.video["in"] == inF and a.video.out == outF end,
    }, opts)
  end

  M.EXPORT = { fcpxml = "EXPORT_FCPXML_1_9", edl = "EXPORT_EDL", otio = "EXPORT_OTIO", csv = "EXPORT_TEXT_CSV", xml = "EXPORT_FCP_7_XML", drt = "EXPORT_DRT", aaf = "EXPORT_AAF" }

  -- Export the current timeline. Resolve refuses to overwrite: the path must not exist.
  function M.export(path, kind)
    local tl = c.timeline()
    local const = c.assert(M.EXPORT[kind], "unknown export kind " .. tostring(kind))
    local sub = kind == "aaf" and resolve.EXPORT_AAF_NEW or resolve.EXPORT_NONE
    local ok = tl:Export(path, resolve[const], sub)
    return { returned = ok, verified = ok == true and (bmd.fileexists(path) or bmd.direxists(path)), path = path }
  end

  function M.import(path, name, opts)
    local mp = c.media_pool()
    return c.mutate({
      read = function() return { exists = c.timeline_by_name(name) ~= nil } end,
      apply = function() return mp:ImportTimelineFromFile(path, { timelineName = name }) ~= nil end,
      check = function(_, a) return a.exists end,
    }, opts)
  end

  function M.delete(name, opts)
    local mp = c.media_pool()
    return c.mutate({
      destructive = true,
      read = function() return { exists = c.timeline_by_name(name) ~= nil, current = c.timeline() and c.timeline():GetName() } end,
      plan = function(b) return { delete = name, exists = b.exists, is_current = b.current == name } end,
      apply = function() return mp:DeleteTimelines({ c.assert(c.timeline_by_name(name), "no timeline " .. name) }) end,
      check = function(_, a) return not a.exists end,
    }, opts)
  end

  -- Insert at the playhead on the current track. kind: "title" (Edit-page title by name, e.g.
  -- "Text"), "fusion_title" (e.g. "Text+"), "generator" (e.g. "10 Step"), "fusion_generator",
  -- "fusion_composition". OFX generators are left out: no name we tried was accepted.
  function M.insert(kind, name, opts)
    local tl = c.timeline()
    local fns = { title = "InsertTitleIntoTimeline", fusion_title = "InsertFusionTitleIntoTimeline", generator = "InsertGeneratorIntoTimeline", fusion_generator = "InsertFusionGeneratorIntoTimeline", fusion_composition = "InsertFusionCompositionIntoTimeline" }
    local fn = c.assert(fns[kind], "unknown insert kind " .. tostring(kind))
    local function count() local n = 0; for t = 1, tl:GetTrackCount("video") do n = n + #(tl:GetItemListInTrack("video", t) or {}) end; return { items = n } end
    return c.mutate({
      read = count,
      plan = function() return { insert = kind, name = name, at = tl:GetCurrentTimecode() } end,
      apply = function() if kind == "fusion_composition" then return tl[fn](tl) ~= nil end return tl[fn](tl, name) ~= nil end,
      check = function(b, a) return a.items == b.items + 1 end,
    }, opts)
  end

  return M
end
