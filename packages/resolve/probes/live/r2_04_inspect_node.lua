-- R2.4 inspect an existing node (MediaOut1 / MediaIn1): attrs, input/output lists, main input.
local X = dofile(rr.dir .. "/../probes/live/_r2_ctx.lua")(rr, SCRATCH)
local c = rr.core
c.assert(X.comp, "no comp")
local function names(list) local n = {}; for _, x in pairs(list or {}) do local a = x:GetAttrs(); n[#n + 1] = a.INPS_ID or a.OUTS_ID or a.INPS_Name or "?" end; table.sort(n); return n end
local out = {}
for _, tn in ipairs({ "MediaIn1", "MediaOut1" }) do
  local t = X.comp:FindTool(tn)
  if t then
    local a = t:GetAttrs()
    local mi = t:FindMainInput(1)
    local mo = t:FindMainOutput(1)
    out[tn] = { id = a.TOOLS_RegID, passthrough = a.TOOLB_PassThrough, inputs = names(t:GetInputList()), outputs = names(t:GetOutputList()),
      main_input = mi and mi:GetAttrs().INPS_ID or nil, main_output = mo and mo:GetAttrs().OUTS_ID or nil }
  else out[tn] = "missing" end
end
return out
