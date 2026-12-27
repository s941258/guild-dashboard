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

-- ---------- 密語對象下線時的處理 ----------
-- 插件密語給不在線的人，遊戲會跳「未找到名為「XXX」的線上玩家」。
-- 1. 送每一段之前先看公會名單，對方不在線就把還沒送的全部丟掉
-- 2. 收到「找不到玩家」或「XXX 下線了」也立刻丟掉，並把那行提示藏起來（只藏插件剛密語過的人）
local whispered = {}       -- [名字] = 最後一次插件密語的時間
local gone = {}            -- [名字] = 確認下線的時間（名單還沒更新前先記著）

local function dropTarget(name)
  if not name then return 0 end
  local n = 0
  for i = #queue, 1, -1 do
    local item = queue[i]
    if item[2] == "WHISPER" and ns.SamePlayer(item[3], name) then table.remove(queue, i); n = n + 1 end
  end
  return n
end
Comm.DropTarget = dropTarget

local function offline(target)
  for name, t in pairs(gone) do
    if ns.Now() - t > 600 then gone[name] = nil
    elseif ns.SamePlayer(name, target) then return true end
  end
  local r = ns.roster and ns.roster[ns.Canon(target) or ""]
  return r ~= nil and r.online == false
end

-- 有人上線就從「已下線」移除
function Comm.MarkOnline(name)
  for k in pairs(gone) do if ns.SamePlayer(k, name) then gone[k] = nil end end
end

-- 每 0.5 秒補 1 個額度，最多一次送 6 則，避免被伺服器限流
local function pump()
  tokens = math.min(MAX_TOKENS, tokens + 0.5)
  while tokens >= 1 and #queue > 0 do
    local item = table.remove(queue, 1)
    if item[2] == "WHISPER" and offline(item[3]) then
      local n = dropTarget(item[3]) + 1
      ns.Debug(("%s 不在線，取消 %d 段密語"):format(tostring(item[3]), n))
      if ns.stats then ns.stats.dropped = (ns.stats.dropped or 0) + n end
    else
    if item[2] == "WHISPER" then whispered[item[3]] = ns.Now() end
    rawSend(item[1], item[2], item[3])
    if ns.stats then ns.stats.sent = ns.stats.sent + 1 end
    tokens = tokens - 1
    end
  end
end

-- 把遊戲的格式字串（例如「未找到名為「%s」的線上玩家。」）轉成比對用的樣式
local function toPattern(fmt)
  if type(fmt) ~= "string" or not fmt:find("%s", 1, true) then return nil end
  local p = fmt:gsub("[%(%)%.%%%+%-%*%?%[%]%^%$]", "%%%0")
  return "^" .. p:gsub("%%%%s", "(.+)", 1) .. "$"
end
local NOT_FOUND = toPattern(ERR_CHAT_PLAYER_NOT_FOUND_S)
local WENT_OFFLINE = toPattern(ERR_FRIEND_OFFLINE_S)

local function recentlyWhispered(name)
  for k, t in pairs(whispered) do
    if ns.Now() - t > 60 then whispered[k] = nil
    elseif ns.SamePlayer(k, name) then return true end
  end
  return false
end

-- 系統訊息：找不到玩家／下線 → 停止送；只藏插件剛密語過的人的「找不到」
local function systemFilter(_, _, msg, ...)
  if ns.Secret(msg) or type(msg) ~= "string" then return false end
  local who = NOT_FOUND and msg:match(NOT_FOUND)
  if who then
    if recentlyWhispered(who) then
      gone[who] = ns.Now()
      dropTarget(who)
      return true
    end
    return false
  end
  who = WENT_OFFLINE and msg:match(WENT_OFFLINE)
  if who then
    who = who:gsub("|H.-|h%[?(.-)%]?|h", "%1")
    gone[who] = ns.Now()
    dropTarget(who)
  end
  return false
end
Comm._systemFilter = systemFilter
if ChatFrame_AddMessageEventFilter then
  pcall(ChatFrame_AddMessageEventFilter, "CHAT_MSG_SYSTEM", systemFilter)
elseif ChatFrameUtil and ChatFrameUtil.AddMessageEventFilter then
  pcall(ChatFrameUtil.AddMessageEventFilter, "CHAT_MSG_SYSTEM", systemFilter)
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
  if next(gone) then Comm.MarkOnline(sender) end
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
