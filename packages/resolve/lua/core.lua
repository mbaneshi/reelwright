-- core: guarded calls, object access and JSON-safe values. Everything else builds on these.
return function(rr)
  local M = {}

  -- Methods that must never be called or even read on Free: touching them raises the Studio
  -- "You have reached a limitation" modal, which blocks the whole scripting API (seen 2026-10-01).
  M.FORBIDDEN = { UIManager = true, UIDispatcher = true }

  function M.has(obj, name)
    if obj == nil or M.FORBIDDEN[name] then return false end
    local ok, v = pcall(function() return obj[name] end)
    return ok and v ~= nil
  end

  -- obj:name(...) under pcall. Returns { ok = <no error>, value = <first return> , error = <msg> }.
  -- `ok` means only "did not raise": Resolve reports most failures as false/nil, not errors.
  function M.call(obj, name, ...)
    if M.FORBIDDEN[name] then return { ok = false, error = "forbidden on Free: " .. name } end
    if not M.has(obj, name) then return { ok = false, error = "method not present: " .. name } end
    local args = { ... }
    local n = select("#", ...)
    local ok, v = pcall(function() return obj[name](obj, unpack(args, 1, n)) end)
    if ok then return { ok = true, value = v } end
    return { ok = false, error = tostring(v) }
  end

  -- Convert API results to plain JSON-able values: userdata become "<userdata>", depth-limited.
  function M.plain(v, depth)
    depth = depth or 4
    local t = type(v)
    if t == "userdata" then return "<userdata>" end
    if t == "function" then return "<function>" end
    if t ~= "table" then return v end
    if depth <= 0 then return "<table>" end
    local out = {}
    for k, x in pairs(v) do out[k] = M.plain(x, depth - 1) end
    return out
  end

  function M.count(t)
    if type(t) ~= "table" then return 0 end
    local n = 0
    for _ in pairs(t) do n = n + 1 end
    return n
  end

  -- Current objects (nil when absent).
  function M.pm() return resolve:GetProjectManager() end
  function M.project() local pm = M.pm(); return pm and pm:GetCurrentProject() end
  function M.timeline() local p = M.project(); return p and p:GetCurrentTimeline() end
  function M.media_pool() local p = M.project(); return p and p:GetMediaPool() end

  function M.assert(cond, msg) if not cond then error(msg, 2) end return cond end

  -- The one mutation path every module uses (read -> plan -> apply -> re-read -> verify):
  --   spec.read()            -> state before (plain table)
  --   spec.plan(before)      -> what would change (plain table), shown when opts.apply is not true
  --   spec.apply(before)     -> raw API return value(s)
  --   spec.check(before, after, returned) -> true when the re-read proves the change happened
  -- opts.apply = true performs it; spec.destructive additionally needs opts.confirm = true.
  -- A truthy API return is never taken as success on its own: only `verified` is.
  function M.mutate(spec, opts)
    opts = opts or {}
    local before = spec.read()
    local plan = spec.plan and spec.plan(before) or {}
    if not opts.apply then return { applied = false, plan = M.plain(plan), before = M.plain(before) } end
    if spec.destructive and not opts.confirm then
      return { applied = false, refused = "destructive: pass confirm = true", plan = M.plain(plan) }
    end
    local ok, returned = pcall(spec.apply, before)
    if not ok then return { applied = false, error = tostring(returned), plan = M.plain(plan) } end
    local after = spec.read()
    local verified = spec.check(before, after, returned) == true
    return { applied = true, returned = M.plain(returned), verified = verified, before = M.plain(before), after = M.plain(after) }
  end

  -- Find helpers (by name), all nil-safe.
  function M.timeline_by_name(name)
    local p = M.project()
    for i = 1, p:GetTimelineCount() do
      local t = p:GetTimelineByIndex(i)
      if t:GetName() == name then return t end
    end
  end

  function M.bin_by_path(path)
    local f = M.media_pool():GetRootFolder()
    for part in tostring(path):gmatch("[^/]+") do
      local found
      for _, s in ipairs(f:GetSubFolderList() or {}) do if s:GetName() == part then found = s end end
      if not found then return nil end
      f = found
    end
    return f
  end

  return M
end
