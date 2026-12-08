-- 天崩助手：核心（設定、事件、公會名單、共用工具）
local ADDON, ns = ...
ns.VERSION = "0.1.0"
ns.PREFIX = "TianBeng"
ns.IsForever = (WOW_PROJECT_ID ~= nil and WOW_PROJECT_CAMELOT ~= nil and WOW_PROJECT_ID == WOW_PROJECT_CAMELOT)

local DEFAULTS = {
  orders = {},        -- [id] = 委託單
  recipes = {},       -- [角色全名] = { profs = { [專業] = { r, m, tu, ids = {spellID,...} } } }
  settings = {
    announceLevel = true,   -- 公會頻道播報升級
    everyLevel = false,     -- false = 只播整 10 級
    announceRecipe = true,  -- 播報新學會的配方
    orderSound = false,     -- 有人下你會做的委託時播放音效
    notifyOrders = true,    -- 有人下你會做的委託時在聊天框提示
    officerRank = 1,        -- 階級編號小於等於此值視為幹部（0 = 會長）
    minimap = { angle = 200, hide = false },
  },
}

local function fill(dst, src)
  for k, v in pairs(src) do
    if type(v) == "table" then
      if type(dst[k]) ~= "table" then dst[k] = {} end
      fill(dst[k], v)
    elseif dst[k] == nil then
      dst[k] = v
    end
  end
end

-- ---------- 事件 ----------
local frame = CreateFrame("Frame")
local handlers = {}
function ns.On(event, fn)
  if not handlers[event] then
    handlers[event] = {}
    frame:RegisterEvent(event)
  end
  table.insert(handlers[event], fn)
end
frame:SetScript("OnEvent", function(_, event, ...)
  for _, fn in ipairs(handlers[event] or {}) do
    local ok, err = pcall(fn, ...)
    if not ok then ns.Debug(event .. " 錯誤：" .. tostring(err)) end
  end
end)
ns.frame = frame

-- ---------- 工具 ----------
function ns.Print(msg)
  DEFAULT_CHAT_FRAME:AddMessage("|cffe8b84a[天崩助手]|r " .. tostring(msg))
end
function ns.Debug(msg)
  if ns.db and ns.db.debug then ns.Print("|cff888888" .. tostring(msg) .. "|r") end
end
function ns.Now()
  return (GetServerTime and GetServerTime()) or time()
end
function ns.Realm()
  return (GetNormalizedRealmName and GetNormalizedRealmName()) or (GetRealmName() or ""):gsub("%s", "")
end
-- 一律用「角色-伺服器」當作身分
function ns.Full(name)
  if not name or name == "" then return nil end
  if name:find("-", 1, true) then return name end
  return name .. "-" .. ns.Realm()
end
function ns.Me() return ns.Full(UnitName("player")) end
function ns.Short(full)
  if not full then return "" end
  if Ambiguate then return Ambiguate(full, "short") end
  return (full:gsub("%-.*$", ""))
end

-- 外來文字的清理：只保留物品連結，其餘 | 控制碼一律跳脫，避免竄改介面
local LINK_PATTERN = "|c%x%x%x%x%x%x%x%x|Hitem:[%-%d:]+|h%[[^%]|]+%]|h|r"
function ns.Clean(text, maxLen)
  text = tostring(text or ""):gsub("[\r\n\t]", " ")
  local links, n = {}, 0
  text = text:gsub(LINK_PATTERN, function(link)
    n = n + 1
    links[n] = link
    return "\1" .. n .. "\1"
  end)
  text = text:gsub("|", "||")
  text = text:gsub("\1(%d+)\1", function(i) return links[tonumber(i)] or "" end)
  maxLen = maxLen or 200
  if #text > maxLen then
    -- 避免切在 UTF-8 字元中間
    local cut = maxLen
    while cut > 0 do
      local b = text:byte(cut + 1)
      if not b or b < 0x80 or b >= 0xC0 then break end
      cut = cut - 1
    end
    text = text:sub(1, cut)
  end
  return text
end

function ns.Ago(ts)
  local d = ns.Now() - (ts or 0)
  if d < 60 then return "剛剛" end
  if d < 3600 then return math.floor(d / 60) .. " 分鐘前" end
  if d < 86400 then return math.floor(d / 3600) .. " 小時前" end
  return math.floor(d / 86400) .. " 天前"
end

-- ---------- 公會名單 ----------
ns.roster = {}
function ns.RequestRoster()
  if C_GuildInfo and C_GuildInfo.GuildRoster then C_GuildInfo.GuildRoster()
  elseif GuildRoster then GuildRoster() end
end
ns.On("GUILD_ROSTER_UPDATE", function()
  local roster = {}
  local total = (GetNumGuildMembers and GetNumGuildMembers()) or 0
  for i = 1, total do
    local name, rankName, rankIndex, level, classDisplay, _, _, _, online, _, classFile = GetGuildRosterInfo(i)
    local full = ns.Full(name)
    if full then
      roster[full] = { rank = rankName, rankIndex = rankIndex, level = level, class = classDisplay, classFile = classFile, online = online and true or false }
    end
  end
  ns.roster = roster
  if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
end)
function ns.InGuild(full) return ns.roster[ns.Full(full)] ~= nil end
function ns.IsOnline(full) local r = ns.roster[ns.Full(full)]; return r and r.online end
function ns.IsOfficer(full)
  local r = ns.roster[ns.Full(full)]
  return r ~= nil and r.rankIndex ~= nil and r.rankIndex <= (ns.db.settings.officerRank or 1)
end
function ns.ClassColor(full)
  local r = ns.roster[ns.Full(full)]
  local c = r and r.classFile and RAID_CLASS_COLORS and RAID_CLASS_COLORS[r.classFile]
  if c and c.colorStr then return "|c" .. c.colorStr end
  return "|cffffffff"
end

-- ---------- 啟動 ----------
ns.On("ADDON_LOADED", function(name)
  if name ~= ADDON then return end
  TianBengDB = TianBengDB or {}
  fill(TianBengDB, DEFAULTS)
  ns.db = TianBengDB
  if ns.Orders and ns.Orders.Purge then ns.Orders.Purge() end
end)

ns.On("PLAYER_LOGIN", function()
  if C_ChatInfo and C_ChatInfo.RegisterAddonMessagePrefix then
    C_ChatInfo.RegisterAddonMessagePrefix(ns.PREFIX)
  end
  ns.RequestRoster()
  if ns.UI and ns.UI.Init then ns.UI.Init() end
  if ns.Sync and ns.Sync.Start then ns.Sync.Start() end
end)

SLASH_TIANBENG1 = "/tb"
SLASH_TIANBENG2 = "/天崩"
SlashCmdList.TIANBENG = function(msg)
  msg = (msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  if msg == "debug" then
    ns.db.debug = not ns.db.debug
    ns.Print("除錯訊息：" .. (ns.db.debug and "開" or "關"))
  elseif msg == "sync" then
    if ns.Sync then ns.Sync.Hello() end
    ns.Print("已向公會要求同步")
  elseif msg == "version" or msg == "v" then
    ns.Print("版本 " .. ns.VERSION .. (ns.IsForever and "（永恆版）" or ""))
  else
    if ns.UI and ns.UI.Toggle then ns.UI.Toggle() end
  end
end
