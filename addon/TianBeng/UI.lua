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

-- 平面按鈕：分頁、篩選、專業選單共用。選中時金字＋底線（或左側金條＋淡金底），沒選中是灰字。
-- style = "tab"（底線）或 "item"（左側金條，右邊可放數字）
local function Flat(parent, text, w, h, style)
  local b = CreateFrame("Button", nil, parent)
  b:SetSize(w or 80, h or 24)
  b.style = style or "tab"
  local fs = b:CreateFontString(nil, "OVERLAY", b.style == "item" and "GameFontHighlightSmall" or "GameFontHighlight")
  fs:SetPoint("LEFT", b.style == "item" and 10 or 0, 0)
  fs:SetPoint("RIGHT", b.style == "item" and -30 or 0, 0)
  fs:SetJustifyH(b.style == "item" and "LEFT" or "CENTER")
  fs:SetWordWrap(false)
  b.label = fs
  if b.style == "item" then
    b.count = b:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    b.count:SetPoint("RIGHT", -8, 0); b.count:SetJustifyH("RIGHT")
    b.bg = b:CreateTexture(nil, "BACKGROUND"); b.bg:SetAllPoints(); b.bg:SetColorTexture(0.91, 0.72, 0.29, 0.16)
    b.bar = b:CreateTexture(nil, "ARTWORK"); b.bar:SetColorTexture(0.91, 0.72, 0.29, 1)
    b.bar:SetPoint("TOPLEFT", 0, 0); b.bar:SetPoint("BOTTOMLEFT", 0, 0); b.bar:SetWidth(3)
  else
    b.bar = b:CreateTexture(nil, "ARTWORK"); b.bar:SetColorTexture(0.91, 0.72, 0.29, 1)
    b.bar:SetPoint("BOTTOMLEFT", 6, 0); b.bar:SetPoint("BOTTOMRIGHT", -6, 0); b.bar:SetHeight(2)
  end
  local hl = b:CreateTexture(nil, "HIGHLIGHT"); hl:SetAllPoints(); hl:SetColorTexture(1, 0.82, 0, 0.08)
  function b:SetLabel(t, n)
    self.label:SetText(t)
    if self.auto then
      local w = self.label.GetStringWidth and self.label:GetStringWidth()
      if type(w) == "number" and w > 0 then self:SetWidth(math.max(self.auto, math.ceil(w) + 24)) end
    end
    if self.style == "item" then self.count:SetText(n and tostring(n) or "") end
  end
  function b:SetSelected(on)
    self.selected = on and true or false
    if on then self.label:SetTextColor(0.91, 0.72, 0.29) else self.label:SetTextColor(0.66, 0.6, 0.49) end
    if self.style == "item" then
      if on then self.count:SetTextColor(0.91, 0.72, 0.29) else self.count:SetTextColor(0.5, 0.46, 0.38) end
    end
    self.bar:SetShown(on)
    if self.style == "item" then self.bg:SetShown(on) end
  end
  b:SetLabel(text or "")
  b:SetSelected(false)
  return b
end

local function Divider(parent, y, x1, x2)
  local t = parent:CreateTexture(nil, "ARTWORK")
  t:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  t:SetPoint("TOPLEFT", x1 or 0, y); t:SetPoint("TOPRIGHT", x2 or 0, y); t:SetHeight(1)
  return t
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

-- 虛擬捲動清單：只建立看得到的那幾列，捲動時重複使用，上千筆也不卡。
-- 用法跟 List 一樣：SetData(items)；build(row) 建立一列、update(row, item) 填資料。
-- 給其他模組（例如帶人小視窗）共用的小工具
UI.Button, UI.Flat, UI.Label = Button, Flat, Label

-- 百分比滑桿：0～100%，每格 1%，可以拖動或用滑鼠滾輪微調
-- get() 傳回 0～1，set(v) 收到 0～1
function UI.Slider(parent, width, get, set, minPct)
  minPct = minPct or 0
  local h = CreateFrame("Frame", nil, parent)
  h:SetSize(width + 46, 20)
  local s = CreateFrame("Slider", nil, h)
  s:SetOrientation("HORIZONTAL")
  s:SetSize(width, 16)
  s:SetPoint("LEFT", 0, 0)
  local bar = s:CreateTexture(nil, "BACKGROUND")
  bar:SetColorTexture(0.35, 0.28, 0.18, 1)
  bar:SetPoint("LEFT", 0, 0); bar:SetPoint("RIGHT", 0, 0); bar:SetHeight(4)
  s:SetThumbTexture("Interface\\Buttons\\UI-SliderBar-Button-Horizontal")
  local thumb = s.GetThumbTexture and s:GetThumbTexture()
  if type(thumb) == "table" and thumb.SetSize then thumb:SetSize(16, 22) end
  s:SetMinMaxValues(minPct, 100)
  s:SetValueStep(1)
  if s.SetObeyStepOnDrag then s:SetObeyStepOnDrag(true) end
  local pct = Label(h, "small")
  pct:SetPoint("LEFT", s, "RIGHT", 6, 0); pct:SetWidth(40); pct:SetJustifyH("LEFT")
  local updating = false
  s:SetScript("OnValueChanged", function(self, v)
    v = math.floor((tonumber(v) or 0) + 0.5)
    pct:SetText(v .. "%")
    if not updating then set(v / 100) end
  end)
  s:EnableMouseWheel(true)
  s:SetScript("OnMouseWheel", function(self, delta)
    local v = math.floor((tonumber(self:GetValue()) or 0) + 0.5) + (delta > 0 and 1 or -1)
    self:SetValue(math.max(minPct, math.min(100, v)))
  end)
  function h.Update()
    local v = math.floor((get() or 1) * 100 + 0.5)
    updating = true
    s:SetValue(v)
    updating = false
    pct:SetText(v .. "%")
  end
  h.slider, h.pct = s, pct
  h.Update()
  return h
end

function UI.VList(parent, rowH, build, update)
  local scroll = CreateFrame("ScrollFrame", nil, parent, "UIPanelScrollFrameTemplate")
  local content = CreateFrame("Frame", nil, scroll)
  content:SetSize(1, 1)
  scroll:SetScrollChild(content)
  local rows, items = {}, {}
  local list = { scroll = scroll }
  local function draw()
    local w = scroll:GetWidth()
    content:SetWidth(w > 0 and w or 480)
    local h = scroll:GetHeight()
    if not h or h <= 0 then h = 400 end
    local need = math.ceil(h / rowH) + 2
    local first = math.floor((scroll:GetVerticalScroll() or 0) / rowH) + 1
    for i = 1, need do
      local row = rows[i]
      if not row then
        row = CreateFrame("Frame", nil, content)
        row:SetHeight(rowH)
        local line = row:CreateTexture(nil, "BACKGROUND")
        line:SetColorTexture(1, 1, 1, 0.06)
        line:SetPoint("BOTTOMLEFT", 0, 0); line:SetPoint("BOTTOMRIGHT", 0, 0); line:SetHeight(1)
        build(row)
        rows[i] = row
      end
      local idx = first + i - 1
      local item = items[idx]
      if item then
        row:ClearAllPoints()
        row:SetPoint("TOPLEFT", 0, -(idx - 1) * rowH)
        row:SetPoint("RIGHT", content, "RIGHT", 0, 0)
        row:Show()
        update(row, item)
      else
        row:Hide()
      end
    end
    for i = need + 1, #rows do rows[i]:Hide() end
  end
  scroll:HookScript("OnVerticalScroll", draw)
  scroll:HookScript("OnSizeChanged", draw)
  function list:SetData(data)
    items = data or {}
    content:SetHeight(math.max(1, #items * rowH))
    -- 資料變少時，捲動位置不能超過底部
    local maxScroll = math.max(0, #items * rowH - (scroll:GetHeight() or 0))
    if (scroll:GetVerticalScroll() or 0) > maxScroll then scroll:SetVerticalScroll(maxScroll) end
    draw()
  end
  function list:Redraw() draw() end
  function list:Top() scroll:SetVerticalScroll(0); draw() end
  return list
end

-- ---------- 委託單分頁 ----------
local ordersFilter = "active"
local orderList, newPanel
local ACTION_TEXT = { take = "接單", release = "放棄", done = "完成", cancel = "取消", delete = "刪除" }
local ACTION_FN = { take = "Take", release = "Release", done = "Done", cancel = "Cancel", delete = "Delete" }

-- ---------- 連結與製作頁面 ----------
-- 我會不會做這個配方（看自己掃描到的配方）
function UI.ICanCraft(recipeID)
  local me = ns.db and ns.db.recipes and ns.db.recipes[ns.Me()]
  if not me or not recipeID then return false end
  for _, p in pairs(me.profs or {}) do
    for _, id in ipairs(p.ids or {}) do if id == recipeID then return true end end
  end
  return false
end

-- 配方的連結：優先用成品的物品連結，查不到就用配方連結
function UI.RecipeLink(recipeID)
  local s = ns.Prices and ns.Prices.Schematic(recipeID)
  if s and s.o then
    local link
    if C_Item and C_Item.GetItemInfo then
      local ok, _, l = pcall(C_Item.GetItemInfo, s.o); if ok then link = l end
    end
    if not link and GetItemInfo then
      local ok, _, l = pcall(GetItemInfo, s.o); if ok then link = l end
    end
    if link then return link end
  end
  local T = C_TradeSkillUI
  if T and T.GetRecipeLink then
    local ok, l = pcall(T.GetRecipeLink, recipeID); if ok and l then return l end
  end
  if C_Spell and C_Spell.GetSpellLink then
    local ok, l = pcall(C_Spell.GetSpellLink, recipeID); if ok and l then return l end
  end
  if GetSpellLink then
    local ok, l = pcall(GetSpellLink, recipeID); if ok and l then return l end
  end
  return nil
end

-- 把連結放進聊天框（沒開就打開）
function UI.SendLinkToChat(link)
  if not link then ns.Print("查不到這個物品的連結，等一下再試（遊戲可能還在載入物品資料）。") return false end
  local done = false
  if ChatFrameUtil and ChatFrameUtil.InsertLink then
    local ok, r = pcall(ChatFrameUtil.InsertLink, link); done = ok and r
  end
  if not done and ChatEdit_InsertLink then
    local ok, r = pcall(ChatEdit_InsertLink, link); done = ok and r
  end
  if not done then
    if ChatFrameUtil and ChatFrameUtil.OpenChat then done = pcall(ChatFrameUtil.OpenChat, link)
    elseif ChatFrame_OpenChat then done = pcall(ChatFrame_OpenChat, link) end
  end
  return done
end

-- 打開專業視窗並跳到這個配方
function UI.OpenRecipe(recipeID, prof)
  if not recipeID or recipeID == 0 then
    ns.Print("這張是手寫的委託，沒有綁定配方，沒辦法直接打開製作頁面。")
    return
  end
  if not UI.ICanCraft(recipeID) then
    ns.Print("你還不會這個配方（或還沒打開過" .. (prof or "專業") .. "視窗讓插件記下），沒辦法打開製作頁面。")
    return
  end
  local T = C_TradeSkillUI
  if T and T.OpenRecipe then
    if C_AddOns and C_AddOns.LoadAddOn then pcall(C_AddOns.LoadAddOn, "Blizzard_Professions") end
    local ok = pcall(T.OpenRecipe, recipeID)
    if ok then return end
  end
  ns.Print("這個版本的遊戲沒辦法直接跳到配方，請自己打開" .. (prof or "專業") .. "視窗。")
end

local function buildOrderRow(row)
  row.prof = Label(row, nil, { 0.91, 0.72, 0.29 })
  row.prof:SetPoint("TOPLEFT", 4, -6); row.prof:SetWidth(70)
  row.text = Label(row)
  row.text:SetPoint("TOPLEFT", 78, -6); row.text:SetPoint("RIGHT", row, "RIGHT", -150, 0)
  row.text:SetWordWrap(false)
  row.sub = Label(row, "small", { 0.66, 0.6, 0.49 })
  row.sub:SetPoint("TOPLEFT", 78, -24); row.sub:SetPoint("RIGHT", row, "RIGHT", -150, 0)
  row.sub:SetWordWrap(false)
  row.hl = row:CreateTexture(nil, "HIGHLIGHT"); row.hl:SetAllPoints(); row.hl:SetColorTexture(1, 0.82, 0, 0.08)
  row:EnableMouse(true)
  row:SetScript("OnEnter", function(self)
    local o = self.order
    if not o or not GameTooltip then return end
    GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
    GameTooltip:AddLine("【" .. o.prof .. "】" .. o.text .. ns.Orders.QtyText(o), 0.91, 0.72, 0.29)
    if (o.recipe or 0) > 0 and ns.Prices then
      ns.Prices.AddTooltip(GameTooltip, o.recipe, o.qty or 1)
    else
      GameTooltip:AddLine("手寫的委託，沒有綁定配方，無法估算材料", 0.66, 0.6, 0.49, true)
    end
    if (o.recipe or 0) > 0 and UI.ICanCraft(o.recipe) then
      GameTooltip:AddLine("點一下：打開製作頁面", 0.5, 0.8, 1)
    end
    if (o.recipe or 0) > 0 then GameTooltip:AddLine("Shift＋點：把物品連結貼到聊天框", 0.5, 0.8, 1) end
    GameTooltip:Show()
  end)
  row:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
  row:SetScript("OnMouseUp", function(self)
    local o = self.order
    if not o then return end
    if IsShiftKeyDown and IsShiftKeyDown() then
      if (o.recipe or 0) > 0 then UI.SendLinkToChat(UI.RecipeLink(o.recipe)) end
      return
    end
    UI.OpenRecipe(o.recipe, o.prof)
  end)
  row.btns = {}
  for i = 1, 3 do
    local b = Button(row, "", 46, 20)
    b:SetPoint("RIGHT", row, "RIGHT", -4 - (3 - i) * 48, 0)
    row.btns[i] = b
  end
end

local function updateOrderRow(row, o)
  row.prof:SetText("【" .. o.prof .. "】")
  row.order = o
  local cost = ""
  if (o.recipe or 0) > 0 and ns.Prices then
    local c = ns.Prices.Cost(o.recipe, o.qty or 1)
    if c and c.mats > 0 then cost = GRAY .. "  材料約 |r" .. ns.Prices.Money(c.mats) .. (c.matsMissing > 0 and (GRAY .. "+|r") or "") end
  end
  row.text:SetText(o.text .. ((o.qty or 1) > 1 and (GOLD .. "  ×" .. o.qty .. "|r") or "") .. cost)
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
-- ---------- 配方共用：說明框、分段、專業選單 ----------
-- 說明框：先顯示成品物品本身（遊戲內建說明），再接天崩助手的資訊
function UI.RecipeTooltip(owner, e, clickHint)
  if not GameTooltip or not e or e.header then return end
  GameTooltip:SetOwner(owner, "ANCHOR_RIGHT")
  local shown = false
  local s = ns.Prices and ns.Prices.Schematic(e.id)
  if s and s.o and GameTooltip.SetItemByID then
    shown = pcall(GameTooltip.SetItemByID, GameTooltip, s.o)
  end
  if not shown and GameTooltip.SetSpellByID then
    shown = pcall(GameTooltip.SetSpellByID, GameTooltip, e.id)
  end
  if shown then GameTooltip:AddLine(" ") end
  GameTooltip:AddLine("天崩助手｜【" .. e.prof .. "】" .. e.name, 0.91, 0.72, 0.29)
  if ns.Prices then
    local c = ns.Prices.Cost(e.id, 1)
    if c and c.value then
      GameTooltip:AddDoubleLine("成品市價", ns.Prices.Money(c.value), 0.66, 0.6, 0.49, 1, 1, 1)
    end
    if c and c.mats > 0 then
      GameTooltip:AddDoubleLine("材料約", ns.Prices.Money(c.mats) .. (c.matsMissing > 0 and "+" or ""), 0.66, 0.6, 0.49, 1, 1, 1)
    end
  end
  for _, c in ipairs(e.crafters) do
    local on = ns.IsOnline(c.owner)
    GameTooltip:AddDoubleLine(ns.Short(c.owner), (on and "在線 · " or "") .. "技能 " .. tostring(c.r),
      on and 0.25 or 1, 1, on and 0.25 or 1, 0.66, 0.6, 0.49)
  end
  if clickHint then GameTooltip:AddLine(clickHint, 0.5, 0.8, 1) end
  GameTooltip:AddLine("Shift＋點：把物品連結貼到聊天框", 0.5, 0.8, 1)
  GameTooltip:Show()
end

function UI.ProfInfo(prof, list)
  local top = list[1]
  for _, c in ipairs(list) do if c.r > top.r then top = c end end
  return ("%s · %d 人 · 最高 %s %d"):format(prof, #list, ns.Short(top.owner), top.r)
end

-- 搜尋結果按專業分段：每個專業前面插一行標題
function UI.Grouped(found, profs)
  local items, last = {}, nil
  for _, e in ipairs(found) do
    if e.prof ~= last then
      last = e.prof
      items[#items + 1] = { header = profs[e.prof] and UI.ProfInfo(e.prof, profs[e.prof]) or e.prof }
    end
    items[#items + 1] = e
  end
  return items
end

-- 左側專業選單：side.btns，FillSide 會依目前資料更新
function UI.BuildSide(parent, width)
  local side = CreateFrame("Frame", nil, parent)
  side:SetWidth(width)
  local bg = side:CreateTexture(nil, "BACKGROUND"); bg:SetAllPoints(); bg:SetColorTexture(0, 0, 0, 0.25)
  local line = side:CreateTexture(nil, "ARTWORK"); line:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  line:SetPoint("TOPRIGHT", 0, 0); line:SetPoint("BOTTOMRIGHT", 0, 0); line:SetWidth(1)
  side.btns, side.width = {}, width
  return side
end

function UI.FillSide(side, profs, selected, onSelect)
  local names = {}
  for prof in pairs(profs) do names[#names + 1] = prof end
  table.sort(names)
  local entries = { { nil, "全部", #names } }
  for _, prof in ipairs(names) do entries[#entries + 1] = { prof, prof, #profs[prof] } end
  for i, en in ipairs(entries) do
    local b = side.btns[i]
    if not b then
      b = Flat(side, "", side.width - 2, 24, "item")
      b:SetPoint("TOPLEFT", 0, -4 - (i - 1) * 25)
      side.btns[i] = b
    end
    b:SetLabel(en[2], en[3]); b:Show()
    b:SetSelected(en[1] == selected)
    b:SetScript("OnClick", function() onSelect(en[1]) end)
  end
  for i = #entries + 1, #side.btns do side.btns[i]:Hide() end
end

-- 配方清單的一列（專業名冊與新增委託共用）
local function buildRecipeRow(row)
  row.who = Label(row, "small"); row.who:SetPoint("RIGHT", -4, 0); row.who:SetWidth(170)
  row.who:SetWordWrap(false)
  row.name = Label(row, "small"); row.name:SetPoint("LEFT", 6, 0)
  row.name:SetPoint("RIGHT", row.who, "LEFT", -8, 0); row.name:SetWordWrap(false)
  row.head = Label(row, "small", { 0.91, 0.72, 0.29 }); row.head:SetPoint("LEFT", 2, -2)
  row.head:SetPoint("RIGHT", -4, 0); row.head:SetWordWrap(false)
  row.sel = row:CreateTexture(nil, "BACKGROUND"); row.sel:SetAllPoints(); row.sel:SetColorTexture(0.91, 0.72, 0.29, 0.22)
  row.hl = row:CreateTexture(nil, "HIGHLIGHT"); row.hl:SetAllPoints(); row.hl:SetColorTexture(1, 0.82, 0, 0.10)
  row:EnableMouse(true)
  row:SetScript("OnEnter", function(self) UI.RecipeTooltip(self, self.entry, self.hint) end)
  row:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
  row:SetScript("OnMouseUp", function(self)
    local e = self.entry
    if not e or e.header then return end
    if IsShiftKeyDown and IsShiftKeyDown() then UI.SendLinkToChat(UI.RecipeLink(e.id)); return end
    if self.onPick then self.onPick(e) end
  end)
end

local function crafterList(e, max)
  local names = {}
  for i, c in ipairs(e.crafters) do
    if max and i > max then
      names[#names + 1] = GRAY .. "+" .. (#e.crafters - max) .. "|r"
      break
    end
    names[#names + 1] = (ns.IsOnline(c.owner) and GREEN or "|cffffffff") .. ns.Short(c.owner) .. "|r"
  end
  return table.concat(names, "、")
end

-- onPick(e)：點一下配方要做什麼；selectedID：要反白的配方
local function updateRecipeRow(row, e, onPick, hint, selectedID)
  row.entry, row.onPick, row.hint = e, onPick, hint
  if e.header then
    row.head:SetText(e.header); row.head:Show()
    row.name:Hide(); row.who:Hide(); row.hl:SetAlpha(0); row.sel:Hide()
    return
  end
  row.head:Hide(); row.name:Show(); row.who:Show(); row.hl:SetAlpha(1)
  row.sel:SetShown(selectedID ~= nil and selectedID == e.id)
  local w = row:GetWidth()
  if not w or w <= 0 then w = 480 end
  row.who:SetWidth(math.max(170, math.floor(w * 0.42)))
  row.name:SetText(e.name)
  row.who:SetText(crafterList(e, 2))
end

-- ---------- 新增委託 ----------
local FORM_H = 168 -- 下方表單的高度
local function buildNewPanel(parent)
  local p = CreateFrame("Frame", nil, parent)
  p:SetAllPoints()
  p:Hide()
  local sel = { recipe = 0, crafters = {}, ti = 0, prof = nil }

  local t = Label(p); t:SetPoint("TOPLEFT", 4, -4)
  t:SetText(GOLD .. "新增委託|r  " .. GRAY .. "點選公會會做的配方，或直接在下面手寫內容|r")

  -- 上半：專業選單＋搜尋＋配方清單（撐滿到表單上方）
  local side = UI.BuildSide(p, 124)
  side:SetPoint("TOPLEFT", 0, -28); side:SetPoint("BOTTOMLEFT", 0, FORM_H + 6)
  local right = CreateFrame("Frame", nil, p)
  right:SetPoint("TOPLEFT", 134, -28); right:SetPoint("BOTTOMRIGHT", 0, FORM_H + 6)
  local sl = Label(right, "small", { 0.66, 0.6, 0.49 }); sl:SetPoint("TOPLEFT", 6, -7); sl:SetText("搜尋")
  local search = EditBox(right, 200, 30); search:SetPoint("TOPLEFT", 44, -2)
  search:SetPoint("RIGHT", right, "RIGHT", -30, 0)

  local results
  local function pick(e) UI.SelectRecipe(e) end
  results = List(right, 22, buildRecipeRow, function(row, e)
    updateRecipeRow(row, e, pick, "點一下選這個配方", sel.recipe)
  end)
  results.scroll:SetPoint("TOPLEFT", 4, -30)
  results.scroll:SetPoint("BOTTOMRIGHT", -26, 0)
  local function refreshPicker()
    local profs = ns.Recipes.Professions()
    if sel.prof and not profs[sel.prof] then sel.prof = nil end
    UI.FillSide(side, profs, sel.prof, function(prof) sel.prof = prof; refreshPicker() end)
    results:SetData(UI.Grouped(ns.Recipes.Search(search:GetText(), sel.prof), profs))
  end
  search:SetScript("OnTextChanged", refreshPicker)

  -- 下半：表單（固定在底部）
  local line = p:CreateTexture(nil, "ARTWORK"); line:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  line:SetPoint("BOTTOMLEFT", 0, FORM_H); line:SetPoint("BOTTOMRIGHT", 0, FORM_H); line:SetHeight(1)

  local y1 = FORM_H - 30
  local pl = Label(p, "small"); pl:SetPoint("BOTTOMLEFT", 8, y1 + 4); pl:SetText("專業")
  local prof = EditBox(p, 110, 12); prof:SetPoint("BOTTOMLEFT", 54, y1)
  local ql = Label(p, "small"); ql:SetPoint("BOTTOMLEFT", 184, y1 + 4); ql:SetText("數量")
  local qty = EditBox(p, 50, 3); qty:SetPoint("BOTTOMLEFT", 230, y1)
  qty:SetNumeric(true); qty:SetText("1")
  local minus = Button(p, "－", 24, 22); minus:SetPoint("LEFT", qty, "RIGHT", 4, 0)
  local plus = Button(p, "＋", 24, 22); plus:SetPoint("LEFT", minus, "RIGHT", 2, 0)
  local function getQty() return math.max(1, math.min(999, tonumber(qty:GetText()) or 1)) end
  minus:SetScript("OnClick", function() qty:SetText(tostring(math.max(1, getQty() - 1))) end)
  plus:SetScript("OnClick", function() qty:SetText(tostring(math.min(999, getQty() + 1))) end)
  local gl = Label(p, "small"); gl:SetPoint("LEFT", plus, "RIGHT", 16, 0); gl:SetText("工匠")
  local tgtBtn = Button(p, "不指定", 120, 22); tgtBtn:SetPoint("LEFT", gl, "RIGHT", 6, 0)
  tgtBtn:SetScript("OnEnter", function(self)
    if not GameTooltip then return end
    GameTooltip:SetOwner(self, "ANCHOR_TOP")
    GameTooltip:AddLine("指定工匠", 0.91, 0.72, 0.29)
    if #sel.crafters == 0 then
      GameTooltip:AddLine("先在上面選一個配方，才能指定會做的人", 1, 1, 1, true)
    else
      GameTooltip:AddLine("點一下切換：不指定 → 會做的人輪流", 1, 1, 1, true)
      GameTooltip:AddLine("不指定的話，會做的人都會收到通知", 0.66, 0.6, 0.49, true)
    end
    GameTooltip:Show()
  end)
  tgtBtn:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
  tgtBtn:SetScript("OnClick", function()
    if #sel.crafters == 0 then return end
    sel.ti = (sel.ti + 1) % (#sel.crafters + 1)
    local c = sel.crafters[sel.ti]
    tgtBtn:SetText(c and ns.Short(c.owner) or "不指定")
  end)

  local y2 = y1 - 34
  local tl = Label(p, "small"); tl:SetPoint("BOTTOMLEFT", 8, y2 + 4); tl:SetText("內容")
  local text = EditBox(p, 360, 120); text:SetPoint("BOTTOMLEFT", 54, y2)
  text:SetPoint("RIGHT", p, "RIGHT", -10, 0)
  local hint = Label(p, "small", { 0.5, 0.46, 0.38 }); hint:SetPoint("BOTTOMLEFT", 54, y2 - 18)
  hint:SetPoint("RIGHT", p, "RIGHT", -10, 0); hint:SetWordWrap(false)
  hint:SetText("可補充說明，例如「材料自備」「今晚要」；按住 Shift 點背包物品，可貼上物品連結")

  local costLine = Label(p, "small"); costLine:SetPoint("BOTTOMLEFT", 54, y2 - 40)
  costLine:SetPoint("RIGHT", p, "RIGHT", -10, 0); costLine:SetWordWrap(false)
  local function updateCost()
    if sel.recipe == 0 or not ns.Prices then costLine:SetText(""); return end
    local c = ns.Prices.Cost(sel.recipe, getQty())
    if not c then
      costLine:SetText(GRAY .. "材料：還沒有這個配方的資料（會做的人打開一次專業視窗就會記下）|r")
    elseif not ns.Prices.HasAny() then
      costLine:SetText(GRAY .. "還沒有價格：裝 Auctionator 去拍賣場掃描，或等公會成員分享|r")
    else
      local ct = ns.Prices.ShortText(c)
      costLine:SetText(ct ~= "" and (ct .. (c.age and (GRAY .. "（" .. ns.Prices.AgeText(c.age) .. "的價格）|r") or "")) or (GRAY .. "Auctionator 還沒有這些材料的價格|r"))
    end
  end
  qty:SetScript("OnTextChanged", updateCost)

  local send = Button(p, "送出委託", 100, 24); send:SetPoint("BOTTOMLEFT", 54, 6)
  local cancel = Button(p, "返回", 80, 24); cancel:SetPoint("LEFT", send, "RIGHT", 8, 0)

  local function reset()
    sel.recipe, sel.crafters, sel.ti = 0, {}, 0
    search:SetText(""); prof:SetText(""); text:SetText(""); qty:SetText("1")
    tgtBtn:SetText("不指定")
    updateCost()
  end
  function UI.SelectRecipe(e, owner)
    sel.recipe, sel.crafters, sel.ti = e.id, e.crafters, 0
    prof:SetText(e.prof); text:SetText(e.name)
    tgtBtn:SetText("不指定")
    for i, c in ipairs(e.crafters or {}) do
      if owner and c.owner == owner then sel.ti = i; tgtBtn:SetText(ns.Short(c.owner)) end
    end
    updateCost()
    if p:IsShown() then refreshPicker() end
  end
  text:SetScript("OnTextChanged", function(self, user)
    if user then sel.recipe = 0; updateCost() end -- 手動改內容就不再綁定配方
  end)
  send:SetScript("OnClick", function()
    local c = sel.crafters[sel.ti]
    local o = ns.Orders.Create(prof:GetText(), text:GetText(), sel.recipe, c and c.owner, getQty())
    if o then reset(); p:Hide(); UI.Refresh() end
  end)
  cancel:SetScript("OnClick", function() reset(); p:Hide(); UI.Refresh() end)

  -- Shift 點擊物品時插入連結
  -- 永恆版的聊天框改過：舊名 ChatEdit_InsertLink、新名 ChatFrameUtil.InsertLink，再加背包點擊 HandleModifiedItemClick，
  -- 有哪個就掛哪個；同一個連結短時間內只放一次。
  local lastLink, lastAt, focusLost = nil, 0, 0
  local hooked = { old = false, new = false, bag = false }
  text:HookScript("OnEditFocusLost", function() focusLost = GetTime and GetTime() or 0 end)
  local function insert(link)
    if type(link) ~= "string" or not link:find("|H", 1, true) or not p:IsShown() then return end
    local now = GetTime and GetTime() or 0
    -- 輸入框要有游標（或剛剛才失去游標，點背包時可能會短暫失去）
    if not text:HasFocus() and now - focusLost > 0.5 then return end
    if link == lastLink and now - lastAt < 0.3 then return end
    lastLink, lastAt = link, now
    text:SetFocus()
    text:Insert(link)
  end
  UI.InsertLink = insert
  local function hookAll()
    if not hooksecurefunc then return end
    if ChatEdit_InsertLink and not hooked.old then
      hooked.old = pcall(hooksecurefunc, "ChatEdit_InsertLink", insert)
    end
    if ChatFrameUtil and ChatFrameUtil.InsertLink and not hooked.new then
      hooked.new = pcall(hooksecurefunc, ChatFrameUtil, "InsertLink", insert)
    end
    if HandleModifiedItemClick and not hooked.bag then
      hooked.bag = pcall(hooksecurefunc, "HandleModifiedItemClick", function(link)
        if IsModifiedClick and IsModifiedClick("CHATLINK") then insert(link) end
      end)
    end
  end
  hookAll()
  p:HookScript("OnShow", hookAll) -- 聊天框的程式可能比較晚載入，打開面板時再掛一次
  p.search, p.results, p.refresh = search, results, refreshPicker
  return p
end

-- 從專業名冊點配方：跳到委託單、打開新增委託並帶入配方
function UI.OrderRecipe(e, owner)
  current = "orders"
  if newPanel then
    newPanel:Show()
    UI.Refresh()
    UI.SelectRecipe(e, owner)
  end
end

local function buildOrders(pane)
  local filters = { { "active", "進行中" }, { "mine", "我的" }, { "all", "全部" } }
  local x = 4
  pane.fbtn = {}
  for _, f in ipairs(filters) do
    local b = Flat(pane, f[2], 64, 24, "tab")
    b:SetPoint("TOPLEFT", x, -2); x = x + 68
    b:SetScript("OnClick", function() ordersFilter = f[1]; UI.Refresh() end)
    pane.fbtn[f[1]] = b
  end
  local add = Button(pane, "＋ 新增委託", 110, 22)
  add:SetPoint("TOPRIGHT", -4, -4)
  add:SetScript("OnClick", function()
    newPanel:Show(); UI.Refresh(); newPanel.refresh()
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
  for k, b in pairs(pane.fbtn) do b:SetShown(showList); b:SetSelected(k == ordersFilter) end
  if not showList then pane.empty:SetText(""); newPanel.refresh(); return end
  local items = ns.Orders.List(ordersFilter)
  orderList:SetData(items)
  pane.empty:SetText(#items == 0 and (GRAY .. "目前沒有委託，按右上角「新增委託」試試看|r") or "")
end

-- ---------- 專業名冊分頁 ----------
-- 左：專業選單（公會進度條）。右上：三段式篩選＋搜尋。中：配方清單（虛擬捲動，依分類分組）。
-- 點配方 → 右側詳細資料（材料、成本、完整工匠名單、密語、下委託）。視窗窄時詳細資料蓋在清單上。
local R = { prof = nil, mode = "known", sel = nil, owner = nil }
local SIDE_W, DETAIL_W = 150, 300

-- 配方的成品：圖示、品質顏色（查不到就用配方圖示、白色）
local visual = {}
function UI.RecipeVisual(id)
  local v = visual[id]
  if v then return v end
  local icon, hex, out
  local s = ns.Prices and ns.Prices.Schematic(id)
  out = s and s.o
  if out then
    if C_Item and C_Item.GetItemIconByID then
      local ok, ic = pcall(C_Item.GetItemIconByID, out); if ok then icon = ic end
    end
    if not icon and GetItemInfoInstant then
      local ok, _, _, _, _, ic = pcall(GetItemInfoInstant, out); if ok then icon = ic end
    end
    local q
    if C_Item and C_Item.GetItemQualityByID then
      local ok, qq = pcall(C_Item.GetItemQualityByID, out); if ok then q = qq end
    end
    if q and ITEM_QUALITY_COLORS and ITEM_QUALITY_COLORS[q] and ITEM_QUALITY_COLORS[q].hex then
      hex = ITEM_QUALITY_COLORS[q].hex
    end
  end
  if not icon then
    if C_Spell and C_Spell.GetSpellTexture then
      local ok, ic = pcall(C_Spell.GetSpellTexture, id); if ok then icon = ic end
    end
  end
  v = { icon = icon or "Interface\\Icons\\INV_Misc_QuestionMark", hex = hex, out = out }
  -- 物品資料還沒載入時先不存，下次再查
  if hex or not out then visual[id] = v end
  return v
end

local function whisper(owner)
  local cmd = "/w " .. tostring(owner) .. " "
  if ChatFrameUtil and ChatFrameUtil.OpenChat then pcall(ChatFrameUtil.OpenChat, cmd)
  elseif ChatFrame_OpenChat then pcall(ChatFrame_OpenChat, cmd) end
end

local function countText(e)
  local n = #e.crafters
  if n == 0 then return "" end
  local on = 0
  for _, c in ipairs(e.crafters) do if ns.IsOnline(c.owner) then on = on + 1 end end
  if on > 0 then return GREEN .. "●" .. on .. "|r" .. GRAY .. "/" .. n .. "|r" end
  return GRAY .. "0/" .. n .. "|r"
end

local function buildSideItem(side, i)
  local b = side.items[i]
  if b then return b end
  b = Flat(side, "", SIDE_W - 2, 34, "item")
  b:SetPoint("TOPLEFT", 0, -4 - (i - 1) * 36)
  b.label:ClearAllPoints(); b.label:SetPoint("TOPLEFT", 10, -5); b.label:SetPoint("RIGHT", -56, 0)
  b.count:ClearAllPoints(); b.count:SetPoint("TOPRIGHT", -8, -5)
  b.track = b:CreateTexture(nil, "ARTWORK"); b.track:SetColorTexture(1, 1, 1, 0.08)
  b.track:SetPoint("BOTTOMLEFT", 10, 6); b.track:SetPoint("BOTTOMRIGHT", -8, 6); b.track:SetHeight(4)
  b.fill = b:CreateTexture(nil, "OVERLAY"); b.fill:SetColorTexture(0.91, 0.72, 0.29, 0.9)
  b.fill:SetPoint("TOPLEFT", b.track, "TOPLEFT"); b.fill:SetPoint("BOTTOMLEFT", b.track, "BOTTOMLEFT")
  side.items[i] = b
  return b
end

local function buildRosterRow(row)
  row.icon = row:CreateTexture(nil, "ARTWORK"); row.icon:SetSize(18, 18); row.icon:SetPoint("LEFT", 6, 0)
  row.count = Label(row, "small"); row.count:SetPoint("RIGHT", -6, 0); row.count:SetWidth(96); row.count:SetWordWrap(false)
  row.count:SetJustifyH("RIGHT")
  row.skill = Label(row, "small", { 0.5, 0.46, 0.38 }); row.skill:SetPoint("RIGHT", row.count, "LEFT", -6, 0)
  row.skill:SetWidth(36); row.skill:SetJustifyH("RIGHT")
  row.name = Label(row, "small"); row.name:SetPoint("LEFT", row.icon, "RIGHT", 6, 0)
  row.name:SetPoint("RIGHT", row.skill, "LEFT", -6, 0); row.name:SetWordWrap(false)
  row.head = Label(row, "small", { 0.91, 0.72, 0.29 }); row.head:SetPoint("LEFT", 4, -2)
  row.head:SetPoint("RIGHT", -4, 0); row.head:SetWordWrap(false)
  row.headLine = row:CreateTexture(nil, "ARTWORK"); row.headLine:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  row.headLine:SetPoint("BOTTOMLEFT", 2, 1); row.headLine:SetPoint("BOTTOMRIGHT", -2, 1); row.headLine:SetHeight(1)
  row.sel = row:CreateTexture(nil, "BACKGROUND"); row.sel:SetAllPoints(); row.sel:SetColorTexture(0.91, 0.72, 0.29, 0.22)
  row.hl = row:CreateTexture(nil, "HIGHLIGHT"); row.hl:SetAllPoints(); row.hl:SetColorTexture(1, 0.82, 0, 0.10)
  row:EnableMouse(true)
  row:SetScript("OnEnter", function(self)
    if self.entry and not self.entry.header then UI.RecipeTooltip(self, self.entry, "點一下：看詳細資料") end
  end)
  row:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
  row:SetScript("OnMouseUp", function(self)
    local e = self.entry
    if not e or e.header then return end
    if IsShiftKeyDown and IsShiftKeyDown() then UI.SendLinkToChat(UI.RecipeLink(e.id)); return end
    R.sel, R.owner = e, nil
    UI.Refresh()
  end)
end

local function updateRosterRow(row, e)
  row.entry = e
  if e.header then
    row.head:SetText(e.header); row.head:Show(); row.headLine:Show()
    row.icon:Hide(); row.name:Hide(); row.skill:Hide(); row.count:Hide(); row.sel:Hide(); row.hl:SetAlpha(0)
    row:SetAlpha(1)
    return
  end
  row.head:Hide(); row.headLine:Hide(); row.hl:SetAlpha(1)
  row.icon:Show(); row.name:Show(); row.skill:Show(); row.count:Show()
  local v = UI.RecipeVisual(e.id)
  row.icon:SetTexture(v.icon)
  row.name:SetText((v.hex or "|cffffffff") .. e.name .. "|r")
  row.skill:SetText((e.skill or 0) > 0 and tostring(e.skill) or "")
  row.count:SetText(countText(e))
  row.sel:SetShown(R.sel ~= nil and R.sel.id == e.id)
  row:SetAlpha(#e.crafters > 0 and 1 or 0.5)
end

-- 詳細資料區
local function buildDetail(pane)
  local d = CreateFrame("Frame", nil, pane)
  local bg = d:CreateTexture(nil, "BACKGROUND"); bg:SetAllPoints(); bg:SetColorTexture(0, 0, 0, 0.35)
  local line = d:CreateTexture(nil, "ARTWORK"); line:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  line:SetPoint("TOPLEFT", 0, 0); line:SetPoint("BOTTOMLEFT", 0, 0); line:SetWidth(1)
  d.back = Button(d, "返回", 60, 20); d.back:SetPoint("TOPRIGHT", -6, -6)
  d.back:SetScript("OnClick", function() R.sel = nil; UI.Refresh() end)
  d.icon = d:CreateTexture(nil, "ARTWORK"); d.icon:SetSize(36, 36); d.icon:SetPoint("TOPLEFT", 10, -10)
  d.name = Label(d); d.name:SetPoint("TOPLEFT", d.icon, "TOPRIGHT", 8, 0); d.name:SetPoint("RIGHT", d.back, "LEFT", -6, 0)
  d.name:SetWordWrap(false)
  d.sub = Label(d, "small", { 0.66, 0.6, 0.49 }); d.sub:SetPoint("TOPLEFT", d.name, "BOTTOMLEFT", 0, -4)
  d.sub:SetPoint("RIGHT", d, "RIGHT", -8, 0); d.sub:SetWordWrap(false)
  d.price = Label(d, "small"); d.price:SetPoint("TOPLEFT", 10, -54); d.price:SetPoint("RIGHT", d, "RIGHT", -8, 0)
  d.price:SetWordWrap(false)
  d.matsHead = Label(d, "small", { 0.91, 0.72, 0.29 }); d.matsHead:SetPoint("TOPLEFT", 10, -76); d.matsHead:SetText("材料")
  d.mats = {}
  for i = 1, 8 do
    local l = Label(d, "small"); l:SetPoint("TOPLEFT", 14, -76 - i * 17); l:SetPoint("RIGHT", d, "RIGHT", -8, 0)
    l:SetWordWrap(false); d.mats[i] = l
  end
  d.crHead = Label(d, "small", { 0.91, 0.72, 0.29 })
  -- 工匠名單
  d.crList = UI.VList(d, 22, function(row)
    row.n = Label(row, "small"); row.n:SetPoint("LEFT", 6, 0); row.n:SetPoint("RIGHT", row, "RIGHT", -110, 0); row.n:SetWordWrap(false)
    row.r = Label(row, "small", { 0.66, 0.6, 0.49 }); row.r:SetPoint("RIGHT", -60, 0)
    row.w = Button(row, "密語", 48, 18); row.w:SetPoint("RIGHT", -4, 0)
    row.w:SetScript("OnClick", function(self) whisper(self:GetParent().owner) end)
    row.selTex = row:CreateTexture(nil, "BACKGROUND"); row.selTex:SetAllPoints(); row.selTex:SetColorTexture(0.91, 0.72, 0.29, 0.22)
    row:EnableMouse(true)
    row:SetScript("OnMouseUp", function(self)
      R.owner = (R.owner == self.owner) and nil or self.owner
      UI.Refresh()
    end)
  end, function(row, c)
    row.owner = c.owner
    row.n:SetText((ns.IsOnline(c.owner) and GREEN or "|cffffffff") .. ns.Short(c.owner) .. "|r")
    row.r:SetText("技能 " .. tostring(c.r))
    row.selTex:SetShown(R.owner == c.owner)
  end)
  d.order = Button(d, "下委託", 100, 24); d.order:SetPoint("BOTTOMLEFT", 10, 8)
  d.order:SetScript("OnClick", function() if R.sel then UI.OrderRecipe(R.sel, R.owner) end end)
  d.hint = Label(d, "small", { 0.5, 0.46, 0.38 }); d.hint:SetPoint("LEFT", d.order, "RIGHT", 8, 0)
  d.hint:SetPoint("RIGHT", d, "RIGHT", -8, 0); d.hint:SetWordWrap(false)
  d.none = Label(d, "small", { 0.66, 0.6, 0.49 }); d.none:SetPoint("BOTTOMLEFT", 10, 14)
  d.none:SetText("公會裡還沒有人會這個配方")
  return d
end

local function itemName(id)
  local n
  if C_Item and C_Item.GetItemNameByID then local ok, v = pcall(C_Item.GetItemNameByID, id); if ok then n = v end end
  return n or ("物品 #" .. id)
end

local function refreshDetail(d, e)
  local v = UI.RecipeVisual(e.id)
  d.icon:SetTexture(v.icon)
  d.name:SetText((v.hex or "|cffffffff") .. e.name .. "|r")
  local sub = e.prof
  if (e.skill or 0) > 0 then sub = sub .. " · 需求技能 " .. e.skill end
  if e.cat and e.cat ~= "其他" then sub = sub .. " · " .. e.cat end
  d.sub:SetText(sub)
  local c = ns.Prices and ns.Prices.Cost(e.id, 1)
  local priceText = ""
  if c and c.value then priceText = "成品市價 " .. ns.Prices.Money(c.value) end
  if c and c.mats > 0 then priceText = priceText .. (priceText ~= "" and "　" or "") .. "材料約 " .. ns.Prices.Money(c.mats) .. (c.matsMissing > 0 and "+" or "") end
  d.price:SetText(priceText ~= "" and priceText or (GRAY .. "還沒有價格|r"))
  local n = 0
  if c then
    for i, l in ipairs(c.lines) do
      if i > #d.mats then break end
      n = i
      d.mats[i]:SetText(itemName(l[1]) .. " ×" .. l[2] .. (l[3] and ("　" .. ns.Prices.Money(l[3] * l[2])) or ""))
      d.mats[i]:Show()
    end
  end
  d.matsHead:SetText(c and "材料" or ("材料" .. GRAY .. "：還沒有資料（會做的人打開一次專業視窗就會記下）|r"))
  for i = n + 1, #d.mats do d.mats[i]:Hide() end
  -- 工匠
  local top = -76 - (math.max(n, 1) + 1) * 17 - 6
  d.crHead:ClearAllPoints(); d.crHead:SetPoint("TOPLEFT", 10, top)
  local on = 0
  for _, cr in ipairs(e.crafters) do if ns.IsOnline(cr.owner) then on = on + 1 end end
  d.crHead:SetText(("工匠　%s● %d 在線|r%s／%d 人|r"):format(GREEN, on, GRAY, #e.crafters))
  d.crList.scroll:ClearAllPoints()
  d.crList.scroll:SetPoint("TOPLEFT", 4, top - 20)
  d.crList.scroll:SetPoint("BOTTOMRIGHT", -26, 40)
  d.crList:SetData(e.crafters)
  local has = #e.crafters > 0
  d.crHead:SetShown(has); d.crList.scroll:SetShown(has)
  d.order:SetShown(has); d.hint:SetShown(has); d.none:SetShown(not has)
  d.hint:SetText(R.owner and ("指定 " .. ns.Short(R.owner)) or "點工匠名字可以指定")
end

local function buildRecipes(pane)
  local side = CreateFrame("Frame", nil, pane)
  side:SetPoint("TOPLEFT", 0, 0); side:SetPoint("BOTTOMLEFT", 0, 0); side:SetWidth(SIDE_W)
  local bg = side:CreateTexture(nil, "BACKGROUND"); bg:SetAllPoints(); bg:SetColorTexture(0, 0, 0, 0.25)
  local line = side:CreateTexture(nil, "ARTWORK"); line:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  line:SetPoint("TOPRIGHT", 0, 0); line:SetPoint("BOTTOMRIGHT", 0, 0); line:SetWidth(1)
  side.items = {}
  pane.side = side

  local right = CreateFrame("Frame", nil, pane)
  right:SetPoint("TOPLEFT", SIDE_W + 8, 0); right:SetPoint("BOTTOMRIGHT", 0, 0)
  pane.right = right
  -- 三段式篩選
  pane.modes = {}
  local x, prev = 0, nil
  for _, m in ipairs({ { nil, "全部" }, { "known", "已有人會" }, { "unknown", "還沒人會" } }) do
    local b = Flat(right, m[2], 112, 24, "tab")
    b.auto = 70
    if prev then b:SetPoint("LEFT", prev, "RIGHT", 2, 0) else b:SetPoint("TOPLEFT", 0, -2) end
    prev = b; x = x + 114
    b:SetScript("OnClick", function() R.mode = m[1]; R.sel = nil; UI.Refresh(); pane.list:Top() end)
    pane.modes[#pane.modes + 1] = { b, m[1], m[2] }
  end
  local search = EditBox(right, 140, 30)
  search:SetScript("OnTextChanged", function() UI.Refresh() end)
  local sl = Label(right, "small", { 0.5, 0.46, 0.38 }); sl:SetText("搜尋")
  pane.search, pane.searchLabel, pane.modesW = search, sl, x

  pane.listHost = CreateFrame("Frame", nil, right)
  pane.listHost:SetPoint("TOPLEFT", 0, -32)
  pane.list = UI.VList(pane.listHost, 24, buildRosterRow, updateRosterRow)
  pane.list.scroll:SetPoint("TOPLEFT", 0, 0)
  pane.list.scroll:SetPoint("BOTTOMRIGHT", -24, 4)
  pane.empty = Label(pane.listHost); pane.empty:SetPoint("TOP", 0, -80); pane.empty:SetJustifyH("CENTER")
  pane.empty:SetWidth(360)

  pane.detail = buildDetail(right)
  pane.detail:Hide()
end

local function refreshRecipes(pane)
  local entries, stats = ns.Catalog.Browse(pane.search:GetText(), nil, nil)
  -- 左側專業：固定列出全部專業，有資料的在前
  local profs, have = {}, {}
  for prof in pairs(stats) do have[prof] = true end
  for _, prof in ipairs(ns.Catalog.ALL) do if have[prof] then profs[#profs + 1] = prof end end
  for prof in pairs(have) do
    local listed = false
    for _, p in ipairs(profs) do if p == prof then listed = true end end
    if not listed then profs[#profs + 1] = prof end
  end
  for _, prof in ipairs(ns.Catalog.ALL) do if not have[prof] then profs[#profs + 1] = prof end end
  -- 選的專業已經不在清單上（例如資料被清掉）就回到「全部」
  if R.prof and not have[R.prof] then
    local listed = false
    for _, p in ipairs(profs) do if p == R.prof then listed = true end end
    if not listed then R.prof = nil end
  end
  local tk, tt = 0, 0
  for _, st in pairs(stats) do tk = tk + st.known; tt = tt + st.total end
  local items = { { nil, "全部", tk, tt } }
  for _, prof in ipairs(profs) do
    local st = stats[prof]
    items[#items + 1] = { prof, prof, st and st.known or 0, st and st.total or 0, st ~= nil, ns.Catalog.Has(prof) }
  end
  for i, it in ipairs(items) do
    local b = buildSideItem(pane.side, i)
    b:SetLabel(it[2])
    if it[1] and not it[5] then
      b.count:SetText("沒人學")
      b.fill:Hide()
    else
      local full = it[1] == nil or it[6]
      b.count:SetText(full and (it[3] .. "/" .. it[4]) or tostring(it[3]))
      if full and it[4] > 0 and it[3] > 0 then
        b.fill:SetWidth(math.max(1, (SIDE_W - 20) * it[3] / it[4])); b.fill:Show()
      else
        b.fill:Hide()
      end
    end
    b:SetSelected(it[1] == R.prof)
    b:SetScript("OnClick", function() R.prof = it[1]; R.sel = nil; UI.Refresh(); pane.list:Top() end)
    b:Show()
  end
  for i = #items + 1, #pane.side.items do pane.side.items[i]:Hide() end

  -- 篩選與分組
  local nAll, nKnown = 0, 0
  local rows, last = {}, nil
  for _, e in ipairs(entries) do
    if not R.prof or e.prof == R.prof then
      nAll = nAll + 1
      local known = #e.crafters > 0
      if known then nKnown = nKnown + 1 end
      if not R.mode or (R.mode == "known" and known) or (R.mode == "unknown" and not known) then
        local group = R.prof and e.cat or e.prof
        if group ~= last then
          last = group
          local head = group
          if not R.prof and stats[e.prof] then
            local st = stats[e.prof]
            head = ("%s　%d/%d"):format(e.prof, st.known, st.total)
          end
          rows[#rows + 1] = { header = head }
        end
        rows[#rows + 1] = e
      end
    end
  end
  for _, m in ipairs(pane.modes) do
    local n = (m[2] == nil and nAll) or (m[2] == "known" and nKnown) or (nAll - nKnown)
    m[1]:SetLabel(m[3] .. " " .. n)
    m[1]:SetSelected(m[2] == R.mode)
  end
  pane.list:SetData(rows)
  local msg = ""
  if #rows == 0 then
    if R.prof and not stats[R.prof] then
      msg = "公會裡還沒有人學" .. R.prof
    elseif R.mode == "unknown" and R.prof and not ns.Catalog.Has(R.prof) then
      msg = "還沒有" .. R.prof .. "的完整配方清單。\n會" .. R.prof .. "的人更新插件後，打開一次專業視窗就會補上。"
    elseif pane.search:GetText() ~= "" then
      msg = "找不到符合的配方"
    elseif R.mode == "unknown" then
      msg = "這裡的配方公會都有人會了"
    else
      msg = "還沒有配方資料。\n大家裝好插件後，打開各自的專業視窗一次就會自動加入。"
    end
  end
  pane.empty:SetText(msg ~= "" and (GRAY .. msg .. "|r") or "")

  -- 篩選列：夠寬就跟搜尋框同一行，太窄時搜尋框換到下一行，避免文字疊在一起
  local rw = pane.right:GetWidth() or 0
  local top = -32
  -- 篩選按鈕實際總寬（字大時會變寬）
  local mw = 0
  for _, m in ipairs(pane.modes) do
    local w = m[1].GetWidth and m[1]:GetWidth()
    mw = mw + ((type(w) == "number" and w > 0) and w or 112) + 2
  end
  pane.modesW = mw
  pane.search:ClearAllPoints(); pane.searchLabel:ClearAllPoints()
  if rw >= pane.modesW + 170 then
    pane.searchLabel:SetPoint("TOPLEFT", pane.modesW + 8, -9)
    pane.search:SetPoint("TOPLEFT", pane.modesW + 44, -2)
  else
    pane.searchLabel:SetPoint("TOPLEFT", 4, -37)
    pane.search:SetPoint("TOPLEFT", 40, -30)
    top = -62
  end
  pane.search:SetPoint("RIGHT", pane.right, "RIGHT", -8, 0)
  -- 詳細資料：寬的時候放右邊，窄的時候蓋在清單上
  local d = pane.detail
  if R.sel then
    -- 用最新資料（工匠可能變了）
    for _, e in ipairs(entries) do if e.id == R.sel.id then R.sel = e end end
    local w = pane.right:GetWidth() or 0
    d:ClearAllPoints()
    pane.listHost:ClearAllPoints()
    pane.listHost:SetPoint("TOPLEFT", 0, top)
    if w >= 560 then
      d:SetPoint("TOPRIGHT", 0, top); d:SetPoint("BOTTOMRIGHT", 0, 0); d:SetWidth(DETAIL_W)
      pane.listHost:SetPoint("BOTTOMRIGHT", -DETAIL_W - 4, 0)
      pane.listHost:Show()
      d.back:SetText("關閉")
    else
      d:SetPoint("TOPLEFT", 0, top); d:SetPoint("BOTTOMRIGHT", 0, 0)
      pane.listHost:SetPoint("BOTTOMRIGHT", 0, 0)
      pane.listHost:Hide()
      d.back:SetText("返回")
    end
    d:Show()
    refreshDetail(d, R.sel)
  else
    d:Hide()
    pane.listHost:ClearAllPoints()
    pane.listHost:SetPoint("TOPLEFT", 0, top); pane.listHost:SetPoint("BOTTOMRIGHT", 0, 0)
    pane.listHost:Show()
  end
  pane.list:Redraw()
end

-- 物品資料晚一點才載入：載入後重畫名冊（顏色、圖示）
local pendingDraw = false
ns.On("GET_ITEM_INFO_RECEIVED", function()
  if pendingDraw or current ~= "recipes" then return end
  pendingDraw = true
  C_Timer.After(0.3, function() pendingDraw = false; if current == "recipes" then UI.Refresh() end end)
end)

-- ---------- 同任務分頁 ----------
-- 左：我的任務（菁英優先、依區域分組，顯示有幾個公會成員也有）；右：選中任務的成員名單（詢問、邀請）
local S = { mode = "shared", elite = false, sel = nil }
local QDETAIL_W = 320

local function eliteTag(q)
  if q.elite == 2 then return GOLD .. "［副本］|r" end
  if q.elite == 1 then return GOLD .. "［菁英" .. ((q.grp or 0) > 1 and (" " .. q.grp .. " 人") or "") .. "］|r" end
  return ""
end

local function qCount(q)
  local n = #q.members
  if n == 0 then return "" end
  local on = 0
  for _, m in ipairs(q.members) do if m.online and not m.done then on = on + 1 end end
  if on > 0 then return GREEN .. "●" .. on .. "|r" .. GRAY .. "/" .. n .. "|r" end
  return GRAY .. "0/" .. n .. "|r"
end

local function buildQuestRow(row)
  row.lvl = Label(row, "small", { 0.5, 0.46, 0.38 }); row.lvl:SetPoint("RIGHT", -106, 0); row.lvl:SetWidth(34)
  row.lvl:SetJustifyH("RIGHT")
  row.count = Label(row, "small"); row.count:SetPoint("RIGHT", -6, 0); row.count:SetWidth(96); row.count:SetJustifyH("RIGHT")
  row.count:SetWordWrap(false)
  row.name = Label(row, "small"); row.name:SetPoint("LEFT", 8, 0); row.name:SetPoint("RIGHT", row.lvl, "LEFT", -6, 0)
  row.name:SetWordWrap(false)
  row.head = Label(row, "small", { 0.91, 0.72, 0.29 }); row.head:SetPoint("LEFT", 4, -2); row.head:SetPoint("RIGHT", -4, 0)
  row.head:SetWordWrap(false)
  row.headLine = row:CreateTexture(nil, "ARTWORK"); row.headLine:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  row.headLine:SetPoint("BOTTOMLEFT", 2, 1); row.headLine:SetPoint("BOTTOMRIGHT", -2, 1); row.headLine:SetHeight(1)
  row.sel = row:CreateTexture(nil, "BACKGROUND"); row.sel:SetAllPoints(); row.sel:SetColorTexture(0.91, 0.72, 0.29, 0.22)
  row.hl = row:CreateTexture(nil, "HIGHLIGHT"); row.hl:SetAllPoints(); row.hl:SetColorTexture(1, 0.82, 0, 0.10)
  row:EnableMouse(true)
  row:SetScript("OnMouseUp", function(self)
    local q = self.entry
    if not q or q.header then return end
    if IsShiftKeyDown and IsShiftKeyDown() then ns.Quests.SendLink(q.id, q.title, q.lvl) return end
    S.sel = q.id
    UI.Refresh()
  end)
end

local function updateQuestRow(row, q)
  row.entry = q
  if q.header then
    row.head:SetText(q.header); row.head:Show(); row.headLine:Show()
    row.name:Hide(); row.lvl:Hide(); row.count:Hide(); row.sel:Hide(); row.hl:SetAlpha(0); row:SetAlpha(1)
    return
  end
  row.head:Hide(); row.headLine:Hide(); row.name:Show(); row.lvl:Show(); row.count:Show(); row.hl:SetAlpha(1)
  row.name:SetText(eliteTag(q) .. q.title .. (q.done and (GRAY .. "（可交）|r") or ""))
  row.lvl:SetText((q.lvl or 0) > 0 and tostring(q.lvl) or "")
  row.count:SetText(qCount(q))
  row.sel:SetShown(S.sel == q.id)
  row:SetAlpha(#q.members > 0 and 1 or 0.5)
end

local function buildQuestDetail(parent)
  local d = CreateFrame("Frame", nil, parent)
  local bg = d:CreateTexture(nil, "BACKGROUND"); bg:SetAllPoints(); bg:SetColorTexture(0, 0, 0, 0.35)
  local line = d:CreateTexture(nil, "ARTWORK"); line:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  line:SetPoint("TOPLEFT", 0, 0); line:SetPoint("BOTTOMLEFT", 0, 0); line:SetWidth(1)
  d.back = Button(d, "關閉", 60, 20); d.back:SetPoint("TOPRIGHT", -6, -6)
  -- 打開任務日誌（Questie 地圖標記會跟著出現）、把任務連結貼到聊天框
  d.logBtn = Button(d, "任務日誌", 70, 20); d.logBtn:SetPoint("RIGHT", d.back, "LEFT", -4, 0)
  d.logBtn:SetScript("OnClick", function() if S.q then ns.Quests.OpenLog(S.q.id) end end)
  d.linkBtn = Button(d, "貼連結", 60, 20); d.linkBtn:SetPoint("RIGHT", d.logBtn, "LEFT", -4, 0)
  d.linkBtn:SetScript("OnClick", function() if S.q then ns.Quests.SendLink(S.q.id, S.q.title, S.q.lvl) end end)
  d.back:SetScript("OnClick", function() S.sel = nil; UI.Refresh() end)
  d.title = Label(d); d.title:SetPoint("TOPLEFT", 10, -10); d.title:SetPoint("RIGHT", d.back, "LEFT", -144, 0)
  d.title:SetWordWrap(false)
  d.sub = Label(d, "small", { 0.66, 0.6, 0.49 }); d.sub:SetPoint("TOPLEFT", 10, -34); d.sub:SetPoint("RIGHT", d, "RIGHT", -8, 0)
  d.sub:SetWordWrap(false)
  d.objs = {}
  for i = 1, 6 do
    local l = Label(d, "small"); l:SetPoint("TOPLEFT", 14, -56 - (i - 1) * 21); l:SetPoint("RIGHT", d, "RIGHT", -8, 0)
    l:SetWordWrap(false); d.objs[i] = l
  end
  d.mHead = Label(d, "small", { 0.91, 0.72, 0.29 }); d.mHead:SetWordWrap(false)
  d.members = UI.VList(d, 46, function(row)
    row.n = Label(row, "small"); row.n:SetPoint("TOPLEFT", 6, -4); row.n:SetPoint("RIGHT", row, "RIGHT", -112, 0)
    row.n:SetWordWrap(false)
    row.info = Label(row, "small", { 0.66, 0.6, 0.49 }); row.info:SetPoint("TOPLEFT", 6, -25)
    row.info:SetPoint("RIGHT", row, "RIGHT", -112, 0); row.info:SetWordWrap(false)
    row.ask = Button(row, "詢問", 50, 18); row.ask:SetPoint("TOPRIGHT", -58, -3)
    row.inv = Button(row, "邀請", 50, 18); row.inv:SetPoint("TOPRIGHT", -4, -3)
    row.ask.row, row.inv.row = row, row
    row.ask:SetScript("OnClick", function(self)
      local r = self.row
      if r.m and S.q then ns.Quests.Ask(r.m.owner, S.q.title) end
    end)
    row.inv:SetScript("OnClick", function(self)
      local r = self.row
      if r.m then ns.Quests.Invite(r.m.owner) end
    end)
  end, function(row, m)
    row.m = m
    local status = m.done and (GRAY .. "　已完成|r") or ""
    row.n:SetText((m.online and GREEN or "|cffffffff") .. ns.Short(m.owner) .. "|r" .. GRAY .. "　" .. tostring(m.lvl or "?") .. " 級|r" .. status)
    local where = m.online and (m.zone ~= "" and m.zone or "不明") or "不在線"
    row.info:SetText(((m.cls or "") ~= "" and (m.cls .. " · ") or "") .. where)
    row.inv:SetShown(m.online)
    row:SetAlpha(m.done and 0.55 or 1)
  end)
  d.none = Label(d, "small", { 0.66, 0.6, 0.49 }); d.none:SetPoint("BOTTOMLEFT", 10, 14)
  d.none:SetText("公會裡還沒有人跟你有這個任務")
  return d
end

local function refreshQuestDetail(d, q)
  S.q = q
  d.title:SetText(eliteTag(q) .. q.title)
  local sub = q.cat or ""
  if (q.lvl or 0) > 0 then sub = sub .. " · 建議等級 " .. q.lvl end
  if q.done then sub = sub .. " · 你已完成，可以交任務" end
  d.sub:SetText(sub)
  local objs = ns.Quests.Objectives(q.id)
  local n = 0
  for i, o in ipairs(objs) do
    if i > #d.objs then break end
    n = i
    d.objs[i]:SetText((o[2] and (GREEN .. "· " .. o[1] .. "（完成）") or ("|cffffffff· " .. o[1])) .. "|r")
    d.objs[i]:Show()
  end
  for i = n + 1, #d.objs do d.objs[i]:Hide() end
  local top = -56 - n * 21 - 10
  local on, open = 0, 0
  for _, m in ipairs(q.members) do
    if not m.done then open = open + 1; if m.online then on = on + 1 end end
  end
  d.mHead:ClearAllPoints(); d.mHead:SetPoint("TOPLEFT", 10, top); d.mHead:SetPoint("RIGHT", d, "RIGHT", -8, 0)
  d.mHead:SetText(("也有這個任務：%d 人%s"):format(#q.members, on > 0 and ("，" .. GREEN .. on .. " 人在線|r") or ""))
  d.members.scroll:ClearAllPoints()
  d.members.scroll:SetPoint("TOPLEFT", 4, top - 24)
  d.members.scroll:SetPoint("BOTTOMRIGHT", -26, 8)
  d.members:SetData(q.members)
  local has = #q.members > 0
  d.mHead:SetShown(has); d.members.scroll:SetShown(has); d.none:SetShown(not has)
end

local function buildQuests(pane)
  pane.modes = {}
  local prev
  for _, m in ipairs({ { "shared", "有人同任務" }, { "all", "我全部的任務" } }) do
    local b = Flat(pane, m[2], 120, 24, "tab")
    b.auto = 100
    if prev then b:SetPoint("LEFT", prev, "RIGHT", 2, 0) else b:SetPoint("TOPLEFT", 0, -2) end
    prev = b
    b:SetScript("OnClick", function() S.mode = m[1]; UI.Refresh(); pane.list:Top() end)
    pane.modes[#pane.modes + 1] = { b, m[1], m[2] }
  end
  pane.eliteBtn = Flat(pane, "只看菁英", 90, 24, "tab")
  pane.eliteBtn.auto = 80
  pane.eliteBtn:SetLabel("只看菁英")
  pane.eliteBtn:SetPoint("LEFT", prev, "RIGHT", 10, 0)
  pane.eliteBtn:SetScript("OnClick", function() S.elite = not S.elite; UI.Refresh(); pane.list:Top() end)
  pane.guideBtn = Button(pane, "帶人模式", 84, 22); pane.guideBtn:SetPoint("TOPRIGHT", -4, -3)
  pane.guideBtn:SetScript("OnClick", function() if ns.Guide then ns.Guide.TogglePicker() end end)
  pane.checkBtn = Button(pane, "一起解", 70, 22); pane.checkBtn:SetPoint("RIGHT", pane.guideBtn, "LEFT", -4, 0)
  pane.checkBtn:SetScript("OnClick", function() if ns.PartyCheck then ns.PartyCheck.ShowWindow() end end)
  pane.info = Label(pane, "small", { 0.5, 0.46, 0.38 }); pane.info:SetPoint("RIGHT", pane.checkBtn, "LEFT", -8, 0)
  pane.info:SetJustifyH("RIGHT")

  pane.listHost = CreateFrame("Frame", nil, pane)
  pane.list = UI.VList(pane.listHost, 24, buildQuestRow, updateQuestRow)
  pane.list.scroll:SetPoint("TOPLEFT", 0, 0)
  pane.list.scroll:SetPoint("BOTTOMRIGHT", -24, 4)
  pane.empty = Label(pane.listHost); pane.empty:SetPoint("TOP", 0, -80); pane.empty:SetJustifyH("CENTER")
  pane.empty:SetWidth(380)
  pane.detail = buildQuestDetail(pane)
  pane.detail:Hide()
end

local function refreshQuests(pane)
  local mine, nShare = ns.Quests.Shared()
  local nShared = 0
  for _, q in ipairs(mine) do if #q.members > 0 then nShared = nShared + 1 end end
  for _, m in ipairs(pane.modes) do
    m[1]:SetLabel(m[3] .. " " .. (m[2] == "shared" and nShared or #mine))
    m[1]:SetSelected(m[2] == S.mode)
  end
  pane.eliteBtn:SetSelected(S.elite)
  pane.info:SetText(("有 %d 位成員分享任務"):format(nShare))

  -- 菁英優先，再依區域、等級
  local list = {}
  for _, q in ipairs(mine) do
    if (S.mode == "all" or #q.members > 0) and (not S.elite or q.elite > 0) then list[#list + 1] = q end
  end
  table.sort(list, function(a, b)
    local ea, eb = a.elite > 0, b.elite > 0
    if ea ~= eb then return ea end
    if a.cat ~= b.cat then return a.cat < b.cat end
    return (a.lvl or 0) < (b.lvl or 0)
  end)
  local rows, last = {}, nil
  for _, q in ipairs(list) do
    local group = q.elite > 0 and "菁英與副本任務" or q.cat
    if group ~= last then last = group; rows[#rows + 1] = { header = group } end
    rows[#rows + 1] = q
  end
  pane.list:SetData(rows)
  local msg = ""
  if #rows == 0 then
    if #mine == 0 then msg = "你的任務日誌是空的"
    elseif nShare == 0 then msg = "還沒有其他成員分享任務。\n大家更新天崩助手後，上線就會自動出現。"
    elseif S.elite then msg = "你目前沒有" .. (S.mode == "shared" and "跟公會成員重疊的" or "") .. "菁英任務"
    else msg = "目前沒有成員跟你有同樣的任務" end
  end
  pane.empty:SetText(msg ~= "" and (GRAY .. msg .. "|r") or "")

  -- 詳細資料
  local sel
  for _, q in ipairs(mine) do if q.id == S.sel then sel = q end end
  if not sel then S.sel = nil end
  local d = pane.detail
  pane.listHost:ClearAllPoints(); pane.listHost:SetPoint("TOPLEFT", 0, -32)
  if sel then
    local w = pane:GetWidth() or 0
    d:ClearAllPoints()
    if w >= 640 then
      d:SetPoint("TOPRIGHT", 0, -32); d:SetPoint("BOTTOMRIGHT", 0, 0); d:SetWidth(QDETAIL_W)
      pane.listHost:SetPoint("BOTTOMRIGHT", -QDETAIL_W - 4, 0); pane.listHost:Show()
      d.back:SetText("關閉")
    else
      d:SetPoint("TOPLEFT", 0, -32); d:SetPoint("BOTTOMRIGHT", 0, 0)
      pane.listHost:SetPoint("BOTTOMRIGHT", 0, 0); pane.listHost:Hide()
      d.back:SetText("返回")
    end
    d:Show()
    refreshQuestDetail(d, sel)
  else
    d:Hide()
    pane.listHost:SetPoint("BOTTOMRIGHT", 0, 0); pane.listHost:Show()
  end
  pane.list:Redraw()
end

local SETTING_GROUPS = {
  { "委託與專業", {
    { "notifyOrders", "有人下我會做的委託時，在聊天框提示" },
    { "orderSound", "提示時播放音效" },
    { "announceRecipe", "學會新配方時通知公會" },
    { "sharePrices", "用 Auctionator 掃描完，自動把價格分享給公會" },
  } },
  { "升級播報", {
    { "announceLevel", "升級時通知公會（可再手動發到公會頻道）" },
    { "everyLevel", "每一級都播報（關閉時只播整 10 級）" },
  } },
  { "同任務", {
    { "shareQuests", "把我的任務分享給公會（不用組隊也能找人一起解）" },
    { "eliteAlert", "公會成員也有我的菁英任務時，在聊天框提醒" },
  } },
  { "PvP 警報", {
    { "alarmSend", "被聯盟攻擊／擊殺時發出警報（含座標與敵人）" },
    { "alarmRecv", "同地圖成員發警報時，播放音效並顯示畫面提醒" },
  } },
  { "介面", {
    { "minimap", "顯示小地圖按鈕" },
    { "uiScale", "主視窗大小", kind = "step", min = 0.8, max = 1.5, step = 0.1 },
    { "uiAlpha", "主視窗背景不透明度", kind = "slider" },
    { "lockMain", "鎖定主視窗位置與大小（避免誤拖）" },
    { "guideScale", "帶人／一起解小視窗大小", kind = "step", min = 0.7, max = 1.5, step = 0.1 },
    { "guideAlpha", "帶人／一起解小視窗背景不透明度", kind = "slider" },
    { "lockGuide", "鎖定帶人／一起解小視窗位置與大小" },
    { "reset", "重設視窗位置", kind = "button" },
  } },
}

local HELP = {
  "/tb　開關視窗",
  "/tb sos　求救（發出自己的位置）",
  "/tb post　把我的最後一則警報發到公會頻道",
  "/tb go　導航到最後一則警報",
  "/tb crate 木箱類型　查木箱最省錢的裝法",
  "/tb price　看價格狀態；後面 Shift+點物品可查價格",
  "/tb price share　手動把自己掃描的價格分享給公會",
  "/tb export　匯出公會名單",
  "/tb recipeinfo　打開專業視窗後輸入，印出配方資料欄位（測試用）",
  "/tb questinfo　印出任務日誌讀到的資料（測試同任務用）",
  "/tb 帶人　帶人模式（要先組隊；雙方都同意後，大哥可以看到被帶的人任務進度）",
  "/tb 一起解　一起解任務（要先組隊；同意的隊友互相比對各區域的任務進度）",
  "/tb status　診斷",
}

local function buildSettings(pane)
  pane.checks, pane.steps, pane.sliders = {}, {}, {}
  -- 勾選區可以捲動（項目多、視窗小的時候不會壓到底部按鈕）
  local scroll = CreateFrame("ScrollFrame", nil, pane, "UIPanelScrollFrameTemplate")
  scroll:SetPoint("TOPLEFT", 0, 0); scroll:SetPoint("BOTTOMRIGHT", -24, 62)
  local box = CreateFrame("Frame", nil, scroll)
  box:SetSize(600, 1)
  scroll:SetScrollChild(box)
  scroll:HookScript("OnSizeChanged", function(self, w) if w and w > 0 then box:SetWidth(w) end end)
  local y = -2
  for _, g in ipairs(SETTING_GROUPS) do
    local h = Label(box, "small", { 0.91, 0.72, 0.29 }); h:SetPoint("TOPLEFT", 8, y); h:SetText(g[1])
    Divider(box, y - 15, 8, -8)
    y = y - 20
    for _, o in ipairs(g[2]) do
      if o.kind == "slider" then
        local l = Label(box); l:SetPoint("TOPLEFT", 14, y - 4); l:SetText(o[2])
        local sl = UI.Slider(box, 150, function() return ns.db.settings[o[1]] end, function(v)
          ns.db.settings[o[1]] = v
          UI.ApplyLook()
        end)
        sl:SetPoint("TOPLEFT", 200, y - 1)
        pane.sliders[o[1]] = sl
        y = y - 25
      elseif o.kind == "step" then
        -- 「－  100%  ＋」調整列
        local l = Label(box); l:SetPoint("TOPLEFT", 14, y - 4); l:SetText(o[2])
        local minus = Button(box, "-", 26, 20); minus:SetPoint("TOPLEFT", 200, y - 1)
        local val = Label(box); val:SetPoint("LEFT", minus, "RIGHT", 4, 0); val:SetWidth(50); val:SetJustifyH("CENTER")
        local plus = Button(box, "+", 26, 20); plus:SetPoint("LEFT", val, "RIGHT", 4, 0)
        local function change(d)
          local v = (ns.db.settings[o[1]] or 1) + d * o.step
          v = math.floor(v * 10 + 0.5) / 10
          v = math.max(o.min, math.min(o.max, v))
          ns.db.settings[o[1]] = v
          val:SetText(math.floor(v * 100 + 0.5) .. "%")
          UI.ApplyLook()
        end
        minus:SetScript("OnClick", function() change(-1) end)
        plus:SetScript("OnClick", function() change(1) end)
        pane.steps[o[1]] = val
        y = y - 25
      elseif o.kind == "button" then
        local b = Button(box, o[2], 120, 22); b:SetPoint("TOPLEFT", 14, y - 1)
        b:SetScript("OnClick", function() UI.ResetLayout() end)
        local tip = Label(box, "small", { 0.66, 0.6, 0.49 }); tip:SetPoint("LEFT", b, "RIGHT", 8, 0)
        tip:SetText("視窗拖到畫面外找不回來時用")
        y = y - 28
      else
      local c = CreateFrame("CheckButton", nil, box, "UICheckButtonTemplate")
      c:SetSize(24, 24)
      c:SetPoint("TOPLEFT", 10, y)
      local l = Label(box); l:SetPoint("LEFT", c, "RIGHT", 4, 0); l:SetText(o[2])
      if o[1] == "minimap" then
        c:SetScript("OnClick", function(self)
          ns.db.settings.minimap.hide = not self:GetChecked()
          if UI.minimap then UI.minimap:SetShown(self:GetChecked()) end
        end)
        pane.mm = c
      else
        c:SetScript("OnClick", function(self) ns.db.settings[o[1]] = self:GetChecked() and true or false end)
        pane.checks[o[1]] = c
      end
      y = y - 25
      end
    end
    y = y - 8
  end
  box:SetHeight(-y + 4)

  -- 底部：狀態一行＋三個按鈕（固定在最下面，不會和文字重疊）
  local foot = Divider(pane, 0)
  foot:ClearAllPoints(); foot:SetPoint("BOTTOMLEFT", 0, 58); foot:SetPoint("BOTTOMRIGHT", 0, 58)
  local sync = Button(pane, "立即同步", 84, 22); sync:SetPoint("BOTTOMRIGHT", -4, 6)
  sync:SetScript("OnClick", function() ns.Sync.Hello(); ns.Print("已向公會要求同步") end)
  local exp = Button(pane, "匯出名單", 84, 22); exp:SetPoint("RIGHT", sync, "LEFT", -6, 0)
  exp:SetScript("OnClick", function() UI.ShowExport() end)
  local help = Button(pane, "指令說明", 84, 22); help:SetPoint("RIGHT", exp, "LEFT", -6, 0)
  help:SetScript("OnClick", function()
    ns.Print("指令說明：")
    for _, line in ipairs(HELP) do ns.Print("  " .. line) end
  end)
  pane.info = Label(pane, "small", { 0.66, 0.6, 0.49 })
  pane.info:SetPoint("BOTTOMLEFT", 8, 38); pane.info:SetPoint("RIGHT", pane, "RIGHT", -8, 0)
  pane.info:SetWordWrap(false)
end

local function refreshSettings(pane)
  for k, c in pairs(pane.checks) do c:SetChecked(ns.db.settings[k] and true or false) end
  pane.mm:SetChecked(not ns.db.settings.minimap.hide)
  for _, sl in pairs(pane.sliders) do sl.Update() end
  for k, v in pairs(pane.steps) do v:SetText(math.floor((ns.db.settings[k] or 1) * 100 + 0.5) .. "%") end
  local n = 0
  for _ in pairs(ns.db.recipes) do n = n + 1 end
  pane.info:SetText(("已知 %d 位成員的專業 · 幹部：公會階級第 %d 階以上"):format(n, (ns.db.settings.officerRank or 1) + 1))
end

-- ---------- 主視窗 ----------
local TABS = {
  { "orders", "委託單", buildOrders, refreshOrders },
  { "recipes", "專業名冊", buildRecipes, refreshRecipes },
  { "quests", "同任務", buildQuests, refreshQuests },
  { "settings", "設定", buildSettings, refreshSettings },
}

local function build()
  main = CreateFrame("Frame", "TianBengFrame", UIParent, "BasicFrameTemplateWithInset")
  main:SetSize(680, 500)
  main:SetPoint("CENTER")
  main:SetFrameStrata("HIGH")
  main:SetMovable(true); main:EnableMouse(true); main:SetClampedToScreen(true)
  main:RegisterForDrag("LeftButton")
  main:SetScript("OnDragStart", function(self) if not ns.db.settings.lockMain then self:StartMoving() end end)
  main:SetScript("OnDragStop", function(self) self:StopMovingOrSizing(); UI.SaveLayout() end)
  main:Hide()
  tinsert(UISpecialFrames, "TianBengFrame") -- Esc 可關閉
  local title = main.TitleText or Label(main)
  if not main.TitleText then title:SetPoint("TOP", 0, -5) end
  title:SetText(GOLD .. "天崩助手|r  " .. GRAY .. "天崩開局穿越整頓聯盟|r")
  -- 底部狀態列：左邊署名，右邊版本
  local barLine = main:CreateTexture(nil, "ARTWORK"); barLine:SetColorTexture(0.91, 0.72, 0.29, 0.25)
  barLine:SetPoint("BOTTOMLEFT", 12, 30); barLine:SetPoint("BOTTOMRIGHT", -12, 30); barLine:SetHeight(1)
  local by = Label(main, "small")
  by:SetPoint("BOTTOMLEFT", 16, 11)
  by:SetText(GRAY .. "由 |r" .. GOLD .. "liuvr|r" .. GRAY .. " 製作|r")
  local ver = Label(main, "small")
  ver:SetPoint("BOTTOMRIGHT", -34, 11); ver:SetJustifyH("RIGHT")
  ver:SetText(GRAY .. "版本 " .. ns.VERSION .. (ns.IsForever and "（永恆版）" or "") .. "|r")

  -- 右下角拖拉改大小
  main:SetResizable(true)
  if main.SetResizeBounds then pcall(main.SetResizeBounds, main, 560, 400, 1400, 1000)
  elseif main.SetMinResize then pcall(main.SetMinResize, main, 560, 400); pcall(main.SetMaxResize, main, 1400, 1000) end
  local grip = CreateFrame("Button", nil, main)
  grip:SetSize(16, 16); grip:SetPoint("BOTTOMRIGHT", -6, 6)
  grip:SetNormalTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Up")
  grip:SetHighlightTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Highlight")
  grip:SetPushedTexture("Interface\\ChatFrame\\UI-ChatIM-SizeGrabber-Down")
  grip:SetScript("OnMouseDown", function() if not ns.db.settings.lockMain then main:StartSizing("BOTTOMRIGHT") end end)
  grip:SetScript("OnMouseUp", function() main:StopMovingOrSizing(); UI.SaveLayout(); UI.Refresh() end)
  local pending = false
  main:SetScript("OnSizeChanged", function()
    if pending then return end
    pending = true
    C_Timer.After(0.15, function() pending = false; UI.Refresh() end)
  end)

  for i, t in ipairs(TABS) do
    local b = Flat(main, t[2], 96, 26, "tab")
    b:SetPoint("TOPLEFT", 14 + (i - 1) * 100, -28)
    b:SetScript("OnClick", function() current = t[1]; UI.Refresh() end)
    tabs[t[1]] = b
    local pane = CreateFrame("Frame", nil, main)
    pane:SetPoint("TOPLEFT", 12, -64)
    pane:SetPoint("BOTTOMRIGHT", -12, 36)
    t[3](pane)
    panes[t[1]] = pane
  end
  Divider(main, -55, 12, -12)
  UI.LoadLayout()
  UI.ApplyLook()
  main:SetScript("OnShow", function() ns.RequestRoster(); UI.Refresh() end)
end

-- 記住視窗大小與位置
function UI.SaveLayout()
  if not main or not ns.db then return end
  local point, _, rel, x, y = main:GetPoint(1)
  ns.db.settings.win = { w = math.floor(main:GetWidth() + 0.5), h = math.floor(main:GetHeight() + 0.5),
    point = point, rel = rel, x = x, y = y }
end

-- 外觀：大小（整個視窗等比例縮放）、背景不透明度
local function texOf(t) return type(t) == "table" and t.SetAlpha and t or nil end
function UI.SetBgAlpha(f, a)
  if not f then return end
  local list = { f.Bg, f.tbBg, f.InsetBg, type(f.Inset) == "table" and f.Inset.Bg or false }
  for i = 1, 4 do
    local t = texOf(list[i])
    if t then t:SetAlpha(a) end
  end
  -- 視窗外框的背景圖層不只一層（永恆版的外框樣式），全部 BACKGROUND 層的圖都一起調
  local function fade(frame)
    if not frame or not frame.GetRegions then return end
    local regions = { frame:GetRegions() }
    for i = 1, #regions do
      local r = regions[i]
      if type(r) == "table" and r.GetObjectType and r.SetAlpha then
        local ok, kind = pcall(r.GetObjectType, r)
        local ok2, layer = pcall(r.GetDrawLayer, r)
        if ok and kind == "Texture" and ok2 and layer == "BACKGROUND" then r:SetAlpha(a) end
      end
    end
  end
  fade(f)
  if type(f.Inset) == "table" then fade(f.Inset) end
  if type(f.NineSlice) == "table" and f.NineSlice.SetAlpha then pcall(f.NineSlice.SetAlpha, f.NineSlice, math.max(a, 0.5)) end
end
function UI.ApplyLook()
  if not ns.db then return end
  local s = ns.db.settings
  if main then
    if main.SetScale then main:SetScale(s.uiScale or 1) end
    UI.SetBgAlpha(main, s.uiAlpha or 1)
  end
  if ns.Guide and ns.Guide.ApplyLook then ns.Guide.ApplyLook() end
  if ns.PartyCheck and ns.PartyCheck.ApplyLook then ns.PartyCheck.ApplyLook() end
end
function UI.ResetLayout()
  ns.db.settings.win = nil
  if main then
    main:ClearAllPoints(); main:SetPoint("CENTER"); main:SetSize(680, 500)
  end
  if ns.Guide and ns.Guide.ResetLayout then ns.Guide.ResetLayout() end
  if ns.PartyCheck and ns.PartyCheck.ResetLayout then ns.PartyCheck.ResetLayout() end
  ns.Print("視窗位置已重設到畫面中間。")
  UI.Refresh()
end

function UI.LoadLayout()
  local w = ns.db and ns.db.settings.win
  if type(w) ~= "table" then return end
  if w.w and w.h then main:SetSize(math.max(560, math.min(1400, w.w)), math.max(400, math.min(1000, w.h))) end
  if w.point then
    main:ClearAllPoints()
    main:SetPoint(w.point, UIParent, w.rel or w.point, w.x or 0, w.y or 0)
  end
end

function UI.Refresh()
  if not main or not main:IsShown() then return end
  for _, t in ipairs(TABS) do
    local on = (t[1] == current)
    panes[t[1]]:SetShown(on)
    tabs[t[1]]:SetSelected(on)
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
