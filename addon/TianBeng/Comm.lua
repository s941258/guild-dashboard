-- 天崩助手：公會隱藏頻道通訊（分段、節流、版本提示）
local ADDON, ns = ...
local Comm = {}
ns.Comm = Comm

local SEP = "\t"
local CHUNK = 230          -- 單則訊息上限 255 bytes，留空間給標頭
local handlers = {}
local queue = {}
local tokens, MAX_TOKENS = 6, 6
local seq = 0
local partial = {}         -- [sender .. seq] = { n, parts, t }
local warnedVersion = false

function Comm.Handle(kind, fn) handlers[kind] = fn end

local function rawSend(msg, channel, target)
  if C_ChatInfo and C_ChatInfo.SendAddonMessage then
    C_ChatInfo.SendAddonMessage(ns.PREFIX, msg, channel, target)
  elseif SendAddonMessage then
    SendAddonMessage(ns.PREFIX, msg, channel, target)
  end
end

-- 每 0.5 秒補 1 個額度，最多一次送 6 則，避免被伺服器限流
local function pump()
  tokens = math.min(MAX_TOKENS, tokens + 0.5)
  while tokens >= 1 and #queue > 0 do
    local item = table.remove(queue, 1)
    rawSend(item[1], item[2], item[3])
    if ns.stats then ns.stats.sent = ns.stats.sent + 1 end
    tokens = tokens - 1
  end
end
if C_Timer and C_Timer.NewTicker then C_Timer.NewTicker(0.5, pump) end
Comm._pump = pump

-- 送出：kind + 欄位，太長會自動分段
function Comm.Send(kind, fields, channel, target)
  channel = channel or "GUILD"
  if channel == "GUILD" and not IsInGuild() then return end
  local clean = {}
  for i, v in ipairs(fields or {}) do clean[i] = tostring(v == nil and "" or v):gsub("[\t\r\n]", " ") end
  local body = kind .. SEP .. table.concat(clean, SEP)
  if #body <= CHUNK then
    table.insert(queue, { "1" .. SEP .. body, channel, target })
  else
    seq = (seq % 9999) + 1
    local n = math.ceil(#body / CHUNK)
    for i = 1, n do
      local part = body:sub((i - 1) * CHUNK + 1, i * CHUNK)
      table.insert(queue, { "M" .. seq .. ":" .. i .. ":" .. n .. SEP .. part, channel, target })
    end
  end
  pump()
end

local function split(s)
  local out, i = {}, 1
  for field in (s .. SEP):gmatch("(.-)" .. SEP) do out[i] = field; i = i + 1 end
  return out
end

local function dispatch(sender, channel, body)
  local f = split(body)
  local kind = table.remove(f, 1)
  ns.stats.lastKind = kind
  local fn = handlers[kind]
  if fn then
    local ok, err = pcall(fn, sender, f, channel)
    if not ok then ns.Debug("處理 " .. tostring(kind) .. " 失敗：" .. tostring(err)) end
  end
end

function Comm.OnMessage(prefix, msg, channel, sender)
  if prefix ~= ns.PREFIX then return end
  sender = ns.Canon(sender)
  if not sender or ns.SamePlayer(sender, ns.Me()) then return end
  -- 只接受公會成員（公會名單還沒載入時先放行）
  if next(ns.roster) and not ns.InGuild(sender) then
    ns.stats.rejected = ns.stats.rejected + 1
    ns.Debug("忽略非公會成員的訊息：" .. sender)
    return
  end
  ns.stats.recv = ns.stats.recv + 1
  ns.stats.lastFrom = sender
  local head, rest = msg:match("^([^\t]*)\t(.*)$")
  if not head then return end
  if head == "1" then
    dispatch(sender, channel, rest)
    return
  end
  local id, i, n = head:match("^M(%d+):(%d+):(%d+)$")
  if not id then return end
  i, n = tonumber(i), tonumber(n)
  if n > 40 or i > n then return end
  local key = sender .. "#" .. id
  local p = partial[key]
  if not p then p = { n = n, parts = {}, got = 0, t = ns.Now() }; partial[key] = p end
  if not p.parts[i] then p.parts[i] = rest; p.got = p.got + 1 end
  if p.got == p.n then
    partial[key] = nil
    dispatch(sender, channel, table.concat(p.parts))
  end
  -- 清掉一分鐘還沒收齊的殘片
  for k, v in pairs(partial) do if ns.Now() - v.t > 60 then partial[k] = nil end end
end
ns.On("CHAT_MSG_ADDON", Comm.OnMessage)

-- 版本提示：逐段比數字（0.10.0 > 0.9.0）
function Comm.Newer(a, b)
  local pa, pb = {}, {}
  for n in tostring(a):gmatch("%d+") do pa[#pa + 1] = tonumber(n) end
  for n in tostring(b):gmatch("%d+") do pb[#pb + 1] = tonumber(n) end
  for i = 1, math.max(#pa, #pb) do
    local x, y = pa[i] or 0, pb[i] or 0
    if x ~= y then return x > y end
  end
  return false
end
Comm.Handle("V", function(sender, f)
  local theirs = f[1] or ""
  if not warnedVersion and Comm.Newer(theirs, ns.BASE_VERSION) then
    warnedVersion = true
    ns.Print("公會裡有人用新版 " .. theirs .. "，你的是 " .. ns.VERSION .. "，記得到公會網站下載更新。")
  end
end)

-- 公會消息（升級、配方、警報的文字）
Comm.Handle("GN", function(sender, f)
  local text = ns.Clean(f[1], 240)
  if text ~= "" then ns.GuildLine(text) end
end)
