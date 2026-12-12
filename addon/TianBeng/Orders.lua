-- 天崩助手：委託單
-- 每張委託單在所有人的插件裡各存一份，以「最後更新時間」為準同步。
-- 即時操作一律檢查發送者身分（發送者名字由遊戲伺服器提供，無法冒充）。
local ADDON, ns = ...
local Orders = {}
ns.Orders = Orders

Orders.STATUS = { open = "待接單", doing = "製作中", done = "已完成", cancel = "已取消", deleted = "已刪除" }
local KEEP_DAYS = 30
local counter = 0

-- 欄位順序（傳輸用）
-- qty 放在最後：舊版插件看不到這欄，會照舊運作（舊版轉手時數量會被保留，見 Apply）
local FIELDS = { "id", "prof", "text", "recipe", "req", "asg", "st", "t0", "tu", "tgt", "qty" }

function Orders.Encode(o)
  local out = {}
  for i, k in ipairs(FIELDS) do out[i] = o[k] or "" end
  return out
end

function Orders.Decode(f)
  local o = {}
  for i, k in ipairs(FIELDS) do o[k] = f[i] end
  o.recipe = tonumber(o.recipe) or 0
  o.t0, o.tu = tonumber(o.t0) or 0, tonumber(o.tu) or 0
  if o.asg == "" then o.asg = nil end
  if o.tgt == "" then o.tgt = nil end
  o.qty = tonumber(o.qty)
  if o.qty then o.qty = math.max(1, math.min(999, math.floor(o.qty))) end
  if o.qty == 1 then o.qty = nil end
  if not (o.id and o.id ~= "" and o.req and Orders.STATUS[o.st]) then return nil end
  o.prof = ns.Clean(o.prof, 30)
  o.text = ns.Clean(o.text, 200)
  return o
end

local function db() return ns.db.orders end

-- 檢查 sender 能不能把 old 變成 new（即時操作）
local function allowed(sender, old, new)
  if not old then
    return new.st == "open" and new.req == sender
  end
  if new.id ~= old.id or new.req ~= old.req or new.t0 ~= old.t0 then return false end
  local officer = ns.IsOfficer(sender)
  if new.st == "deleted" then return sender == old.req or officer end
  if old.st == "deleted" then return false end
  if new.st == "cancel" then
    return (old.st == "open" or old.st == "doing") and (sender == old.req or sender == old.asg or officer)
  end
  if old.st == "open" and new.st == "doing" then return new.asg == sender end
  if old.st == "doing" and new.st == "open" then return sender == old.asg and new.asg == nil end
  if new.st == "done" then
    return (old.st == "open" or old.st == "doing") and (sender == old.asg or sender == old.req)
  end
  if new.st == old.st then -- 修改內容：只有下單者、且還沒人接
    return old.st == "open" and sender == old.req and new.asg == old.asg
  end
  return false
end
Orders._allowed = allowed

-- 套用一張委託單；relay = 來自同步補傳（只比時間）
function Orders.Apply(o, sender, relay)
  local old = db()[o.id]
  if old and o.tu <= old.tu then return false end
  if o.tu > ns.Now() + 300 then return false end -- 時間不合理
  if old then o.qty = old.qty end -- 數量下單後不能改；舊版插件轉手時也不會弄丟
  if not relay and not allowed(sender, old, o) then
    ns.Debug("拒絕來自 " .. tostring(sender) .. " 的委託更新 " .. tostring(o.id))
    return false
  end
  db()[o.id] = o
  Orders.Notify(old, o)
  if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
  return true
end

-- 本機操作：先檢查權限、套用、再廣播
local function commit(old, o)
  o.tu = math.max(ns.Now(), (old and old.tu or 0) + 1)
  if not allowed(ns.Me(), old, o) then
    ns.Print("|cffff6666你沒有權限做這個操作。|r")
    return false
  end
  db()[o.id] = o
  ns.Comm.Send("O", Orders.Encode(o))
  if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
  return true
end

local function copy(o) local c = {}; for k, v in pairs(o) do c[k] = v end; return c end

function Orders.Create(prof, text, recipe, target, qty)
  text = ns.Clean(text, 200)
  prof = ns.Clean(prof, 30)
  if text == "" or prof == "" then ns.Print("請填寫專業和委託內容。"); return end
  counter = counter + 1
  local now = ns.Now()
  local o = {
    id = ns.Short(ns.Me()) .. "-" .. now .. "-" .. counter,
    prof = prof, text = text, recipe = tonumber(recipe) or 0,
    req = ns.Me(), st = "open", t0 = now, tgt = target,
  }
  qty = math.floor(tonumber(qty) or 1)
  if qty > 1 then o.qty = math.min(999, qty) end
  if commit(nil, o) then
    ns.Print("已送出委託：【" .. prof .. "】" .. text .. Orders.QtyText(o))
    return o
  end
end

local function update(id, fn)
  local old = db()[id]
  if not old then return end
  local o = copy(old)
  fn(o)
  return commit(old, o)
end

function Orders.Take(id)    return update(id, function(o) o.st = "doing"; o.asg = ns.Me() end) end
function Orders.Release(id) return update(id, function(o) o.st = "open"; o.asg = nil end) end
function Orders.Done(id)    return update(id, function(o) o.st = "done"; o.asg = o.asg or ns.Me() end) end
function Orders.Cancel(id)  return update(id, function(o) o.st = "cancel" end) end
function Orders.Delete(id)  return update(id, function(o) o.st = "deleted" end) end

function Orders.QtyText(o)
  return (o.qty and o.qty > 1) and (" ×" .. o.qty) or ""
end

-- 可以對這張單做哪些事（介面用）
function Orders.Actions(o)
  local me, acts = ns.Me(), {}
  local function try(name, st, asg)
    local n = copy(o); n.st = st; if asg ~= false then n.asg = asg end
    if allowed(me, o, n) then table.insert(acts, name) end
  end
  if o.st == "open" and o.req ~= me then try("take", "doing", me) end
  if o.st == "doing" then try("release", "open", nil) end
  if o.st == "open" or o.st == "doing" then try("done", "done", false); try("cancel", "cancel", false) end
  if o.st ~= "deleted" then try("delete", "deleted", false) end
  return acts
end

-- 排序後的清單
function Orders.List(filter)
  local me, out = ns.Me(), {}
  for _, o in pairs(db()) do
    local show = o.st ~= "deleted"
    if filter == "mine" then show = show and (o.req == me or o.asg == me)
    elseif filter == "open" then show = show and o.st == "open"
    elseif filter == "active" then show = show and (o.st == "open" or o.st == "doing") end
    if show then table.insert(out, o) end
  end
  local rank = { open = 1, doing = 2, done = 3, cancel = 4 }
  table.sort(out, function(a, b)
    if rank[a.st] ~= rank[b.st] then return (rank[a.st] or 9) < (rank[b.st] or 9) end
    return a.tu > b.tu
  end)
  return out
end

-- 提示：有人下了我會做的單、我的單被接或完成
function Orders.Notify(old, o)
  if not ns.db.settings.notifyOrders then return end
  local me = ns.Me()
  if not old and o.st == "open" and o.req ~= me then
    local mine = (o.tgt == me) or (o.recipe > 0 and ns.Recipes and ns.Recipes.Knows(me, o.recipe))
      or (ns.Recipes and ns.Recipes.HasProf(me, o.prof))
    if mine then
      ns.Print(("新委託：%s 想要【%s】%s%s　輸入 /tb 查看"):format(ns.Short(o.req), o.prof, o.text, Orders.QtyText(o)))
      if ns.db.settings.orderSound and PlaySound and SOUNDKIT then PlaySound(SOUNDKIT.TELL_MESSAGE or 3081) end
    end
  elseif old and o.req == me and old.st ~= o.st then
    if o.st == "doing" then ns.Print(("你的委託【%s】已由 %s 接單。"):format(o.text, ns.Short(o.asg)))
    elseif o.st == "done" then ns.Print(("你的委託【%s】已完成，記得找 %s 拿貨！"):format(o.text, ns.Short(o.asg))) end
  end
end

-- 清掉 30 天前結束的委託
function Orders.Purge()
  local limit = ns.Now() - KEEP_DAYS * 86400
  for id, o in pairs(db()) do
    if (o.st == "done" or o.st == "cancel" or o.st == "deleted") and o.tu < limit then db()[id] = nil end
  end
end

function Orders.MaxUpdated()
  local m = 0
  for _, o in pairs(db()) do if o.tu > m then m = o.tu end end
  return m
end

-- 名字一律轉成公會名單上的寫法；和發送者是同一人時直接用發送者
local function canon(name, sender)
  if not name then return nil end
  if ns.SamePlayer(name, sender) then return sender end
  return ns.Canon(name) or name
end
local function receive(sender, f, relay)
  local o = Orders.Decode(f)
  if not o then return end
  o.req, o.asg, o.tgt = canon(o.req, sender), canon(o.asg, sender), canon(o.tgt, sender)
  Orders.Apply(o, sender, relay)
end
ns.Comm.Handle("O", function(sender, f) receive(sender, f, false) end)
ns.Comm.Handle("OR", function(sender, f) receive(sender, f, true) end) -- 同步補傳
