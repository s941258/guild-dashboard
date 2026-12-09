-- 天崩助手：PvP 警報器
-- 被敵對陣營玩家攻擊時，在公會頻道報出地點、座標與攻擊者；陣亡時再報一次兇手。
-- 同一張地圖上有裝天崩助手的成員，會聽到警報音效並看到畫面提醒。
local ADDON, ns = ...
local Alarm = {}
ns.Alarm = Alarm

local FIGHT_GAP = 20       -- 20 秒內沒再被打，視為這場戰鬥結束
local GATHER = 1.5         -- 第一下之後等 1.5 秒，把同時出手的敵人一起報
local SAME_FOE_CD = 120    -- 同一個敵人 2 分鐘內不重複報
local KILL_WINDOW = 15     -- 死亡前 15 秒內打過你的人算兇手
local MIN_GAP = 10         -- 兩則警報至少間隔 10 秒（陣亡不受限）

local DAMAGE = {
  SWING_DAMAGE = true, RANGE_DAMAGE = true, SPELL_DAMAGE = true, SPELL_PERIODIC_DAMAGE = true,
  SPELL_AURA_APPLIED = true, -- 被暈、被控也算被攻擊
}

local foes = {}            -- [guid] = { name, class, level, lastHit }
local fight = nil          -- { start, last, announced = {guid=true} }
local lastSent = 0
local lastAnnouncedFoe = {}
local inDuel = false
Alarm.last = nil           -- 最後收到的警報（給 /tb go 用）

local function band(a, b)
  if bit and bit.band then return bit.band(a, b) end
  if bit32 and bit32.band then return bit32.band(a, b) end
  local r, p = 0, 1
  while a > 0 and b > 0 do
    if a % 2 == 1 and b % 2 == 1 then r = r + p end
    a, b, p = math.floor(a / 2), math.floor(b / 2), p * 2
  end
  return r
end

local TYPE_PLAYER = COMBATLOG_OBJECT_TYPE_PLAYER or 0x400
local REACTION_HOSTILE = COMBATLOG_OBJECT_REACTION_HOSTILE or 0x40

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
    if UnitExists and UnitExists(u) and UnitGUID(u) == guid then return u end
  end
  if C_NamePlate and C_NamePlate.GetNamePlates then
    for _, plate in ipairs(C_NamePlate.GetNamePlates() or {}) do
      local u = plate.namePlateUnitToken or (plate.UnitFrame and plate.UnitFrame.unit)
      if u and UnitGUID(u) == guid then return u end
    end
  end
end

local function learnFoe(guid, name)
  local f = foes[guid] or { guid = guid }
  foes[guid] = f
  if GetPlayerInfoByGUID then
    local locClass, _, _, _, _, pname = GetPlayerInfoByGUID(guid)
    f.class = locClass or f.class
    f.name = pname or f.name
  end
  f.name = f.name or name or "不明"
  local u = findUnit(guid)
  if u then
    local lv = UnitLevel(u)
    f.level = (lv and lv > 0) and lv or "??"
    -- 能確認陣營的話，同陣營（例如決鬥）就不算
    if UnitFactionGroup then
      local mine, theirs = UnitFactionGroup("player"), UnitFactionGroup(u)
      if mine and theirs and mine == theirs then f.friendly = true end
    end
  end
  return f
end

local function foeText(f)
  local lv = f.level and (f.level == "??" and "??" or (f.level .. " 級")) or "等級不明"
  return ("%s（%s %s）"):format(ns.Short(f.name), f.class or "?", lv)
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
  local msg
  if kind == "attack" then
    msg = ("【天崩警報】%s 在 %s%s 遭聯盟攻擊：%s"):format(me, place, coordText(x, y), who)
  elseif kind == "death" then
    msg = ("【天崩警報】%s 在 %s%s 陣亡，兇手：%s"):format(me, place, coordText(x, y), who ~= "" and who or "不明")
  else
    msg = ("【天崩求救】%s 在 %s%s 發現敵人，請求支援！"):format(me, place, coordText(x, y))
  end
  if s.alarmSend and IsInGuild() then SendChatMessage(msg, "GUILD") end
  ns.Comm.Send("AL", { kind, mapID, x and ("%.1f"):format(x) or "", y and ("%.1f"):format(y) or "", place, who })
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

function Alarm.OnHostileHit(guid, name)
  if not eligible() then return end
  local now = ns.Now()
  local f = learnFoe(guid, name)
  if f.friendly then return end
  f.firstHit = f.firstHit or now
  f.lastHit = now
  if not fight or now - fight.last > FIGHT_GAP then
    fight = { start = now, last = now, foes = {} }
    C_Timer.After(GATHER, announceAttack)
  end
  fight.last = now
  fight.foes[guid] = true
end

ns.On("COMBAT_LOG_EVENT_UNFILTERED", function()
  if not CombatLogGetCurrentEventInfo then return end
  local _, sub, _, srcGUID, srcName, srcFlags, _, dstGUID = CombatLogGetCurrentEventInfo()
  if not DAMAGE[sub] or not srcGUID or dstGUID ~= UnitGUID("player") then return end
  if sub == "SPELL_AURA_APPLIED" then
    local auraType = select(15, CombatLogGetCurrentEventInfo())
    if auraType ~= "DEBUFF" then return end
  end
  if band(srcFlags or 0, TYPE_PLAYER) == 0 or band(srcFlags or 0, REACTION_HOSTILE) == 0 then return end
  Alarm.OnHostileHit(srcGUID, srcName)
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
if hooksecurefunc and StartDuel then hooksecurefunc("StartDuel", function() inDuel = true end) end

-- ---------- 收到別人的警報 ----------
ns.Comm.Handle("AL", function(sender, f)
  local kind, mapID = f[1], tonumber(f[2]) or 0
  local x, y = tonumber(f[3]), tonumber(f[4])
  local place, who = ns.Clean(f[5], 80), ns.Clean(f[6], 200)
  Alarm.last = { sender = sender, kind = kind, mapID = mapID, x = x, y = y, place = place, t = ns.Now() }
  if not ns.db.settings.alarmRecv then return end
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
  if PlaySound and SOUNDKIT then PlaySound(SOUNDKIT.RAID_WARNING or 8959, "Master") end
  ns.Print("|cffff3333" .. text .. "|r" .. (who ~= "" and ("　敵人：" .. who) or "") .. (x and "　輸入 |cffffd100/tb go|r 設定導航點" or ""))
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
