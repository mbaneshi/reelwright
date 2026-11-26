-- color: LUTs, node cache, versions, color groups, grade export. Verified on Free 21.1.0.17.
-- SetLUT accepts paths under the master LUT folder (relative or absolute); a .cube elsewhere is
-- rejected. SetCDL / CopyGrades / ResetAllGrades run but have no getter to confirm them.
return function(rr)
  local c = rr.core
  local M = {}

  function M.set_lut(item, node, lutPath, opts)
    local g = item:GetNodeGraph()
    return c.mutate({
      read = function() return { lut = g:GetLUT(node) } end,
      apply = function() return g:SetLUT(node, lutPath) end,
      check = function(_, a) return a.lut ~= nil and a.lut ~= "" end,
    }, opts)
  end

  function M.add_version(item, name, opts)
    return c.mutate({
      read = function() local has = false; for _, n in ipairs(item:GetVersionNameList(0) or {}) do if n == name then has = true end end; return { has = has } end,
      apply = function() return item:AddVersion(name, 0) end,
      check = function(_, a) return a.has end,
    }, opts)
  end

  function M.export_lut(item, path, size)
    local kind = ({ [17] = resolve.EXPORT_LUT_17PTCUBE, [33] = resolve.EXPORT_LUT_33PTCUBE, [65] = resolve.EXPORT_LUT_65PTCUBE })[size or 33]
    local ok = item:ExportLUT(kind, path)
    return { returned = ok, verified = ok == true and bmd.fileexists(path) }
  end

  -- Executed-only operations, clearly labelled as such in their result.
  function M.cdl(item, cdl) return { returned = item:SetCDL(cdl), verified = nil, unverifiable = true } end
  function M.copy_grade(from, targets) return { returned = from:CopyGrades(targets), verified = nil, unverifiable = true } end

  return M
end
