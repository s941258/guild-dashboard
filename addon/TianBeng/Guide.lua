-- 天崩助手：帶人模式
-- 規則：一定要在同一個隊伍；任一方都能邀請，另一方按同意才開始。
-- 被帶的人把任務進度（名稱、等級、目標進度、是否可交）只密語給帶他的大哥，大哥用小視窗即時監控。
-- 離開隊伍或任一方按「結束」就停止分享。
local ADDON, ns = ...
local Guide = {}
ns.Guide = Guide

local GOLD, GRAY, GREEN = "|cffe8b84a", "|cffa8997e", "|cff40ff40"
local OBJ_SEP, FIELD_SEP = "`", "~"

-- 狀態（存在 ns.db.guide，/reload 後還在隊伍就接續）
--   leads[名字] = true     我在帶的人（我是大哥）
--   leaders[名字] = true   在帶我的人（我是被帶的人）
local S = { data = {}, invites = {}, sent = {}, fold = {} }
-- S.data[被帶的人] = { lvl, zone, t, ids = { 任務順序 }, q = { [任務] = { title, lvl, elite, grp, done, cat, objs = { { 文字, 完成 } } } } }
local function st()
  ns.db.guide = ns.db.guide or { leads = {}, leaders = {} }
  return ns.db.guide
end

-- ---------- 隊伍 ----------
local function unitFull(unit)
  if not UnitExists or not UnitExists(unit) then return nil end
  local n, r = UnitName(unit)
  if not n then return nil end
  return ns.Canon((r and r ~= "") and (n .. "-" .. r) or n)
end

-- 傳回隊友清單 { { name, unit } }（不含自己）
function Guide.Party()
  local out = {}
  if not IsInGroup or not IsInGroup() then return out end
  local raid = IsInRaid and IsInRaid()
  local n = raid and (GetNumGroupMembers() or 0) or (GetNumSubgroupMembers and GetNumSubgroupMembers() or 4)
  for i = 1, n do
    local unit = (raid and "raid" or "party") .. i
    local full = unitFull(unit)
    if full and not ns.SamePlayer(full, ns.Me()) then out[#out + 1] = { name = full, unit = unit } end
  end
  return out
end

function Guide.InParty(name)
  for _, p in ipairs(Guide.Party()) do
    if ns.SamePlayer(p.name, name) then return p end
  end
  return nil
end

local function clean(text, max)
  return (ns.Clean(text, max):gsub("[`~]", " "))
end

-- ---------- 被帶的人：送出自己的任務 ----------
local lastSig, lastHead = {}, nil

local function questPayload(q)
  local objs = {}
  if not q.done then
    for _, o in ipairs(ns.Quests.Objectives(q.id)) do
      objs[#objs + 1] = (o[2] and "1" or "0") .. clean(o[1], 60)
      if #objs >= 6 then break end
    end
  end
  return { q.id, clean(q.title, 50), q.lvl or 0, q.elite or 0, q.grp or 0, q.done and 1 or 0, clean(q.cat, 30), table.concat(objs, OBJ_SEP) }
end

local function myHead(list)
  local ids = {}
  for _, q in ipairs(list) do ids[#ids + 1] = q.id end
  local zone = (GetRealZoneText and GetRealZoneText()) or ""
  return { UnitLevel and UnitLevel("player") or 0, clean(zone, 40), table.concat(ids, ",") }
end

-- full = true：全部重送（剛開始帶、大哥要求重送）；target = nil 時送給所有在帶我的人
function Guide.SendMine(target, full)
  local targets = {}
  if target then targets[1] = target
  else for name in pairs(st().leaders) do targets[#targets + 1] = name end end
  if #targets == 0 then return end
  local list = ns.Quests.Mine()
  local head = myHead(list)
  local headSig = table.concat(head, "|")
  local changed = {}
  for _, q in ipairs(list) do
    local p = questPayload(q)
    local sig = table.concat(p, "|")
    if full or lastSig[q.id] ~= sig then changed[#changed + 1] = p end
    lastSig[q.id] = sig
  end
  for _, to in ipairs(targets) do
    if full or headSig ~= lastHead then ns.Comm.Send("GH", head, "WHISPER", to) end
    for _, p in ipairs(changed) do ns.Comm.Send("GD", p, "WHISPER", to) end
  end
  lastHead = headSig
end

local pending = false
local function schedule()
  if pending or not next(st().leaders) then return end
  pending = true
  C_Timer.After(1, function() pending = false; Guide.SendMine() end)
end
for _, ev in ipairs({ "QUEST_LOG_UPDATE", "QUEST_ACCEPTED", "QUEST_REMOVED", "QUEST_TURNED_IN", "ZONE_CHANGED_NEW_AREA", "PLAYER_LEVEL_UP" }) do
  ns.On(ev, schedule)
end

-- ---------- 開始、結束 ----------
local function startLead(trainee)   -- 我開始帶 trainee
  st().leads[trainee] = true
  S.data[trainee] = S.data[trainee] or { ids = {}, q = {} }
  ns.Print(("開始帶 %s，他的任務進度會顯示在帶人小視窗。"):format(ns.Short(trainee)))
  Guide.ShowWindow(trainee)
end

local function startFollow(leader)  -- leader 開始帶我
  st().leaders[leader] = true
  ns.Print(("%s 開始帶你，你的任務進度會分享給他（只給他看）。輸入 /tb 帶人 可以結束。"):format(ns.Short(leader)))
  Guide.SendMine(leader, true)
end

-- 結束（tell = true 時通知對方）
function Guide.End(name, tell, why)
  local g = st()
  local was = g.leads[name] or g.leaders[name]
  g.leads[name], g.leaders[name] = nil, nil
  S.data[name] = nil
  if tell then ns.Comm.Send("GE", {}, "WHISPER", name) end
  if was then ns.Print(("和 %s 的帶人模式已結束%s。"):format(ns.Short(name), why or "")) end
  Guide.Refresh()
end

-- 邀請：role = "lead"（我帶他）或 "follow"（請他帶我）
function Guide.Invite(name, role)
  if not Guide.InParty(name) then ns.Print("要先跟對方組隊，才能開啟帶人模式。") return end
  S.sent[name] = { role = role, t = ns.Now() }
  ns.Comm.Send("GI", { role }, "WHISPER", name)
  ns.Print(role == "lead" and ("已詢問 %s 要不要讓你帶，等他同意。"):format(ns.Short(name))
    or ("已請 %s 帶你，等他同意。"):format(ns.Short(name)))
  Guide.Refresh()
end

-- ---------- 訊息 ----------
ns.Comm.Handle("GI", function(sender, f)
  local role = f[1]
  if role ~= "lead" and role ~= "follow" then return end
  if not Guide.InParty(sender) then return end
  S.invites[sender] = { role = role, t = ns.Now() }
  Guide.ShowAsk(sender, role)
end)

ns.Comm.Handle("GA", function(sender, f)
  local mine = S.sent[sender]
  S.sent[sender] = nil
  if not mine then return end
  if f[1] ~= "1" then
    ns.Print(("%s 婉拒了帶人模式。"):format(ns.Short(sender)))
  elseif Guide.InParty(sender) then
    if mine.role == "lead" then startLead(sender) else startFollow(sender) end
  end
  Guide.Refresh()
end)

ns.Comm.Handle("GE", function(sender) Guide.End(sender, false, "（對方結束）") end)

ns.Comm.Handle("GR", function(sender)
  if st().leaders[sender] then Guide.SendMine(sender, true) end
end)

ns.Comm.Handle("GH", function(sender, f)
  local d = S.data[sender]
  if not d or not st().leads[sender] then return end
  d.lvl, d.zone, d.t = tonumber(f[1]) or 0, f[2] or "", ns.Now()
  local ids, keep = {}, {}
  for raw in (f[3] or ""):gmatch("%d+") do
    local id = tonumber(raw); ids[#ids + 1] = id; keep[id] = true
    if #ids >= 40 then break end
  end
  d.ids = ids
  for id in pairs(d.q) do if not keep[id] then d.q[id] = nil end end
  Guide.Refresh()
end)

ns.Comm.Handle("GD", function(sender, f)
  local d = S.data[sender]
  if not d or not st().leads[sender] then return end
  local id = tonumber(f[1])
  if not id then return end
  local objs = {}
  for o in (f[8] or ""):gmatch("[^`]+") do
    objs[#objs + 1] = { o:sub(2), o:sub(1, 1) == "1" }
    if #objs >= 6 then break end
  end
  d.q[id] = { title = f[2] or ("任務 #" .. id), lvl = tonumber(f[3]) or 0, elite = tonumber(f[4]) or 0,
    grp = tonumber(f[5]) or 0, done = f[6] == "1", cat = f[7] or "", objs = objs }
  d.t = ns.Now()
  Guide.Refresh()
end)

-- 離開隊伍就結束；/reload 後還在隊伍就接續
local function checkParty()
  if not ns.db then return end
  local g = st()
  for name in pairs(g.leads) do if not Guide.InParty(name) then Guide.End(name, false, "（已不在隊伍）") end end
  for name in pairs(g.leaders) do if not Guide.InParty(name) then Guide.End(name, false, "（已不在隊伍）") end end
  Guide.Refresh()
end
ns.On("GROUP_ROSTER_UPDATE", function() C_Timer.After(1, checkParty) end)
ns.On("PLAYER_LOGIN", function()
  C_Timer.After(5, function()
    if not ns.db then return end
    checkParty()
    local g = st()
    for name in pairs(g.leaders) do Guide.SendMine(name, true) end
    for name in pairs(g.leads) do
      S.data[name] = S.data[name] or { ids = {}, q = {} }
      ns.Comm.Send("GR", {}, "WHISPER", name)
      Guide.ShowWindow(name)
    end
  end)
end)

-- ---------- 介面共用 ----------
local function eliteTag(q)
  if q.elite == 2 then return GOLD .. "［副本］|r" end
  if q.elite == 1 then return GOLD .. "［菁英" .. ((q.grp or 0) > 1 and (" " .. q.grp .. "人") or "") .. "］|r" end
  return ""
end

local function frameBase(name, w, h)
  local f = CreateFrame("Frame", name, UIParent, "BasicFrameTemplateWithInset")
  f:SetSize(w, h)
  -- 放在主視窗（HIGH）上面，打開時移到最前面
  f:SetFrameStrata("DIALOG")
  if f.SetToplevel then f:SetToplevel(true) end
  -- 深色不透明底，避免看到後面的視窗
  local bg = f:CreateTexture(nil, "BACKGROUND", nil, -8)
  bg:SetColorTexture(0.05, 0.04, 0.03, 0.96)
  bg:SetPoint("TOPLEFT", 4, -22); bg:SetPoint("BOTTOMRIGHT", -4, 4)
  f.tbBg = bg
  if f.SetScale then f:SetScale(ns.db and ns.db.settings.uiScale or 1) end
  f:SetMovable(true); f:EnableMouse(true); f:SetClampedToScreen(true)
  f:RegisterForDrag("LeftButton")
  f:SetScript("OnDragStart", f.StartMoving)
  if type(f.TitleText) == "table" then f.title = f.TitleText
  else f.title = ns.UI.Label(f); f.title:SetPoint("TOP", 0, -5) end
  f.closeBtn = type(f.CloseButton) == "table" and f.CloseButton or false
  return f
end

-- ---------- 小視窗共用：縮小成圖示、透明度按鈕 ----------
-- 標題列的「-」把視窗縮成一個可以拖動的圖示，點圖示就打開回來
function Guide.Minimizer(win, key, tex, label, restore)
  local icon = CreateFrame("Button", "TianBeng" .. key .. "Icon", UIParent)
  icon:SetSize(40, 40)
  icon.dragging = false
  icon:SetFrameStrata("DIALOG")
  icon:SetMovable(true); icon:EnableMouse(true); icon:SetClampedToScreen(true)
  icon:RegisterForDrag("LeftButton")
  if icon.RegisterForClicks then icon:RegisterForClicks("LeftButtonUp") end
  -- 圖示是插件自己畫的圓形徽章（media 資料夾）
  icon.tex = icon:CreateTexture(nil, "ARTWORK")
  icon.tex:SetAllPoints()
  icon.tex:SetTexture(tex)
  local hl = icon:CreateTexture(nil, "HIGHLIGHT")
  hl:SetAllPoints(); hl:SetTexture(tex); hl:SetBlendMode("ADD"); hl:SetAlpha(0.35)
  icon.label = ns.UI.Label(icon, "small", { 0.91, 0.72, 0.29 })
  icon.label:SetPoint("TOP", icon, "BOTTOM", 0, -1); icon.label:SetText(label)
  icon.badge = ns.UI.Label(icon, "small")
  icon.badge:SetPoint("TOPRIGHT", 4, 2)
  local function pos()
    local s = ns.db.settings
    s.icons = s.icons or {}
    s.icons[key] = s.icons[key] or {}
    return s.icons[key]
  end
  local p = pos()
  if p.x and p.y then icon:SetPoint("TOPLEFT", UIParent, "BOTTOMLEFT", p.x, p.y) else icon:SetPoint("RIGHT", -20, 120) end
  icon:SetScript("OnDragStart", function(self)
    if ns.db.settings.lockGuide then return end
    self.dragging = true; self:StartMoving()
  end)
  icon:SetScript("OnDragStop", function(self)
    self:StopMovingOrSizing()
    local l = pos(); l.x, l.y = self:GetLeft(), self:GetTop()
    C_Timer.After(0.1, function() self.dragging = false end)
  end)
  icon:SetScript("OnClick", function(self)
    if self.dragging then return end
    self:Hide(); win.minimized = false
    restore()
  end)
  icon:SetScript("OnEnter", function(self)
    if not GameTooltip then return end
    GameTooltip:SetOwner(self, "ANCHOR_LEFT")
    GameTooltip:AddLine(label, 1, 0.82, 0)
    GameTooltip:AddLine("點一下打開視窗；按住拖動可以移位置", 0.8, 0.8, 0.8)
    GameTooltip:Show()
  end)
  icon:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
  icon:Hide()
  local b = ns.UI.Button(win, "-", 22, 18)
  b:SetPoint("TOPRIGHT", -30, -3)
  b:SetScript("OnClick", function()
    win.minimized = true; win:Hide(); icon:Show()
    if icon.Raise then icon:Raise() end
  end)
  win.minBtn, win.icon = b, icon
  return icon
end

-- 下方的「透明度」按鈕：點一下換一段（100% → 80% → 60% → 40% → 20%），兩個小視窗共用設定
local ALPHA_STEPS = { 1, 0.8, 0.6, 0.4, 0.2 }
function Guide.AlphaButton(win)
  local b = ns.UI.Button(win, "背景 100%", 84, 18)
  local function label()
    b:SetText(("背景 %d%%"):format(math.floor((ns.db.settings.guideAlpha or 0.96) * 100 + 0.5)))
  end
  b:SetScript("OnClick", function()
    local cur, nxt = ns.db.settings.guideAlpha or 0.96, 1
    for _, v in ipairs(ALPHA_STEPS) do
      if v < cur - 0.01 then nxt = v break end
    end
    ns.db.settings.guideAlpha = nxt
    if ns.UI.ApplyLook then ns.UI.ApplyLook() end
  end)
  b.Update = label
  label()
  return b
end

-- 給「隊伍任務核對」共用
Guide.FrameBase, Guide.QuestPayload, Guide.Clean = frameBase, questPayload, clean

-- ---------- 邀請確認 ----------
local ask
function Guide.ShowAsk(sender, role)
  if not ask then
    ask = frameBase("TianBengGuideAsk", 340, 130)
    ask:SetPoint("TOP", 0, -160)
    ask:SetFrameStrata("FULLSCREEN_DIALOG")
    ask.title:SetText(GOLD .. "天崩助手｜帶人模式|r")
    ask.text = ns.UI.Label(ask)
    ask.text:SetPoint("TOPLEFT", 16, -34); ask.text:SetPoint("RIGHT", ask, "RIGHT", -16, 0)
    ask.text:SetJustifyH("CENTER")
    ask.yes = ns.UI.Button(ask, "同意", 100, 24); ask.yes:SetPoint("BOTTOMRIGHT", ask, "BOTTOM", -6, 14)
    ask.no = ns.UI.Button(ask, "拒絕", 100, 24); ask.no:SetPoint("BOTTOMLEFT", ask, "BOTTOM", 6, 14)
    local function answer(ok)
      local who = ask.who
      ask:Hide()
      local inv = who and S.invites[who]
      if not inv then return end
      S.invites[who] = nil
      if ok and not Guide.InParty(who) then ns.Print("對方已不在隊伍。") ok = false end
      ns.Comm.Send("GA", { ok and "1" or "0" }, "WHISPER", who)
      if ok then
        -- 對方說「我帶你」→ 我是被帶的人；對方說「請你帶我」→ 我是大哥
        if inv.role == "lead" then startFollow(who) else startLead(who) end
      end
      -- 還有其他人在等回覆
      for other, i in pairs(S.invites) do Guide.ShowAsk(other, i.role) return end
    end
    ask.yes:SetScript("OnClick", function() answer(true) end)
    ask.no:SetScript("OnClick", function() answer(false) end)
    if ask.closeBtn then ask.closeBtn:SetScript("OnClick", function() answer(false) end) end
  end
  ask.who = sender
  ask.text:SetText(role == "lead"
    and (GOLD .. ns.Short(sender) .. "|r 想帶你。\n同意後，你的任務進度會分享給他（只給他看）。")
    or (GOLD .. ns.Short(sender) .. "|r 想請你帶他。\n同意後，你會看到他的任務進度。"))
  ask:Show()
  if ask.Raise then ask:Raise() end
  if PlaySound and SOUNDKIT and SOUNDKIT.READY_CHECK then pcall(PlaySound, SOUNDKIT.READY_CHECK) end
end

-- ---------- 隊友清單（開始帶人） ----------
local picker
function Guide.TogglePicker()
  if picker and picker:IsShown() then picker:Hide() return end
  if not picker then
    picker = frameBase("TianBengGuidePicker", 380, 220)
    picker:SetPoint("CENTER", 0, 80)
    picker:SetScript("OnDragStop", function(self) self:StopMovingOrSizing() end)
    tinsert(UISpecialFrames, "TianBengGuidePicker")
    picker.title:SetText(GOLD .. "帶人模式|r")
    picker.hint = ns.UI.Label(picker, "small", { 0.66, 0.6, 0.49 })
    picker.hint:SetPoint("BOTTOMLEFT", 14, 10); picker.hint:SetPoint("RIGHT", picker, "RIGHT", -14, 0)
    picker.hint:SetJustifyH("LEFT")
    picker.hint:SetText("雙方都同意後開始；大哥會看到被帶的人任務進度。離開隊伍就自動結束。")
    picker.hint:SetWordWrap(true)
    picker.empty = ns.UI.Label(picker)
    picker.empty:SetPoint("TOP", 0, -60)
    picker.empty:SetText(GRAY .. "要先組隊才能開啟帶人模式|r")
    picker.rows = {}
    for i = 1, 4 do
      local r = CreateFrame("Frame", nil, picker)
      r:SetSize(350, 28); r:SetPoint("TOPLEFT", 14, -30 - (i - 1) * 30)
      r.name = ns.UI.Label(r); r.name:SetPoint("LEFT", 2, 0); r.name:SetWidth(130); r.name:SetWordWrap(false)
      r.a = ns.UI.Button(r, "我帶他", 96, 22); r.a:SetPoint("RIGHT", -104, 0)
      r.b = ns.UI.Button(r, "請他帶我", 96, 22); r.b:SetPoint("RIGHT", -2, 0)
      r.status = ns.UI.Label(r, "small"); r.status:SetPoint("RIGHT", -104, 0)
      r.a:SetScript("OnClick", function(self)
        local who = r.who
        if not who then return end
        if self.mode == "end" then Guide.End(who, true) else Guide.Invite(who, "lead") end
      end)
      r.b:SetScript("OnClick", function(self)
        local who = r.who
        if not who then return end
        if self.mode == "end" then Guide.End(who, true) else Guide.Invite(who, "follow") end
      end)
      picker.rows[i] = r
    end
  end
  picker:Show()
  if picker.Raise then picker:Raise() end
  Guide.Refresh()
end

local function refreshPicker()
  if not picker or not picker:IsShown() then return end
  local party, g = Guide.Party(), st()
  local shown = 0
  for i, r in ipairs(picker.rows) do
    local p = party[i]
    if p and i <= 4 then
      shown = shown + 1
      local who = p.name
      r.who = who
      local lvl = UnitLevel and UnitLevel(p.unit) or 0
      r.name:SetText(ns.Short(who) .. GRAY .. "  " .. tostring(lvl or "?") .. " 級|r")
      local status, sent = nil, S.sent[who]
      if sent and ns.Now() - sent.t > 60 then S.sent[who] = nil; sent = nil end
      r.a.mode, r.b.mode = nil, nil
      if g.leads[who] then status = GREEN .. "你在帶他|r"
      elseif g.leaders[who] then status = GREEN .. "他在帶你|r"
      elseif sent then status = GRAY .. "等他同意...|r" end
      if status then
        r.status:SetText(status); r.status:Show()
        r.a:Hide()
        r.b:SetText((g.leads[who] or g.leaders[who]) and "結束" or "取消")
        r.b.mode = (g.leads[who] or g.leaders[who]) and "end" or nil
        if not r.b.mode then r.b:SetScript("OnClick", function() S.sent[who] = nil; Guide.Refresh() end)
        else r.b:SetScript("OnClick", function() Guide.End(who, true) end) end
        r.b:Show()
      else
        r.status:Hide()
        r.a:Show(); r.a:SetText("我帶他")
        r.b:Show(); r.b:SetText("請他帶我")
        r.b:SetScript("OnClick", function() Guide.Invite(who, "follow") end)
      end
      r:Show()
    else
      r.who = nil
      r:Hide()
    end
  end
  picker.empty:SetShown(shown == 0)
end

-- ---------- 大哥的小視窗 ----------
local win
local function layout()
  local g = ns.db.settings
  g.guideWin = g.guideWin or {}
  return g.guideWin
end

local function buildWindow()
  win = frameBase("TianBengGuideWin", 340, 380)
  local w = layout()
  if w.x and w.y then win:SetPoint("TOPLEFT", UIParent, "BOTTOMLEFT", w.x, w.y) else win:SetPoint("RIGHT", -60, 40) end
  if w.w and w.h then win:SetSize(math.max(260, math.min(700, w.w)), math.max(160, math.min(900, w.h))) end
  local function save()
    local l = layout()
    l.x, l.y = win:GetLeft(), win:GetTop()
    l.w, l.h = win:GetWidth(), win:GetHeight()
  end
  win:SetScript("OnDragStart", function(self) if not ns.db.settings.lockGuide then self:StartMoving() end end)
  win:SetScript("OnDragStop", function(self) self:StopMovingOrSizing(); save() end)
  win.title:SetText(GOLD .. "帶人中|r")
  if win.closeBtn then
    -- 關閉只是收起來，帶人模式繼續；用 /tb 帶人 結束
    win.closeBtn:SetScript("OnClick", function()
      win:Hide()
      ns.Print("帶人小視窗已收起，帶人模式還在進行。輸入 /tb 帶人 可以重新打開或結束。")
    end)
  end
  win:SetResizable(true)
  if win.SetResizeBounds then pcall(win.SetResizeBounds, win, 260, 160, 700, 900)
  elseif win.SetMinResize then pcall(win.SetMinResize, win, 220, 140) end
  local grip = CreateFrame("Button", nil, win)
  grip:SetSize(16, 16); grip:SetPoint("BOTTOMRIGHT", -4, 4)
  grip:SetNormalTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Up")
  grip:SetHighlightTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Highlight")
  grip:SetScript("OnMouseDown", function() if not ns.db.settings.lockGuide then win:StartSizing("BOTTOMRIGHT") end end)
  grip:SetScript("OnMouseUp", function() win:StopMovingOrSizing(); save(); Guide.Refresh() end)

  -- 上方：被帶的人分頁（最多 4 個）
  win.tabBtns = {}
  for i = 1, 4 do
    local b = ns.UI.Flat(win, "", 66, 20, "tab")
    b:SetPoint("TOPLEFT", 10 + (i - 1) * 68, -26)
    b:SetScript("OnClick", function(self) win.sel = self.who; Guide.Refresh() end)
    win.tabBtns[i] = b
  end
  win.info = ns.UI.Label(win, "small", { 0.66, 0.6, 0.49 })
  win.info:SetPoint("TOPLEFT", 12, -50); win.info:SetPoint("RIGHT", win, "RIGHT", -10, 0); win.info:SetWordWrap(false)
  win.host = CreateFrame("Frame", nil, win)
  win.host:SetPoint("TOPLEFT", 8, -66); win.host:SetPoint("BOTTOMRIGHT", -8, 20)
  win.list = ns.UI.VList(win.host, 20, function(row)
    row.text = ns.UI.Label(row, "small")
    row.text:SetPoint("LEFT", 2, 0); row.text:SetPoint("RIGHT", row, "RIGHT", -84, 0); row.text:SetWordWrap(false)
    row.right = ns.UI.Label(row, "small")
    row.right:SetPoint("RIGHT", -2, 0); row.right:SetWidth(82); row.right:SetJustifyH("RIGHT"); row.right:SetWordWrap(false)
    row.line = row:CreateTexture(nil, "ARTWORK"); row.line:SetColorTexture(0.91, 0.72, 0.29, 0.25)
    row.line:SetPoint("BOTTOMLEFT", 0, 1); row.line:SetPoint("BOTTOMRIGHT", 0, 1); row.line:SetHeight(1)
    row.hl = row:CreateTexture(nil, "HIGHLIGHT"); row.hl:SetAllPoints(); row.hl:SetColorTexture(1, 0.82, 0, 0.08)
    row:EnableMouse(true)
    row:SetScript("OnMouseUp", function(self)
      local e = self.e
      if e and e.qid then ns.Quests.Click(e.qid, e.qtitle, e.qlvl) return end
      if not e or not e.group or not win.sel then return end
      S.fold[win.sel] = S.fold[win.sel] or {}
      S.fold[win.sel][e.group] = not S.fold[win.sel][e.group] or nil
      Guide.Refresh()
    end)
  end, function(row, e)
    row.e = e
    row.text:SetText(e[1] or "")
    row.right:SetText(e[2] or "")
    row.line:SetShown(e.group ~= nil)
    row.hl:SetShown(e.group ~= nil or e.qid ~= nil)
  end)
  win.list.scroll:SetPoint("TOPLEFT", 0, 0)
  win.list.scroll:SetPoint("BOTTOMRIGHT", -22, 0)
  win.empty = ns.UI.Label(win.host, "small", { 0.66, 0.6, 0.49 })
  win.empty:SetPoint("TOP", 0, -30)
  win.empty:SetText("等待對方傳送任務資料...")
  win.endBtn = ns.UI.Button(win, "結束", 50, 18)
  win.endBtn:SetPoint("BOTTOMLEFT", 8, 3)
  win.alphaBtn = Guide.AlphaButton(win)
  win.alphaBtn:SetPoint("LEFT", win.endBtn, "RIGHT", 6, 0)
  Guide.Minimizer(win, "Guide", "Interface\\AddOns\\TianBeng\\media\\guide", "帶人", function() Guide.ShowWindow() end)
  win.endBtn:SetScript("OnClick", function() if win.sel then Guide.End(win.sel, true) end end)
end

-- 外觀：小視窗大小、背景不透明度（設定 → 介面）
function Guide.ApplyLook()
  local s = ns.db and ns.db.settings
  if not s then return end
  if win then
    if win.SetScale then win:SetScale(s.guideScale or 1) end
    if ns.UI.SetBgAlpha then ns.UI.SetBgAlpha(win, s.guideAlpha or 0.96) end
    if win.alphaBtn then win.alphaBtn.Update() end
  end
  for _, f in ipairs({ picker, ask }) do
    if f and f.SetScale then f:SetScale(s.uiScale or 1) end
  end
end

function Guide.ResetLayout()
  local s = ns.db.settings
  s.guideWin = nil
  if win then
    win:ClearAllPoints(); win:SetPoint("RIGHT", -60, 40); win:SetSize(340, 380)
  end
end

function Guide.ShowWindow(name)
  if not win then buildWindow(); Guide.ApplyLook() end
  if name then win.sel = name end
  win.minimized = false
  if win.icon then win.icon:Hide() end
  win:Show()
  if win.Raise then win:Raise() end
  Guide.Refresh()
end

-- 分組：「可以交了」放最上面；其他依區域分組（跟大哥同區域的優先，再來是有菁英任務的區域）
-- 每組可以點標題收合；任務底下只列還沒完成的目標
local function lines(d, fold)
  fold = fold or {}
  local myZone = (GetRealZoneText and GetRealZoneText()) or ""
  local mine = {}
  for _, q in ipairs(ns.Quests.Mine()) do mine[q.id] = true end
  local done, groups, order = {}, {}, {}
  for _, id in ipairs(d.ids) do
    local q = d.q[id]
    if q then
      q.id = id
      if q.done then done[#done + 1] = q
      else
        local g = (q.cat and q.cat ~= "") and q.cat or "其他"
        if not groups[g] then groups[g] = { name = g, list = {}, elite = 0 }; order[#order + 1] = groups[g] end
        local G = groups[g]
        G.list[#G.list + 1] = q
        if q.elite > 0 then G.elite = G.elite + 1 end
      end
    end
  end
  table.sort(order, function(a, b)
    local za, zb = a.name == myZone, b.name == myZone
    if za ~= zb then return za end
    if (a.elite > 0) ~= (b.elite > 0) then return a.elite > 0 end
    return a.name < b.name
  end)
  local function byElite(a, b)
    if (a.elite > 0) ~= (b.elite > 0) then return a.elite > 0 end
    return (a.lvl or 0) < (b.lvl or 0)
  end
  local function tag(q)
    if q.elite == 2 then return GOLD .. "副本|r" end
    if q.elite == 1 then return GOLD .. "菁英" .. ((q.grp or 0) > 1 and (q.grp .. "人") or "") .. "|r" end
    return ""
  end
  local out = {}
  local function header(key, text, color)
    local arrow = fold[key] and "[+] " or "[-] "
    out[#out + 1] = { color .. arrow .. text .. "|r", "", group = key }
    return not fold[key]
  end
  if #done > 0 then
    if header("__done", ("可以交了（%d）"):format(#done), GREEN) then
      table.sort(done, byElite)
      for _, q in ipairs(done) do
        out[#out + 1] = { "   " .. GREEN .. q.title .. "|r", tag(q), qid = q.id, qtitle = q.title, qlvl = q.lvl }
      end
    end
  end
  for _, G in ipairs(order) do
    local label = G.name .. "（" .. #G.list .. "）" .. (G.name == myZone and "  你在這裡" or "")
    if header(G.name, label, G.name == myZone and GOLD or "|cffd8c8a8") then
      table.sort(G.list, byElite)
      for _, q in ipairs(G.list) do
        local right = tag(q)
        if (q.lvl or 0) > 0 then right = right .. (right ~= "" and " " or "") .. GRAY .. q.lvl .. "級|r" end
        out[#out + 1] = { "   |cffffffff" .. q.title .. "|r" .. (mine[q.id] and (GRAY .. "（你也有）|r") or ""), right,
          qid = q.id, qtitle = q.title, qlvl = q.lvl }
        for _, o in ipairs(q.objs) do
          if not o[2] then out[#out + 1] = { "      |cffb8b0a0" .. o[1] .. "|r", "" } end
        end
      end
    end
  end
  return out
end

local function refreshWindow()
  if not win then return end
  local names = {}
  for name in pairs(st().leads) do names[#names + 1] = name end
  table.sort(names)
  if #names == 0 then
    win:Hide(); win.minimized = false
    if win.icon then win.icon:Hide() end
    return
  end
  if not win.sel or not st().leads[win.sel] then win.sel = names[1] end
  for i, b in ipairs(win.tabBtns) do
    local name = names[i]
    if name then
      b.who = name
      b:SetLabel(ns.Short(name)); b:SetSelected(name == win.sel); b:Show()
    else b:Hide() end
  end
  if #names == 1 then win.tabBtns[1]:Hide() end
  local d = S.data[win.sel] or { ids = {}, q = {} }
  win.title:SetText(GOLD .. "帶人中｜" .. ns.Short(win.sel) .. "|r")
  local nDone, nElite = 0, 0
  for _, q in pairs(d.q) do
    if q.done then nDone = nDone + 1 end
    if q.elite > 0 then nElite = nElite + 1 end
  end
  local top = #names > 1 and -50 or -28
  win.info:ClearAllPoints(); win.info:SetPoint("TOPLEFT", 12, top); win.info:SetPoint("RIGHT", win, "RIGHT", -10, 0)
  win.host:ClearAllPoints(); win.host:SetPoint("TOPLEFT", 8, top - 22); win.host:SetPoint("BOTTOMRIGHT", -8, 24)
  if win.icon then win.icon.badge:SetText(nDone > 0 and (GREEN .. nDone .. "|r") or "") end
  win.info:SetText(("%s級｜%s｜任務 %d%s%s"):format(tostring(d.lvl or "?"), (d.zone and d.zone ~= "") and d.zone or "不明",
    #d.ids, nElite > 0 and ("｜菁英 " .. nElite) or "", nDone > 0 and ("｜" .. GREEN .. "可交 " .. nDone .. "|r") or ""))
  local rows = lines(d, S.fold[win.sel])
  win.list:SetData(rows)
  win.empty:SetShown(#rows == 0)
end

function Guide.Refresh()
  if not ns.db then return end
  refreshPicker()
  refreshWindow()
end

-- /tb 帶人：有在帶人就打開小視窗，同時打開隊友清單
local toggle = Guide.TogglePicker
function Guide.TogglePicker()
  if next(st().leads) and win and not win:IsShown() then Guide.ShowWindow() end
  toggle()
end
