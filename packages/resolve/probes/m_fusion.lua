-- Fusion composition scripting (#107): node graph built through the FusionComp object a
-- TimelineItem hands back. Never touches fusion.UIManager (Studio-gated, raises a modal).
local c = rr.core
local ctx = dofile(rr.dir .. "/../probes/context.lua")(rr, SCRATCH)
local T = dofile(rr.dir .. "/../probes/harness.lua")(rr, { run = RUN == true, only = ONLY })
local p, mp = ctx.p, ctx.mp
local work = ctx.tl:DuplicateTimeline("probe-fusion")
c.assert(work, "DuplicateTimeline failed")
p:SetCurrentTimeline(work)
local it = work:GetItemListInTrack("video", 1)[1]
local comp = it:AddFusionComp()
c.assert(comp, "AddFusionComp returned nil")

local function toolNames()
  local out = {}
  for _, t in pairs(comp:GetToolList(false) or {}) do out[#out + 1] = t:GetAttrs().TOOLS_Name end
  table.sort(out)
  return out
end

T.case("fusion.comp_object", { "TimelineItem.AddFusionComp", "FusionComp.GetToolList" }, "read-only", function()
  local names = toolNames()
  return { returned = names, verified = #names >= 2, note = "a fresh comp holds MediaIn1 + MediaOut1" }
end)

T.case("fusion.add_tool_set_input", { "FusionComp.AddTool", "Tool.SetInput", "Tool.GetInput", "Tool.SetAttrs" }, "reversible", function()
  comp:Lock()
  local tx = comp:AddTool("TextPlus", -32768, -32768)
  comp:Unlock()
  if not tx then return { returned = false, verified = false } end
  tx:SetInput("StyledText", "THE LEVERAGE AGE")
  tx:SetInput("Size", 0.12)
  tx:SetAttrs({ TOOLS_Name = "ProbeTitle" })
  local txt = tx:GetInput("StyledText")
  return { returned = { text = txt, name = tx:GetAttrs().TOOLS_Name }, verified = txt == "THE LEVERAGE AGE" and tx:GetAttrs().TOOLS_Name == "ProbeTitle" }
end)

T.case("fusion.merge_and_connect", { "FusionComp.AddTool", "FusionComp.FindTool", "Tool.ConnectInput", "Tool.FindMainInput", "Tool.FindMainOutput" }, "reversible", function()
  local mediaIn = comp:FindTool("MediaIn1")
  local mediaOut = comp:FindTool("MediaOut1")
  local title = comp:FindTool("ProbeTitle")
  if not (mediaIn and mediaOut and title) then return { executed = false, note = "missing MediaIn1/MediaOut1/ProbeTitle" } end
  comp:Lock()
  local merge = comp:AddTool("Merge", -32768, -32768)
  local a = merge:ConnectInput("Background", mediaIn)
  local b = merge:ConnectInput("Foreground", title)
  local o = mediaOut:ConnectInput("Input", merge)
  comp:Unlock()
  local src = mediaOut.Input:GetConnectedOutput()
  local srcTool = src and src:GetTool()
  return { returned = { bg = a, fg = b, out = o }, verified = srcTool ~= nil and srcTool:GetAttrs().TOOLS_Name == merge:GetAttrs().TOOLS_Name, note = "MediaOut1 <- " .. tostring(srcTool and srcTool:GetAttrs().TOOLS_Name) }
end)

T.case("fusion.background_and_transform", { "FusionComp.AddTool" }, "reversible", function()
  comp:Lock()
  local bg = comp:AddTool("Background", -32768, -32768)
  local tr = comp:AddTool("Transform", -32768, -32768)
  comp:Unlock()
  if bg then bg:SetInput("TopLeftRed", 0.1); bg:SetInput("TopLeftBlue", 0.6) end
  if tr then tr:SetInput("Size", 1.2); tr:ConnectInput("Input", bg) end
  return { returned = { bg = bg ~= nil, tr = tr ~= nil, blue = bg and bg:GetInput("TopLeftBlue") }, verified = bg ~= nil and tr ~= nil and math.abs((bg:GetInput("TopLeftBlue") or 0) - 0.6) < 1e-6 }
end)

T.case("fusion.keyframes", { "Tool.AddModifier", "Input.GetKeyFrames" }, "reversible", function()
  local tx = comp:FindTool("ProbeTitle")
  if not tx then return { executed = false } end
  local ok = tx:AddModifier("Size", "BezierSpline")
  tx.Size[0] = 0.05
  tx.Size[30] = 0.15
  local kf = tx.Size:GetKeyFrames() or {}
  return { returned = { modifier = ok, keyframes = kf }, verified = c.count(kf) >= 2, note = "animated title size over 30 frames" }
end)

T.case("fusion.undo_and_delete", { "FusionComp.StartUndo", "FusionComp.EndUndo", "Tool.Delete" }, "reversible", function()
  comp:StartUndo("probe")
  local tmp = comp:AddTool("Blur", -32768, -32768)
  comp:EndUndo(true)
  local before = #toolNames()
  if tmp then tmp:Delete() end
  local after = #toolNames()
  return { returned = { before = before, after = after }, verified = tmp ~= nil and after == before - 1 }
end)

T.case("fusion.comp_save_and_export", { "TimelineItem.ExportFusionComp" }, "reversible", function()
  local path = FIX.exportDir .. "/probe-built.comp"
  local s = it:ExportFusionComp(path, it:GetFusionCompCount())
  return { returned = s, verified = s == true and bmd.fileexists(path), note = path }
end)

T.case("fusion.render_frame_check", { "FusionComp.GetAttrs" }, "read-only", function()
  local a = comp:GetAttrs() or {}
  return { returned = { name = a.COMPS_Name, start = a.COMPN_RenderStart, finish = a.COMPN_RenderEnd }, verified = a.COMPS_Name ~= nil }
end)

p:SetCurrentTimeline(ctx.tl)
mp:DeleteTimelines({ work })
return T.results
