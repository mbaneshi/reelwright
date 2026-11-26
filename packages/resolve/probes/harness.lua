-- Mutation-probe harness (#107). A case runs under pcall and reports four separate facts:
--   executed  the call(s) did not raise
--   returned  what the API said (Resolve signals most failures with false/nil, not errors)
--   verified  an independent read-back confirmed the change actually happened
--   cleanup   the case restored what it changed (reversible cases only)
--   unverifiable  the API has no getter that could confirm the change: executed, never verified
-- `executed` alone never counts as working on Free; only `verified` does.
-- mode is passed in explicitly: this file is dofile'd, so it runs in _G and CANNOT see the
-- request's globals (LIST/ONLY). Reading them here as globals silently ran every case in "list"
-- mode and crashed Resolve on 2026-10-01 (the project-delete hazard). Default is list-only:
-- nothing executes unless mode.run is true.
return function(rr, mode)
  mode = mode or {}
  local c = rr.core
  local T = { results = {} }
  -- Isolation: with global ONLY set, run just that case; with LIST set, run none and report ids.
  -- Crash-prone groups run one case per bridge request, so a crash names exactly one case.
  function T.case(id, apis, kind, fn)
    if not mode.run then T.results[#T.results + 1] = { id = id, apis = apis, kind = kind, listed = true }; return end
    if mode.only and mode.only ~= id then return end
    local r = { id = id, apis = apis, kind = kind }
    local ok, res = pcall(fn)
    if ok then
      res = res or {}
      r.executed = res.executed ~= false
      r.returned = c.plain(res.returned, 3)
      r.verified = res.verified == true
      r.cleanup = res.cleanup
      r.note = res.note
      r.unverifiable = res.unverifiable == true
    else
      r.executed = false
      r.verified = false
      r.error = tostring(res)
    end
    T.results[#T.results + 1] = r
  end
  return T
end
