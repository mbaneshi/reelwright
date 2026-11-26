-- audio: 21.1 loudness normalization (YouTube / EBU R128 / ...), audio insert at playhead,
-- clip volume. Verified on Free 21.1.0.17 (normalize changes the item's AudioVolume).
return function(rr)
  local c = rr.core
  local M = {}

  function M.modes() return c.plain(c.timeline():GetNormalizeAudioModes()) end

  -- refs: list of { index = audio track, item = n }. mode e.g. "YouTube" | "EBU R128".
  function M.normalize(refs, mode, opts)
    local tl = c.timeline()
    local items = {}
    for i, r in ipairs(refs) do items[i] = c.assert((tl:GetItemListInTrack("audio", r.index or 1) or {})[r.item or 1], "no audio item") end
    return c.mutate({
      read = function() local v = {}; for i, it in ipairs(items) do v[i] = (it:GetProperties() or {}).AudioVolume end; return v end,
      plan = function(b) return { mode = mode, gains_before = b } end,
      apply = function() return tl:NormalizeAudioLevel(items, { normalizationMode = mode, setLevelMode = resolve.NORMALIZE_AUDIO_SET_LEVEL_INDEPENDENT }) end,
      check = function(b, a, r) if r ~= true then return false end; for i in ipairs(a) do if a[i] ~= b[i] then return true end end; return false end,
    }, opts)
  end

  return M
end
