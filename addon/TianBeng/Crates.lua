-- 天崩助手：遭攔截的木箱裝箱建議
-- 滑鼠移到標好類型的木箱上，說明框列出每種裝法要花多少錢（讀 Auctionator），標出最便宜的。
-- 背包裡已經有的材料不算錢，只算還缺的部分。
local ADDON, ns = ...
local Crates = {}
ns.Crates = Crates

-- 找木箱類型。名稱要有「木箱」；「已封裝的木箱」已經裝好了，不顯示。
-- 優先用說明框列出的材料比對（遊戲裡的正式名稱和攻略站的翻譯不一定一樣，例如「珍品」／「奇物」），
-- 比對不到再用類型名稱。
local function score(crate, text)
  local hit = 0
  for _, fill in ipairs(crate.fills) do
    local all = true
    for _, m in ipairs(fill) do
      if not text:find(m[3], 1, true) then all = false; break end
    end
    if all then hit = hit + 1 end
  end
  return hit
end

function Crates.Find(itemName, lines)
  if type(itemName) ~= "string" or not ns.FavorData then return nil end
  if not itemName:find("木箱", 1, true) or itemName:find("已封裝", 1, true) then return nil end
  local best, bestScore = nil, 0
  if type(lines) == "string" and lines ~= "" then
    for _, c in ipairs(ns.FavorData.crates) do
      local sc = score(c, lines)
      if sc > bestScore then best, bestScore = c, sc end
    end
    if best and bestScore >= 2 then return best end
    best = nil
  end
  for _, c in ipairs(ns.FavorData.crates) do
    if itemName:find(c.name, 1, true) and (not best or #c.name > #best.name) then best = c end
  end
  return best
end

-- 讀說明框目前的所有文字（材料清單在這裡）
local function tooltipText(tt, data)
  local parts = {}
  if type(data) == "table" and type(data.lines) == "table" then
    for _, l in ipairs(data.lines) do
      if type(l) == "table" and type(l.leftText) == "string" then parts[#parts + 1] = l.leftText end
    end
  end
  if #parts == 0 and tt.GetName and tt.NumLines then
    local okN, n = pcall(tt.NumLines, tt)
    local name = tt:GetName()
    if okN and name then
      for i = 1, n or 0 do
        local fs = _G[name .. "TextLeft" .. i]
        local ok, t = pcall(function() return fs and fs:GetText() end)
        if ok and type(t) == "string" then parts[#parts + 1] = t end
      end
    end
  end
  return table.concat(parts, "\n")
end

-- 直接用類型名稱找（給 /tb crate 用）
function Crates.FindByType(text)
  if type(text) ~= "string" or text == "" or not ns.FavorData then return nil end
  text = text:gsub("奇物", "珍品")
  local best
  for _, c in ipairs(ns.FavorData.crates) do
    if (c.name == text) or (c.name:find(text, 1, true) and not best) then best = c end
    if c.name == text then break end
  end
  return best
end

local function bagCount(id)
  local n
  if C_Item and C_Item.GetItemCount then
    local ok, v = pcall(C_Item.GetItemCount, id)
    if ok then n = v end
  end
  if n == nil and GetItemCount then
    local ok, v = pcall(GetItemCount, id)
    if ok then n = v end
  end
  return tonumber(n) or 0
end

-- 每種裝法：還缺多少、要花多少
-- 傳回清單（最便宜的在前，沒價格的在後）：{ mats = {{id, need, name, have, price}}, cost, known, done }
function Crates.Options(crate)
  local opts = {}
  for _, fill in ipairs(crate.fills) do
    local o = { mats = {}, cost = 0, known = true, done = true }
    for _, m in ipairs(fill) do
      local id, need, name = m[1], m[2], m[3]
      local have = bagCount(id)
      local short = math.max(0, need - have)
      local price = ns.Prices and ns.Prices.Get(id)
      o.mats[#o.mats + 1] = { id, need, name, have, price }
      if short > 0 then
        o.done = false
        if price then o.cost = o.cost + price * short else o.known = false end
      end
    end
    opts[#opts + 1] = o
  end
  table.sort(opts, function(a, b)
    if a.done ~= b.done then return a.done end
    if a.known ~= b.known then return a.known end
    return a.cost < b.cost
  end)
  return opts
end

local function matText(o)
  local parts = {}
  for _, m in ipairs(o.mats) do
    local t = m[3] .. " ×" .. m[2]
    if m[4] > 0 then t = t .. "|cff40ff40（有 " .. math.min(m[4], m[2]) .. "）|r" end
    parts[#parts + 1] = t
  end
  return table.concat(parts, "、")
end

function Crates.AddTooltip(tt, crate)
  local opts = Crates.Options(crate)
  tt:AddLine(" ")
  tt:AddLine("|cffe8b84a天崩助手｜裝箱建議|r（任選一組裝滿）")
  local cheapest
  for _, o in ipairs(opts) do
    if o.done then cheapest = o; break end
    if o.known then cheapest = o; break end
  end
  for _, o in ipairs(opts) do
    local right
    if o.done then right = "|cff40ff40背包已經夠了|r"
    elseif o.known then right = ns.Prices.Money(o.cost)
    else right = "|cff808080沒有價格|r" end
    local mark = (o == cheapest) and "|cffffd700★|r " or "   "
    tt:AddDoubleLine(mark .. matText(o), right, 1, 1, 1, 1, 1, 1)
  end
  if not (ns.Prices and ns.Prices.HasAny()) then
    tt:AddLine("還沒有價格：裝 Auctionator 去拍賣場掃描，或等公會成員分享", 0.66, 0.6, 0.49, true)
  else
    tt:AddLine("★ 最省錢的裝法｜只算還缺的材料｜價格來自 Auctionator 掃描", 0.5, 0.5, 0.5, true)
  end
end

-- ---------- 掛到物品說明框 ----------
local function onItem(tt, data)
  if not tt or not tt.GetItem then return end
  local ok, name = pcall(tt.GetItem, tt)
  if not ok or ns.Secret(name) or type(name) ~= "string" or not name:find("木箱", 1, true) then return end
  local crate = Crates.Find(name, tooltipText(tt, data))
  if crate then
    local ok2, err = pcall(Crates.AddTooltip, tt, crate)
    if not ok2 then ns.Debug("木箱建議出錯：" .. tostring(err)) end
    tt:Show()
  end
end

local hooked = false
local function hook()
  if hooked then return end
  if TooltipDataProcessor and TooltipDataProcessor.AddTooltipPostCall and Enum and Enum.TooltipDataType
    and Enum.TooltipDataType.Item then
    TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Item, function(tt, data)
      if tt == GameTooltip or tt == ItemRefTooltip then onItem(tt, data) end
    end)
    hooked = true
  elseif GameTooltip and GameTooltip.HookScript then
    GameTooltip:HookScript("OnTooltipSetItem", onItem)
    if ItemRefTooltip and ItemRefTooltip.HookScript then ItemRefTooltip:HookScript("OnTooltipSetItem", onItem) end
    hooked = true
  end
end
ns.On("PLAYER_LOGIN", hook)

-- /tb crate 中級草藥：不用拿著木箱也能查
function Crates.Command(arg)
  arg = (arg or ""):gsub("^%s+", ""):gsub("%s+$", "")
  if arg == "" then
    local names = {}
    for _, c in ipairs(ns.FavorData.crates) do names[#names + 1] = c.name end
    ns.Print("用法：/tb crate 木箱類型，例如 /tb crate 中級草藥。可查：" .. table.concat(names, "、"))
    return
  end
  local crate = Crates.FindByType(arg)
  if not crate then ns.Print("找不到木箱類型「" .. arg .. "」") return end
  local opts = Crates.Options(crate)
  ns.Print(("遭攔截的木箱：%s（需要 %d 級）"):format(crate.name, crate.level))
  for i, o in ipairs(opts) do
    local right = o.done and "|cff40ff40背包已經夠了|r" or (o.known and ns.Prices.Money(o.cost) or "|cff808080沒有價格|r")
    ns.Print((i == 1 and (o.done or o.known)) and ("★ " .. matText(o) .. "：" .. right) or ("   " .. matText(o) .. "：" .. right))
  end
end
