-- 爆你個頭 CritOnYou  由 liuvr 製作
-- 不讀戰鬥資料，只把暴雪原本的戰鬥數字換成醒目的字型、調整大小
-- test5：插件一載入就立刻換字型（不等存檔載入），並同時改 CombatTextFont

local ADDON = ...
local VERSION = "0.1.0.test5"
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

-- 插件檔案一載入就先換成預設字型（越早越好，存檔載入後再依設定調整）
SetDamageFont(FONTS[1].file)

local ev = CreateFrame("Frame")
ev:RegisterEvent("ADDON_LOADED")
ev:RegisterEvent("PLAYER_LOGIN")
ev:SetScript("OnEvent", function(_, event, arg1)
    if event == "ADDON_LOADED" and arg1 == ADDON then
        CritOnYouDB = CritOnYouDB or {}
        db = CritOnYouDB
        if not FONTS[db.font or 0] then db.font = 1 end
        ApplyFont()
    elseif event == "PLAYER_LOGIN" then
        Print(VERSION .. " 已載入，目前字型：" .. FONTS[db.font].name .. "（/coy 看指令）")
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

local function OnOff(v) return v and "|cff00ff00開|r" or "|cffff4040關|r" end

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
            if SafeSetCVar("WorldTextScale", tostring(n)) then
                Print("數字大小：" .. n .. "（暴雪預設是 1）")
            end
        else
            Print("用法：/coy size 1.5（範圍 0.5 ~ 2.5，目前 " .. tostring(GetCVar("WorldTextScale")) .. "）")
        end

    elseif cmd == "blizz" then
        local new = (GetCVar("floatingCombatTextCombatDamage") == "1") and "0" or "1"
        if SafeSetCVar("floatingCombatTextCombatDamage", new) then
            Print("暴雪傷害數字：" .. OnOff(new == "1"))
        end

    elseif cmd == "reset" then
        db.font = 1
        ApplyFont()
        SafeSetCVar("WorldTextScale", "1")
        Print("已恢復預設（字型要完全重開遊戲才會換回來）")

    else
        Print("版本 " .. VERSION .. "  由 liuvr 製作")
        Print("目前字型：" .. FONTS[db.font].name .. "，大小：" .. tostring(GetCVar("WorldTextScale")))
        Print("|cff888888（檢查用）DAMAGE_TEXT_FONT = " .. tostring(DAMAGE_TEXT_FONT) .. "|r")
        Print("/coy font  — 換字型（完全重開遊戲生效）")
        Print("/coy size 1.5  — 調整數字大小（馬上生效）")
        Print("/coy blizz  — 開關暴雪傷害數字")
        Print("/coy reset  — 恢復預設")
        Print("想看效果：去打訓練假人")
    end
end
