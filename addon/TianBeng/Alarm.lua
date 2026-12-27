-- 天崩助手：PvP 警報器
-- 進入戰鬥後，每秒掃描附近敵方玩家（名條、目標、焦點、滑鼠指向），目標是自己的就判定在攻擊你。
-- （新版遊戲禁止插件讀取戰鬥紀錄，所以不用戰鬥紀錄。）
-- 警報走插件頻道：有裝天崩助手的成員都會在聊天框看到，同地圖的會聽到音效、看到畫面提醒；
-- 想讓沒裝插件的人也看到，按跳出的按鈕手動發到公會頻道。
local ADDON, ns = ...
local Alarm = {}
ns.Alarm = Alarm

local FIGHT_GAP = 20       -- 20 秒內沒再被打，視為這場戰鬥結束
local GATHER = 1.5         -- 第一下之後等 1.5 秒，把同時出手的敵人一起報
local SAME_FOE_CD = 120    -- 同一個敵人 2 分鐘內不重複報
local KILL_WINDOW = 15     -- 死亡前 15 秒內打過你的人算兇手
local MIN_GAP = 10         -- 兩則警報至少間隔 10 秒（陣亡不受限）


local foes = {}            -- [guid] = { name, class, level, lastHit }
local fight = nil          -- { start, last, announced = {guid=true} }
local lastSent = 0
local lastAnnouncedFoe = {}
local inDuel = false
Alarm.last = nil           -- 最後收到的警報（給 /tb go 用）
Alarm.practiceUntil = 0    -- 練習模式：怪物也算敵人（10 分鐘後自動關閉）
local function practicing() return ns.Now() < (Alarm.practiceUntil or 0) end
Alarm.Practicing = practicing


-- ---------- 位置 ----------
function Alarm.Where()
  local mapID = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player")
  local x, y
  if mapID and C_Map.GetPlayerMapPosition then
    local pos = C_Map.GetPlayerMapPosition(mapID, "player")
    if pos then
      local px, py = pos:GetXY()
      if px and py and (px > 0 or py > 0) then x, y = px * 100, py * 100 end
    end
  end
  local zone = (GetZoneText and GetZoneText()) or ""
  local sub = (GetSubZoneText and GetSubZoneText()) or ""
  local place = zone
  if sub ~= "" and sub ~= zone then place = zone .. "·" .. sub end
  return mapID or 0, x, y, place
end

local function coordText(x, y)
  if not x then return "" end
  return ("（%.1f, %.1f）"):format(x, y)
end

-- ---------- 敵人資訊 ----------
local UNITS = { "target", "mouseover", "focus", "targettarget", "pettarget" }
local function findUnit(guid)
  for _, u in ipairs(UNITS) do
    if UnitExists and UnitExists(u) then
      local g = UnitGUID(u)
      if not ns.Secret(g) and g == guid then return u end
    end
  end
  if C_NamePlate and C_NamePlate.GetNamePlates then
    for _, plate in ipairs(C_NamePlate.GetNamePlates() or {}) do
      local u = plate.namePlateUnitToken or (plate.UnitFrame and plate.UnitFrame.unit)
      if u then
        local g = UnitGUID(u)
        if not ns.Secret(g) and g == guid then return u end
      end
    end
  end
end

local function learnFoe(guid, name, unit)
  local f = foes[guid] or { guid = guid }
  foes[guid] = f
  unit = unit or findUnit(guid)
  if unit then
    local ok, uname = pcall(UnitName, unit)
    if ok and uname and not ns.Secret(uname) then f.name = uname end
    local ok2, locClass = pcall(UnitClass, unit)
    if ok2 and locClass and not ns.Secret(locClass) then f.class = locClass end
    local ok3, lv = pcall(UnitLevel, unit)
    if ok3 and lv and not ns.Secret(lv) then f.level = (lv > 0) and lv or "??" end
  end
  f.name = f.name or name or "不明"
  return f
end

local function foeText(f)
  local lv = f.level and (f.level == "??" and "??" or (f.level .. " 級")) or "等級不明"
  return ("%s（%s %s）"):format(ns.Short(f.name), f.class or (practicing() and "怪物" or "?"), lv)
end

-- ---------- 送出 ----------
local function send(kind, list)
  local s = ns.db.settings
  local mapID, x, y, place = Alarm.Where()
  local me = ns.Short(ns.Me())
  local names = {}
  for i, f in ipairs(list) do if i <= 4 then names[i] = foeText(f) end end
  if #list > 4 then names[#names + 1] = ("等 %d 人"):format(#list) end
  local who = table.concat(names, "、")
  local tag = practicing() and "【練習】" or ""
  local msg
  if kind == "attack" then
    msg = (tag .. "【天崩警報】%s 在 %s%s 遭聯盟攻擊：%s"):format(me, place, coordText(x, y), who)
  elseif kind == "death" then
    msg = (tag .. "【天崩警報】%s 在 %s%s 陣亡，兇手：%s"):format(me, place, coordText(x, y), who ~= "" and who or "不明")
  else
    msg = ("【天崩求救】%s 在 %s%s 發現敵人，請求支援！"):format(me, place, coordText(x, y))
  end
  ns.GuildLine(msg)
  Alarm.lastOwn = msg
  ns.Comm.Send("AL", { kind, mapID, x and ("%.1f"):format(x) or "", y and ("%.1f"):format(y) or "", place, who, msg })
  if kind == "sos" then
    ns.PostToGuild(msg) -- /tb sos 是玩家親手輸入的指令，可以直接發
  elseif ns.UI and ns.UI.OfferPost then
    ns.UI.OfferPost(msg)
  end
  lastSent = ns.Now()
  return msg
end
Alarm._send = send

local function eligible()
  if not ns.db.settings.alarmSend then return false end
  if inDuel then return false end
  local inInstance = IsInInstance and IsInInstance()
  if inInstance then return false end
  return true
end

local function announceAttack()
  if not fight or fight.attackSent then return end
  local list = {}
  for guid in pairs(fight.foes) do
    local f = foes[guid]
    if f and not f.friendly and (ns.Now() - (lastAnnouncedFoe[guid] or 0)) >= SAME_FOE_CD then table.insert(list, f) end
  end
  if #list == 0 then return end
  if ns.Now() - lastSent < MIN_GAP then return end
  table.sort(list, function(a, b) return (a.firstHit or 0) < (b.firstHit or 0) end)
  fight.attackSent = true
  for _, f in ipairs(list) do lastAnnouncedFoe[f.guid] = ns.Now() end
  send("attack", list)
end

function Alarm.OnHostileHit(guid, name, unit)
  if not eligible() then return end
  local now = ns.Now()
  local f = learnFoe(guid, name, unit)
  f.firstHit = f.firstHit or now
  f.lastHit = now
  if not fight or now - fight.last > FIGHT_GAP then
    fight = { start = now, last = now, foes = {} }
    C_Timer.After(GATHER, announceAttack)
  end
  fight.last = now
  fight.foes[guid] = true
end

-- 判斷是不是敵對陣營的玩家
local function isEnemyPlayer(u)
  local ok, exists = pcall(UnitExists, u)
  if not ok or ns.Secret(exists) or not exists then return false end
  local okP, isPlayer = pcall(UnitIsPlayer, u)
  if not okP or ns.Secret(isPlayer) then return false end
  if not isPlayer then
    -- 練習模式：會攻擊你的怪物也算
    if practicing() then
      local okA, canAttack = pcall(UnitCanAttack, "player", u)
      if not okA or ns.Secret(canAttack) then return false end
      return canAttack and true or false
    end
    return false
  end
  local okE, enemy = pcall(UnitIsEnemy, "player", u)
  if not okE or ns.Secret(enemy) then return false end
  if enemy == false then return false end
  local okF, mine = pcall(UnitFactionGroup, "player")
  local okF2, theirs = pcall(UnitFactionGroup, u)
  if not okF or not okF2 or ns.Secret(mine, theirs) then return false end
  if mine and theirs and mine == theirs then return false end -- 同陣營（例如決鬥）
  return true
end
Alarm._isEnemyPlayer = isEnemyPlayer

local function candidateUnits()
  local list = { "target", "focus", "mouseover" }
  if C_NamePlate and C_NamePlate.GetNamePlates then
    local ok, plates = pcall(C_NamePlate.GetNamePlates)
    if ok and plates then
      for _, plate in ipairs(plates) do
        local u = plate.namePlateUnitToken or (plate.UnitFrame and plate.UnitFrame.unit)
        if u then table.insert(list, u) end
      end
    end
  end
  return list
end

-- 掃描：敵方玩家的目標是我，就算在攻擊我
local function scanUnit(u)
  if isEnemyPlayer(u) then
    local ok, onMe = pcall(UnitIsUnit, u .. "target", "player")
    if ok and not ns.Secret(onMe) and onMe then
      local guid = UnitGUID(u)
      if guid and not ns.Secret(guid) then Alarm.OnHostileHit(guid, nil, u) end
    end
  end
end

function Alarm.Scan()
  for _, u in ipairs(candidateUnits()) do
    -- 一個單位出錯（例如遊戲改了規則）就跳過，不要整個警報器報錯
    local ok, err = pcall(scanUnit, u)
    if not ok then ns.Debug("警報器掃描錯誤：" .. tostring(err)) end
  end
end

local ticker
local function inCombat()
  if InCombatLockdown then return InCombatLockdown() end
  return UnitAffectingCombat and UnitAffectingCombat("player")
end
ns.On("PLAYER_REGEN_DISABLED", function()
  Alarm.Scan()
  if not ticker and C_Timer and C_Timer.NewTicker then
    ticker = C_Timer.NewTicker(1, function()
      local ok, err = pcall(function() if inCombat() then Alarm.Scan() end end)
      if not ok then ns.Debug("警報器錯誤：" .. tostring(err)) end
    end)
  end
end)
ns.On("PLAYER_REGEN_ENABLED", function()
  if ticker and ticker.Cancel then ticker:Cancel() end
  ticker = nil
end)

ns.On("PLAYER_DEAD", function()
  if not eligible() then return end
  local now, list = ns.Now(), {}
  for _, f in pairs(foes) do
    if not f.friendly and f.lastHit and now - f.lastHit <= KILL_WINDOW then table.insert(list, f) end
  end
  if #list == 0 then return end
  table.sort(list, function(a, b) return (a.lastHit or 0) > (b.lastHit or 0) end)
  send("death", list)
  fight = nil
end)

-- 決鬥不算
ns.On("DUEL_REQUESTED", function() inDuel = true end)
ns.On("DUEL_FINISHED", function() C_Timer.After(3, function() inDuel = false end) end)

-- ---------- 收到別人的警報 ----------
ns.Comm.Handle("AL", function(sender, f)
  local kind, mapID = f[1], tonumber(f[2]) or 0
  local x, y = tonumber(f[3]), tonumber(f[4])
  local place, who, line = ns.Clean(f[5], 80), ns.Clean(f[6], 200), ns.Clean(f[7], 240)
  Alarm.last = { sender = sender, kind = kind, mapID = mapID, x = x, y = y, place = place, t = ns.Now() }
  if not ns.db.settings.alarmRecv then return end
  if line ~= "" then ns.GuildLine(line) end
  local myMap = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player")
  if not myMap or myMap ~= mapID or mapID == 0 then return end
  local name = ns.Short(sender)
  local text
  if kind == "attack" then text = ("%s 在 %s%s 被聯盟攻擊！"):format(name, place, coordText(x, y))
  elseif kind == "death" then text = ("%s 在 %s%s 陣亡了！"):format(name, place, coordText(x, y))
  else text = ("%s 在 %s%s 求救！"):format(name, place, coordText(x, y)) end
  if RaidNotice_AddMessage and RaidWarningFrame then
    RaidNotice_AddMessage(RaidWarningFrame, "|cffff3333" .. text .. "|r", (ChatTypeInfo and ChatTypeInfo["RAID_WARNING"]) or { r = 1, g = 0.2, b = 0.2 })
  end
  if PlaySound and SOUNDKIT then pcall(PlaySound, SOUNDKIT.RAID_WARNING or 8959, "Master") end
  ns.Print("|cffff3333你在同一張地圖！|r" .. (x and "輸入 |cffffd100/tb go|r 設定導航點" or ""))
end)

-- 導航到最後一則警報的位置
function Alarm.Go()
  local a = Alarm.last
  if not a or not a.x then ns.Print("目前沒有可導航的警報。"); return end
  if C_Map and C_Map.SetUserWaypoint and UiMapPoint and UiMapPoint.CreateFromCoordinates and C_Map.CanSetUserWaypointOnMap and C_Map.CanSetUserWaypointOnMap(a.mapID) then
    C_Map.SetUserWaypoint(UiMapPoint.CreateFromCoordinates(a.mapID, a.x / 100, a.y / 100))
    if C_SuperTrack and C_SuperTrack.SetSuperTrackedUserWaypoint then C_SuperTrack.SetSuperTrackedUserWaypoint(true) end
    ns.Print(("已設定導航點：%s（%.1f, %.1f）"):format(a.place, a.x, a.y))
  else
    ns.Print(("位置：%s（%.1f, %.1f）—— 這個版本無法自動設定導航點，請手動在地圖上找。"):format(a.place, a.x, a.y))
  end
end

function Alarm.SOS()
  if ns.Now() - lastSent < MIN_GAP then ns.Print("剛發過警報，請稍等幾秒。"); return end
  local inInstance = IsInInstance and IsInInstance()
  if inInstance then ns.Print("副本、戰場裡不能求救。"); return end
  local msg = send("sos", {})
  if not ns.db.settings.alarmSend then ns.Print("（公會頻道播報已關閉，只通知有裝插件的成員）") end
  return msg
end

function Alarm.Practice(on)
  if on == false or (on == nil and practicing()) then
    Alarm.practiceUntil = 0
    ns.Print("練習模式已關閉。")
  else
    Alarm.practiceUntil = ns.Now() + 600
    foes, fight, lastAnnouncedFoe, lastSent = {}, nil, {}, 0
    ns.Print("|cffffd100練習模式開啟 10 分鐘|r：會攻擊你的怪物也算敵人，訊息會標【練習】。輸入 /tb practice 可提前關閉。")
  end
end

-- 手動把自己最後一則警報發到公會頻道（玩家親手輸入指令，遊戲允許）
function Alarm.PostLast()
  local msg = Alarm.lastOwn or (ns.UI and ns.UI.lastOffered)
  if not msg then ns.Print("目前沒有可以發的警報。"); return end
  if ns.PostToGuild(msg) then ns.Print("已發到公會頻道。") else ns.Print("|cffff6666發送失敗。|r") end
end
