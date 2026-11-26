-- fusion_comp: build Fusion node graphs on a timeline item's composition — titles, merges,
-- backgrounds, keyframes. Verified on Free 21.1.0.17. Never reads fusion.UIManager.
return function(rr)
  local c = rr.core
  local M = {}

  -- The item's last comp, or a new one.
  function M.comp(item, create)
    local n = item:GetFusionCompCount()
    if n == 0 or create then return item:AddFusionComp() end
    return item:GetFusionCompByIndex(n)
  end

  function M.tools(comp)
    local out = {}
    for _, t in pairs(comp:GetToolList(false) or {}) do local a = t:GetAttrs(); out[#out + 1] = { name = a.TOOLS_Name, id = a.TOOLS_RegID } end
    table.sort(out, function(a, b) return a.name < b.name end)
    return out
  end

  -- Title over the item's picture: MediaIn -> Merge(bg) <- TextPlus(fg) -> MediaOut.
  -- spec = { text, size, name }. Returns verification of the wiring and the text.
  function M.title_over(item, spec)
    local comp = M.comp(item, false)
    local mediaIn, mediaOut = comp:FindTool("MediaIn1"), comp:FindTool("MediaOut1")
    c.assert(mediaIn and mediaOut, "comp has no MediaIn1/MediaOut1")
    comp:Lock()
    local tx = comp:AddTool("TextPlus", -32768, -32768)
    tx:SetInput("StyledText", spec.text)
    if spec.size then tx:SetInput("Size", spec.size) end
    if spec.name then tx:SetAttrs({ TOOLS_Name = spec.name }) end
    local merge = comp:AddTool("Merge", -32768, -32768)
    merge:ConnectInput("Background", mediaIn)
    merge:ConnectInput("Foreground", tx)
    mediaOut:ConnectInput("Input", merge)
    comp:Unlock()
    local src = mediaOut.Input:GetConnectedOutput()
    local wired = src and src:GetTool():GetAttrs().TOOLS_Name == merge:GetAttrs().TOOLS_Name
    return { verified = wired and tx:GetInput("StyledText") == spec.text, text = tx:GetInput("StyledText"), tools = M.tools(comp) }
  end

  -- Animate a numeric input between keyframes: { [frame] = value, ... }.
  function M.animate(comp, toolName, input, keys)
    local t = c.assert(comp:FindTool(toolName), "no tool " .. toolName)
    t:AddModifier(input, "BezierSpline")
    for f, v in pairs(keys) do t[input][f] = v end
    return { keyframes = c.count(t[input]:GetKeyFrames()) }
  end

  return M
end
