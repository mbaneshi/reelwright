-- json: a small, reviewed JSON decoder for the bridge (#317). Pure Lua 5.1: no loadstring, no load,
-- no global access, so decoding a spec can never execute anything. Objects become tables with string
-- keys, arrays become 1-based tables, null becomes json.null (a unique sentinel).
-- Loaded by rr.lua like the other modules (returns function(rr) -> table).
return function(rr)
  local M = {}
  M.null = setmetatable({}, { __tostring = function() return "null" end })

  local byte, sub, char, floor = string.byte, string.sub, string.char, math.floor

  local function utf8(cp)
    if cp < 0x80 then return char(cp) end
    if cp < 0x800 then return char(0xC0 + floor(cp / 0x40), 0x80 + cp % 0x40) end
    if cp < 0x10000 then return char(0xE0 + floor(cp / 0x1000), 0x80 + floor(cp / 0x40) % 0x40, 0x80 + cp % 0x40) end
    return char(0xF0 + floor(cp / 0x40000), 0x80 + floor(cp / 0x1000) % 0x40, 0x80 + floor(cp / 0x40) % 0x40, 0x80 + cp % 0x40)
  end

  function M.decode(s)
    assert(type(s) == "string", "json.decode expects a string")
    local i, n = 1, #s
    local function fail(msg) error(("json: %s at %d"):format(msg, i), 0) end
    local function ws() while i <= n do local c = byte(s, i); if c == 32 or c == 9 or c == 10 or c == 13 then i = i + 1 else break end end end
    local value

    local function hex4()
      local h = sub(s, i, i + 3)
      if not h:match("^%x%x%x%x$") then fail("bad \\u escape") end
      i = i + 4
      return tonumber(h, 16)
    end

    local function str()
      i = i + 1 -- opening quote
      local parts = {}
      while true do
        if i > n then fail("unterminated string") end
        local c = byte(s, i)
        if c == 34 then i = i + 1; break end
        if c < 32 then fail("control character in string") end
        if c == 92 then
          local e = sub(s, i + 1, i + 1); i = i + 2
          if e == '"' then parts[#parts + 1] = '"' elseif e == "\\" then parts[#parts + 1] = "\\"
          elseif e == "/" then parts[#parts + 1] = "/" elseif e == "b" then parts[#parts + 1] = "\b"
          elseif e == "f" then parts[#parts + 1] = "\f" elseif e == "n" then parts[#parts + 1] = "\n"
          elseif e == "r" then parts[#parts + 1] = "\r" elseif e == "t" then parts[#parts + 1] = "\t"
          elseif e == "u" then
            local cp = hex4()
            if cp >= 0xD800 and cp <= 0xDBFF then
              if sub(s, i, i + 1) ~= "\\u" then fail("lone high surrogate") end
              i = i + 2
              local lo = hex4()
              if lo < 0xDC00 or lo > 0xDFFF then fail("bad low surrogate") end
              cp = 0x10000 + (cp - 0xD800) * 0x400 + (lo - 0xDC00)
            end
            parts[#parts + 1] = utf8(cp)
          else fail("bad escape") end
        else
          local j = i
          while j <= n do local d = byte(s, j); if d == 34 or d == 92 or d < 32 then break end; j = j + 1 end
          parts[#parts + 1] = sub(s, i, j - 1); i = j
        end
      end
      return table.concat(parts)
    end

    local function num()
      local a, b = s:find("^-?%d+%.?%d*[eE]?[-+]?%d*", i)
      if not a then fail("bad number") end
      local v = tonumber(sub(s, a, b)); if not v then fail("bad number") end
      i = b + 1
      return v
    end

    local function arr()
      i = i + 1; local out = {}; ws()
      if sub(s, i, i) == "]" then i = i + 1; return out end
      while true do
        out[#out + 1] = value(); ws()
        local c = sub(s, i, i); i = i + 1
        if c == "]" then return out elseif c ~= "," then fail("expected , or ]") end
      end
    end

    local function obj()
      i = i + 1; local out = {}; ws()
      if sub(s, i, i) == "}" then i = i + 1; return out end
      while true do
        ws(); if sub(s, i, i) ~= '"' then fail("expected key") end
        local k = str(); ws()
        if sub(s, i, i) ~= ":" then fail("expected :") end
        i = i + 1
        out[k] = value(); ws()
        local c = sub(s, i, i); i = i + 1
        if c == "}" then return out elseif c ~= "," then fail("expected , or }") end
      end
    end

    value = function()
      ws()
      local c = sub(s, i, i)
      if c == "{" then return obj() elseif c == "[" then return arr() elseif c == '"' then return str()
      elseif c == "t" and sub(s, i, i + 3) == "true" then i = i + 4; return true
      elseif c == "f" and sub(s, i, i + 4) == "false" then i = i + 5; return false
      elseif c == "n" and sub(s, i, i + 3) == "null" then i = i + 4; return M.null
      else return num() end
    end

    local v = value(); ws()
    if i <= n then fail("trailing characters") end
    return v
  end

  return M
end
