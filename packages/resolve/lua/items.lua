-- items: TimelineItem edits — transform/crop/composite properties, fades, speed, transitions,
-- enable, colour, flags, takes, linking, audio volume/pan. Verified on Free 21.1.0.17. Notes:
--   * Audio items use AudioVolume / AudioPan (not Volume).
--   * AddTransition accepts {type, category="simple", position="start"|"end", alignment, duration}.
--   * Colour/Fusion output caches (SetColorOutputCache / SetFusionOutputCache) return false on Free.
return function(rr)
  local c = rr.core
  local M = {}

  -- Locate an item: { track = "video"|"audio"|"subtitle", index = n, item = i } on the current timeline.
  function M.get(ref)
    local tl = c.timeline()
    local list = tl:GetItemListInTrack(ref.track or "video", ref.index or 1) or {}
    return list[ref.item or 1]
  end

  function M.set_properties(ref, props, opts)
    local it = c.assert(M.get(ref), "no item at ref")
    return c.mutate({
      read = function() local p = it:GetProperties() or {}; local s = {}; for k in pairs(props) do s[k] = p[k] end; return s end,
      plan = function(b) return { before = b, after = props } end,
      apply = function() return it:SetProperties(props) end,
      check = function(_, a)
        for k, v in pairs(props) do
          local x = a[k]
          if type(v) == "number" and type(x) == "number" then if math.abs(x - v) > 1e-6 then return false end
          elseif x ~= v then return false end
        end
        return true
      end,
    }, opts)
  end

  function M.fades(ref, fadeIn, fadeOut, opts)
    local it = c.assert(M.get(ref), "no item at ref")
    return c.mutate({
      read = function() return c.plain(it:GetFades()) or {} end,
      apply = function() return it:SetFades({ FadeIn = fadeIn, FadeOut = fadeOut }) end,
      check = function(_, a) return a.FadeIn == fadeIn and a.FadeOut == fadeOut end,
    }, opts)
  end

  function M.speed(ref, percentage, opts)
    local it = c.assert(M.get(ref), "no item at ref")
    return c.mutate({
      read = function() local s = it:GetSpeed(); return { pct = type(s) == "table" and (s.Percentage or s.percentage) or s } end,
      apply = function() return it:SetSpeed({ Percentage = percentage }) end,
      check = function(_, a) return tonumber(a.pct) == percentage end,
    }, opts)
  end

  function M.transition(ref, options, opts)
    local it = c.assert(M.get(ref), "no item at ref")
    local o = { type = options.type or "Cross Dissolve", category = options.category or "simple", position = options.position or "start", alignment = options.alignment, duration = options.duration }
    local made
    return c.mutate({
      read = function() return { made = made ~= nil } end,
      plan = function() return o end,
      apply = function() made = it:AddTransition(o); return made ~= nil end,
      check = function(_, a) return a.made end,
    }, opts)
  end

  function M.enable(ref, enabled, opts)
    local it = c.assert(M.get(ref), "no item at ref")
    return c.mutate({
      read = function() return { enabled = it:GetClipEnabled() } end,
      apply = function() return it:SetClipEnabled(enabled) end,
      check = function(_, a) return a.enabled == enabled end,
    }, opts)
  end

  function M.color(ref, color, opts)
    local it = c.assert(M.get(ref), "no item at ref")
    return c.mutate({
      read = function() return { color = it:GetClipColor() or "" } end,
      apply = function() if color == "" then return it:ClearClipColor() end return it:SetClipColor(color) end,
      check = function(_, a) return a.color == color end,
    }, opts)
  end

  function M.volume(ref, db, opts)
    return M.set_properties({ track = "audio", index = ref.index or 1, item = ref.item or 1 }, { AudioVolume = db }, opts)
  end

  function M.delete(ref, ripple, opts)
    local tl = c.timeline()
    local it = c.assert(M.get(ref), "no item at ref")
    local function count() return #(tl:GetItemListInTrack(ref.track or "video", ref.index or 1) or {}) end
    return c.mutate({
      destructive = true,
      read = function() return { n = count() } end,
      plan = function() return { delete = it:GetName(), ripple = ripple == true } end,
      apply = function() return tl:DeleteClips({ it }, ripple == true) end,
      check = function(b, a) return a.n == b.n - 1 end,
    }, opts)
  end

  return M
end
