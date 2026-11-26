-- markers: timeline / clip / item markers with customData. Verified on Free 21.1.0.17.
-- target: "timeline" (current), or a TimelineItem / MediaPoolItem object.
return function(rr)
  local c = rr.core
  local M = {}

  local function obj(target) if target == nil or target == "timeline" then return c.timeline() end return target end

  function M.list(target) return c.plain(obj(target):GetMarkers()) or {} end

  -- m = { frame, color, name, note, duration, custom }
  function M.add(m, target, opts)
    local o = obj(target)
    return c.mutate({
      read = function() return { at = c.plain((o:GetMarkers() or {})[m.frame]) } end,
      plan = function(b) return { add = m, occupied = b.at ~= nil } end,
      apply = function() return o:AddMarker(m.frame, m.color or "Blue", m.name or "", m.note or "", m.duration or 1, m.custom) end,
      check = function(_, a) return a.at ~= nil and a.at.name == (m.name or "") and a.at.color == (m.color or "Blue") end,
    }, opts or { apply = true })
  end

  -- Many markers in one request (e.g. chapter list). Returns per-marker verification.
  function M.add_many(list, target)
    local out = {}
    for i, m in ipairs(list) do out[i] = M.add(m, target, { apply = true }).verified end
    return out
  end

  function M.delete_at(frame, target, opts)
    local o = obj(target)
    return c.mutate({
      destructive = true,
      read = function() return { at = c.plain((o:GetMarkers() or {})[frame]) } end,
      apply = function() return o:DeleteMarkerAtFrame(frame) end,
      check = function(_, a) return a.at == nil end,
    }, opts)
  end

  function M.delete_color(color, target, opts)
    local o = obj(target)
    return c.mutate({
      destructive = true,
      read = function() local n = 0; for _, m in pairs(o:GetMarkers() or {}) do if color == "All" or m.color == color then n = n + 1 end end; return { matching = n } end,
      apply = function() return o:DeleteMarkersByColor(color) end,
      check = function(_, a) return a.matching == 0 end,
    }, opts)
  end

  return M
end
