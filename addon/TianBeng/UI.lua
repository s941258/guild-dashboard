-- 天崩助手：介面（主視窗、委託單、專業名冊、設定、小地圖按鈕）
local ADDON, ns = ...
local UI = {}
ns.UI = UI

local GOLD = "|cffe8b84a"
local GRAY = "|cffa8997e"
local GREEN = "|cff40ff40"
local STATUS_COLOR = { open = "|cffe8b84a", doing = "|cff8788ee", done = "|cff40ff40", cancel = "|cff888888" }
local main, panes, tabs = nil, {}, {}
local current = "orders"

-- ---------- 小工具 ----------
local function Button(parent, text, w, h)
  local b = CreateFrame("Button", nil, parent, "UIPanelButtonTemplate")
  b:SetSize(w or 80, h or 22)
  b:SetText(text)
  return b
end

local function Label(parent, size, color)
  local fs = parent:CreateFontString(nil, "OVERLAY", size == "small" and "GameFontHighlightSmall" or "GameFontHighlight")
  fs:SetJustifyH("LEFT")
  if color then fs:SetTextColor(unpack(color)) end
  return fs
end

local function EditBox(parent, w, maxLetters)
  local e = CreateFrame("EditBox", nil, parent, "InputBoxTemplate")
  e:SetSize(w, 22)
  e:SetAutoFocus(false)
  e:SetMaxLetters(maxLetters or 60)
  e:SetScript("OnEscapePressed", function(self) self:ClearFocus() end)
  e:SetScript("OnEnterPressed", function(self) self:ClearFocus() end)
  return e
end

-- 可捲動清單：rows 依需要建立，update(row, item) 填內容
local function List(parent, rowH, build, update)
  local scroll = CreateFrame("ScrollFrame", nil, parent, "UIPanelScrollFrameTemplate")
  local content = CreateFrame("Frame", nil, scroll)
  content:SetSize(1, 1)
  scroll:SetScrollChild(content)
  local rows = {}
  local list = { scroll = scroll }
  function list:SetData(items)
    local w = scroll:GetWidth()
    content:SetWidth(w > 0 and w or 480)
    for i, item in ipairs(items) do
      local row = rows[i]
      if not row then
        row = CreateFrame("Frame", nil, content)
        row:SetHeight(rowH)
        row:SetPoint("TOPLEFT", 0, -(i - 1) * rowH)
        row:SetPoint("RIGHT", content, "RIGHT", 0, 0)
        local line = row:CreateTexture(nil, "BACKGROUND")
        line:SetColorTexture(1, 1, 1, 0.06)
        line:SetPoint("BOTTOMLEFT", 0, 0); line:SetPoint("BOTTOMRIGHT", 0, 0); line:SetHeight(1)
        build(row)
        rows[i] = row
      end
      row:Show()
      update(row, item)
    end
    for i = #items + 1, #rows do rows[i]:Hide() end
    content:SetHeight(math.max(1, #items * rowH))
  end
  return list
end

-- ---------- 委託單分頁 ----------
local ordersFilter = "active"
local orderList, newPanel
local ACTION_TEXT = { take = "接單", release = "放棄", done = "完成", cancel = "取消", delete = "刪除" }
local ACTION_FN = { take = "Take", release = "Release", done = "Done", cancel = "Cancel", delete = "Delete" }

local function buildOrderRow(row)
  row.prof = Label(row, nil, { 0.91, 0.72, 0.29 })
  row.prof:SetPoint("TOPLEFT", 4, -6); row.prof:SetWidth(70)
  row.text = Label(row)
  row.text:SetPoint("TOPLEFT", 78, -6); row.text:SetPoint("RIGHT", row, "RIGHT", -150, 0)
  row.text:SetWordWrap(false)
  row.sub = Label(row, "small", { 0.66, 0.6, 0.49 })
  row.sub:SetPoint("TOPLEFT", 78, -24); row.sub:SetPoint("RIGHT", row, "RIGHT", -150, 0)
  row.sub:SetWordWrap(false)
  row.btns = {}
  for i = 1, 3 do
    local b = Button(row, "", 46, 20)
    b:SetPoint("RIGHT", row, "RIGHT", -4 - (3 - i) * 48, 0)
    row.btns[i] = b
  end
end

local function updateOrderRow(row, o)
  row.prof:SetText("【" .. o.prof .. "】")
  row.text:SetText(o.text)
  local who = "下單 " .. ns.ClassColor(o.req) .. ns.Short(o.req) .. "|r"
  if o.asg then who = who .. GRAY .. " · 接單 |r" .. ns.ClassColor(o.asg) .. ns.Short(o.asg) .. "|r" end
  if o.tgt and not o.asg then who = who .. GRAY .. " · 指定 " .. ns.Short(o.tgt) .. "|r" end
  row.sub:SetText(who .. GRAY .. " · " .. ns.Ago(o.tu) .. " · |r" .. (STATUS_COLOR[o.st] or "") .. ns.Orders.STATUS[o.st] .. "|r")
  local acts = ns.Orders.Actions(o)
  -- 按鈕靠右排列，最多 3 個
  local offset = 3 - #acts
  for i = 1, 3 do
    local a, b = acts[i - offset], row.btns[i]
    if a then
      b:SetText(ACTION_TEXT[a]); b:Show()
      b:SetScript("OnClick", function() ns.Orders[ACTION_FN[a]](o.id) end)
    else
      b:Hide()
    end
  end
end

-- 新增委託面板
local function buildNewPanel(parent)
  local p = CreateFrame("Frame", nil, parent)
  p:SetAllPoints()
  p:Hide()
  local sel = { recipe = 0, crafters = {}, ti = 0 }

  local t = Label(p); t:SetPoint("TOPLEFT", 4, -4); t:SetText(GOLD .. "新增委託|r  " .. GRAY .. "搜尋公會會做的配方，或直接手寫內容|r")

  local sLabel = Label(p, "small"); sLabel:SetPoint("TOPLEFT", 4, -30); sLabel:SetText("搜尋配方")
  local search = EditBox(p, 220, 30); search:SetPoint("TOPLEFT", 70, -26)

  local results = List(p, 22, function(row)
    row.t = Label(row); row.t:SetPoint("LEFT", 4, 0); row.t:SetPoint("RIGHT", -4, 0); row.t:SetWordWrap(false)
    row.hl = row:CreateTexture(nil, "HIGHLIGHT"); row.hl:SetAllPoints(); row.hl:SetColorTexture(1, 0.82, 0, 0.12)
    row:EnableMouse(true)
  end, function(row, e)
    local names = {}
    for i = 1, math.min(3, #e.crafters) do
      local c = e.crafters[i]
      names[i] = (ns.IsOnline(c.owner) and GREEN or GRAY) .. ns.Short(c.owner) .. "|r"
    end
    row.t:SetText(GOLD .. "【" .. e.prof .. "】|r" .. e.name .. "  " .. table.concat(names, "、"))
    row:SetScript("OnMouseUp", function() UI.SelectRecipe(e) end)
  end)
  results.scroll:SetPoint("TOPLEFT", 4, -54)
  results.scroll:SetPoint("RIGHT", p, "RIGHT", -26, 0)
  results.scroll:SetHeight(130)

  local y = -196
  local pl = Label(p, "small"); pl:SetPoint("TOPLEFT", 4, y - 4); pl:SetText("專業")
  local prof = EditBox(p, 110, 12); prof:SetPoint("TOPLEFT", 70, y)
  local tl = Label(p, "small"); tl:SetPoint("TOPLEFT", 4, y - 34); tl:SetText("內容")
  local text = EditBox(p, 360, 120); text:SetPoint("TOPLEFT", 70, y - 30)
  local hint = Label(p, "small", { 0.66, 0.6, 0.49 }); hint:SetPoint("TOPLEFT", 70, y - 56)
  hint:SetText("可以按住 Shift 點擊物品，把物品連結放進內容；也可以補充「材料自備」等說明")

  local tgtBtn = Button(p, "指定工匠：不指定", 200, 22); tgtBtn:SetPoint("TOPLEFT", 66, y - 80)
  tgtBtn:SetScript("OnClick", function()
    if #sel.crafters == 0 then return end
    sel.ti = (sel.ti + 1) % (#sel.crafters + 1)
    local c = sel.crafters[sel.ti]
    tgtBtn:SetText("指定工匠：" .. (c and ns.Short(c.owner) or "不指定"))
  end)

  local send = Button(p, "送出委託", 100, 24); send:SetPoint("BOTTOMLEFT", 66, 8)
  local cancel = Button(p, "返回", 80, 24); cancel:SetPoint("LEFT", send, "RIGHT", 8, 0)

  local function reset()
    sel.recipe, sel.crafters, sel.ti = 0, {}, 0
    search:SetText(""); prof:SetText(""); text:SetText("")
    tgtBtn:SetText("指定工匠：不指定")
  end
  function UI.SelectRecipe(e)
    sel.recipe, sel.crafters, sel.ti = e.id, e.crafters, 0
    prof:SetText(e.prof); text:SetText(e.name)
    tgtBtn:SetText("指定工匠：不指定（點此切換）")
  end
  search:SetScript("OnTextChanged", function(self)
    results:SetData(ns.Recipes.Search(self:GetText()))
  end)
  text:SetScript("OnTextChanged", function(self, user)
    if user then sel.recipe = 0 end -- 手動改內容就不再綁定配方
  end)
  send:SetScript("OnClick", function()
    local c = sel.crafters[sel.ti]
    local o = ns.Orders.Create(prof:GetText(), text:GetText(), sel.recipe, c and c.owner)
    if o then reset(); p:Hide(); UI.Refresh() end
  end)
  cancel:SetScript("OnClick", function() reset(); p:Hide(); UI.Refresh() end)

  -- Shift 點擊物品時插入連結
  if hooksecurefunc and ChatEdit_InsertLink then
    hooksecurefunc("ChatEdit_InsertLink", function(link)
      if p:IsShown() and text:HasFocus() and link then text:Insert(link) end
    end)
  end
  p.search, p.results = search, results
  return p
end

local function buildOrders(pane)
  local filters = { { "active", "進行中" }, { "mine", "我的" }, { "all", "全部" } }
  local x = 4
  pane.fbtn = {}
  for _, f in ipairs(filters) do
    local b = Button(pane, f[2], 64, 22)
    b:SetPoint("TOPLEFT", x, -4); x = x + 68
    b:SetScript("OnClick", function() ordersFilter = f[1]; UI.Refresh() end)
    pane.fbtn[f[1]] = b
  end
  local add = Button(pane, "＋ 新增委託", 110, 22)
  add:SetPoint("TOPRIGHT", -4, -4)
  add:SetScript("OnClick", function()
    newPanel:Show(); newPanel.results:SetData(ns.Recipes.Search("")); UI.Refresh()
  end)
  pane.add = add
  orderList = List(pane, 44, buildOrderRow, updateOrderRow)
  orderList.scroll:SetPoint("TOPLEFT", 4, -32)
  orderList.scroll:SetPoint("BOTTOMRIGHT", -26, 4)
  pane.empty = Label(pane); pane.empty:SetPoint("TOP", 0, -80)
  newPanel = buildNewPanel(pane)
end

local function refreshOrders(pane)
  local showList = not newPanel:IsShown()
  orderList.scroll:SetShown(showList)
  pane.add:SetShown(showList)
  for k, b in pairs(pane.fbtn) do b:SetShown(showList); b:SetEnabled(k ~= ordersFilter) end
  if not showList then pane.empty:SetText(""); return end
  local items = ns.Orders.List(ordersFilter)
  orderList:SetData(items)
  pane.empty:SetText(#items == 0 and (GRAY .. "目前沒有委託，按右上角「新增委託」試試看|r") or "")
end

-- ---------- 專業名冊分頁 ----------
local recipeList
local function buildRecipes(pane)
  local l = Label(pane, "small"); l:SetPoint("TOPLEFT", 4, -8); l:SetText("搜尋配方")
  local search = EditBox(pane, 220, 30); search:SetPoint("TOPLEFT", 70, -4)
  search:SetScript("OnTextChanged", function() UI.Refresh() end)
  pane.search = search
  pane.summary = Label(pane, "small", { 0.66, 0.6, 0.49 })
  pane.summary:SetPoint("TOPLEFT", 4, -32); pane.summary:SetPoint("RIGHT", pane, "RIGHT", -4, 0)
  pane.summary:SetWordWrap(true)
  recipeList = List(pane, 22, function(row)
    row.t = Label(row); row.t:SetPoint("LEFT", 4, 0); row.t:SetPoint("RIGHT", -4, 0); row.t:SetWordWrap(false)
  end, function(row, e)
    local names = {}
    for i, c in ipairs(e.crafters) do
      names[i] = (ns.IsOnline(c.owner) and GREEN or "|cffffffff") .. ns.Short(c.owner) .. "|r"
    end
    row.t:SetText(GOLD .. "【" .. e.prof .. "】|r" .. e.name .. GRAY .. " — |r" .. table.concat(names, "、"))
  end)
  recipeList.scroll:SetPoint("TOPLEFT", 4, -76)
  recipeList.scroll:SetPoint("BOTTOMRIGHT", -26, 4)
  pane.empty = Label(pane); pane.empty:SetPoint("TOP", 0, -110)
end

local function refreshRecipes(pane)
  local profs, parts = ns.Recipes.Professions(), {}
  for prof, list in pairs(profs) do
    table.sort(list, function(a, b) return a.r > b.r end)
    local top = list[1]
    table.insert(parts, ("%s%s|r %d 人（最高 %s %d）"):format(GOLD, prof, #list, ns.Short(top.owner), top.r))
  end
  table.sort(parts)
  pane.summary:SetText(#parts > 0 and table.concat(parts, "　") or "")
  local items = ns.Recipes.Search(pane.search:GetText())
  recipeList:SetData(items)
  pane.empty:SetText(#items == 0 and (GRAY .. "還沒有配方資料。\n大家裝好插件後，打開各自的專業視窗一次就會自動加入。|r") or "")
end

-- ---------- 設定分頁 ----------
local function buildSettings(pane)
  local opts = {
    { "announceLevel", "升級時通知公會（有裝插件的成員看得到，可再手動發到公會頻道）" },
    { "everyLevel", "每一級都播報（關閉時只播整 10 級）" },
    { "announceRecipe", "學會新配方時通知公會" },
    { "notifyOrders", "有人下我會做的委託時，在聊天框提示" },
    { "orderSound", "提示時播放音效" },
    { "alarmSend", "被聯盟攻擊／擊殺時發出警報（含座標與敵人）" },
    { "alarmRecv", "同地圖的公會成員發警報時，播放音效並顯示畫面提醒" },
  }
  pane.checks = {}
  for i, o in ipairs(opts) do
    local c = CreateFrame("CheckButton", nil, pane, "UICheckButtonTemplate")
    c:SetPoint("TOPLEFT", 4, -4 - (i - 1) * 30)
    local l = Label(pane); l:SetPoint("LEFT", c, "RIGHT", 4, 0); l:SetText(o[2])
    c:SetScript("OnClick", function(self) ns.db.settings[o[1]] = self:GetChecked() and true or false end)
    pane.checks[o[1]] = c
  end
  local mm = CreateFrame("CheckButton", nil, pane, "UICheckButtonTemplate")
  mm:SetPoint("TOPLEFT", 4, -4 - #opts * 30)
  local ml = Label(pane); ml:SetPoint("LEFT", mm, "RIGHT", 4, 0); ml:SetText("顯示小地圖按鈕")
  mm:SetScript("OnClick", function(self)
    ns.db.settings.minimap.hide = not self:GetChecked()
    if UI.minimap then UI.minimap:SetShown(self:GetChecked()) end
  end)
  pane.mm = mm
  pane.info = Label(pane, "small", { 0.66, 0.6, 0.49 })
  pane.info:SetPoint("BOTTOMLEFT", 4, 8); pane.info:SetPoint("RIGHT", pane, "RIGHT", -4, 0)
  pane.info:SetWordWrap(true)
  local exp = Button(pane, "匯出公會名單", 110, 22)
  exp:SetPoint("BOTTOMRIGHT", -100, 40)
  exp:SetScript("OnClick", function() UI.ShowExport() end)
  local sync = Button(pane, "立即同步", 90, 22)
  sync:SetPoint("BOTTOMRIGHT", -4, 40)
  sync:SetScript("OnClick", function() ns.Sync.Hello(); ns.Print("已向公會要求同步") end)
end

local function refreshSettings(pane)
  for k, c in pairs(pane.checks) do c:SetChecked(ns.db.settings[k] and true or false) end
  pane.mm:SetChecked(not ns.db.settings.minimap.hide)
  local n = 0
  for _ in pairs(ns.db.recipes) do n = n + 1 end
  pane.info:SetText(("版本 %s%s · 由 liuvr 製作 · 已知 %d 位成員的專業資料\n幹部（可刪除他人委託）：公會階級第 %d 階以上\n指令：/tb 開關視窗　/tb sos 求救　/tb post 把我的最後一則警報發到公會頻道　/tb go 導航到最後一則警報　/tb export 匯出名單　/tb status 診斷"):format(
    ns.VERSION, ns.IsForever and "（永恆版）" or "", n, (ns.db.settings.officerRank or 1) + 1))
end

-- ---------- 主視窗 ----------
local TABS = {
  { "orders", "委託單", buildOrders, refreshOrders },
  { "recipes", "專業名冊", buildRecipes, refreshRecipes },
  { "settings", "設定", buildSettings, refreshSettings },
}

local function build()
  main = CreateFrame("Frame", "TianBengFrame", UIParent, "BasicFrameTemplateWithInset")
  main:SetSize(580, 460)
  main:SetPoint("CENTER")
  main:SetFrameStrata("HIGH")
  main:SetMovable(true); main:EnableMouse(true); main:SetClampedToScreen(true)
  main:RegisterForDrag("LeftButton")
  main:SetScript("OnDragStart", main.StartMoving)
  main:SetScript("OnDragStop", main.StopMovingOrSizing)
  main:Hide()
  tinsert(UISpecialFrames, "TianBengFrame") -- Esc 可關閉
  local title = main.TitleText or Label(main)
  if not main.TitleText then title:SetPoint("TOP", 0, -5) end
  title:SetText(GOLD .. "天崩助手|r  " .. GRAY .. "天崩開局穿越整頓聯盟|r")
  local by = Label(main, "small")
  by:SetPoint("TOPRIGHT", -16, -36)
  by:SetJustifyH("RIGHT")
  by:SetText(GRAY .. "由 |r" .. GOLD .. "liuvr|r" .. GRAY .. " 製作|r")

  for i, t in ipairs(TABS) do
    local b = Button(main, t[2], 100, 24)
    b:SetPoint("TOPLEFT", 12 + (i - 1) * 104, -30)
    b:SetScript("OnClick", function() current = t[1]; UI.Refresh() end)
    tabs[t[1]] = b
    local pane = CreateFrame("Frame", nil, main)
    pane:SetPoint("TOPLEFT", 12, -60)
    pane:SetPoint("BOTTOMRIGHT", -12, 10)
    t[3](pane)
    panes[t[1]] = pane
  end
  main:SetScript("OnShow", function() ns.RequestRoster(); UI.Refresh() end)
end

function UI.Refresh()
  if not main or not main:IsShown() then return end
  for _, t in ipairs(TABS) do
    local on = (t[1] == current)
    panes[t[1]]:SetShown(on)
    tabs[t[1]]:SetEnabled(not on)
    if on then t[4](panes[t[1]]) end
  end
end

-- ---------- 「發到公會頻道」小視窗 ----------
-- 新版遊戲只允許玩家親手點擊時發聊天訊息，所以自動消息用這個按鈕讓玩家決定要不要發。
local post
function UI.OfferPost(text)
  if not post then
    local f = CreateFrame("Frame", "TianBengPostFrame", UIParent, "BackdropTemplate")
    f:SetSize(420, 74); f:SetPoint("TOP", 0, -140); f:SetFrameStrata("DIALOG")
    if f.SetBackdrop then
      f:SetBackdrop({ bgFile = "Interface\\Tooltips\\UI-Tooltip-Background", edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border", edgeSize = 14, insets = { left = 3, right = 3, top = 3, bottom = 3 } })
      f:SetBackdropColor(0.08, 0.06, 0.04, 0.92)
    end
    f.text = Label(f, "small"); f.text:SetPoint("TOPLEFT", 10, -10); f.text:SetPoint("RIGHT", f, "RIGHT", -10, 0)
    f.text:SetWordWrap(true)
    local send = Button(f, "發到公會頻道", 110, 22); send:SetPoint("BOTTOMRIGHT", -84, 8)
    local close = Button(f, "不用了", 70, 22); close:SetPoint("BOTTOMRIGHT", -10, 8)
    send:SetScript("OnClick", function()
      if f.msg and ns.PostToGuild(f.msg) then ns.Print("已發到公會頻道") end
      f:Hide()
    end)
    close:SetScript("OnClick", function() f:Hide() end)
    post = f
  end
  post.msg = text
  UI.lastOffered = text
  post.text:SetText(GOLD .. "要讓沒裝插件的公會成員也看到嗎？|r\n" .. text)
  post:Show()
  post.shownAt = ns.Now()
  C_Timer.After(25, function() if post and ns.Now() - (post.shownAt or 0) >= 24 then post:Hide() end end)
end

-- ---------- 匯出公會名單視窗 ----------
local exportFrame
function UI.ShowExport()
  ns.RequestRoster()
  if not exportFrame then
    local f = CreateFrame("Frame", "TianBengExportFrame", UIParent, "BasicFrameTemplateWithInset")
    f:SetSize(560, 420); f:SetPoint("CENTER"); f:SetFrameStrata("DIALOG")
    f:SetMovable(true); f:EnableMouse(true); f:RegisterForDrag("LeftButton")
    f:SetScript("OnDragStart", f.StartMoving); f:SetScript("OnDragStop", f.StopMovingOrSizing)
    tinsert(UISpecialFrames, "TianBengExportFrame")
    local title = f.TitleText or Label(f)
    if not f.TitleText then title:SetPoint("TOP", 0, -5) end
    title:SetText(GOLD .. "匯出公會名單|r")
    local tip = Label(f, "small", { 0.66, 0.6, 0.49 })
    tip:SetPoint("TOPLEFT", 14, -32); tip:SetPoint("RIGHT", f, "RIGHT", -14, 0)
    tip:SetText("按 Ctrl+A 全選、Ctrl+C 複製，貼給 Claude 核對網站名單。（離線成員也會列出）")
    local scroll = CreateFrame("ScrollFrame", nil, f, "UIPanelScrollFrameTemplate")
    scroll:SetPoint("TOPLEFT", 14, -54); scroll:SetPoint("BOTTOMRIGHT", -34, 40)
    local box = CreateFrame("EditBox", nil, scroll)
    box:SetMultiLine(true); box:SetAutoFocus(false); box:SetFontObject("ChatFontNormal")
    box:SetWidth(500); box:SetMaxLetters(0)
    box:SetScript("OnEscapePressed", function(self) self:ClearFocus(); f:Hide() end)
    box:SetScript("OnTextChanged", function(self, user) if user then self:SetText(f.text or "") ; self:HighlightText() end end)
    scroll:SetScrollChild(box)
    local again = Button(f, "重新整理", 90, 22); again:SetPoint("BOTTOMRIGHT", -14, 12)
    again:SetScript("OnClick", function() ns.RequestRoster(); C_Timer.After(1, UI.FillExport) end)
    local sel = Button(f, "全選", 70, 22); sel:SetPoint("RIGHT", again, "LEFT", -6, 0)
    sel:SetScript("OnClick", function() box:SetFocus(); box:HighlightText() end)
    f.box = box
    exportFrame = f
  end
  exportFrame:Show()
  UI.FillExport()
  C_Timer.After(1.5, UI.FillExport) -- 公會名單剛更新時再填一次
end
function UI.FillExport()
  if not exportFrame or not exportFrame:IsShown() then return end
  local text, n = ns.ExportRoster()
  exportFrame.text = text
  exportFrame.box:SetText(text)
  exportFrame.box:SetFocus()
  exportFrame.box:HighlightText()
end

function UI.Toggle()
  if not main then build() end
  main:SetShown(not main:IsShown())
end

-- ---------- 小地圖按鈕 ----------
local function placeMinimap(btn)
  local a = math.rad(ns.db.settings.minimap.angle or 200)
  btn:ClearAllPoints()
  btn:SetPoint("CENTER", Minimap, "CENTER", math.cos(a) * 80, math.sin(a) * 80)
end

function UI.Init()
  if UI.minimap or not Minimap then return end
  local b = CreateFrame("Button", "TianBengMinimapButton", Minimap)
  b:SetSize(31, 31)
  b:SetFrameStrata("MEDIUM")
  b:SetFrameLevel(8)
  local icon = b:CreateTexture(nil, "BACKGROUND")
  icon:SetTexture("Interface\\Icons\\INV_Misc_Book_09")
  icon:SetSize(20, 20); icon:SetPoint("CENTER", 0, 1)
  local border = b:CreateTexture(nil, "OVERLAY")
  border:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder")
  border:SetSize(53, 53); border:SetPoint("TOPLEFT")
  b:SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
  b:RegisterForClicks("AnyUp")
  b:RegisterForDrag("LeftButton")
  b:SetScript("OnClick", function() UI.Toggle() end)
  b:SetScript("OnDragStart", function(self)
    self:SetScript("OnUpdate", function()
      local mx, my = Minimap:GetCenter()
      local cx, cy = GetCursorPosition()
      local s = Minimap:GetEffectiveScale()
      ns.db.settings.minimap.angle = math.deg(math.atan2(cy / s - my, cx / s - mx))
      placeMinimap(self)
    end)
  end)
  b:SetScript("OnDragStop", function(self) self:SetScript("OnUpdate", nil) end)
  b:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_LEFT")
    GameTooltip:AddLine(GOLD .. "天崩助手|r")
    local open = #ns.Orders.List("open")
    GameTooltip:AddLine("待接委託：" .. open, 1, 1, 1)
    GameTooltip:AddLine(GRAY .. "點擊開啟，拖曳移動位置|r")
    GameTooltip:Show()
  end)
  b:SetScript("OnLeave", function() GameTooltip:Hide() end)
  placeMinimap(b)
  b:SetShown(not ns.db.settings.minimap.hide)
  UI.minimap = b
end
