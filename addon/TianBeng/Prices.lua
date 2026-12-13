-- 天崩助手：價格與材料
-- 價格：讀 Auctionator 掃描到的拍賣場價格（插件不能連網，價格要靠成員去拍賣場掃描）。
--       沒裝 Auctionator 或還沒掃過的物品，就不顯示價格。
-- 材料：打開專業視窗時，順便記下每個配方要用哪些材料、做出什麼（遊戲內建資料，不會過期）。
local ADDON, ns = ...
local Prices = {}
ns.Prices = Prices

local CALLER = "TianBeng"
local T = C_TradeSkillUI

-- ---------- 價格（Auctionator） ----------
local function api()
  local a = Auctionator and Auctionator.API and Auctionator.API.v1
  if type(a) == "table" and type(a.GetAuctionPriceByItemID) == "function" then return a end
  return nil
end

function Prices.HasAuctionator()
  return api() ~= nil
end

-- 傳回：單價（銅）、幾天前看到的（不知道就是 nil）
function Prices.Get(itemID)
  itemID = tonumber(itemID)
  local a = api()
  if not a or not itemID then return nil end
  local ok, price = pcall(a.GetAuctionPriceByItemID, CALLER, itemID)
  if not ok or type(price) ~= "number" or price <= 0 then return nil end
  local age
  if type(a.GetAuctionAgeByItemID) == "function" then
    local ok2, d = pcall(a.GetAuctionAgeByItemID, CALLER, itemID)
    if ok2 and type(d) == "number" then age = d end
  end
  return price, age
end

-- 1金20銀5銅（帶顏色）
function Prices.Money(c)
  c = math.floor((tonumber(c) or 0) + 0.5)
  local g, s, cu = math.floor(c / 10000), math.floor(c / 100) % 100, c % 100
  local out = {}
  if g > 0 then out[#out + 1] = "|cffffd700" .. g .. "金|r" end
  if s > 0 then out[#out + 1] = "|cffc7c7cf" .. s .. "銀|r" end
  if cu > 0 or #out == 0 then out[#out + 1] = "|cffeda55f" .. cu .. "銅|r" end
  return table.concat(out)
end

function Prices.AgeText(age)
  if age == nil then return "" end
  if age <= 0 then return "今天" end
  return age .. " 天前"
end

-- 有新的掃描結果時，重畫畫面
local registered = false
local function registerUpdate()
  local a = api()
  if registered or not a or type(a.RegisterForDBUpdate) ~= "function" then return end
  registered = pcall(a.RegisterForDBUpdate, CALLER, function()
    if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
  end)
end
ns.On("PLAYER_LOGIN", function() C_Timer.After(3, registerUpdate) end)

-- ---------- 材料（遊戲內建配方資料） ----------
-- ns.db.schem[配方編號] = { o = 成品物品, n = 一次做幾個, r = { {物品, 數量}, ... } }
local function cache()
  ns.db.schem = ns.db.schem or {}
  return ns.db.schem
end

local function itemIDFromLink(link)
  return link and tonumber(tostring(link):match("item:(%d+)"))
end

-- 新版介面：GetRecipeSchematic
local function readSchematic(id)
  if not (T and T.GetRecipeSchematic) then return nil end
  local ok, s = pcall(T.GetRecipeSchematic, id, false)
  if not ok or type(s) ~= "table" then return nil end
  local r = {}
  for _, slot in ipairs(s.reagentSlotSchematics or {}) do
    local first = slot.reagents and slot.reagents[1]
    local need = slot.quantityRequired or 0
    -- reagentType 0 = 可選材料（不算成本）
    if first and first.itemID and need > 0 and slot.reagentType ~= 0 then
      r[#r + 1] = { first.itemID, need }
    end
  end
  local out = s.outputItemID
  if not out and T.GetRecipeOutputItemData then
    local ok2, d = pcall(T.GetRecipeOutputItemData, id)
    if ok2 and type(d) == "table" then out = d.itemID or itemIDFromLink(d.hyperlink) end
  end
  if not out and #r == 0 then return nil end
  return { o = out, n = math.max(1, s.quantityMin or 1), r = r }
end

-- 舊版介面：一項一項問
local function readClassic(id)
  if not (T and T.GetRecipeNumReagents and T.GetRecipeReagentInfo) then return nil end
  local ok, num = pcall(T.GetRecipeNumReagents, id)
  if not ok or type(num) ~= "number" then return nil end
  local r = {}
  for i = 1, num do
    local ok2, _, _, count = pcall(T.GetRecipeReagentInfo, id, i)
    local ok3, link = pcall(T.GetRecipeReagentItemLink or function() end, id, i)
    local item = ok3 and itemIDFromLink(link)
    if ok2 and item and (count or 0) > 0 then r[#r + 1] = { item, count } end
  end
  local out
  if T.GetRecipeItemLink then
    local ok4, link = pcall(T.GetRecipeItemLink, id)
    if ok4 then out = itemIDFromLink(link) end
  end
  local n = 1
  if T.GetRecipeNumItemsProduced then
    local ok5, lo = pcall(T.GetRecipeNumItemsProduced, id)
    if ok5 and type(lo) == "number" then n = math.max(1, lo) end
  end
  if not out and #r == 0 then return nil end
  return { o = out, n = n, r = r }
end

local missed = {} -- 這次登入問不到的配方，不重複問

-- 讀取並記下一個配方（打開專業視窗時呼叫）
function Prices.Capture(id)
  id = tonumber(id)
  if not id or id <= 0 then return nil end
  local s = readSchematic(id) or readClassic(id)
  if s then cache()[id] = s; missed[id] = nil end
  return s
end

-- 取得配方資料：先用記下來的，沒有就當場問遊戲（不會的配方不一定問得到）
function Prices.Schematic(id)
  id = tonumber(id)
  if not id or id <= 0 or not ns.db then return nil end
  local s = cache()[id]
  if s or missed[id] then return s end
  s = Prices.Capture(id)
  if not s then missed[id] = true end
  return s
end

-- 算一張委託的成本：qty 是要的成品數量
-- 傳回 { mats = 材料總價, matsMissing = 缺價格的材料數, value = 成品市價, crafts = 要做幾次,
--        lines = { {物品, 數量, 單價, 天數}, ... }, age = 最舊的價格天數 }
function Prices.Cost(recipeID, qty)
  local s = Prices.Schematic(recipeID)
  if not s then return nil end
  qty = math.max(1, tonumber(qty) or 1)
  local crafts = math.ceil(qty / (s.n or 1))
  local res = { mats = 0, matsMissing = 0, crafts = crafts, lines = {}, output = s.o }
  for _, rg in ipairs(s.r or {}) do
    local count = rg[2] * crafts
    local p, age = Prices.Get(rg[1])
    res.lines[#res.lines + 1] = { rg[1], count, p, age }
    if p then
      res.mats = res.mats + p * count
      if age and (not res.age or age > res.age) then res.age = age end
    else
      res.matsMissing = res.matsMissing + 1
    end
  end
  if s.o then
    local p, age = Prices.Get(s.o)
    if p then res.value = p * qty; res.valueAge = age end
  end
  return res
end

-- 一行簡短文字：「材料約 1金20銀」
function Prices.ShortText(c)
  if not c then return "" end
  local parts = {}
  if #c.lines > 0 then
    if c.matsMissing == #c.lines then
      parts[#parts + 1] = "材料價格未知"
    else
      parts[#parts + 1] = "材料約 " .. Prices.Money(c.mats) .. (c.matsMissing > 0 and "+" or "")
    end
  end
  if c.value then parts[#parts + 1] = "成品市價 " .. Prices.Money(c.value) end
  return table.concat(parts, "  ")
end

local function itemName(id)
  local name
  if C_Item and C_Item.GetItemNameByID then name = C_Item.GetItemNameByID(id) end
  if not name and GetItemInfo then name = GetItemInfo(id) end
  return name or ("物品 #" .. id)
end

-- 滑鼠說明框：材料明細
function Prices.AddTooltip(tt, recipeID, qty)
  local c = Prices.Cost(recipeID, qty)
  if not c then
    tt:AddLine("材料資料：還沒有", 0.66, 0.6, 0.49)
    tt:AddLine("會做的人打開一次專業視窗就會記下來", 0.5, 0.5, 0.5, true)
    return
  end
  if not Prices.HasAuctionator() then
    tt:AddLine("沒有安裝 Auctionator，無法顯示價格", 0.66, 0.6, 0.49, true)
  end
  tt:AddLine(("材料（做 %d 次）"):format(c.crafts), 0.91, 0.72, 0.29)
  for _, l in ipairs(c.lines) do
    local right = l[3] and (Prices.Money(l[3] * l[2]) .. (l[4] and ("  |cff808080" .. Prices.AgeText(l[4]) .. "|r") or ""))
      or "|cff808080沒有價格|r"
    tt:AddDoubleLine(itemName(l[1]) .. " ×" .. l[2], right, 1, 1, 1, 1, 1, 1)
  end
  if #c.lines > 0 then
    tt:AddDoubleLine("材料合計", Prices.Money(c.mats) .. (c.matsMissing > 0 and " |cff808080（不含沒價格的）|r" or ""),
      0.91, 0.72, 0.29, 1, 1, 1)
  end
  if c.value then
    tt:AddDoubleLine("成品市價", Prices.Money(c.value) .. (c.valueAge and ("  |cff808080" .. Prices.AgeText(c.valueAge) .. "|r") or ""),
      0.91, 0.72, 0.29, 1, 1, 1)
  end
  if Prices.HasAuctionator() then
    tt:AddLine("價格來自你的 Auctionator 最近一次掃描，以拍賣場實際價格為準", 0.5, 0.5, 0.5, true)
  end
end

-- /tb price [物品連結]：檢查 Auctionator 是否讀得到
function Prices.Command(arg)
  if not Prices.HasAuctionator() then
    ns.Print("讀不到 Auctionator：請確認已安裝並啟用。")
    return
  end
  local id = tonumber((arg or ""):match("item:(%d+)") or (arg or ""):match("^(%d+)$"))
  local n = 0
  for _ in pairs(cache()) do n = n + 1 end
  if not id then
    ns.Print(("Auctionator：已連上。已記下 %d 個配方的材料。查單一物品：/tb price 後面 Shift+點物品"):format(n))
    return
  end
  local p, age = Prices.Get(id)
  if p then
    ns.Print(("%s：%s（%s）"):format(itemName(id), Prices.Money(p), age and Prices.AgeText(age) or "掃描日期不明"))
  else
    ns.Print(itemName(id) .. "：Auctionator 沒有這個物品的價格，去拍賣場掃描一次再試。")
  end
end
