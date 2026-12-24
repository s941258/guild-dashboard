-- 天崩助手：同任務
-- 每個人的插件讀自己的任務日誌，把「任務編號＋做完了沒」分享給公會（不用組隊）。
-- 介面只拿「我的任務」去跟公會成員比對，列出誰也有同一個任務，特別標出菁英任務。
-- ns.db.quests[角色] = { t = 時間, lvl = 等級, cls = 職業, zone = 區域, q = { [任務] = 1 已完成 / 0 進行中 } }
local ADDON, ns = ...
local Quests = {}
ns.Quests = Quests

local Q = C_QuestLog
local function db()
  ns.db.quests = ns.db.quests or {}
  return ns.db.quests
end

-- ---------- 讀自己的任務日誌 ----------
-- 傳回清單：{ id, title, lvl, grp（建議人數）, elite（1 菁英 / 2 副本或團隊 / 0 一般）, done, cat（區域分類） }
local function tagOf(id, info)
  local elite = 0
  if Q and Q.GetQuestTagInfo then
    local ok, tag = pcall(Q.GetQuestTagInfo, id)
    if ok and type(tag) == "table" then
      local n = tostring(tag.tagName or ""):lower()
      local tid = tag.tagID
      if tid == 81 or tid == 62 or n:find("dungeon") or n:find("raid") or n:find("地城") or n:find("副本") or n:find("團隊") then
        elite = 2
      elseif tid == 1 or tid == 41 or tid == 82 or n:find("elite") or n:find("group") or n:find("菁英") or n:find("精英") or n:find("團體") then
        elite = 1
      end
    end
  end
  if elite == 0 and info and (info.suggestedGroup or 0) > 1 then elite = 1 end
  return elite
end

function Quests.Mine()
  local list, cat = {}, "其他"
  if Q and Q.GetNumQuestLogEntries and Q.GetInfo then
    local ok, n = pcall(Q.GetNumQuestLogEntries)
    n = ok and n or 0
    for i = 1, n do
      local ok2, info = pcall(Q.GetInfo, i)
      if ok2 and type(info) == "table" then
        if info.isHeader then
          cat = info.title or "其他"
        elseif info.questID and info.questID > 0 and not info.isHidden then
          local done = info.isComplete == true or info.isComplete == 1
          if not done and Q.IsComplete then
            local ok3, c = pcall(Q.IsComplete, info.questID); done = ok3 and c == true
          end
          list[#list + 1] = { id = info.questID, title = info.title or ("任務 #" .. info.questID), lvl = info.level or 0,
            grp = info.suggestedGroup or 0, elite = tagOf(info.questID, info), done = done, cat = cat }
        end
      end
    end
  elseif GetNumQuestLogEntries and GetQuestLogTitle then
    -- 舊版介面
    local n = GetNumQuestLogEntries() or 0
    for i = 1, n do
      local title, lvl, grp, isHeader, _, isComplete, _, id = GetQuestLogTitle(i)
      if isHeader then cat = title or "其他"
      elseif id and id > 0 then
        list[#list + 1] = { id = id, title = title or ("任務 #" .. id), lvl = lvl or 0, grp = grp or 0,
          elite = (grp or 0) > 1 and 1 or 0, done = isComplete == 1 or isComplete == true, cat = cat }
      end
    end
  end
  return list
end

-- 我的某個任務的目標進度（只讀自己的）
function Quests.Objectives(id)
  local out = {}
  if Q and Q.GetQuestObjectives then
    local ok, objs = pcall(Q.GetQuestObjectives, id)
    if ok and type(objs) == "table" then
      for _, o in ipairs(objs) do
        if type(o) == "table" and o.text and o.text ~= "" then out[#out + 1] = { o.text, o.finished == true } end
      end
    end
  end
  return out
end

-- ---------- 分享 ----------
local function myState()
  local lvl = UnitLevel and UnitLevel("player") or 0
  local cls = UnitClass and select(1, UnitClass("player")) or ""
  local zone = (GetRealZoneText and GetRealZoneText()) or (GetZoneText and GetZoneText()) or ""
  return lvl, cls, zone
end

local lastSig, lastSent = nil, 0
function Quests.Send(channel, target, force)
  if not ns.db or ns.db.settings.shareQuests == false then return end
  if not channel and not IsInGuild() then return end
  local parts = {}
  for _, q in ipairs(Quests.Mine()) do parts[#parts + 1] = q.id .. ":" .. (q.done and 1 or 0) end
  table.sort(parts)
  local lvl, cls, zone = myState()
  local body = table.concat(parts, ",")
  local sig = body .. "|" .. lvl .. "|" .. zone
  -- 沒變就不送（區域變動最快 60 秒送一次）
  if not force and not channel then
    if sig == lastSig then return end
    if lastSig and body == lastSig:match("^([^|]*)") and ns.Now() - lastSent < 60 then return end
  end
  lastSig, lastSent = sig, ns.Now()
  ns.Comm.Send("Q", { ns.Now(), lvl, ns.Clean(cls, 20), ns.Clean(zone, 40), body }, channel, target)
end

-- 任務日誌變動時送出（等 2 秒，連續變動只送一次）
local pending = false
local function schedule()
  if pending then return end
  pending = true
  C_Timer.After(2, function()
    pending = false
    Quests.Send()
    if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
  end)
end
for _, ev in ipairs({ "QUEST_ACCEPTED", "QUEST_REMOVED", "QUEST_TURNED_IN", "QUEST_LOG_UPDATE", "ZONE_CHANGED_NEW_AREA", "PLAYER_LEVEL_UP" }) do
  ns.On(ev, schedule)
end
ns.On("PLAYER_LOGIN", function() C_Timer.After(8, function() Quests.Send(nil, nil, true) end) end)

-- ---------- 接收 ----------
local alerted = {} -- 這次登入已經提醒過的「人＋任務」

local function alertElite(owner, theirs)
  if not ns.db or ns.db.settings.eliteAlert == false then return end
  if not ns.IsOnline(owner) then return end
  local rec = db()[owner]
  for _, q in ipairs(Quests.Mine()) do
    if q.elite > 0 and not q.done and theirs[q.id] == 0 then
      local key = owner .. ":" .. q.id
      if not alerted[key] then
        alerted[key] = true
        ns.Print(("%s 也有%s任務「%s」%s，要不要一起解？（/tb 打開同任務）"):format(
          ns.Short(owner), q.elite == 2 and "副本" or "菁英", q.title,
          (rec and rec.zone and rec.zone ~= "") and ("，他在" .. rec.zone) or ""))
      end
    end
  end
end

ns.Comm.Handle("Q", function(sender, f)
  if ns.SamePlayer(sender, ns.Me()) then return end
  local t = tonumber(f[1]) or 0
  if t <= 0 or t > ns.Now() + 300 then return end
  local old = db()[sender]
  if old and old.t > t then return end
  local q, n = {}, 0
  for id, done in (f[5] or ""):gmatch("(%d+):(%d)") do
    n = n + 1
    if n > 60 then break end
    q[tonumber(id)] = tonumber(done)
  end
  db()[sender] = { t = t, lvl = tonumber(f[2]) or 0, cls = ns.Clean(f[3], 20), zone = ns.Clean(f[4], 40), q = q }
  alertElite(sender, q)
  if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
end)

-- 有人上線打招呼時，把自己的任務密語給他（隨機延遲，避免大家同時送）
function Quests.OnHello(requester)
  if not ns.db or ns.db.settings.shareQuests == false then return end
  C_Timer.After(2 + math.random() * 6, function() Quests.Send("WHISPER", requester) end)
end

-- 清掉不在公會、或超過 3 天沒更新的資料
function Quests.Prune()
  local cut = ns.Now() - 3 * 86400
  for owner, r in pairs(db()) do
    if (r.t or 0) < cut or not ns.Recipes.IsMember(owner) then db()[owner] = nil end
  end
end
ns.On("GUILD_ROSTER_UPDATE", function() if ns.db then Quests.Prune() end end)

-- ---------- 介面用：我的任務＋誰也有 ----------
-- 傳回清單（菁英優先、依區域分類）；每個任務附 members = { { owner, lvl, cls, zone, done, online, t } }
function Quests.Shared()
  local mine = Quests.Mine()
  local nShare = 0
  for owner in pairs(db()) do if ns.Recipes.IsMember(owner) then nShare = nShare + 1 end end
  for _, q in ipairs(mine) do
    q.members = {}
    for owner, r in pairs(db()) do
      local st = r.q and r.q[q.id]
      if st ~= nil and ns.Recipes.IsMember(owner) then
        q.members[#q.members + 1] = { owner = owner, lvl = r.lvl, cls = r.cls, zone = r.zone, done = st == 1,
          online = ns.IsOnline(owner), t = r.t }
      end
    end
    local myZone = select(3, myState())
    table.sort(q.members, function(a, b)
      if a.done ~= b.done then return not a.done end
      if a.online ~= b.online then return a.online end
      local az, bz = a.zone == myZone, b.zone == myZone
      if az ~= bz then return az end
      return (a.lvl or 0) > (b.lvl or 0)
    end)
  end
  return mine, nShare
end

-- 一鍵詢問：打開密語並填好訊息
function Quests.Ask(owner, title)
  local msg = ("/w %s 我也有「%s」這個任務，要不要一起解？"):format(tostring(owner), tostring(title))
  if ChatFrameUtil and ChatFrameUtil.OpenChat then pcall(ChatFrameUtil.OpenChat, msg)
  elseif ChatFrame_OpenChat then pcall(ChatFrame_OpenChat, msg) end
end

function Quests.Invite(owner)
  if C_PartyInfo and C_PartyInfo.InviteUnit then pcall(C_PartyInfo.InviteUnit, owner)
  elseif InviteUnit then pcall(InviteUnit, owner) end
end

-- /tb questinfo：印出讀到的任務（測試用：確認菁英判斷、完成狀態）
function Quests.Diagnose()
  local list = Quests.Mine()
  ns.Print(("任務日誌讀到 %d 個任務："):format(#list))
  for _, q in ipairs(list) do
    ns.Print(("  %s［%s］%s 等級%d 建議%d人 %s"):format(q.title, q.cat, q.elite == 2 and "副本" or (q.elite == 1 and "菁英" or "一般"),
      q.lvl or 0, q.grp or 0, q.done and "已完成" or "進行中"))
  end
  if Q and Q.GetQuestTagInfo and list[1] then
    local ok, tag = pcall(Q.GetQuestTagInfo, list[1].id)
    if ok and type(tag) == "table" then
      local parts = {}
      for k, v in pairs(tag) do parts[#parts + 1] = k .. "=" .. tostring(v) end
      ns.Print("第一個任務的標籤資料：" .. table.concat(parts, " "))
    end
  end
  local n = 0
  for owner in pairs(db()) do n = n + 1 end
  ns.Print(("目前收到 %d 位成員分享的任務。"):format(n))
end

-- ---------- 任務連結、打開任務日誌（同任務、帶人、任務核對共用） ----------
local function logIndex(id)
  if Q and Q.GetLogIndexForQuestID then
    local ok, i = pcall(Q.GetLogIndexForQuestID, id)
    if ok and type(i) == "number" and i > 0 then return i end
  end
  if GetQuestLogIndexByID then
    local ok, i = pcall(GetQuestLogIndexByID, id)
    if ok and type(i) == "number" and i > 0 then return i end
  end
  return nil
end

-- 傳回任務連結：先用遊戲的，確認編號對才用；都不行就自己組
function Quests.Link(id, title, lvl)
  id = tonumber(id)
  if not id then return nil end
  local want = "Hquest:" .. id .. ":"
  local function check(l) return type(l) == "string" and l:find(want, 1, true) and l or nil end
  local link
  if GetQuestLink then
    local ok, l = pcall(GetQuestLink, id)
    link = ok and check(l)
    if not link then
      local idx = logIndex(id)
      if idx then
        local ok2, l2 = pcall(GetQuestLink, idx)
        link = ok2 and check(l2)
      end
    end
  end
  if not link then
    title = title or (ns.PartyCheck and ns.PartyCheck.QuestTitle(id)) or ("任務 #" .. id)
    link = ("|cffffff00|Hquest:%d:%d|h[%s]|h|r"):format(id, tonumber(lvl) or -1, title)
  end
  return link
end

function Quests.SendLink(id, title, lvl)
  return ns.UI.SendLinkToChat(Quests.Link(id, title, lvl))
end

-- 打開遊戲的任務日誌並選到這個任務（Questie 的地圖標記會跟著出現）；只限自己身上有的任務
function Quests.OpenLog(id)
  id = tonumber(id)
  local idx = id and logIndex(id)
  if not idx then
    ns.Print("這個任務不在你的任務日誌裡。（Shift 點可以把任務連結貼到聊天框）")
    return false
  end
  if QuestMapFrame_OpenToQuestDetails then
    if pcall(QuestMapFrame_OpenToQuestDetails, id) then return true end
  end
  local ok = false
  if Q and Q.SetSelectedQuest then pcall(Q.SetSelectedQuest, id) end
  if QuestLogFrame and ShowUIPanel then
    ok = pcall(ShowUIPanel, QuestLogFrame)
    if SelectQuestLogEntry then pcall(SelectQuestLogEntry, idx) end
    if QuestLog_Update then pcall(QuestLog_Update) end
  elseif ToggleQuestLog then
    ok = pcall(ToggleQuestLog)
  end
  return ok
end

-- 任務列的點擊：Shift＝貼連結，其他＝打開任務日誌
function Quests.Click(id, title, lvl)
  if IsShiftKeyDown and IsShiftKeyDown() then return Quests.SendLink(id, title, lvl) end
  return Quests.OpenLog(id)
end
