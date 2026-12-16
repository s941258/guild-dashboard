-- 天崩助手：上線同步（補上離線期間的委託與配方）
-- 流程：上線者廣播 HI → 一位在線成員宣告 SY（其他人看到就不重複回應）→ 密語補傳。
local ADDON, ns = ...
local Sync = {}
ns.Sync = Sync

local pending = {}   -- [requester] = 計時器
local MAX_ORDERS = 60

function Sync.Hello()
  ns.Comm.Send("HI", { ns.BASE_VERSION, ns.Orders.MaxUpdated(), ns.Prices and ns.Prices.NewestDay() or 0,
    ns.Catalog and ns.Catalog.Digest() or "" })
end

function Sync.Start()
  C_Timer.After(12, function()
    if IsInGuild() then
      Sync.Hello()
      ns.Comm.Send("V", { ns.BASE_VERSION })
    end
  end)
end

-- 回覆某位上線者
local function answer(requester, since, priceDay, catDigest)
  pending[requester] = nil
  ns.Comm.Send("SY", { requester })
  -- 委託單：比對方新的
  local list = {}
  for _, o in pairs(ns.db.orders) do if o.tu > since then table.insert(list, o) end end
  table.sort(list, function(a, b) return a.tu > b.tu end)
  for i = 1, math.min(#list, MAX_ORDERS) do
    ns.Comm.Send("OR", ns.Orders.Encode(list[i]), "WHISPER", requester)
  end
  -- 配方：送出目錄（owner|prof|tu），對方缺的再來要
  local idx = {}
  for owner, c in pairs(ns.db.recipes) do
    for prof, p in pairs(c.profs) do table.insert(idx, owner .. "|" .. prof .. "|" .. p.tu) end
  end
  if #idx > 0 then ns.Comm.Send("RX", { table.concat(idx, ";") }, "WHISPER", requester) end
  -- 價格：對方最新的價格日期之後（含當天）的都補給他；舊版插件沒帶這個欄位就不送
  if priceDay and ns.Prices and ns.Prices.NewestDay() > priceDay then
    ns.Prices.Share("WHISPER", requester, priceDay)
  end
  -- 配方目錄：舊版插件沒帶這個欄位就不送
  if catDigest and ns.Catalog then ns.Catalog.SendNewer(requester, catDigest) end
end

ns.Comm.Handle("HI", function(sender, f)
  local since = tonumber(f[2]) or 0
  local priceDay = tonumber(f[3]) -- 舊版沒有這欄 → nil，不送價格
  local catDigest = f[4]          -- 舊版沒有 → nil，不送目錄
  -- 同任務：每個人都把自己的任務密語給剛上線的人（舊版插件看不懂，就不送）
  if catDigest and ns.Quests then ns.Quests.OnHello(sender) end
  if pending[sender] then return end
  -- 隨機等 2～7 秒，誰先回誰負責，避免大家一起回
  local delay = 2 + math.random() * 5
  pending[sender] = true
  C_Timer.After(delay, function()
    if pending[sender] then answer(sender, since, priceDay, catDigest) end
  end)
end)

ns.Comm.Handle("SY", function(sender, f)
  local requester = ns.Canon(f[1])
  if requester then pending[requester] = nil end
end)

-- 收到配方目錄：缺的或較舊的才要
ns.Comm.Handle("RX", function(sender, f)
  local want = {}
  for entry in (f[1] or ""):gmatch("[^;]+") do
    local owner, prof, tu = entry:match("^(.-)|(.-)|(%d+)$")
    tu = tonumber(tu)
    if owner and prof and tu then
      local c = ns.db.recipes[owner]
      local p = c and c.profs[prof]
      if not p or p.tu < tu then table.insert(want, owner .. "|" .. prof) end
    end
    if #want >= 40 then break end
  end
  if #want > 0 then ns.Comm.Send("RG", { table.concat(want, ";") }, "WHISPER", sender) end
end)

ns.Comm.Handle("RG", function(sender, f)
  local n = 0
  for entry in (f[1] or ""):gmatch("[^;]+") do
    local owner, prof = entry:match("^(.-)|(.-)$")
    if owner and prof then
      ns.Recipes.Broadcast(owner, prof, "WHISPER", sender, "RR")
      n = n + 1
    end
    if n >= 40 then break end
  end
end)
