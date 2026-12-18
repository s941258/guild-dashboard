-- 爆你個頭 CritOnYou  由 liuvr 製作
-- 不讀戰鬥資料，只把暴雪原本的戰鬥數字換成醒目的字型、調整大小
-- test5：插件一載入就立刻換字型（不等存檔載入），並同時改 CombatTextFont

local ADDON = ...
local VERSION = "0.1.0.test9"
local PATH = "Interface\\AddOns\\CritOnYou\\Fonts\\"

local FONTS = {
    { name = "Luckiest Guy（粗胖）",  file = PATH .. "LuckiestGuy-Regular.ttf" },
    { name = "Bangers（漫畫斜體）",    file = PATH .. "Bangers-Regular.ttf" },
    { name = "暴雪原本字型",           file = nil },
}

local ORIGINAL_FONT = DAMAGE_TEXT_FONT
local db

local function Print(msg)
    DEFAULT_CHAT_FRAME:AddMessage("|cffff8800[爆你個頭]|r " .. msg)
end

local function SetDamageFont(file)
    file = file or ORIGINAL_FONT
    DAMAGE_TEXT_FONT = file
    -- 自己身上的浮動戰鬥文字用的字型物件
    if CombatTextFont and CombatTextFont.SetFont then
        pcall(function()
            local _, size, flags = CombatTextFont:GetFont()
            CombatTextFont:SetFont(file, size or 25, flags or "OUTLINE")
        end)
    end
end

local function ApplyFont()
    local f = FONTS[db.font]
    SetDamageFont(f and f.file)
end

-- 檢查用：記下各時間點 DAMAGE_TEXT_FONT 的值，找出是被擋還是被蓋掉
local trace = {}
local function Trace(tag) trace[#trace + 1] = tag .. " = " .. tostring(DAMAGE_TEXT_FONT) end

-- 插件檔案一載入就先換成預設字型（越早越好，存檔載入後再依設定調整）
Trace("1 載入前")
SetDamageFont(FONTS[1].file)
Trace("2 剛設定完")

local ev = CreateFrame("Frame")
ev:RegisterEvent("ADDON_LOADED")
ev:RegisterEvent("PLAYER_LOGIN")
ev:RegisterEvent("PLAYER_ENTERING_WORLD")
ev:SetScript("OnEvent", function(_, event, arg1)
    if event == "ADDON_LOADED" and arg1 == ADDON then
        CritOnYouDB = CritOnYouDB or {}
        db = CritOnYouDB
        if not FONTS[db.font or 0] then db.font = 1 end
        Trace("3 讀存檔前")
        ApplyFont()
        Trace("4 讀存檔後")
    elseif event == "PLAYER_LOGIN" then
        Trace("5 登入時")
        ApplyFont()
        Trace("6 登入後再設一次")
        Print(VERSION .. " 已載入，輸入 /coy 打開設定視窗")
    elseif event == "PLAYER_ENTERING_WORLD" then
        -- 遊戲在登入時會把字型改回預設，進入世界時再設一次
        if DAMAGE_TEXT_FONT ~= ((FONTS[db.font] and FONTS[db.font].file) or ORIGINAL_FONT) then
            Trace("7 進入世界時被改回")
        end
        ApplyFont()
    end
end)

local function SafeSetCVar(name, value)
    if InCombatLockdown() then
        Print("戰鬥中不能改設定，脫離戰鬥再試一次")
        return false
    end
    local ok = pcall(SetCVar, name, value)
    if not ok then Print("這個設定在永恆版改不了：" .. name) end
    return ok
end

-- 永恆版的設定名稱多了 _v2，舊名稱當備用
local function CVarName(base)
    local v2 = base .. "_v2"
    if GetCVar(v2) ~= nil then return v2 end
    if GetCVar(base) ~= nil then return base end
    return nil
end

local function GetCV(base)
    local n = CVarName(base)
    return n and GetCVar(n), n
end

local function SetCV(base, value)
    local n = CVarName(base)
    if not n then Print("永恆版沒有這個設定：" .. base); return false end
    -- 第一次改之前先記下原本的值，/coy reset 用
    db.orig = db.orig or {}
    if db.orig[n] == nil then db.orig[n] = GetCVar(n) end
    return SafeSetCVar(n, tostring(value))
end

local function OnOff(v) return v and "|cff00ff00開|r" or "|cffff4040關|r" end


------------------------------------------------------------
-- 設定視窗（/coy 打開）
------------------------------------------------------------
local win

local function MakeButton(parent, text, w)
    local ok, b = pcall(CreateFrame, "Button", nil, parent, "UIPanelButtonTemplate")
    if not ok or not b then
        b = CreateFrame("Button", nil, parent)
        local t = b:CreateTexture(nil, "BACKGROUND")
        t:SetAllPoints()
        t:SetColorTexture(0.35, 0.15, 0.05, 0.9)
        local fs = b:CreateFontString(nil, "OVERLAY", "GameFontNormal")
        fs:SetPoint("CENTER")
        b:SetFontString(fs)
    end
    b:SetSize(w or 90, 24)
    b:SetText(text)
    return b
end

local function Round(v, step)
    return math.floor(v / step + 0.5) * step
end

-- 一條滑桿：label、設定名稱（不含 _v2）、範圍、間隔、暴雪預設、說明
local function MakeSlider(parent, y, label, base, minV, maxV, step, default, hint)
    local row = {}
    local l = parent:CreateFontString(nil, "OVERLAY", "GameFontNormal")
    l:SetPoint("TOPLEFT", 20, y)
    l:SetText(label)

    local h = parent:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
    h:SetPoint("TOPLEFT", 20, y - 18)
    h:SetText(hint .. "（預設 " .. default .. "）")

    local s = CreateFrame("Slider", nil, parent)
    s:SetOrientation("HORIZONTAL")
    s:SetSize(200, 18)
    s:SetPoint("TOPLEFT", 170, y - 2)
    s:SetMinMaxValues(minV, maxV)
    s:SetValueStep(step)
    pcall(s.SetObeyStepOnDrag, s, true)
    s:EnableMouse(true)
    local track = s:CreateTexture(nil, "BACKGROUND")
    track:SetPoint("LEFT")
    track:SetPoint("RIGHT")
    track:SetHeight(4)
    track:SetColorTexture(0.5, 0.5, 0.5, 0.8)
    local thumb = s:CreateTexture(nil, "OVERLAY")
    thumb:SetSize(12, 18)
    thumb:SetColorTexture(1, 0.6, 0.1, 1)
    s:SetThumbTexture(thumb)

    local val = parent:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    val:SetPoint("LEFT", s, "RIGHT", 10, 0)

    s:SetScript("OnValueChanged", function(self, v)
        v = Round(v, step)
        val:SetText(tostring(v))
        if not self.loading then self.pending = v end
    end)
    -- 放開滑鼠才真的套用，避免拖動時一直改設定
    s:SetScript("OnMouseUp", function(self)
        if self.pending then
            local v = self.pending
            self.pending = nil
            SetCV(base, v)
        end
    end)

    row.slider = s
    row.Refresh = function()
        local cur = tonumber((GetCV(base))) or default
        s.loading = true
        s:SetValue(cur)
        s.loading = false
        val:SetText(tostring(Round(cur, step)))
        if not CVarName(base) then
            val:SetText("|cffff4040無此設定|r")
        end
    end
    return row
end

local function BuildWindow()
    local f = CreateFrame("Frame", "CritOnYouWindow", UIParent)
    f:SetSize(440, 380)
    f:SetPoint("CENTER")
    f:SetFrameStrata("DIALOG")
    f:SetMovable(true)
    f:EnableMouse(true)
    f:SetClampedToScreen(true)
    f:RegisterForDrag("LeftButton")
    f:SetScript("OnDragStart", f.StartMoving)
    f:SetScript("OnDragStop", f.StopMovingOrSizing)
    tinsert(UISpecialFrames, "CritOnYouWindow") -- 按 Esc 可關閉

    local bg = f:CreateTexture(nil, "BACKGROUND")
    bg:SetAllPoints()
    bg:SetColorTexture(0.05, 0.05, 0.08, 0.92)
    local top = f:CreateTexture(nil, "BORDER")
    top:SetPoint("TOPLEFT")
    top:SetPoint("TOPRIGHT")
    top:SetHeight(32)
    top:SetColorTexture(0.45, 0.15, 0.02, 0.95)

    local title = f:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
    title:SetPoint("TOPLEFT", 14, -8)
    title:SetText("爆你個頭  |cffaaaaaa戰鬥數字設定|r")

    local close = MakeButton(f, "X", 26)
    close:SetPoint("TOPRIGHT", -4, -4)
    close:SetScript("OnClick", function() f:Hide() end)

    f.rows = {
        MakeSlider(f, -50,  "爆擊彈出力道", "WorldTextRampPowCrit", 1, 30, 1, 8, "只影響爆擊，越大越明顯"),
        MakeSlider(f, -100, "彈出時間（秒）", "WorldTextRampDuration", 0.3, 3, 0.1, 1, "數字放大彈出的時間"),
        MakeSlider(f, -150, "全部數字大小", "WorldTextScale", 0.5, 2.5, 0.1, 1, "一般傷害和爆擊一起放大"),
    }

    -- 暴雪傷害數字開關
    local blizz = MakeButton(f, "", 200)
    blizz:SetPoint("TOPLEFT", 20, -205)
    local function RefreshBlizz()
        blizz:SetText("傷害數字：" .. ((GetCV("floatingCombatTextCombatDamage") == "1") and "開" or "關"))
    end
    blizz:SetScript("OnClick", function()
        local new = (GetCV("floatingCombatTextCombatDamage") == "1") and "0" or "1"
        SetCV("floatingCombatTextCombatDamage", new)
        RefreshBlizz()
    end)

    -- 字型（測試中）
    local fl = f:CreateFontString(nil, "OVERLAY", "GameFontNormal")
    fl:SetPoint("TOPLEFT", 20, -245)
    fl:SetText("字型 |cffaaaaaa(測試中，完全重開遊戲生效)|r")
    f.fontBtns = {}
    local labels = { "粗胖", "漫畫", "原本" }
    for i = 1, #FONTS do
        local b = MakeButton(f, labels[i], 80)
        b:SetPoint("TOPLEFT", 20 + (i - 1) * 88, -268)
        b:SetScript("OnClick", function()
            db.font = i
            ApplyFont()
            Print("字型改成：" .. FONTS[i].name .. "（完全重開遊戲生效）")
            f:Refresh()
        end)
        f.fontBtns[i] = b
    end
    local ft = MakeButton(f, "字型測試", 90)
    ft:SetPoint("TOPLEFT", 284, -268)
    ft:SetScript("OnClick", function() SlashCmdList.CRITONYOU("fonttest") end)

    -- 底部
    local reset = MakeButton(f, "全部恢復預設", 130)
    reset:SetPoint("BOTTOMLEFT", 20, 16)
    reset:SetScript("OnClick", function()
        SlashCmdList.CRITONYOU("reset")
        f:Refresh()
    end)
    local foot = f:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
    foot:SetPoint("BOTTOMRIGHT", -14, 22)
    foot:SetText(VERSION .. "  由 liuvr 製作")

    local note = f:CreateFontString(nil, "OVERLAY", "GameFontDisableSmall")
    note:SetPoint("BOTTOMLEFT", 20, 48)
    note:SetText("拖動滑桿、放開滑鼠就套用；戰鬥中不能改")

    function f:Refresh()
        for _, r in ipairs(self.rows) do r.Refresh() end
        RefreshBlizz()
        for i, b in ipairs(self.fontBtns) do
            b:SetText((i == db.font) and ("> " .. labels[i] .. " <") or labels[i])
        end
    end
    f:SetScript("OnShow", function(self) self:Refresh() end)
    f:Hide()
    return f
end

local function ToggleWindow()
    if InCombatLockdown() then Print("戰鬥中不能開設定視窗"); return end
    win = win or BuildWindow()
    if win:IsShown() then win:Hide() else win:Show() end
end

SLASH_CRITONYOU1 = "/coy"
SLASH_CRITONYOU2 = "/critonyou"
SlashCmdList.CRITONYOU = function(msg)
    msg = (msg or ""):lower()
    local cmd, arg = msg:match("^(%S*)%s*(.-)$")

    if cmd == "font" then
        local n = tonumber(arg)
        if n and FONTS[n] then
            db.font = n
            ApplyFont()
            Print("字型改成：" .. FONTS[n].name .. "  |cffffff00要完全關閉遊戲再重開才會生效|r")
        else
            for i, f in ipairs(FONTS) do
                Print(i .. ". " .. f.name .. (i == db.font and "  ← 目前" or ""))
            end
            Print("用法：/coy font 1")
        end

    elseif cmd == "size" then
        local n = tonumber(arg)
        if n and n >= 0.5 and n <= 2.5 then
            if SetCV("WorldTextScale", n) then
                Print("數字大小：" .. n .. "（暴雪預設是 1）")
            end
        else
            Print("用法：/coy size 1.5（範圍 0.5 ~ 2.5，目前 " .. tostring(GetCV("WorldTextScale")) .. "）")
        end

    elseif cmd == "pop" then
        -- 爆擊彈出的力道（暴雪預設 8）
        local n = tonumber(arg)
        if n and n >= 1 and n <= 30 then
            if SetCV("WorldTextRampPowCrit", n) then
                Print("爆擊彈出力道：" .. n .. "（暴雪預設是 8，數字越大彈越明顯）")
            end
        else
            Print("用法：/coy pop 14（範圍 1 ~ 30，目前 " .. tostring(GetCV("WorldTextRampPowCrit")) .. "）")
        end

    elseif cmd == "time" then
        -- 數字停留／彈出的時間（暴雪預設 1）
        local n = tonumber(arg)
        if n and n >= 0.3 and n <= 3 then
            if SetCV("WorldTextRampDuration", n) then
                Print("數字彈出時間：" .. n .. " 秒（暴雪預設是 1）")
            end
        else
            Print("用法：/coy time 1.5（範圍 0.3 ~ 3，目前 " .. tostring(GetCV("WorldTextRampDuration")) .. "）")
        end

    elseif cmd == "blizz" then
        local new = (GetCV("floatingCombatTextCombatDamage") == "1") and "0" or "1"
        if SetCV("floatingCombatTextCombatDamage", new) then
            Print("暴雪傷害數字：" .. OnOff(new == "1"))
        end

    elseif cmd == "fonttest" then
        -- 在畫面中間用兩款字型寫數字，確認字型檔有沒有載入成功
        local f = _G.CritOnYouFontTest
        if not f then
            f = CreateFrame("Frame", "CritOnYouFontTest", UIParent)
            f:SetSize(460, 220)
            f:SetPoint("CENTER", 0, 120)
            f:SetFrameStrata("DIALOG")
            local bg = f:CreateTexture(nil, "BACKGROUND")
            bg:SetAllPoints()
            bg:SetColorTexture(0, 0, 0, 0.7)
            f.lines = {}
            for i = 1, 3 do
                local fs = f:CreateFontString(nil, "OVERLAY")
                fs:SetPoint("TOP", 0, -15 - (i - 1) * 65)
                f.lines[i] = fs
            end
            f:EnableMouse(true)
            f:SetScript("OnMouseDown", function(self) self:Hide() end)
        end
        local tests = {
            { FONTS[1].file, "Luckiest 12345" },
            { FONTS[2].file, "Bangers 12345" },
            { ORIGINAL_FONT, "原本 12345" },
        }
        for i, t in ipairs(tests) do
            local ok, res = pcall(f.lines[i].SetFont, f.lines[i], t[1], 40, "OUTLINE")
            f.lines[i]:SetTextColor(1, 0.82, 0)
            f.lines[i]:SetText(t[2])
            Print(i .. ". " .. t[2] .. "：" .. ((ok and res ~= false) and "|cff00ff00載入成功|r" or "|cffff4040載入失敗|r") .. "  " .. tostring(t[1]))
        end
        f:Show()
        Print("畫面中間會出現三行數字，點一下就關掉。截圖給會長。")

    elseif cmd == "check" then
        Print("字型設定紀錄：")
        for _, line in ipairs(trace) do Print("  " .. line) end
        Print("  現在 = " .. tostring(DAMAGE_TEXT_FONT))
        -- 找出和戰鬥文字有關的設定名稱
        local names = {}
        local ok, list = pcall(function()
            if C_Console and C_Console.GetAllCommands then return C_Console.GetAllCommands() end
            if ConsoleGetAllCommands then return ConsoleGetAllCommands() end
        end)
        if ok and type(list) == "table" then
            for _, c in ipairs(list) do
                local n = type(c) == "table" and c.command or c
                if type(n) == "string" then
                    local l = n:lower()
                    if l:find("worldtext") or l:find("floatingcombat") or l:find("combattext") or l:find("damagetext") then
                        names[#names + 1] = n .. "=" .. tostring(GetCVar(n))
                    end
                end
            end
            table.sort(names)
            Print("相關設定（" .. #names .. " 個）：")
            for _, n in ipairs(names) do Print("  " .. n) end
        else
            Print("讀不到遊戲設定清單")
        end

    elseif cmd == "reset" then
        db.font = 1
        ApplyFont()
        if db.orig then
            for n, v in pairs(db.orig) do SafeSetCVar(n, v) end
            db.orig = nil
        end
        Print("已恢復預設（大小、力道、時間改回原本的值）")

    elseif cmd == "" then
        ToggleWindow()

    else
        Print("版本 " .. VERSION .. "  由 liuvr 製作")
        Print("目前字型：" .. FONTS[db.font].name .. "，大小：" .. tostring(GetCV("WorldTextScale")) .. "，爆擊力道：" .. tostring(GetCV("WorldTextRampPowCrit")))
        Print("|cff888888（檢查用）DAMAGE_TEXT_FONT = " .. tostring(DAMAGE_TEXT_FONT) .. "|r")
        Print("/coy  — 打開設定視窗")
        Print("/coy font  — 換字型（完全重開遊戲生效）")
        Print("/coy size 1.5  — 調整數字大小（馬上生效）")
        Print("/coy pop 14  — 爆擊彈出力道（預設 8，越大越明顯）")
        Print("/coy time 1.5  — 數字彈出時間（預設 1 秒）")
        Print("/coy blizz  — 開關暴雪傷害數字")
        Print("/coy reset  — 恢復預設")
        Print("/coy check  — 檢查用（截圖給會長）")
        Print("/coy fonttest  — 測試字型檔有沒有載入")
        Print("想看效果：去打訓練假人")
    end
end
