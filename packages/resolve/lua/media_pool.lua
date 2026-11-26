-- media_pool: bins, import, metadata, clip properties. Verified on Free 21.1.0.17. Notes:
--   * ImportMedia's README-canonical form [{FilePath=...}] returns nil on Free Lua; the
--     deprecated list-of-paths form works, so that is what import() uses.
--   * A .drb (Folder.Export) re-imports as a subfolder of the CURRENT folder.
--   * MediaStorage browsing only sees volumes configured in Preferences > Media Storage.
return function(rr)
  local c = rr.core
  local M = {}

  function M.ensure_bin(path, opts)
    local mp = c.media_pool()
    return c.mutate({
      read = function() return { exists = c.bin_by_path(path) ~= nil } end,
      apply = function()
        local f = mp:GetRootFolder()
        for part in tostring(path):gmatch("[^/]+") do
          local found
          for _, s in ipairs(f:GetSubFolderList() or {}) do if s:GetName() == part then found = s end end
          f = found or mp:AddSubFolder(f, part)
        end
        return f ~= nil
      end,
      check = function(_, a) return a.exists end,
    }, opts or { apply = true })
  end

  -- Import files into bin `path` (created if needed). Returns the created clip names.
  function M.import(paths, binPath, opts)
    local mp = c.media_pool()
    return c.mutate({
      read = function()
        local f = binPath and c.bin_by_path(binPath) or mp:GetCurrentFolder()
        local names = {}
        if f then for _, cl in ipairs(f:GetClipList() or {}) do names[#names + 1] = cl:GetName() end end
        return { clips = names }
      end,
      plan = function(b) return { bin = binPath, files = paths, already = #b.clips } end,
      apply = function()
        if binPath then M.ensure_bin(binPath); mp:SetCurrentFolder(c.bin_by_path(binPath)) end
        local got = mp:ImportMedia(paths) or {}
        return #got
      end,
      check = function(b, a, n) return type(n) == "number" and n == #paths and #a.clips == #b.clips + n end,
    }, opts)
  end

  function M.find(name)
    local hit
    local function walk(f) for _, cl in ipairs(f:GetClipList() or {}) do if cl:GetName() == name then hit = hit or cl end end; for _, s in ipairs(f:GetSubFolderList() or {}) do walk(s) end end
    walk(c.media_pool():GetRootFolder())
    return hit
  end

  -- fields: metadata keys (canonical dict SetMetadata).
  function M.set_metadata(clipName, fields, opts)
    local cl = c.assert(M.find(clipName), "no clip " .. tostring(clipName))
    return c.mutate({
      read = function() local m = cl:GetMetadata() or {}; local s = {}; for k in pairs(fields) do s[k] = m[k] end; return s end,
      plan = function(b) return { before = b, after = fields } end,
      apply = function() return cl:SetMetadata(fields) end,
      check = function(_, a) for k, v in pairs(fields) do if a[k] ~= v then return false end end return true end,
    }, opts)
  end

  function M.set_clip_property(clipName, key, value, opts)
    local cl = c.assert(M.find(clipName), "no clip " .. tostring(clipName))
    return c.mutate({
      read = function() return { value = (cl:GetClipProperty() or {})[key] } end,
      apply = function() return cl:SetClipProperty(key, value) end,
      check = function(_, a) return tostring(a.value) == tostring(value) end,
    }, opts)
  end

  function M.set_clip_color(clipName, color, opts)
    local cl = c.assert(M.find(clipName), "no clip " .. tostring(clipName))
    return c.mutate({
      read = function() return { color = cl:GetClipColor() } end,
      apply = function() if color == "" then return cl:ClearClipColor() end return cl:SetClipColor(color) end,
      check = function(_, a) return (a.color or "") == color end,
    }, opts)
  end

  function M.link_proxy(clipName, proxyPath, opts)
    local cl = c.assert(M.find(clipName), "no clip " .. tostring(clipName))
    return c.mutate({
      read = function() return { proxy = (cl:GetClipProperty() or {})["Proxy Media Path"] } end,
      apply = function() return cl:LinkProxyMedia(proxyPath) end,
      check = function(_, a) return a.proxy ~= nil and a.proxy ~= "" end,
    }, opts)
  end

  function M.delete_bin(path, opts)
    local mp = c.media_pool()
    return c.mutate({
      destructive = true,
      read = function() local f = c.bin_by_path(path); return { exists = f ~= nil, clips = f and #(f:GetClipList() or {}) or 0 } end,
      plan = function(b) return { delete_bin = path, clips_lost = b.clips } end,
      apply = function() return mp:DeleteFolders({ c.assert(c.bin_by_path(path), "no bin " .. path) }) end,
      check = function(_, a) return not a.exists end,
    }, opts)
  end

  return M
end
