-- 信箱調整（MailTweak）｜由 liuvr 製作
-- 從外部調整信箱的外觀，不碰收信、寄信的邏輯：
--   1. 遊戲的信箱視窗（收信、寄信、讀信）：大小、位置（可拖動、鎖定、重設）、背景透明度
--   2. Posty（Forever）的文字大小、配色、寄件紀錄視窗大小
-- 只讀取 Posty 公開在全域的東西（字型物件、色表、視窗名稱），不複製也不修改 Posty 的程式。
local ADDON = ...
local MT = {}
_G.MailTweak = MT
MT.VERSION = "0.1.0.test2"

local GOLD, GRAY = "|cffe8b84a", "|cffa8997e"
local ICON = "Interface\\AddOns\\MailTweak\\media\\icon"

local DEFAULTS = {
  mailScale = 1,      -- 信箱視窗大小
  mailAlpha = 1,      -- 信箱背景不透明度
  lock = false,       -- 鎖定信箱位置
  pos = nil,          -- 信箱位置 { x, y }（拖過才有）
  postyFont = 1,      -- Posty 文字大小
  postyScale = 1,     -- Posty 寄件紀錄視窗大小
  theme = "default",  -- Posty 配色
}
local db

local function Print(msg) print(GOLD .. "[信箱調整]|r " .. tostring(msg)) end

-- ---------- Posty 配色 ----------
-- 改的是 Posty 的色表（Postal.Skin.C）；Posty 第一次畫視窗時才讀，所以換配色要重新載入介面。
local function hex(h)
  return { tonumber(h:sub(2, 3), 16) / 255, tonumber(h:sub(4, 5), 16) / 255, tonumber(h:sub(6, 7), 16) / 255, 1 }
end
local THEMES = {
  { key = "default", name = "原本" },
  { key = "red", name = "天崩暗紅", c = {
    bg1 = "#3A1410", bg2 = "#120605", well = "#0B0403", trim = "#8A5A2B", ring = "#E8B84A", gold = "#FFD35C",
    text = "#F3EBDA", muted = "#A8997E", btn1 = "#4A1C14", btn2 = "#1E0A07", primary1 = "#9E3326", primary2 = "#561711" } },
  { key = "green", name = "森林綠", c = {
    bg1 = "#16301F", bg2 = "#06120A", well = "#050D08", trim = "#6B7A3A", ring = "#C9D46A", gold = "#E6E08A",
    text = "#EEF2E4", muted = "#93A08A", btn1 = "#1F3A28", btn2 = "#0A1810", primary1 = "#3F7A3A", primary2 = "#1E3E1C" } },
  { key = "purple", name = "暗夜紫", c = {
    bg1 = "#2A1A40", bg2 = "#0D0718", well = "#090512", trim = "#6E4E8C", ring = "#C79BFF", gold = "#E3C6FF",
    text = "#F0E8FA", muted = "#9C90AE", btn1 = "#33204F", btn2 = "#140B22", primary1 = "#7A3E9E", primary2 = "#3E1B55" } },
  { key = "gray", name = "石墨灰", c = {
    bg1 = "#2B2B2E", bg2 = "#0E0E10", well = "#0A0A0B", trim = "#6A6A70", ring = "#D0D0D8", gold = "#F0F0F0",
    text = "#EDEDED", muted = "#9A9AA0", btn1 = "#333338", btn2 = "#151517", primary1 = "#5A5A62", primary2 = "#2A2A2E" } },
}
MT.THEMES = THEMES

local function posty()
  local ok, ace = pcall(function() return LibStub and LibStub("AceAddon-3.0", true) end)
  if not ok or not ace then return nil end
  local ok2, p = pcall(ace.GetAddon, ace, "Posty_Forever", true)
  return ok2 and p or nil
end
MT.Posty = posty

local function applyTheme()
  if db.theme == "default" then return end
  local p = posty()
  local C = p and type(p.Skin) == "table" and p.Skin.C
  if type(C) ~= "table" then return end
  for _, t in ipairs(THEMES) do
    if t.key == db.theme and t.c then
      for k, h in pairs(t.c) do
        local col = C[k]
        if type(col) == "table" then
          local v = hex(h)
          col[1], col[2], col[3] = v[1], v[2], v[3]
        end
      end
    end
  end
end

-- ---------- Posty 文字大小 ----------
-- Posty 的文字都用 PostyForeverFont<大小> 這種字型物件；改字型物件，用到它的字都會跟著變
local function applyPostyFont()
  local scale = db.postyFont or 1
  for size = 6, 40 do
    local fo = _G["PostyForeverFont" .. size]
    if type(fo) == "table" and fo.SetFont then
      local font = (fo.GetFont and select(1, fo:GetFont())) or STANDARD_TEXT_FONT
      pcall(fo.SetFont, fo, font or STANDARD_TEXT_FONT, math.floor(size * scale + 0.5), "")
    end
  end
end

-- ---------- 信箱的文字大小 ----------
-- 信箱和它上面的按鈕都是遊戲原本的視窗，Posty 只負責寄件紀錄視窗。
-- 走過信箱裡每個文字和輸入框，用第一次看到時的大小乘上比例（記住原本大小，才不會越放越大）。
local origSize = setmetatable({}, { __mode = "k" })
local function scaleText(obj, scale)
  if not obj.GetFont or not obj.SetFont then return end
  local ok, font, size, flags = pcall(obj.GetFont, obj)
  if not ok or not font or not size then return end
  if not origSize[obj] then origSize[obj] = size end
  local want = math.floor(origSize[obj] * scale + 0.5)
  if math.abs(size - want) >= 0.5 then pcall(obj.SetFont, obj, font, want, flags or "") end
end

local function walkText(frame, scale, depth)
  if type(frame) ~= "table" or depth > 8 then return end
  if frame.GetObjectType then
    local ok, kind = pcall(frame.GetObjectType, frame)
    if ok and kind == "EditBox" then scaleText(frame, scale) end
  end
  if frame.GetRegions then
    local regions = { frame:GetRegions() }
    for i = 1, #regions do
      local r = regions[i]
      local ok, kind = pcall(r.GetObjectType, r)
      if ok and kind == "FontString" then scaleText(r, scale) end
    end
  end
  if frame.GetChildren then
    local kids = { frame:GetChildren() }
    for i = 1, #kids do walkText(kids[i], scale, depth + 1) end
  end
end

local function applyMailFont()
  local scale = db.postyFont or 1
  walkText(_G.MailFrame, scale, 0)
  walkText(_G.OpenMailFrame, scale, 0)
end

-- ---------- 信箱按鈕配色 ----------
-- 把按鈕底圖去色再染上主題色；選「原本」就還原
local function themeColor()
  for _, t in ipairs(THEMES) do
    if t.key == db.theme and t.c then return hex(t.c.primary1) end
  end
end

local function tintButton(b, col)
  if b == MT.button then return end
  local texs = {}
  for _, k in ipairs({ "Left", "Middle", "Right" }) do
    if type(b[k]) == "table" and b[k].SetVertexColor then texs[#texs + 1] = b[k] end
  end
  if #texs == 0 and b.GetNormalTexture then
    local ok, t = pcall(b.GetNormalTexture, b)
    if ok and type(t) == "table" then texs[1] = t end
  end
  for _, t in ipairs(texs) do
    if col then
      pcall(t.SetDesaturated, t, true)
      pcall(t.SetVertexColor, t, col[1] * 1.6, col[2] * 1.6, col[3] * 1.6)
    else
      pcall(t.SetDesaturated, t, false)
      pcall(t.SetVertexColor, t, 1, 1, 1)
    end
  end
end

local function walkButtons(frame, col, depth)
  if type(frame) ~= "table" or depth > 8 or not frame.GetChildren then return end
  local kids = { frame:GetChildren() }
  for i = 1, #kids do
    local k = kids[i]
    local ok, kind = pcall(k.GetObjectType, k)
    if ok and kind == "Button" then
      local ok2, txt = pcall(k.GetText, k)
      if ok2 and type(txt) == "string" and txt ~= "" then tintButton(k, col) end
    end
    walkButtons(k, col, depth + 1)
  end
end

local function applyMailTheme()
  local col = themeColor()
  walkButtons(_G.MailFrame, col, 0)
  walkButtons(_G.OpenMailFrame, col, 0)
end

-- ---------- 背景透明度 ----------
local function fadeRegions(frame, a)
  if type(frame) ~= "table" or not frame.GetRegions then return end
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

local function fadeFrame(f, a)
  if type(f) ~= "table" then return end
  fadeRegions(f, a)
  if type(f.Inset) == "table" then fadeRegions(f.Inset, a) end
  if type(f.Bg) == "table" and f.Bg.SetAlpha then f.Bg:SetAlpha(a) end
  if type(f.NineSlice) == "table" and f.NineSlice.SetAlpha then pcall(f.NineSlice.SetAlpha, f.NineSlice, math.max(a, 0.4)) end
end

-- ---------- 信箱視窗 ----------
local function mailFrames()
  return { _G.MailFrame, _G.OpenMailFrame }
end

local function applyPosition()
  local f = _G.MailFrame
  if not f or not db.pos or not f:IsShown() then return end
  f:ClearAllPoints()
  f:SetPoint("TOPLEFT", UIParent, "BOTTOMLEFT", db.pos.x, db.pos.y)
  -- 讀信視窗跟在信箱右邊
  local o = _G.OpenMailFrame
  if o and o:IsShown() then
    o:ClearAllPoints()
    o:SetPoint("TOPLEFT", f, "TOPRIGHT", 2, 0)
  end
end

local function applyMail()
  for _, f in ipairs(mailFrames()) do
    if f and f.SetScale then pcall(f.SetScale, f, db.mailScale or 1) end
  end
  local a = db.mailAlpha or 1
  fadeFrame(_G.MailFrame, a)
  fadeFrame(_G.InboxFrame, a)
  fadeFrame(_G.SendMailFrame, a)
  fadeFrame(_G.OpenMailFrame, a)
  applyPosition()
end

-- Posty 的寄件紀錄視窗（Posty 第一次打開時才建立）
local hookedHistory = false
local function applyPostyWindows()
  local h = _G.PostyForeverHistoryFrame
  if h and h.SetScale then
    pcall(h.SetScale, h, db.postyScale or 1)
    if not hookedHistory and h.HookScript then
      hookedHistory = true
      h:HookScript("OnShow", function() applyPostyFont(); pcall(h.SetScale, h, db.postyScale or 1) end)
    end
  end
end

function MT.Apply()
  if not db then return end
  applyMail()
  applyMailFont()
  applyMailTheme()
  applyPostyFont()
  applyPostyWindows()
  if MT.panel and MT.panel:IsShown() then MT.RefreshPanel() end
end

-- 拖動信箱（不是保護視窗，可以直接搬）
local dragSetup = false
local function setupDrag()
  local f = _G.MailFrame
  if dragSetup or not f then return end
  dragSetup = true
  f:SetMovable(true)
  f:SetClampedToScreen(true)
  if f.RegisterForDrag then f:RegisterForDrag("LeftButton") end
  f:HookScript("OnDragStart", function(self)
    if db.lock then return end
    self:StartMoving()
  end)
  f:HookScript("OnDragStop", function(self)
    self:StopMovingOrSizing()
    db.pos = { x = self:GetLeft(), y = self:GetTop() }
    applyPosition()
  end)
  f:HookScript("OnShow", function() C_Timer.After(0, MT.Apply) end)
  if _G.OpenMailFrame then
    _G.OpenMailFrame:HookScript("OnShow", function() C_Timer.After(0, MT.Apply) end)
  end
  -- 換頁、切到寄信時，遊戲會重設文字，再套一次
  if hooksecurefunc then
    for _, fn in ipairs({ "InboxFrame_Update", "SendMailFrame_Update", "OpenMail_Update" }) do
      if type(_G[fn]) == "function" then
        hooksecurefunc(fn, function() if db then applyMailFont(); applyMailTheme() end end)
      end
    end
  end
  if _G.SendMailFrame and _G.SendMailFrame.HookScript then
    _G.SendMailFrame:HookScript("OnShow", function() C_Timer.After(0, MT.Apply) end)
  end
  -- 遊戲排版視窗時會把信箱搬回原位，搬完再放回去
  if hooksecurefunc and type(_G.UpdateUIPanelPositions) == "function" then
    hooksecurefunc("UpdateUIPanelPositions", function() if db.pos then applyPosition() end end)
  end
  -- 信箱右上角的「調整」按鈕（在 Posty 選單按鈕左邊）
  local b = CreateFrame("Button", "MailTweakButton", f)
  b:SetSize(22, 22)
  b:SetPoint("TOPRIGHT", -50, 1)
  b:SetFrameStrata("HIGH")
  local t = b:CreateTexture(nil, "ARTWORK"); t:SetAllPoints(); t:SetTexture(ICON)
  local hl = b:CreateTexture(nil, "HIGHLIGHT"); hl:SetAllPoints(); hl:SetTexture(ICON); hl:SetBlendMode("ADD"); hl:SetAlpha(0.4)
  b:SetScript("OnClick", function() MT.TogglePanel() end)
  b:SetScript("OnEnter", function(self)
    if not GameTooltip then return end
    GameTooltip:SetOwner(self, "ANCHOR_BOTTOM")
    GameTooltip:AddLine("信箱調整", 1, 0.82, 0)
    GameTooltip:AddLine("大小、位置、背景透明度、Posty 文字與配色", 0.8, 0.8, 0.8)
    GameTooltip:Show()
  end)
  b:SetScript("OnLeave", function() if GameTooltip then GameTooltip:Hide() end end)
  MT.button = b
end

function MT.ResetPosition()
  db.pos = nil
  local f = _G.MailFrame
  if f and f:IsShown() and type(_G.UpdateUIPanelPositions) == "function" then
    pcall(_G.UpdateUIPanelPositions, f)
  end
  Print("信箱位置已重設，下次打開會回到原本的位置。")
end

-- ---------- 設定視窗（/mt） ----------
local function label(parent, text, small)
  local fs = parent:CreateFontString(nil, "OVERLAY", small and "GameFontHighlightSmall" or "GameFontHighlight")
  fs:SetText(text or "")
  fs:SetJustifyH("LEFT")
  return fs
end

local function button(parent, text, w, h)
  local b = CreateFrame("Button", nil, parent, "UIPanelButtonTemplate")
  b:SetSize(w or 80, h or 22)
  b:SetText(text)
  return b
end

-- 百分比滑桿（每格 1%，可用滾輪）
local function slider(parent, width, minPct, maxPct, key)
  local h = CreateFrame("Frame", nil, parent)
  h:SetSize(width + 50, 20)
  local s = CreateFrame("Slider", nil, h)
  s:SetOrientation("HORIZONTAL")
  s:SetSize(width, 16)
  s:SetPoint("LEFT")
  local bar = s:CreateTexture(nil, "BACKGROUND")
  bar:SetColorTexture(0.35, 0.28, 0.18, 1)
  bar:SetPoint("LEFT"); bar:SetPoint("RIGHT"); bar:SetHeight(4)
  s:SetThumbTexture("Interface\\Buttons\\UI-SliderBar-Button-Horizontal")
  s:SetMinMaxValues(minPct, maxPct)
  s:SetValueStep(1)
  if s.SetObeyStepOnDrag then s:SetObeyStepOnDrag(true) end
  local pct = label(h, "", true)
  pct:SetPoint("LEFT", s, "RIGHT", 6, 0)
  local updating = false
  s:SetScript("OnValueChanged", function(self, v)
    v = math.floor((tonumber(v) or 0) + 0.5)
    pct:SetText(v .. "%")
    if not updating then db[key] = v / 100; MT.Apply() end
  end)
  s:EnableMouseWheel(true)
  s:SetScript("OnMouseWheel", function(self, delta)
    local v = math.floor((tonumber(self:GetValue()) or 0) + 0.5) + (delta > 0 and 1 or -1)
    self:SetValue(math.max(minPct, math.min(maxPct, v)))
  end)
  function h.Update()
    local v = math.floor((db[key] or 1) * 100 + 0.5)
    updating = true; s:SetValue(v); updating = false
    pct:SetText(v .. "%")
  end
  h.slider, h.pct = s, pct
  return h
end

local function buildPanel()
  local f = CreateFrame("Frame", "MailTweakPanel", UIParent, "BasicFrameTemplateWithInset")
  f:SetSize(380, 440)
  f:SetPoint("CENTER")
  f:SetFrameStrata("DIALOG")
  f:SetMovable(true); f:EnableMouse(true); f:SetClampedToScreen(true)
  f:RegisterForDrag("LeftButton")
  f:SetScript("OnDragStart", f.StartMoving)
  f:SetScript("OnDragStop", f.StopMovingOrSizing)
  if UISpecialFrames then tinsert(UISpecialFrames, "MailTweakPanel") end
  if type(f.TitleText) == "table" then f.TitleText:SetText(GOLD .. "信箱調整|r")
  else local t = label(f, GOLD .. "信箱調整|r"); t:SetPoint("TOP", 0, -5) end

  local y = -34
  local function head(text)
    local h = f:CreateFontString(nil, "OVERLAY", "GameFontNormal")
    h:SetPoint("TOPLEFT", 16, y); h:SetText(text)
    local line = f:CreateTexture(nil, "ARTWORK")
    line:SetColorTexture(0.91, 0.72, 0.29, 0.3)
    line:SetPoint("TOPLEFT", 16, y - 16); line:SetPoint("TOPRIGHT", -16, y - 16); line:SetHeight(1)
    y = y - 26
  end
  local function row(text, widget)
    local l = label(f, text); l:SetPoint("TOPLEFT", 22, y - 3)
    widget:SetPoint("TOPLEFT", 160, y)
    y = y - 28
  end

  f.sliders = {}
  head("信箱視窗")
  f.sliders.mailScale = slider(f, 130, 50, 150, "mailScale"); row("大小", f.sliders.mailScale)
  f.sliders.mailAlpha = slider(f, 130, 0, 100, "mailAlpha"); row("背景不透明度", f.sliders.mailAlpha)
  local lock = CreateFrame("CheckButton", nil, f, "UICheckButtonTemplate")
  lock:SetSize(24, 24)
  lock:SetScript("OnClick", function(self) db.lock = self:GetChecked() and true or false end)
  row("鎖定位置", lock)
  f.lock = lock
  local reset = button(f, "重設位置", 90); row("", reset)
  reset:SetScript("OnClick", MT.ResetPosition)
  local tip = label(f, "打開信箱後，按住視窗標題列就能拖動。", true)
  tip:SetPoint("TOPLEFT", 22, y + 4); y = y - 18

  head("文字與配色")
  f.sliders.postyFont = slider(f, 130, 70, 150, "postyFont"); row("文字大小", f.sliders.postyFont)
  f.sliders.postyScale = slider(f, 130, 50, 150, "postyScale"); row("Posty 寄件紀錄大小", f.sliders.postyScale)
  local tl = label(f, "按鈕配色"); tl:SetPoint("TOPLEFT", 22, y - 3); y = y - 24
  f.themeBtns = {}
  local x = 22
  for i, t in ipairs(THEMES) do
    local b = button(f, t.name, 104, 22)
    b:SetPoint("TOPLEFT", x, y)
    b:SetScript("OnClick", function()
      if db.theme == t.key then return end
      db.theme = t.key
      MT.Apply()
      MT.RefreshPanel()
      Print(("配色改成「%s」。Posty 寄件紀錄視窗要重新載入介面才會換色。"):format(t.name))
    end)
    f.themeBtns[i] = { b, t }
    x = x + 110
    if i % 3 == 0 then x = 22; y = y - 26 end
  end
  if #THEMES % 3 ~= 0 then y = y - 26 end
  f.reload = button(f, "重新載入介面", 120)
  f.reload:SetPoint("TOPLEFT", 22, y - 4)
  f.reload:SetScript("OnClick", function() ReloadUI() end)
  f.themeNote = label(f, "", true)
  f.themeNote:SetPoint("LEFT", f.reload, "RIGHT", 8, 0)
  f.themeNote:SetPoint("RIGHT", f, "RIGHT", -16, 0)

  f.noPosty = label(f, "", true)
  f.noPosty:SetPoint("BOTTOMLEFT", 16, 30)
  local foot = label(f, GRAY .. "由 liuvr 製作｜版本 " .. MT.VERSION .. "|r", true)
  foot:SetPoint("BOTTOMLEFT", 16, 12)
  f:Hide() -- 新建的視窗預設是顯示的，先藏起來，交給 TogglePanel 打開
  return f
end

function MT.RefreshPanel()
  local f = MT.panel
  if not f then return end
  for _, s in pairs(f.sliders) do s.Update() end
  f.lock:SetChecked(db.lock)
  for _, it in ipairs(f.themeBtns) do
    local b, t = it[1], it[2]
    b:SetText((db.theme == t.key) and (GOLD .. "● " .. t.name .. "|r") or t.name)
  end
  f.themeNote:SetText(db.theme ~= MT.loadedTheme and "寄件紀錄視窗的顏色要重新載入才會換" or "")
  f.noPosty:SetText(posty() and "" or (GRAY .. "沒有偵測到 Posty（Forever），Posty 的設定不會有作用。|r"))
end

function MT.TogglePanel()
  if not MT.panel then MT.panel = buildPanel() end
  if MT.panel:IsShown() then MT.panel:Hide() else MT.panel:Show(); MT.RefreshPanel() end
end

-- ---------- 啟動 ----------
local ev = CreateFrame("Frame")
ev:RegisterEvent("ADDON_LOADED")
ev:RegisterEvent("PLAYER_LOGIN")
ev:RegisterEvent("MAIL_SHOW")
ev:SetScript("OnEvent", function(self, event, name)
  if event == "ADDON_LOADED" and name == ADDON then
    MailTweakDB = MailTweakDB or {}
    db = MailTweakDB
    for k, v in pairs(DEFAULTS) do if db[k] == nil then db[k] = v end end
    MT.db = db
    MT.loadedTheme = db.theme
    pcall(applyTheme) -- Posty 先載入（OptionalDeps），色表已經在了
  elseif event == "PLAYER_LOGIN" then
    -- Posty 第一次畫視窗之前換掉色表
    pcall(applyTheme)
    setupDrag()
  elseif event == "MAIL_SHOW" then
    setupDrag()
    C_Timer.After(0, MT.Apply)
    C_Timer.After(0.5, MT.Apply) -- Posty 打開信箱後才建立的字型、視窗
  end
end)

SLASH_MAILTWEAK1 = "/mt"
SLASH_MAILTWEAK2 = "/信箱"
SlashCmdList.MAILTWEAK = function(msg)
  msg = (msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  if msg == "reset" or msg == "重設" then MT.ResetPosition() return end
  MT.TogglePanel()
end
