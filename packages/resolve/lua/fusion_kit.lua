-- fusion_kit v0 (#317): the reviewed code that turns an AnimationSpec (data) into a Fusion composition.
-- Contract: docs/superpowers/specs/2026-10-06-fusion-kit-v0.md. The only entry points the runner calls
-- are M.run / M.render_job / M.job_status / M.clear_jobs, each taking one JSON string. The JSON is
-- decoded by rr.json (no loadstring) and validated here again (defence in depth); nothing in a spec
-- is ever executed.
-- Verified behaviour on Free 21.1.1.10 (2026-10-06): Text+ shapes Persian right-to-left (Vazirmatn in
-- ~/Library/Fonts); comp:Paste/Execute of .setting text do nothing from the bridge; a mask on a
-- Transform only limits the transform, so masks sit on generators; mask Width is relative to the frame
-- width and Height to the frame height.
-- Never reads fusion.UIManager, never calls Composition:Render, only creates new timelines.
return function(rr)
  local c, json = rr.core, rr.json
  local M = {}

  M.TOKENS = { ink = "1A1A1A", ink2 = "2A2A2A", gold = "E5B53B", paper = "F2F0EA",
    purple = "A48BCE", teal = "6CC5B2", coral = "E47A5B", blue = "6BA2DA" }
  M.CANDY = { "F2C95A", "E47A5B", "C97FB6", "A48BCE", "6BA2DA", "6CC5B2" }
  local KINDS = { background = true, text = true, rect = true, circle = true, line = true }
  local PRESETS = { fade = true, rise = true, scale_pop = true, draw_on = true, pulse = true, stagger = true }
  local FAMILIES = { Vazirmatn = true, Inter = true, Fraunces = true, ["JetBrains Mono"] = true }
  local STYLES = { Bold = true, ExtraBold = true, SemiBold = true, Regular = true }

  function M.rgb(hex)
    return tonumber(hex:sub(1, 2), 16) / 255, tonumber(hex:sub(3, 4), 16) / 255, tonumber(hex:sub(5, 6), 16) / 255
  end

  -- Easing on t in [0,1]. Mirrored exactly in packages/resolve/fusion/manifest.ts.
  M.ease = {
    linear = function(t) return t end,
    out = function(t) return 1 - (1 - t) ^ 3 end,
    inout = function(t) if t < 0.5 then return 4 * t ^ 3 end return 1 - (-2 * t + 2) ^ 3 / 2 end,
    back = function(t) local s = 1.70158 * 1.1; local u = t - 1; return u * u * ((s + 1) * u + s) + 1 end,
  }

  -- Keyframe frames for a tween: f0, f0+2, …, always ending on f1.
  function M.sample_frames(f0, f1)
    local out, f = {}, f0
    while true do out[#out + 1] = f; if f >= f1 then break end; f = math.min(f + 2, f1) end
    return out
  end

  ---------------------------------------------------------------- validation (mirrors spec.ts)
  local function fail(msg) error("fusion_kit: " .. msg, 0) end
  local function num(v, lo, hi, what) if type(v) ~= "number" or v < lo or v > hi then fail(what .. " out of range") end return v end
  local function xy(v, what) if type(v) ~= "table" or #v ~= 2 then fail(what .. " must be [x,y]") end num(v[1], 0, 1, what); num(v[2], 0, 1, what); return v end
  local function token(v, what, allow_candy)
    if allow_candy and v == "candy" then return v end
    if type(v) ~= "string" or not M.TOKENS[v] then fail(what .. " must be a brand token") end
    return v
  end
  local function font(f, what) if type(f) ~= "table" or not FAMILIES[f.family] or not STYLES[f.style] then fail(what .. " font not allowed") end return f end
  local function text(s, what)
    if type(s) ~= "string" or #s == 0 or #s > 480 or s:find("[{}%[%]<>`$\\=;]") then fail(what .. " text not allowed") end
    return s
  end

  local function validate(spec)
    if type(spec) ~= "table" or spec.version ~= 0 then fail("spec.version must be 0") end
    local cv = spec.canvas or {}
    if cv.width ~= 1080 or cv.height ~= 1920 or cv.fps ~= 30 then fail("canvas must be 1080x1920@30") end
    num(cv.frames, 1, 300, "canvas.frames")
    if type(spec.layers) ~= "table" or #spec.layers < 1 or #spec.layers > 24 then fail("1..24 layers") end
    local ids = {}
    for i, l in ipairs(spec.layers) do
      if type(l.id) ~= "string" or not l.id:match("^[a-z][a-z0-9_]*$") or #l.id > 24 then fail("layer " .. i .. " id") end
      if ids[l.id] then fail("duplicate id " .. l.id) end
      ids[l.id] = l
      if not KINDS[l.kind] then fail("layer " .. l.id .. " kind") end
      if l.kind == "background" then token(l.color, l.id)
      elseif l.kind == "text" then text(l.text, l.id); font(l.font, l.id); num(l.size, 0.01, 0.3, l.id .. ".size"); xy(l.center, l.id .. ".center"); token(l.color, l.id, true)
        if l.box then xy(l.box, l.id .. ".box") end
      elseif l.kind == "rect" then xy(l.center, l.id); xy(l.size, l.id .. ".size"); num(l.radius, 0, 1, l.id .. ".radius"); token(l.color, l.id)
        if l.label then text(l.label.text, l.id .. ".label"); font(l.label.font, l.id .. ".label"); num(l.label.size, 0.01, 0.3, l.id .. ".label.size"); token(l.label.color, l.id .. ".label") end
      elseif l.kind == "circle" then xy(l.center, l.id); num(l.diameter, 0.005, 1, l.id .. ".diameter"); token(l.color, l.id)
      elseif l.kind == "line" then xy(l.from, l.id); xy(l.to, l.id); num(l.width, 0.001, 0.05, l.id .. ".width"); token(l.color, l.id) end
      if l.glow ~= nil then num(l.glow, 0, 2, l.id .. ".glow") end
      if l.opacity ~= nil then num(l.opacity, 0, 1, l.id .. ".opacity") end
      for _, m in ipairs(l.motion or {}) do if not PRESETS[m.preset] then fail(l.id .. " motion preset " .. tostring(m.preset)) end end
    end
    return ids
  end

  ---------------------------------------------------------------- building
  local W, H = 1080, 1920

  local function new_builder(comp)
    local K = { comp = comp, layers = {} }
    local function add(id, name)
      local t = c.assert(comp:AddTool(id, -32768, -32768), "AddTool " .. id)
      t:SetAttrs({ TOOLS_Name = name })
      return t
    end
    local function color(tool, prefix, hex, alpha)
      local r, g, b = M.rgb(hex)
      tool:SetInput(prefix .. "Red", r); tool:SetInput(prefix .. "Green", g); tool:SetInput(prefix .. "Blue", b)
      tool:SetInput(prefix .. "Alpha", alpha or 1)
    end
    -- Generators ignore Width/Height unless UseFrameFormatSettings is off (rev 3, 2026-10-06: the
    -- candy segments rendered full-frame and overlapped, so only blue→pink showed).
    local function canvas(tool, w, h)
      tool:SetInput("UseFrameFormatSettings", 0)
      tool:SetInput("Width", w or W); tool:SetInput("Height", h or H)
    end
    local function text_tool(name, str, f, size, center, hex, w, h)
      local tx = add("TextPlus", name)
      canvas(tx, w, h)
      tx:SetInput("StyledText", str)
      tx:SetInput("Font", f.family); tx:SetInput("Style", f.style)
      tx:SetInput("Size", size); tx:SetInput("Center", center)
      local r, g, b = M.rgb(hex)
      tx:SetInput("Red1", r); tx:SetInput("Green1", g); tx:SetInput("Blue1", b)
      return tx
    end

    -- Transparent base so every layer, including the first, gets a Merge (opacity, rise).
    local base = add("Background", "base")
    canvas(base); color(base, "TopLeft", "000000", 0)
    K.top = base

    -- image → [glow] → Transform(pivot) → Merge(center) onto the stack.
    local function finish_layer(l, img, pivot, merge_center)
      if l.glow and l.glow > 0 then
        -- A blurred copy merged behind the layer: a halo that never changes the layer's own colour
        -- (rev 2: SoftGlow on top brightened the pill fill, ΔE 10.4 against gold).
        local blur = add("Blur", l.id .. "_glowblur"); blur:ConnectInput("Input", img)
        blur:SetInput("XBlurSize", 12 * l.glow); blur:SetInput("Blend", math.min(1, l.glow))
        local g = add("Merge", l.id .. "_glow"); g:ConnectInput("Background", blur); g:ConnectInput("Foreground", img)
        img = g
      end
      local xf = add("Transform", l.id .. "_xf")
      xf:ConnectInput("Input", img)
      xf:SetInput("Pivot", pivot)
      local m = add("Merge", l.id .. "_merge")
      m:ConnectInput("Background", K.top); m:ConnectInput("Foreground", xf)
      m:SetInput("Center", merge_center)
      m:SetInput("Blend", l.opacity or 1)
      K.top = m
      K.layers[l.id] = { layer = l, xf = xf, merge = m, merge_center = merge_center }
      return K.layers[l.id]
    end

    function K.background(l)
      local bg = add("Background", l.id .. "_fill"); canvas(bg); color(bg, "TopLeft", M.TOKENS[l.color], 1)
      return finish_layer(l, bg, { 0.5, 0.5 }, { 0.5, 0.5 })
    end

    function K.text(l)
      if l.color ~= "candy" then
        local tx = text_tool(l.id .. "_text", l.text, l.font, l.size, l.center, M.TOKENS[l.color])
        return finish_layer(l, tx, l.center, { 0.5, 0.5 })
      end
      -- Candy: the title gets its own canvas (box). Adjacent two-colour horizontal segments make the
      -- multi-stop gradient; Merge "In" keeps the gradient only inside the text's alpha.
      local box = l.box or { 0.8, 0.1 }
      local bw, bh = math.floor(box[1] * W + 0.5), math.floor(box[2] * H + 0.5)
      local tx = text_tool(l.id .. "_text", l.text, l.font, l.size * W / bw, { 0.5, 0.5 }, "FFFFFF", bw, bh)
      local grad = add("Background", l.id .. "_gbase"); canvas(grad, bw, bh); color(grad, "TopLeft", "000000", 0)
      local n = #M.CANDY - 1
      local segw = math.ceil(bw / n) + 2
      for k = 1, n do
        local seg = add("Background", l.id .. "_seg" .. k); canvas(seg, segw, bh)
        seg:SetInput("Type", "Horizontal")
        color(seg, "TopLeft", M.CANDY[k], 1); color(seg, "TopRight", M.CANDY[k + 1], 1)
        local sm = add("Merge", l.id .. "_segm" .. k)
        sm:ConnectInput("Background", grad); sm:ConnectInput("Foreground", seg)
        sm:SetInput("Center", { (k - 0.5) / n, 0.5 })
        grad = sm
      end
      local inm = add("Merge", l.id .. "_in")
      inm:ConnectInput("Background", tx); inm:ConnectInput("Foreground", grad)
      inm:SetInput("Operator", "In")
      return finish_layer(l, inm, { 0.5, 0.5 }, l.center)
    end

    function K.rect(l)
      local fill = add("Background", l.id .. "_fill"); canvas(fill); color(fill, "TopLeft", M.TOKENS[l.color], 1)
      local mask = add("RectangleMask", l.id .. "_mask")
      mask:SetInput("Width", l.size[1]); mask:SetInput("Height", l.size[2])
      mask:SetInput("CornerRadius", l.radius); mask:SetInput("Center", l.center)
      fill:ConnectInput("EffectMask", mask)
      local img = fill
      if l.label then
        local lab = text_tool(l.id .. "_label", l.label.text, l.label.font, l.label.size, l.center, M.TOKENS[l.label.color])
        local lm = add("Merge", l.id .. "_lab")
        lm:ConnectInput("Background", fill); lm:ConnectInput("Foreground", lab)
        img = lm
      end
      local r = finish_layer(l, img, l.center, { 0.5, 0.5 }); r.mask = mask; r.mask_full = l.size[1]
      return r
    end

    function K.circle(l)
      local fill = add("Background", l.id .. "_fill"); canvas(fill); color(fill, "TopLeft", M.TOKENS[l.color], 1)
      local mask = add("EllipseMask", l.id .. "_mask")
      mask:SetInput("Width", l.diameter); mask:SetInput("Height", l.diameter * W / H); mask:SetInput("Center", l.center)
      fill:ConnectInput("EffectMask", mask)
      return finish_layer(l, fill, l.center, { 0.5, 0.5 })
    end

    function K.line(l)
      local fill = add("Background", l.id .. "_fill"); canvas(fill); color(fill, "TopLeft", M.TOKENS[l.color], 1)
      local dx, dy = (l.to[1] - l.from[1]) * W, (l.to[2] - l.from[2]) * H
      local len = math.sqrt(dx * dx + dy * dy)
      local mask = add("RectangleMask", l.id .. "_mask")
      mask:SetInput("Width", len / W); mask:SetInput("Height", l.width * W / H)
      mask:SetInput("Angle", math.deg(math.atan2(dy, dx)))
      local mid = { (l.from[1] + l.to[1]) / 2, (l.from[2] + l.to[2]) / 2 }
      mask:SetInput("Center", mid)
      fill:ConnectInput("EffectMask", mask)
      local r = finish_layer(l, fill, mid, { 0.5, 0.5 }); r.mask = mask; r.mask_full = len / W
      return r
    end

    return K
  end

  ---------------------------------------------------------------- motion
  local function tween(tool, input, a, b, f0, f1, ease)
    local fn = M.ease[ease]
    local point = type(a) == "table"
    tool:AddModifier(input, point and "XYPath" or "BezierSpline")
    -- AddModifier plants a keyframe at frame 0 holding the input's current value (rev 1, 2026-10-06):
    -- pin frame 0 to the start value so a tween that starts later holds `a` until it begins.
    if f0 > 0 then tool[input][0] = a end
    for _, f in ipairs(M.sample_frames(f0, f1)) do
      local t = (f1 == f0) and 1 or (f - f0) / (f1 - f0)
      local e = fn(t)
      if point then tool[input][f] = { a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e }
      else tool[input][f] = a + (b - a) * e end
    end
  end

  local function apply(h, m, shift, last)
    local f0, f1 = math.min(m.from_frame + shift, last), math.min(m.to_frame + shift, last)
    if m.preset == "fade" then tween(h.merge, "Blend", 0, h.layer.opacity or 1, f0, f1, "out")
    elseif m.preset == "rise" then
      local mc = h.merge_center
      tween(h.merge, "Center", { mc[1], mc[2] - m.distance }, { mc[1], mc[2] }, f0, f1, "out")
    elseif m.preset == "scale_pop" then tween(h.xf, "Size", m.from, 1, f0, f1, "back")
    elseif m.preset == "draw_on" then
      c.assert(h.mask, "draw_on needs a rect or line")
      tween(h.mask, "Width", 0, h.mask_full, f0, f1, "inout")
    elseif m.preset == "pulse" then
      h.xf:AddModifier("Size", "BezierSpline")
      if f0 > 0 then h.xf.Size[0] = 1 end
      for _, f in ipairs(M.sample_frames(f0, f1)) do
        local t = (f1 == f0) and 1 or (f - f0) / (f1 - f0)
        h.xf.Size[f] = 1 + m.amount * math.sin(2 * math.pi * m.cycles * t)
      end
    end
  end

  ---------------------------------------------------------------- manifest (read-back)
  local WIRES = { "Input", "Background", "Foreground", "EffectMask", "Image" }
  local STATIC = {
    Background = { "UseFrameFormatSettings", "Type", "Width", "Height", "TopLeftRed", "TopLeftGreen", "TopLeftBlue", "TopLeftAlpha" },
    TextPlus = { "StyledText", "Font", "Style", "Size", "Center", "Red1", "Green1", "Blue1", "Width", "Height" },
    RectangleMask = { "Width", "Height", "CornerRadius", "Center", "Angle" },
    EllipseMask = { "Width", "Height", "Center" },
    Transform = { "Pivot" },
    Merge = { "Operator" },
    Blur = { "XBlurSize", "Blend" },
  }
  local ANIM = { Merge = { "Blend", "Center" }, Transform = { "Size" }, RectangleMask = { "Width" } }

  local function plainv(v)
    if type(v) == "table" then return { v[1], v[2] } end
    return v
  end

  function M.manifest(comp, frames)
    local samples = { 0, math.floor(frames / 4), math.floor(frames / 2), math.floor(3 * frames / 4), frames - 1 }
    local nodes = {}
    for _, t in pairs(comp:GetToolList(false) or {}) do
      local a = t:GetAttrs()
      local id = a.TOOLS_RegID
      if id ~= "BezierSpline" and id ~= "XYPath" then
        local n = { name = a.TOOLS_Name, id = id, wires = {}, static = {}, anim = {} }
        for _, inp in ipairs(WIRES) do
          local ok, o = pcall(function() return t[inp] and t[inp]:GetConnectedOutput() end)
          if ok and o then n.wires[inp] = o:GetTool():GetAttrs().TOOLS_Name end
        end
        for _, inp in ipairs(STATIC[id] or {}) do n.static[inp] = plainv(t:GetInput(inp)) end
        for _, inp in ipairs(ANIM[id] or {}) do
          local ok, o = pcall(function() return t[inp]:GetConnectedOutput() end)
          if ok and o then
            local vals = {}
            for _, f in ipairs(samples) do vals[#vals + 1] = plainv(t:GetInput(inp, f)) end
            n.anim[inp] = vals
          end
        end
        nodes[#nodes + 1] = n
      end
    end
    table.sort(nodes, function(x, y) return x.name < y.name end)
    return { samples = samples, nodes = nodes }
  end

  ---------------------------------------------------------------- entry points (JSON in, plain table out)
  function M.run(payload_json)
    local p = json.decode(payload_json)
    local spec, name = p.spec, p.timeline
    if type(name) ~= "string" or not name:match("^fx%-[0-9a-f]+$") then fail("timeline name must be fx-<hex>") end
    validate(spec)
    local proj, mp = c.project(), c.media_pool()
    local tl = c.assert(mp:CreateEmptyTimeline(name), "CreateEmptyTimeline failed (name taken?)")
    proj:SetCurrentTimeline(tl)
    tl:SetSetting("useCustomSettings", "1")
    tl:SetSetting("timelineResolutionWidth", "1080"); tl:SetSetting("timelineResolutionHeight", "1920")
    tl:SetSetting("timelineFrameRate", "30")
    local item = c.assert(tl:InsertFusionCompositionIntoTimeline(), "InsertFusionCompositionIntoTimeline failed")
    local comp = item:GetFusionCompByIndex(1)
    comp:Lock()
    local K = new_builder(comp)
    for _, l in ipairs(spec.layers) do K[l.kind](l) end
    local out = c.assert(comp:FindTool("MediaOut1"), "no MediaOut1")
    out:ConnectInput("Input", K.top)
    comp:Unlock()
    local last = spec.canvas.frames - 1
    for _, l in ipairs(spec.layers) do
      for _, m in ipairs(l.motion or {}) do
        if m.preset == "stagger" then
          for k, id in ipairs(m.of) do
            local h = c.assert(K.layers[id], "stagger: unknown layer " .. id)
            apply(h, m["then"], (k - 1) * m.step_frames, last)
          end
        else apply(K.layers[l.id], m, 0, last) end
      end
    end
    return { timeline = name, item_frames = item:GetDuration(), manifest = M.manifest(comp, spec.canvas.frames) }
  end

  -- args: { dir, name, frames }. Renders frames [0, frames) of the current timeline (H.264 MP4).
  function M.render_job(args_json)
    local a = json.decode(args_json)
    if type(a.dir) ~= "string" or not a.dir:match("^/Users/[%w%._/%-]+$") then fail("render dir") end
    if type(a.name) ~= "string" or not a.name:match("^[%w%-_]+$") then fail("render name") end
    num(a.frames, 1, 300, "frames")
    local proj = c.project()
    local tl = proj:GetCurrentTimeline()
    local s = tl:GetStartFrame()
    proj:SetCurrentRenderFormatAndCodec("mp4", "H264")
    proj:SetRenderSettings({ SelectAllFrames = false, MarkIn = s, MarkOut = s + a.frames - 1, TargetDir = a.dir, CustomName = a.name })
    local id = proj:AddRenderJob()
    return { job = id, started = proj:StartRendering({ id }, false) }
  end

  function M.job_status(args_json)
    local a = json.decode(args_json)
    local st = c.project():GetRenderJobStatus(a.job) or {}
    return { status = st.JobStatus, percent = st.CompletionPercentage, ms = st.TimeTakenToRenderInMs }
  end

  function M.clear_jobs()
    local p, n = c.project(), 0
    for _, j in ipairs(p:GetRenderJobList() or {}) do if p:DeleteRenderJob(j.JobId) then n = n + 1 end end
    return { deleted = n }
  end

  return M
end
