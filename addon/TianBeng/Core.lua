-- 天崩助手：核心（設定、事件、公會名單、共用工具）
local ADDON, ns = ...
ns.VERSION = "0.3.0.test7"
-- 測試版在版本號後面加 .test 和序號（例如 0.2.4.test4）；插件之間比對版本只用前面三段數字，
-- 這樣用正式版的成員不會被提示「有新版」
ns.BASE_VERSION = ns.VERSION:match("^(%d+%.%d+%.%d+)") or ns.VERSION
ns.PREFIX = "TianBeng"
ns.IsForever = (WOW_PROJECT_ID ~= nil and WOW_PROJECT_CAMELOT ~= nil and WOW_PROJECT_ID == WOW_PROJECT_CAMELOT)

local DEFAULTS = {
  orders = {},        -- [id] = 委託單
  recipes = {},       -- [角色全名] = { profs = { [專業] = { r, m, tu, ids = {spellID,...} } } }
  prices = {},        -- [物品] = { p = 單價, d = 掃描日, by = 誰掃的 }（公會分享的拍賣價格，30 天後清掉）
  catalog = {},       -- [專業] = 完整配方目錄（包括還沒人學的），見 Catalog.lua
  quests = {},        -- [角色] = 同任務資料（任務編號與是否完成），見 Quests.lua
  settings = {
    announceLevel = true,   -- 公會頻道播報升級
    everyLevel = false,     -- false = 只播整 10 級
    announceRecipe = true,  -- 播報新學會的配方
    orderSound = false,     -- 有人下你會做的委託時播放音效
    notifyOrders = true,    -- 有人下你會做的委託時在聊天框提示
    officerRank = 1,        -- 階級編號小於等於此值視為幹部（0 = 會長）
    alarmSend = true,       -- 被聯盟攻擊／擊殺時在公會頻道發警報
    alarmRecv = true,       -- 同地圖的成員發警報時，播放音效並顯示畫面提醒
    sharePrices = true,     -- 用 Auctionator 掃描完，自動把價格分享給公會
    shareQuests = true,     -- 把自己的任務分享給公會（同任務）
    eliteAlert = true,      -- 公會成員也有我的菁英任務時，在聊天框提醒
    minimap = { angle = 200, hide = false },
    -- 外觀
    uiScale = 1,            -- 主視窗大小（0.8～1.5）
    uiAlpha = 1,            -- 主視窗背景不透明度（0.3～1）
    lockMain = false,       -- 鎖定主視窗位置與大小
    guideScale = 1,         -- 帶人小視窗大小（0.7～1.5）
    guideAlpha = 0.96,      -- 帶人小視窗背景不透明度（0.2～1）
    lockGuide = false,      -- 鎖定帶人小視窗位置與大小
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

-- ---------- 秘密值 ----------
-- 新版遊戲在戰鬥中，有些單位資訊、聊天內容是「秘密值」：插件拿得到，但不能比較、判斷或當成字串處理，
-- 一碰就報錯。用到這類資料前先問一下，是秘密值就當成不知道、跳過。
function ns.Secret(...)
  if type(issecretvalue) ~= "function" then return false end
  for i = 1, select("#", ...) do
    local ok, s = pcall(issecretvalue, (select(i, ...)))
    if ok and s then return true end
  end
  return false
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
-- ---------- 名字 ----------
-- 永恆版的角色名是「名 姓」（中間有空格），而且伺服器名稱可能是空的。
-- 所以一律以「公會名單上的寫法」當作身分，不自己硬加「-伺服器」。
local function bare(name)
  -- 去掉結尾的「-伺服器」或單獨的「-」（伺服器名稱不含空白）
  return (tostring(name or ""):gsub("%-[^%s%-]*$", ""))
end
ns.Bare = bare

-- 補上伺服器名稱（伺服器名稱是空的就不補）
function ns.Full(name)
  if not name or name == "" then return nil end
  local b = bare(name)
  if b ~= name and not name:match("%-$") then return name end -- 已經有伺服器名稱
  local realm = ns.Realm()
  if realm and realm ~= "" then return b .. "-" .. realm end
  return b
end

-- 是不是同一個人：去掉伺服器後相同；或其中一邊只有「名」、另一邊是「名 姓」
function ns.SamePlayer(a, b)
  if not a or not b then return false end
  local x, y = bare(a), bare(b)
  if x == "" or y == "" then return false end
  if x == y then return true end
  local fx, fy = x:match("^(%S+)"), y:match("^(%S+)")
  return fx == fy and (not x:find(" ", 1, true) or not y:find(" ", 1, true))
end

-- 轉成公會名單上的寫法（找不到就用補完的名字）
function ns.Canon(name)
  if not name or name == "" then return nil end
  if ns.roster[name] then return name end
  local full = ns.Full(name)
  if full and ns.roster[full] then return full end
  for key in pairs(ns.roster) do
    if ns.SamePlayer(key, name) then return key end
  end
  return full
end

function ns.Me() return ns.Canon(UnitName("player")) end
function ns.Short(full)
  if not full then return "" end
  return bare(full)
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
    local name, rankName, rankIndex, level, classDisplay, _, note, officerNote, online, _, classFile = GetGuildRosterInfo(i)
    local full = ns.Full(name)
    if full then
      local lastOnline
      if GetGuildRosterLastOnline and not online then
        local y, mo, d, h = GetGuildRosterLastOnline(i)
        if y then lastOnline = { y or 0, mo or 0, d or 0, h or 0 } end
      end
      roster[full] = { rank = rankName, rankIndex = rankIndex, level = level, class = classDisplay, classFile = classFile, online = online and true or false,
        note = note, officerNote = officerNote, lastOnline = lastOnline, order = i }
    end
  end
  ns.roster = roster
  ns.Migrate()
  if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
end)
function ns.InGuild(name) return ns.roster[ns.Canon(name) or ""] ~= nil end
function ns.IsOnline(full) local r = ns.roster[ns.Canon(full) or ""]; return r and r.online end
function ns.IsOfficer(full)
  local r = ns.roster[ns.Canon(full) or ""]
  return r ~= nil and r.rankIndex ~= nil and r.rankIndex <= (ns.db.settings.officerRank or 1)
end
function ns.ClassColor(full)
  local r = ns.roster[ns.Canon(full) or ""]
  local c = r and r.classFile and RAID_CLASS_COLORS and RAID_CLASS_COLORS[r.classFile]
  if c and c.colorStr then return "|c" .. c.colorStr end
  return "|cffffffff"
end

-- 舊版存下的名字（例如「路易士-」）轉成公會名單上的寫法
function ns.Migrate()
  if not ns.db or not next(ns.roster) then return end
  local recipes = ns.db.recipes
  for key, c in pairs(recipes) do
    local canon = ns.Canon(key)
    if canon and canon ~= key then
      local target = recipes[canon]
      if not target then
        recipes[canon] = c
      else
        for prof, p in pairs(c.profs) do
          local t = target.profs[prof]
          if not t or (p.tu or 0) > (t.tu or 0) then target.profs[prof] = p end
        end
      end
      recipes[key] = nil
    end
  end
  for _, o in pairs(ns.db.orders) do
    o.req = ns.Canon(o.req) or o.req
    if o.asg then o.asg = ns.Canon(o.asg) or o.asg end
    if o.tgt then o.tgt = ns.Canon(o.tgt) or o.tgt end
  end
end

-- ---------- 被遊戲擋下時，告訴玩家是哪個功能 ----------
local function blocked(addon, func)
  if addon == ADDON then
    ns.Print("|cffff6666遊戲擋下了天崩助手的功能：" .. tostring(func) .. "|r（請截圖給會長）")
  end
end
ns.On("ADDON_ACTION_FORBIDDEN", blocked)
ns.On("ADDON_ACTION_BLOCKED", blocked)

-- ---------- 公會消息 ----------
-- 新版遊戲限制插件自動發聊天訊息，所以自動消息改走插件頻道：
-- 有裝天崩助手的成員會在聊天框看到；想讓所有人看到，再按按鈕手動發到公會頻道。
function ns.GuildLine(text)
  DEFAULT_CHAT_FRAME:AddMessage("|cff40ff40[公會] [天崩助手]|r |cff40ff40" .. tostring(text) .. "|r")
end
function ns.GuildNews(text, offerPost)
  ns.GuildLine(text)
  ns.Comm.Send("GN", { text })
  if offerPost and ns.UI and ns.UI.OfferPost then ns.UI.OfferPost(text) end
end
-- 只在玩家親手操作（按鈕、輸入指令）時呼叫
function ns.PostToGuild(text)
  if not IsInGuild() then return false end
  local ok = pcall(SendChatMessage, text, "GUILD")
  return ok
end

-- ---------- 匯出公會名單（給網站核對用） ----------
local function lastText(r)
  if r.online then return "在線" end
  local t = r.lastOnline
  if not t then return "" end
  local y, mo, d, h = t[1], t[2], t[3], t[4]
  if y > 0 then return y .. " 年前" end
  if mo > 0 then return mo .. " 個月前" end
  if d > 0 then return d .. " 天前" end
  return (h > 0 and h or 1) .. " 小時內"
end
function ns.ExportRoster()
  local list = {}
  for name, r in pairs(ns.roster) do table.insert(list, { name = name, r = r }) end
  table.sort(list, function(a, b)
    if (a.r.rankIndex or 99) ~= (b.r.rankIndex or 99) then return (a.r.rankIndex or 99) < (b.r.rankIndex or 99) end
    return a.name < b.name
  end)
  local clean = function(v) return (tostring(v or ""):gsub("[\t\r\n|]", " ")) end
  local lines = { "天崩助手公會名單 v" .. ns.VERSION .. "　匯出時間 " .. date("%Y-%m-%d %H:%M") .. "　共 " .. #list .. " 人",
    "名字\t階級\t等級\t職業\t最後上線\t公會備註\t幹部備註" }
  for _, e in ipairs(list) do
    local r = e.r
    table.insert(lines, table.concat({ clean(e.name), clean(r.rank), clean(r.level), clean(r.class), clean(lastText(r)), clean(r.note), clean(r.officerNote) }, "\t"))
  end
  return table.concat(lines, "\n"), #list
end

-- ---------- 診斷 ----------
ns.stats = { sent = 0, recv = 0, rejected = 0, lastFrom = nil, lastKind = nil }
function ns.Status()
  local me = ns.Me()
  ns.Print("版本 " .. ns.VERSION .. (ns.IsForever and "（永恆版）" or "（非永恆版？）") .. "　我是「" .. tostring(me) .. "」"
    .. "（遊戲回報：「" .. tostring(UnitName("player")) .. "」，伺服器：「" .. tostring(ns.Realm()) .. "」）")
  local mine = ns.db.recipes[me]
  if mine and next(mine.profs) then
    for prof, p in pairs(mine.profs) do
      ns.Print(("  我的%s：%d/%d，%d 個配方"):format(prof, p.r or 0, p.m or 0, #p.ids))
    end
  else
    ns.Print("  |cffff6666還沒有我的專業資料|r：請打開專業視窗，或輸入 /tb scan")
  end
  local n, names = 0, {}
  for owner in pairs(ns.db.recipes) do n = n + 1; if owner ~= me then table.insert(names, ns.Short(owner)) end end
  ns.Print(("  名冊共 %d 個角色：%s"):format(n, #names > 0 and table.concat(names, "、") or "（只有自己）"))
  local online = 0
  for _, r in pairs(ns.roster) do if r.online then online = online + 1 end end
  ns.Print(("  公會名單 %d 人在線；插件訊息 送出 %d、收到 %d、拒收 %d%s"):format(online, ns.stats.sent, ns.stats.recv, ns.stats.rejected,
    ns.stats.lastFrom and ("，最後收到 " .. ns.Short(ns.stats.lastFrom) .. " 的 " .. tostring(ns.stats.lastKind)) or ""))
  local T = C_TradeSkillUI
  ns.Print(("  專業介面：C_TradeSkillUI %s、GetProfessions %s、GetSkillLineInfo %s"):format(
    T and "有" or "無", GetProfessions and "有" or "無", GetSkillLineInfo and "有" or "無"))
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
  elseif msg == "status" or msg == "s" then
    ns.Status()
  elseif msg == "sos" or msg == "求救" then
    if ns.Alarm then ns.Alarm.SOS() end
  elseif msg == "practice" or msg == "練習" then
    if ns.Alarm then ns.Alarm.Practice() end
  elseif msg == "post" or msg == "發" then
    if ns.Alarm then ns.Alarm.PostLast() end
  elseif msg == "go" then
    if ns.Alarm then ns.Alarm.Go() end
  elseif msg == "export" or msg == "匯出" then
    if ns.UI and ns.UI.ShowExport then ns.UI.ShowExport() end
  elseif msg == "scan" then
    if ns.Recipes then ns.Recipes.ScanSkills(true); ns.Recipes.Scan() end
    ns.Print("已重新讀取專業")
  elseif msg == "check" or msg == "核對" or msg == "一起解" then
    if ns.PartyCheck then ns.PartyCheck.ShowWindow() end
  elseif msg == "guide" or msg == "帶人" then
    if ns.Guide then ns.Guide.TogglePicker() end
  elseif msg == "questinfo" then
    if ns.Quests then ns.Quests.Diagnose() end
  elseif msg == "recipeinfo" then
    if ns.Catalog then ns.Catalog.Diagnose() end
  elseif msg:match("^crate") or msg:match("^木箱") then
    if ns.Crates then ns.Crates.Command(msg:gsub("^crate%s*", ""):gsub("^木箱%s*", "")) end
  elseif msg:match("^price") or msg:match("^價格") then
    if ns.Prices then ns.Prices.Command(msg:gsub("^price%s*", ""):gsub("^價格%s*", "")) end
  elseif msg:match("^gbank") or msg:match("^倉庫") then
    if ns.GBank then ns.GBank.Command((msg:gsub("^gbank%s*", ""):gsub("^倉庫%s*", ""))) end
  elseif msg == "version" or msg == "v" then
    ns.Print("版本 " .. ns.VERSION .. (ns.IsForever and "（永恆版）" or "") .. "　由 liuvr 製作")
  else
    if ns.UI and ns.UI.Toggle then ns.UI.Toggle() end
  end
end
