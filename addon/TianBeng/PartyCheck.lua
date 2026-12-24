-- 天崩助手：一起解（隊伍任務比對）
-- 組隊後邀請隊友一起解任務，雙方同意才開始（直到離隊）。
-- 同意的人互相交換任務日誌（只密語給同意的隊友），跳出小視窗：
--   預設顯示自己所在區域的任務，換區域自動切換，也可以手動選其他區域；
--   每個任務列出每個人的狀態：進行中 x/y、可交、已交過、沒接、缺前置（前置判斷要靠 Questie 的任務資料）。
local ADDON, ns = ...
local PC = {}
ns.PartyCheck = PC

local GOLD, GRAY, GREEN, RED = "|cffe8b84a", "|cffa8997e", "|cff40ff40", "|cffff6060"
local MAX_COLS = 5 -- 我＋最多 4 位隊友

-- members[名字] = true：一起核對的隊友（不含自己）
-- data[名字] = { zone, ids = {}, q = { [任務] = { title, lvl, elite, done, cat, objs } }, st = { [任務] = "C" | "N" | 前置任務編號 } }
local S = { members = {}, data = {}, invites = {}, sent = {}, zoneSel = nil, lastSig = {} }

local function guide() return ns.Guide end
local function inParty(name) return guide() and guide().InParty(name) end

-- ---------- 任務狀態（自己的） ----------
local function completed(id)
  if C_QuestLog and C_QuestLog.IsQuestFlaggedCompleted then
    local ok, v = pcall(C_QuestLog.IsQuestFlaggedCompleted, id)
    if ok then return v == true end
  end
  if IsQuestFlaggedCompleted then
    local ok, v = pcall(IsQuestFlaggedCompleted, id)
    if ok then return v == true end
  end
  return false
end

-- Questie 的任務資料（有裝才有前置資訊）
local function questieDB()
  if S.qdb == nil then
    local ok, db = pcall(function() return QuestieLoader and QuestieLoader:ImportModule("QuestieDB") end)
    S.qdb = (ok and type(db) == "table" and db.QueryQuestSingle) and db or false
  end
  return S.qdb or nil
end

local function query(id, key)
  local db = questieDB()
  if not db then return nil end
  local ok, v = pcall(db.QueryQuestSingle, id, key)
  if ok then return v end
  return nil
end

-- 傳回還沒做的前置任務編號（沒有或不知道就 nil）
local function missingPrereq(id)
  local group = query(id, "preQuestGroup")
  if type(group) == "table" then
    for _, p in ipairs(group) do
      if type(p) == "number" and not completed(p) then return p end
    end
  end
  local single = query(id, "preQuestSingle")
  if type(single) == "table" and #single > 0 then
    for _, p in ipairs(single) do
      if type(p) == "number" and completed(p) then return nil end
    end
    if type(single[1]) == "number" then return single[1] end
  end
  return nil
end
PC.MissingPrereq = missingPrereq

function PC.QuestTitle(id)
  local name = query(id, "name")
  if type(name) == "string" and name ~= "" then return name end
  if C_QuestLog and C_QuestLog.GetTitleForQuestID then
    local ok, t = pcall(C_QuestLog.GetTitleForQuestID, id)
    if ok and type(t) == "string" and t ~= "" then return t end
  end
  return "任務 #" .. tostring(id)
end

-- 不在我任務日誌裡的任務：C 已交過、N 沒接、數字＝缺的前置
local function statusOf(id)
  if completed(id) then return "C" end
  return missingPrereq(id) or "N"
end

-- ---------- 送出 ----------
local function targets()
  local t = {}
  for name in pairs(S.members) do t[#t + 1] = name end
  return t
end

local function myZone() return (GetRealZoneText and GetRealZoneText()) or "" end

-- 隊友有、我沒有的任務：回報我的狀態
local function myStatusPayload(mineSet)
  local parts, seen = {}, {}
  for _, d in pairs(S.data) do
    for _, id in ipairs(d.ids) do
      if not mineSet[id] and not seen[id] then
        seen[id] = true
        local s = statusOf(id)
        parts[#parts + 1] = id .. ":" .. s
        if #parts >= 60 then break end
      end
    end
  end
  table.sort(parts)
  return table.concat(parts, ",")
end

function PC.SendMine(target, full)
  if not next(S.members) then return end
  local list = ns.Quests.Mine()
  local mineSet, ids = {}, {}
  for _, q in ipairs(list) do mineSet[q.id] = true; ids[#ids + 1] = q.id end
  local head = { guide().Clean(myZone(), 40), table.concat(ids, ",") }
  local headSig = table.concat(head, "|")
  local changed = {}
  for _, q in ipairs(list) do
    local p = guide().QuestPayload(q)
    local sig = table.concat(p, "|")
    if full or S.lastSig[q.id] ~= sig then changed[#changed + 1] = p end
    S.lastSig[q.id] = sig
  end
  local status = myStatusPayload(mineSet)
  local tl = target and { target } or targets()
  for _, to in ipairs(tl) do
    if full or headSig ~= S.lastHead then ns.Comm.Send("KH", head, "WHISPER", to) end
    for _, p in ipairs(changed) do ns.Comm.Send("KD", p, "WHISPER", to) end
    if full or status ~= S.lastStatus then ns.Comm.Send("KS", { status }, "WHISPER", to) end
  end
  S.lastHead, S.lastStatus = headSig, status
end

local pending = false
local function schedule()
  if pending or not next(S.members) then return end
  pending = true
  C_Timer.After(1.5, function() pending = false; PC.SendMine(); PC.Refresh() end)
end
for _, ev in ipairs({ "QUEST_LOG_UPDATE", "QUEST_ACCEPTED", "QUEST_REMOVED", "QUEST_TURNED_IN", "PLAYER_LEVEL_UP" }) do
  ns.On(ev, schedule)
end
ns.On("ZONE_CHANGED_NEW_AREA", function()
  S.zoneSel = nil -- 回到自動跟著區域
  schedule()
  PC.Refresh()
end)

-- ---------- 加入、離開 ----------
local function join(name)
  if S.members[name] then return end
  S.members[name] = true
  S.data[name] = S.data[name] or { ids = {}, q = {}, st = {} }
  ns.Print(("和 %s 開始一起解任務。"):format(ns.Short(name)))
  PC.SendMine(name, true)
  PC.ShowWindow()
end

-- 告訴目前所有核對中的人「現在有誰」，讓大家互相連上
local function announceMembers()
  local names = { ns.Me() }
  for name in pairs(S.members) do names[#names + 1] = name end
  local csv = table.concat(names, ",")
  for name in pairs(S.members) do ns.Comm.Send("KM", { csv }, "WHISPER", name) end
end

function PC.End(name, tell, why)
  if not S.members[name] then return end
  S.members[name], S.data[name] = nil, nil
  if tell then ns.Comm.Send("KE", {}, "WHISPER", name) end
  ns.Print(("和 %s 的「一起解」已結束%s。"):format(ns.Short(name), why or ""))
  PC.Refresh()
end

function PC.EndAll()
  for _, name in ipairs(targets()) do PC.End(name, true) end
end

-- 邀請隊伍裡還沒加入的人（每個人都會跳出確認視窗）
function PC.InviteAll()
  local party = guide() and guide().Party() or {}
  if #party == 0 then ns.Print("要先組隊才能使用「一起解」。") return end
  local n = 0
  for _, p in ipairs(party) do
    if not S.members[p.name] then
      S.sent[p.name] = ns.Now()
      ns.Comm.Send("KI", {}, "WHISPER", p.name)
      n = n + 1
    end
  end
  if n > 0 then ns.Print(("已邀請 %d 位隊友一起解任務，等他們同意。"):format(n))
  else PC.ShowWindow() end
end

-- ---------- 訊息 ----------
ns.Comm.Handle("KI", function(sender)
  if not inParty(sender) then return end
  if S.members[sender] then ns.Comm.Send("KA", { "1" }, "WHISPER", sender) return end
  S.invites[sender] = ns.Now()
  PC.ShowAsk(sender)
end)

ns.Comm.Handle("KA", function(sender, f)
  local t = S.sent[sender]
  S.sent[sender] = nil
  if not t or not inParty(sender) then return end
  if f[1] == "1" then
    join(sender)
    announceMembers()
  else
    ns.Print(("%s 婉拒了「一起解」。"):format(ns.Short(sender)))
  end
end)

-- 成員名單：同一場核對的人互相連上（對方已經同意加入這場核對）
ns.Comm.Handle("KM", function(sender, f)
  if not S.members[sender] then return end
  for name in (f[1] or ""):gmatch("[^,]+") do
    if not ns.SamePlayer(name, ns.Me()) and not S.members[name] and inParty(name) then join(name) end
  end
end)

ns.Comm.Handle("KE", function(sender) PC.End(sender, false, "（對方結束）") end)

ns.Comm.Handle("KH", function(sender, f)
  local d = S.members[sender] and S.data[sender]
  if not d then return end
  d.zone = f[1] or ""
  local ids, keep = {}, {}
  for raw in (f[2] or ""):gmatch("%d+") do
    local id = tonumber(raw); ids[#ids + 1] = id; keep[id] = true
    if #ids >= 40 then break end
  end
  d.ids = ids
  for id in pairs(d.q) do if not keep[id] then d.q[id] = nil end end
  -- 隊友的任務清單變了，我的狀態要重算
  schedule()
  PC.Refresh()
end)

ns.Comm.Handle("KD", function(sender, f)
  local d = S.members[sender] and S.data[sender]
  local id = tonumber(f[1])
  if not d or not id then return end
  local objs = {}
  for o in (f[8] or ""):gmatch("[^`]+") do
    objs[#objs + 1] = { o:sub(2), o:sub(1, 1) == "1" }
    if #objs >= 6 then break end
  end
  d.q[id] = { title = f[2] or ("任務 #" .. id), lvl = tonumber(f[3]) or 0, elite = tonumber(f[4]) or 0,
    done = f[6] == "1", cat = f[7] or "", objs = objs }
  PC.Refresh()
end)

ns.Comm.Handle("KS", function(sender, f)
  local d = S.members[sender] and S.data[sender]
  if not d then return end
  local st = {}
  for id, s in (f[1] or ""):gmatch("(%d+):(%w+)") do
    st[tonumber(id)] = tonumber(s) or s
  end
  d.st = st
  PC.Refresh()
end)

-- 離隊就結束
ns.On("GROUP_ROSTER_UPDATE", function()
  C_Timer.After(1, function()
    for _, name in ipairs(targets()) do
      if not inParty(name) then PC.End(name, false, "（已不在隊伍）") end
    end
  end)
end)

-- ---------- 整理成表格 ----------
-- 每個人對某個任務的狀態：{ code, text }
--   code：have（進行中）/ done（可交）/ C（已交過）/ N（沒接）/ P（缺前置）/ ?（還沒資料）
local function progressText(objs)
  for _, o in ipairs(objs or {}) do
    if not o[2] then
      local a, b = tostring(o[1]):match("(%d+)%s*/%s*(%d+)")
      if a then return a .. "/" .. b end
      return "進行中"
    end
  end
  return "進行中"
end

local function cellFor(entry, id)
  local q = entry.q[id]
  if not q and entry.self and entry.st[id] == nil then entry.st[id] = statusOf(id) end
  if q then
    if q.done then return { code = "done", text = GREEN .. "可交|r" } end
    return { code = "have", text = "|cffffffff" .. progressText(q.objs) .. "|r", q = q }
  end
  local s = entry.st and entry.st[id]
  if s == "C" then return { code = "C", text = GRAY .. "已交過|r" } end
  if type(s) == "number" then return { code = "P", text = RED .. "缺前置|r", pre = s } end
  if s == "N" then return { code = "N", text = GOLD .. "沒接|r" } end
  return { code = "?", text = GRAY .. "-|r" }
end

-- 我自己的資料，整理成跟隊友一樣的格式
local function myEntry()
  local e = { name = ns.Me(), zone = myZone(), ids = {}, q = {}, st = {}, self = true }
  for _, q in ipairs(ns.Quests.Mine()) do
    e.ids[#e.ids + 1] = q.id
    local objs = {}
    for _, o in ipairs(ns.Quests.Objectives(q.id)) do objs[#objs + 1] = { o[1], o[2] } end
    e.q[q.id] = { title = q.title, lvl = q.lvl, elite = q.elite, done = q.done, cat = q.cat, objs = objs }
  end
  return e
end

-- 傳回：欄位（我＋隊友）、各區域的任務數、選定區域的列
function PC.Build()
  local cols = { myEntry() }
  local names = targets()
  table.sort(names)
  for _, name in ipairs(names) do
    if #cols >= MAX_COLS then break end
    local d = S.data[name]
    cols[#cols + 1] = { name = name, zone = d.zone or "", ids = d.ids, q = d.q, st = d.st or {} }
  end
  -- 所有任務（誰身上有就算）與它所在的區域
  local info, zones = {}, {}
  for _, c in ipairs(cols) do
    for _, id in ipairs(c.ids) do
      local q = c.q[id]
      if q and not info[id] then
        info[id] = { id = id, title = q.title, lvl = q.lvl or 0, elite = q.elite or 0, cat = (q.cat ~= "" and q.cat) or "其他" }
        zones[info[id].cat] = (zones[info[id].cat] or 0) + 1
      end
    end
  end
  local zone = S.zoneSel or myZone()
  if not zones[zone] then
    -- 我所在的區域沒有任務：選任務最多的區域
    local best, n = nil, 0
    for z, c in pairs(zones) do if c > n then best, n = z, c end end
    if not S.zoneSel and best then zone = best end
  end
  local groups = { all = {}, diff = {}, part = {} }
  for id, it in pairs(info) do
    if it.cat == zone then
      local cells, nHave, nCN, nP = {}, 0, 0, 0
      for i, c in ipairs(cols) do
        local cell = cellFor(c, id)
        cells[i] = cell
        if cell.code == "have" or cell.code == "done" then nHave = nHave + 1
        elseif cell.code == "P" or cell.code == "C" then nP = nP + 1
        else nCN = nCN + 1 end
      end
      it.cells = cells
      if nHave == #cols then groups.all[#groups.all + 1] = it
      elseif nP > 0 then groups.diff[#groups.diff + 1] = it
      else groups.part[#groups.part + 1] = it end
    end
  end
  local function sorter(a, b)
    if (a.elite > 0) ~= (b.elite > 0) then return a.elite > 0 end
    if a.lvl ~= b.lvl then return a.lvl < b.lvl end
    return a.title < b.title
  end
  local rows = {}
  for _, g in ipairs({ { "all", "大家都有" }, { "diff", "進度不同（有人已交過或缺前置）" }, { "part", "只有部分人有（可以分享任務給隊友）" } }) do
    local list = groups[g[1]]
    if #list > 0 then
      table.sort(list, sorter)
      rows[#rows + 1] = { header = g[2] .. "（" .. #list .. "）" }
      for _, it in ipairs(list) do rows[#rows + 1] = it end
    end
  end
  return cols, zones, zone, rows
end

-- ---------- 邀請確認 ----------
local ask
function PC.ShowAsk(sender)
  if not ask then
    ask = guide().FrameBase("TianBengPartyCheckAsk", 340, 130)
    ask:SetPoint("TOP", 0, -300)
    ask:SetFrameStrata("FULLSCREEN_DIALOG")
    ask.title:SetText(GOLD .. "天崩助手｜一起解|r")
    ask.text = ns.UI.Label(ask)
    ask.text:SetPoint("TOPLEFT", 16, -34); ask.text:SetPoint("RIGHT", ask, "RIGHT", -16, 0)
    ask.text:SetJustifyH("CENTER")
    ask.yes = ns.UI.Button(ask, "同意", 100, 24); ask.yes:SetPoint("BOTTOMRIGHT", ask, "BOTTOM", -6, 14)
    ask.no = ns.UI.Button(ask, "拒絕", 100, 24); ask.no:SetPoint("BOTTOMLEFT", ask, "BOTTOM", 6, 14)
    local function answer(ok)
      local who = ask.who
      ask:Hide()
      if not who or not S.invites[who] then return end
      S.invites[who] = nil
      if ok and not inParty(who) then ns.Print("對方已不在隊伍。") ok = false end
      ns.Comm.Send("KA", { ok and "1" or "0" }, "WHISPER", who)
      if ok then join(who) end
      for other in pairs(S.invites) do PC.ShowAsk(other) return end
    end
    ask.yes:SetScript("OnClick", function() answer(true) end)
    ask.no:SetScript("OnClick", function() answer(false) end)
    if ask.closeBtn then ask.closeBtn:SetScript("OnClick", function() answer(false) end) end
  end
  ask.who = sender
  ask.text:SetText(GOLD .. ns.Short(sender) .. "|r 想跟你一起解任務。\n同意後，隊伍裡一起解的人會互相看到彼此的任務進度，離隊就結束。")
  ask:Show()
  if ask.Raise then ask:Raise() end
  if PlaySound and SOUNDKIT and SOUNDKIT.READY_CHECK then pcall(PlaySound, SOUNDKIT.READY_CHECK) end
end

-- ---------- 小視窗 ----------
local win
local COL_W = 74

local function layout()
  local s = ns.db.settings
  s.partyWin = s.partyWin or {}
  return s.partyWin
end

local function showTooltip(row)
  local it = row.it
  if not it or not GameTooltip then return end
  GameTooltip:SetOwner(row, "ANCHOR_RIGHT")
  GameTooltip:AddLine(it.title .. ((it.lvl or 0) > 0 and ("  " .. it.lvl .. "級") or ""), 1, 0.82, 0)
  for i, c in ipairs(win.cols or {}) do
    local cell = it.cells and it.cells[i]
    if cell then
      local who = (i == 1) and "我" or ns.Short(c.name)
      if cell.code == "have" and cell.q then
        GameTooltip:AddLine(who .. "：進行中", 1, 1, 1)
        for _, o in ipairs(cell.q.objs or {}) do
          GameTooltip:AddLine("    " .. o[1], o[2] and 0.25 or 0.75, o[2] and 1 or 0.72, o[2] and 0.25 or 0.62)
        end
      elseif cell.code == "P" then
        GameTooltip:AddLine(who .. "：還沒接，前置任務「" .. PC.QuestTitle(cell.pre) .. "」沒做", 1, 0.4, 0.4)
      else
        GameTooltip:AddLine(who .. "：" .. cell.text:gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|r", ""), 0.8, 0.8, 0.8)
      end
    end
  end
  if not questieDB() then GameTooltip:AddLine("（裝了 Questie 才能判斷缺哪個前置）", 0.6, 0.6, 0.6) end
  GameTooltip:AddLine("點一下打開任務日誌；Shift 點貼到聊天框", 0.6, 0.6, 0.6)
  GameTooltip:Show()
end

local function buildWindow()
  win = guide().FrameBase("TianBengPartyCheck", 540, 380)
  local w = layout()
  if w.x and w.y then win:SetPoint("TOPLEFT", UIParent, "BOTTOMLEFT", w.x, w.y) else win:SetPoint("CENTER", 0, 60) end
  if w.w and w.h then win:SetSize(math.max(360, math.min(900, w.w)), math.max(180, math.min(900, w.h))) end
  local function save()
    local l = layout()
    l.x, l.y, l.w, l.h = win:GetLeft(), win:GetTop(), win:GetWidth(), win:GetHeight()
  end
  win:SetScript("OnDragStart", function(self) if not ns.db.settings.lockGuide then self:StartMoving() end end)
  win:SetScript("OnDragStop", function(self) self:StopMovingOrSizing(); save() end)
  if win.closeBtn then
    win.closeBtn:SetScript("OnClick", function()
      win:Hide()
      ns.Print("「一起解」視窗已收起，還在進行中。在「同任務」分頁按「一起解」可以重新打開。")
    end)
  end
  win:SetResizable(true)
  if win.SetResizeBounds then pcall(win.SetResizeBounds, win, 360, 180, 900, 900) end
  local grip = CreateFrame("Button", nil, win)
  grip:SetSize(16, 16); grip:SetPoint("BOTTOMRIGHT", -4, 4)
  grip:SetNormalTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Up")
  grip:SetHighlightTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Highlight")
  grip:SetScript("OnMouseDown", function() if not ns.db.settings.lockGuide then win:StartSizing("BOTTOMRIGHT") end end)
  grip:SetScript("OnMouseUp", function() win:StopMovingOrSizing(); save(); PC.Refresh() end)

  -- 區域選擇
  win.zoneBtn = ns.UI.Button(win, "區域", 200, 22)
  win.zoneBtn:SetPoint("TOPLEFT", 10, -28)
  win.zoneHint = ns.UI.Label(win, "small", { 0.66, 0.6, 0.49 })
  win.zoneHint:SetPoint("LEFT", win.zoneBtn, "RIGHT", 8, 0); win.zoneHint:SetPoint("RIGHT", win, "RIGHT", -10, 0)
  win.zoneHint:SetWordWrap(false)
  win.menu = CreateFrame("Frame", nil, win)
  win.menu:SetFrameStrata("FULLSCREEN_DIALOG")
  local mbg = win.menu:CreateTexture(nil, "BACKGROUND"); mbg:SetAllPoints(); mbg:SetColorTexture(0.08, 0.06, 0.04, 0.98)
  win.menu:SetPoint("TOPLEFT", win.zoneBtn, "BOTTOMLEFT", 0, -2)
  win.menu:SetWidth(220)
  win.menu.items = {}
  win.menu:Hide()
  win.zoneBtn:SetScript("OnClick", function() win.menu:SetShown(not win.menu:IsShown()); PC.Refresh() end)

  -- 欄位標題
  win.head = CreateFrame("Frame", nil, win)
  win.head:SetPoint("TOPLEFT", 10, -56); win.head:SetPoint("RIGHT", win, "RIGHT", -30, 0); win.head:SetHeight(20)
  win.head.title = ns.UI.Label(win.head, "small", { 0.91, 0.72, 0.29 })
  win.head.title:SetPoint("LEFT", 2, 0); win.head.title:SetText("任務")
  win.head.cols = {}
  for i = 1, MAX_COLS do
    local l = ns.UI.Label(win.head, "small", { 0.91, 0.72, 0.29 })
    l:SetWidth(COL_W); l:SetJustifyH("CENTER"); l:SetWordWrap(false)
    l:SetPoint("RIGHT", win.head, "RIGHT", -(MAX_COLS - i) * COL_W, 0)
    win.head.cols[i] = l
  end

  win.host = CreateFrame("Frame", nil, win)
  win.host:SetPoint("TOPLEFT", 8, -78); win.host:SetPoint("BOTTOMRIGHT", -8, 26)
  win.list = ns.UI.VList(win.host, 20, function(row)
    row.text = ns.UI.Label(row, "small")
    row.text:SetPoint("LEFT", 4, 0); row.text:SetWordWrap(false)
    row.cells = {}
    for i = 1, MAX_COLS do
      local l = ns.UI.Label(row, "small")
      l:SetWidth(COL_W); l:SetJustifyH("CENTER"); l:SetWordWrap(false)
      row.cells[i] = l
    end
    row.line = row:CreateTexture(nil, "ARTWORK"); row.line:SetColorTexture(0.91, 0.72, 0.29, 0.25)
    row.line:SetPoint("BOTTOMLEFT", 0, 1); row.line:SetPoint("BOTTOMRIGHT", 0, 1); row.line:SetHeight(1)
    row.hl = row:CreateTexture(nil, "HIGHLIGHT"); row.hl:SetAllPoints(); row.hl:SetColorTexture(1, 0.82, 0, 0.08)
    row:EnableMouse(true)
    row:SetScript("OnEnter", showTooltip)
    row:SetScript("OnMouseUp", function(self)
      local it = self.it
      if it then ns.Quests.Click(it.id, it.title, it.lvl) end
    end)
    row:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
  end, function(row, e)
    row.it = (not e.header) and e or nil
    local n = win.nCols or 1
    -- 右邊留給欄位，最右邊對齊
    for i = 1, MAX_COLS do
      local l = row.cells[i]
      l:ClearAllPoints()
      if i <= n and not e.header then
        l:SetPoint("RIGHT", row, "RIGHT", -(n - i) * COL_W - 4, 0)
        l:SetText(e.cells[i] and e.cells[i].text or "")
        l:Show()
      else l:Hide() end
    end
    row.text:ClearAllPoints(); row.text:SetPoint("LEFT", 4, 0)
    if e.header then
      row.text:SetPoint("RIGHT", row, "RIGHT", -4, 0)
      row.text:SetText(GOLD .. e.header .. "|r")
    else
      row.text:SetPoint("RIGHT", row, "RIGHT", -n * COL_W - 8, 0)
      local tag = e.elite == 2 and (GOLD .. "副本 |r") or (e.elite == 1 and (GOLD .. "菁英 |r") or "")
      row.text:SetText(tag .. "|cffffffff" .. e.title .. "|r" .. ((e.lvl or 0) > 0 and (GRAY .. "  " .. e.lvl .. "|r") or ""))
    end
    row.line:SetShown(e.header ~= nil)
    row.hl:SetShown(e.header == nil)
  end)
  win.list.scroll:SetPoint("TOPLEFT", 0, 0)
  win.list.scroll:SetPoint("BOTTOMRIGHT", -22, 0)
  win.empty = ns.UI.Label(win.host, "small", { 0.66, 0.6, 0.49 })
  win.empty:SetPoint("TOP", 0, -40)
  win.endBtn = ns.UI.Button(win, "結束", 50, 20)
  win.endBtn:SetPoint("BOTTOMLEFT", 8, 4)
  win.endBtn:SetScript("OnClick", function() PC.EndAll() end)
  win.alphaBtn = guide().AlphaButton(win)
  win.alphaBtn:SetPoint("LEFT", win.endBtn, "RIGHT", 6, 0)
  guide().Minimizer(win, "PartyCheck", "Interface\\AddOns\\TianBeng\\media\\together", "一起解", function() PC.ShowWindow() end)
  win.tip = ns.UI.Label(win, "small", { 0.66, 0.6, 0.49 })
  win.tip:SetPoint("LEFT", win.alphaBtn, "RIGHT", 8, 0)
  win.tip:SetText("滑鼠移到任務上看詳細進度")
end

function PC.ApplyLook()
  local s = ns.db and ns.db.settings
  if not s or not win then return end
  if win.SetScale then win:SetScale(s.guideScale or 1) end
  if ns.UI.SetBgAlpha then ns.UI.SetBgAlpha(win, s.guideAlpha or 0.96) end
  if win.alphaBtn then win.alphaBtn.Update() end
end

function PC.ResetLayout()
  if not ns.db then return end
  ns.db.settings.partyWin = nil
  if win then win:ClearAllPoints(); win:SetPoint("CENTER", 0, 60); win:SetSize(540, 380) end
end

function PC.ShowWindow()
  if not next(S.members) then
    PC.InviteAll()
    return
  end
  if not win then buildWindow(); PC.ApplyLook() end
  win.minimized = false
  if win.icon then win.icon:Hide() end
  win:Show()
  if win.Raise then win:Raise() end
  PC.Refresh()
end

function PC.Toggle()
  if win and win:IsShown() then win:Hide() else PC.ShowWindow() end
end

local function refreshMenu(zones, zone)
  local list = {}
  for z, n in pairs(zones) do list[#list + 1] = { z, n } end
  table.sort(list, function(a, b) return a[1] < b[1] end)
  local m = win.menu
  for i, z in ipairs(list) do
    if i > 16 then break end
    local b = m.items[i]
    if not b then
      b = ns.UI.Flat(m, "", 216, 20, "item")
      b:SetPoint("TOPLEFT", 2, -2 - (i - 1) * 21)
      m.items[i] = b
    end
    local here = z[1] == myZone()
    b:SetLabel(z[1] .. "（" .. z[2] .. "）" .. (here and "  你在這裡" or ""))
    b:SetSelected(z[1] == zone)
    b:SetScript("OnClick", function()
      S.zoneSel = (z[1] ~= myZone()) and z[1] or nil
      m:Hide()
      PC.Refresh()
    end)
    b:Show()
  end
  for i = #list + 1, #m.items do m.items[i]:Hide() end
  m:SetHeight(math.max(24, math.min(#list, 16) * 21 + 4))
end

function PC.Refresh()
  if not win then return end
  if not next(S.members) then
    win:Hide(); win.minimized = false
    if win.icon then win.icon:Hide() end
    return
  end
  if win.minimized then
    -- 縮成圖示時：圖示右下角顯示「進度不同」的數量
    local _, _, _, rows = PC.Build()
    local n = 0
    for _, r in ipairs(rows) do if r.header and r.header:find("進度不同", 1, true) then n = tonumber(r.header:match("（(%d+)）$")) or 0 end end
    win.icon.badge:SetText(n > 0 and ("|cffff6060" .. n .. "|r") or "")
    return
  end
  if not win:IsShown() then return end
  local cols, zones, zone, rows = PC.Build()
  win.cols, win.nCols = cols, #cols
  win.title:SetText(GOLD .. zone .. " 一起解（" .. #cols .. " 人）|r")
  win.zoneBtn:SetText("區域：" .. zone)
  -- 誰不在這個區域
  local away = {}
  for i = 2, #cols do
    if cols[i].zone ~= "" and cols[i].zone ~= zone then
      away[#away + 1] = ns.Short(cols[i].name) .. " 在" .. cols[i].zone
    end
  end
  local hint = S.zoneSel and "手動選擇（換區域會自動切回）" or "自動跟著你所在的區域"
  if #away > 0 then hint = hint .. "｜" .. table.concat(away, "、") end
  win.zoneHint:SetText(hint)
  for i = 1, MAX_COLS do
    local l = win.head.cols[i]
    l:ClearAllPoints()
    if i <= #cols then
      l:SetPoint("RIGHT", win.head, "RIGHT", -(#cols - i) * COL_W, 0)
      l:SetText(i == 1 and "我" or ns.Short(cols[i].name))
      l:Show()
    else l:Hide() end
  end
  win.list:SetData(rows)
  win.empty:SetText(#rows == 0 and "這個區域沒有可以一起解的任務" or "")
  if win.menu:IsShown() then refreshMenu(zones, zone) end
end

-- 給測試與除錯用
PC._state = S
