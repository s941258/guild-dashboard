-- 天崩助手：公會倉庫紀錄（只給 Guardian 以上的階級）
-- 遊戲內建的倉庫紀錄每頁只留最近幾十筆，舊的會被洗掉。
-- 幹部打開公會倉庫時，這裡把每一頁的存取紀錄和金幣紀錄讀下來，跟之前存的合併，存在自己的存檔（TianBengDB.gbank）。
-- 紀錄只存在幹部自己的電腦，不送給一般成員。要放上網站時，按「匯出到網站」產生一行代碼，貼到網站的幹部專區。
local ADDON, ns = ...
local G = {}
ns.GBank = G

local KEEP_DAYS = 180      -- 紀錄保留天數
local MAX_PER_TAB = 5000   -- 每頁最多保留筆數
local TYPE_ZH = {
  deposit = "存入", withdraw = "取出", move = "移動", repair = "修裝",
  withdrawForTab = "提款買分頁", buyTab = "購買分頁", depositSummary = "存入（彙總）",
}

local function db()
  ns.db.gbank = ns.db.gbank or {}
  local d = ns.db.gbank
  d.tabs = d.tabs or {}     -- [分頁編號或 "M"] = { {ts=, t=, n=, l=, c=, a=, t1=, t2=, s=序號}, ... }（舊→新）
  d.names = d.names or {}   -- [分頁編號] = 分頁名稱
  if not d.seqOK then       -- 0.3.0.test1 存的紀錄沒有序號，補上
    for _, list in pairs(d.tabs) do for _, e in ipairs(list) do if not e.s then d.seq = (d.seq or 0) + 1; e.s = d.seq end end end
    d.seqOK = true
  end
  return d
end

-- 會長決定（2026/12）：Guardian 以上能用。遊戲裡的階級編號 0 = 會長（Black Parade）、1 Sugar daddy、2 Avenger、3 Guardian、4 Power Ranger、5 Rookie
-- 會長以後調整階級順序的話，這裡的數字要跟著改
local MAX_RANK = 3
local function canUse()
  if IsGuildLeader and select(2, pcall(IsGuildLeader)) == true then return true end
  local me = ns.Me and ns.Me()
  local r = me and ns.roster and ns.roster[me]
  if r and r.rankIndex ~= nil then return r.rankIndex <= MAX_RANK end
  -- 公會名單還沒讀到時，直接問遊戲自己的階級
  local ok, _, _, idx = pcall(GetGuildInfo, "player")
  return ok and tonumber(idx) ~= nil and tonumber(idx) <= MAX_RANK
end
G.CanUse = canUse

local function moneyTab() return (tonumber(MAX_GUILDBANK_TABS) or 8) + 1 end

local function money(c)
  c = tonumber(c) or 0
  local g, s, b = math.floor(c / 10000), math.floor(c % 10000 / 100), c % 100
  local t = {}
  if g > 0 then t[#t + 1] = g .. "金" end
  if s > 0 then t[#t + 1] = s .. "銀" end
  if b > 0 or #t == 0 then t[#t + 1] = b .. "銅" end
  return table.concat(t)
end

-- 遊戲給的是「幾年幾月幾天幾小時前」，換成大約的時間（以小時為單位）
local function agoHours(y, mo, d, h)
  return (((tonumber(y) or 0) * 365 + (tonumber(mo) or 0) * 30 + (tonumber(d) or 0)) * 24) + (tonumber(h) or 0)
end
-- 人名有時讀不到（遊戲還沒載入那個名字，例如已經退會的人），先記成 "?"，之後讀到名字再補上
local function key(e) return table.concat({ e.t or "", e.l or "", e.c or "", e.a or "", e.t1 or "", e.t2 or "" }, "|") end
local function sameName(a, b) return a.n == b.n or a.n == "?" or b.n == "?" end
local function same(a, b) return key(a) == key(b) and sameName(a, b) and math.abs((a.ts or 0) - (b.ts or 0)) <= 2 * 3600 end

-- 0.3.0.test4 以前的版本，同一筆有時記成兩筆（一筆有名字、一筆是 "?"），把 "?" 那筆拿掉（一對一配對）
local function dedupeUnknown(d)
  local removed = 0
  for _, list in pairs(d.tabs) do
    local taken, drop = {}, {}
    for i, e in ipairs(list) do
      if e.n == "?" then
        for j, o in ipairs(list) do
          if j ~= i and o.n ~= "?" and not taken[j] and key(o) == key(e) and math.abs((o.ts or 0) - (e.ts or 0)) <= 2 * 3600 then
            taken[j] = true; drop[i] = true; break
          end
        end
      end
    end
    for i = #list, 1, -1 do if drop[i] then table.remove(list, i); removed = removed + 1 end end
  end
  return removed
end


-- 讀一頁目前的紀錄，回傳由舊到新的清單
local function readTab(tab)
  local now, list = ns.Now(), {}
  if tab == "M" then
    local ok, n = pcall(GetNumGuildBankMoneyTransactions)
    if not ok or not n then return nil end
    for i = 1, n do
      local ok2, t, name, amount, y, mo, d, h = pcall(GetGuildBankMoneyTransaction, i)
      if ok2 and t then
        local ah = agoHours(y, mo, d, h)
        list[#list + 1] = { i = i, ah = ah, ts = now - ah * 3600, t = t, n = name or "?", a = amount }
      end
    end
  else
    local ok, n = pcall(GetNumGuildBankTransactions, tab)
    if not ok or not n then return nil end
    for i = 1, n do
      local ok2, t, name, link, count, t1, t2, y, mo, d, h = pcall(GetGuildBankTransaction, tab, i)
      if ok2 and t and t ~= "move" then   -- 分頁之間的移動不記（會長決定只記進出）
        local ah = agoHours(y, mo, d, h)
        list[#list + 1] = { i = i, ah = ah, ts = now - ah * 3600, t = t, n = name or "?", l = link, c = count, t1 = t1, t2 = t2 }
      end
    end
  end
  -- 判斷遊戲給的順序：第 1 筆比最後一筆新，就是「新→舊」，要反過來
  local d = db()
  d.order = d.order or {}
  local kind = (tab == "M") and "M" or "I"
  if #list >= 2 and list[1].ah ~= list[#list].ah then d.order[kind] = list[1].ah < list[#list].ah end
  if d.order[kind] ~= false then
    local r = {}
    for i = #list, 1, -1 do r[#r + 1] = list[i] end
    list = r
  end
  for _, e in ipairs(list) do e.i = nil; e.ah = nil end
  return list
end

-- 合併：找出舊紀錄的尾巴和這次讀到的開頭重疊的部分，只加上新的
local function merge(tab, fresh)
  local d = db()
  local old = d.tabs[tab] or {}
  d.tabs[tab] = old
  local best = 0
  for k = math.min(#old, #fresh), 1, -1 do
    local ok = true
    for j = 1, k do
      if not same(old[#old - k + j], fresh[j]) then ok = false; break end
    end
    if ok then best = k; break end
  end
  for j = 1, best do
    local o = old[#old - best + j]
    if o.n == "?" and fresh[j].n ~= "?" then
      o.n = fresh[j].n
      d.seq = (d.seq or 0) + 1; o.s = d.seq   -- 補上名字的也算新的，下次「匯出到網站（新的）」會一起送出
    end
  end
  local added = 0
  for j = best + 1, #fresh do
    d.seq = (d.seq or 0) + 1
    fresh[j].s = d.seq
    old[#old + 1] = fresh[j]; added = added + 1
  end
  -- 清掉太舊或太多的
  local cut = ns.Now() - KEEP_DAYS * 86400
  while #old > 0 and ((old[1].ts or 0) < cut or #old > MAX_PER_TAB) do table.remove(old, 1) end
  return added, (best == 0 and #old > #fresh and #fresh > 0)
end

-- ---------- 打開倉庫時依序讀每一頁 ----------
local queue, busy, scanAdded, scanGap = {}, false, 0, false
local function finish()
  busy = false
  local d = db()
  d.last = ns.Now(); d.by = ns.Me and ns.Me()
  d.scans = (d.scans or 0) + 1
  ns.Print(("公會倉庫紀錄已更新：新增 %d 筆（共 %d 筆）。輸入 /tb 倉庫 查看。%s"):format(scanAdded, G.Count(),
    scanGap and "|cffff9933有一頁的舊紀錄和這次讀到的接不上，中間可能漏了一些（太久沒打開倉庫）。|r" or ""))
  if G.frame and G.frame:IsShown() and G.frame.mode ~= "export" then G.Fill() end
end
local function step()
  local tab = table.remove(queue, 1)
  if not tab then finish(); return end
  pcall(QueryGuildBankLog, tab == "M" and moneyTab() or tab)
  -- 等伺服器回傳（GUILDBANKLOG_UPDATE）；沒反應就 1.5 秒後照讀
  G.waiting = tab
  C_Timer.After(1.5, function() if G.waiting == tab then G.ReadWaiting() end end)
end
function G.ReadWaiting()
  local tab = G.waiting
  if not tab then return end
  G.waiting = nil
  local fresh = readTab(tab)
  if fresh then
    local a, gap = merge(tab, fresh)
    scanAdded = scanAdded + a
    if gap then scanGap = true end
    -- 有讀不到的人名時，等 2 秒再讀一次這一頁（遊戲通常這時候已經載入名字）
    local unknown = false
    for _, e in ipairs(fresh) do if e.n == "?" then unknown = true; break end end
    G.retried = G.retried or {}
    if unknown and not G.retried[tab] then
      G.retried[tab] = true
      table.insert(queue, 1, tab)
      C_Timer.After(2, step)
      return
    end
    ns.Debug(("倉庫紀錄 %s：讀到 %d 筆，新增 %d"):format(tostring(tab), #fresh, a))
  else
    ns.Debug("倉庫紀錄 " .. tostring(tab) .. "：讀不到")
  end
  C_Timer.After(0.3, step)
end

local function cleanOld()
  local d = db()
  if d.dedupOK and d.moveOK then return end
  local n = 0
  if not d.dedupOK then d.dedupOK = true; n = dedupeUnknown(d) end
  if not d.moveOK then   -- 0.3.0.test6 以前會記分頁之間的移動，拿掉
    d.moveOK = true
    for _, list in pairs(d.tabs) do for i = #list, 1, -1 do if list[i].t == "move" then table.remove(list, i); n = n + 1 end end end
  end
  if n > 0 then ns.Print(("整理了舊版留下的倉庫紀錄 %d 筆（人名讀不到的重複紀錄、分頁之間的移動）。"):format(n)) end
end
G.CleanOld = cleanOld

function G.Scan()
  if busy then return end
  if not canUse() then return end
  cleanOld()
  local ok, n = pcall(GetNumGuildBankTabs)
  if not ok or not n then ns.Debug("讀不到公會倉庫分頁數"); return end
  local d = db()
  queue = {}
  for tab = 1, n do
    queue[#queue + 1] = tab
    local okN, name = pcall(GetGuildBankTabInfo, tab)
    if okN and name then d.names[tab] = name end
  end
  queue[#queue + 1] = "M"
  busy, scanAdded, scanGap = true, 0, false
  G.retried = {}
  C_Timer.After(0.5, step)
end

-- 事件：舊版用 GUILDBANKFRAME_OPENED，新版用 PLAYER_INTERACTION_MANAGER_FRAME_SHOW
local ev = CreateFrame("Frame")
for _, e in ipairs({ "GUILDBANKFRAME_OPENED", "PLAYER_INTERACTION_MANAGER_FRAME_SHOW", "GUILDBANKLOG_UPDATE" }) do
  pcall(ev.RegisterEvent, ev, e)
end
ev:SetScript("OnEvent", function(_, e, arg)
  local ok, err = pcall(function()
    if e == "GUILDBANKFRAME_OPENED" then
      G.Scan()
    elseif e == "PLAYER_INTERACTION_MANAGER_FRAME_SHOW" then
      local gb = Enum and Enum.PlayerInteractionType and Enum.PlayerInteractionType.GuildBanker
      if arg ~= nil and arg == gb then G.Scan() end
    elseif e == "GUILDBANKLOG_UPDATE" then
      if G.waiting then C_Timer.After(0.2, G.ReadWaiting) end
    end
  end)
  if not ok then ns.Debug("倉庫紀錄錯誤：" .. tostring(err)) end
end)

-- ---------- 查看 ----------
function G.Count()
  local n = 0
  for _, list in pairs(db().tabs) do n = n + #list end
  return n
end

function G.Text()
  local d = db()
  local all = {}
  for tab, list in pairs(d.tabs) do
    for i, e in ipairs(list) do all[#all + 1] = { tab = tab, e = e, i = i } end
  end
  table.sort(all, function(a, b)
    if (a.e.ts or 0) ~= (b.e.ts or 0) then return (a.e.ts or 0) > (b.e.ts or 0) end
    if a.tab == b.tab then return a.i > b.i end
    return tostring(a.tab) < tostring(b.tab)
  end)
  local lines = {
    ("天崩助手 公會倉庫紀錄 v%s　匯出 %s　共 %d 筆　最後更新 %s（%s）"):format(ns.VERSION, date("%Y-%m-%d %H:%M"), #all,
      d.last and date("%m/%d %H:%M", d.last) or "還沒有", d.by and ns.Short(d.by) or "-"),
    "時間是遊戲給的「幾小時前」換算的，誤差約 1 小時。",
    "",
  }
  -- 買分頁時遊戲會記兩筆（提款買分頁＋購買分頁），顯示時只留「購買分頁」
  local hide = {}
  for _, x in ipairs(all) do
    if x.tab == "M" and x.e.t == "withdrawForTab" then
      for _, y in ipairs(all) do
        if y.tab == "M" and y.e.t == "buyTab" and y.e.n == x.e.n and y.e.a == x.e.a and math.abs((y.e.ts or 0) - (x.e.ts or 0)) <= 7200 then hide[x] = true; break end
      end
    end
  end
  for _, x in ipairs(all) do
    if not hide[x] then
    local e = x.e
    local where
    if x.tab == "M" then where = "金幣" else where = "第" .. x.tab .. "頁" .. (d.names[x.tab] and ("「" .. d.names[x.tab] .. "」") or "") end
    local what
    if x.tab == "M" then
      what = money(e.a)
    else
      local name = e.l and e.l:match("%[(.-)%]") or tostring(e.l or "?")
      what = name .. " ×" .. tostring(e.c or 1)
    end
    lines[#lines + 1] = ("%s　%s　%s　%s　%s"):format(date("%m/%d %H時", e.ts or 0), (e.n == "?" or not e.n) and "（名字讀不到）" or ns.Short(e.n), TYPE_ZH[e.t] or tostring(e.t), what, where)
    end
  end
  if #all == 0 then lines[#lines + 1] = "還沒有紀錄。到銀行打開公會倉庫，插件會自動讀取。" end
  return table.concat(lines, "\n")
end

function G.Show()
  if not canUse() then ns.Print("公會倉庫紀錄只有 Guardian 以上的階級能看。"); return end
  cleanOld()
  if not G.frame then
    local f = CreateFrame("Frame", "TianBengGBankFrame", UIParent, "BasicFrameTemplateWithInset")
    f:SetSize(620, 460); f:SetPoint("CENTER"); f:SetFrameStrata("DIALOG")
    f:SetMovable(true); f:EnableMouse(true); f:RegisterForDrag("LeftButton")
    f:SetScript("OnDragStart", f.StartMoving); f:SetScript("OnDragStop", f.StopMovingOrSizing)
    tinsert(UISpecialFrames, "TianBengGBankFrame")
    local hasTitle = type(f.TitleText) == "table"
    local title = hasTitle and f.TitleText or f:CreateFontString(nil, "OVERLAY", "GameFontNormal")
    if not hasTitle then title:SetPoint("TOP", 0, -5) end
    title:SetText("|cffe8b84a公會倉庫紀錄（幹部用）|r")
    local tip = f:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    tip:SetPoint("TOPLEFT", 14, -32); tip:SetPoint("RIGHT", f, "RIGHT", -14, 0); tip:SetJustifyH("LEFT")
    tip:SetText("每次打開公會倉庫會自動更新。按「全選」再 Ctrl+C 可以複製。")
    f.tip = tip
    local scroll = CreateFrame("ScrollFrame", nil, f, "UIPanelScrollFrameTemplate")
    scroll:SetPoint("TOPLEFT", 14, -54); scroll:SetPoint("BOTTOMRIGHT", -34, 40)
    local box = CreateFrame("EditBox", nil, scroll)
    box:SetMultiLine(true); box:SetAutoFocus(false); box:SetFontObject("ChatFontNormal")
    box:SetWidth(560); box:SetMaxLetters(0)
    box:SetScript("OnEscapePressed", function(self) self:ClearFocus(); f:Hide() end)
    box:SetScript("OnTextChanged", function(self, user) if user then self:SetText(f.text or "") end end)
    scroll:SetScrollChild(box)
    local sel = CreateFrame("Button", nil, f, "UIPanelButtonTemplate")
    sel:SetSize(80, 22); sel:SetPoint("BOTTOMRIGHT", -14, 12); sel:SetText("全選")
    sel:SetScript("OnClick", function() box:SetFocus(); box:HighlightText() end)
    local exNew = CreateFrame("Button", nil, f, "UIPanelButtonTemplate")
    exNew:SetSize(150, 22); exNew:SetPoint("BOTTOMLEFT", 14, 12); exNew:SetText("匯出到網站（新的）")
    exNew:SetScript("OnClick", function() G.ShowExport(false) end)
    local exAll = CreateFrame("Button", nil, f, "UIPanelButtonTemplate")
    exAll:SetSize(100, 22); exAll:SetPoint("LEFT", exNew, "RIGHT", 6, 0); exAll:SetText("匯出全部")
    exAll:SetScript("OnClick", function() G.ShowExport(true) end)
    local back = CreateFrame("Button", nil, f, "UIPanelButtonTemplate")
    back:SetSize(90, 22); back:SetPoint("LEFT", exAll, "RIGHT", 6, 0); back:SetText("看紀錄")
    back:SetScript("OnClick", function() G.Fill() end)
    f.box = box
    G.frame = f
  end
  G.frame:Show()
  G.Fill()
end
function G.Fill()
  if not G.frame then return end
  G.frame.mode = "log"
  if G.frame.tip then G.frame.tip:SetText("每次打開公會倉庫會自動更新。按「全選」再 Ctrl+C 可以複製。") end
  G.frame.text = G.Text()
  G.frame.box:SetText(G.frame.text)
end

-- ---------- 匯出到網站：一行代碼，貼到網站幹部專區 ----------
-- 格式：TB1:<檢查碼>:<base64>；內容一行一筆，欄位用 tab 分隔
local B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local function b64(data)
  local out, n = {}, #data
  for i = 1, n, 3 do
    local a, b, c = data:byte(i, i + 2)
    local v = a * 65536 + (b or 0) * 256 + (c or 0)
    local c1, c2, c3, c4 = math.floor(v / 262144) % 64, math.floor(v / 4096) % 64, math.floor(v / 64) % 64, v % 64
    out[#out + 1] = B64:sub(c1 + 1, c1 + 1) .. B64:sub(c2 + 1, c2 + 1) .. (b and B64:sub(c3 + 1, c3 + 1) or "=") .. (c and B64:sub(c4 + 1, c4 + 1) or "=")
  end
  return table.concat(out)
end
local function adler(data)
  local a, b = 1, 0
  for i = 1, #data do a = (a + data:byte(i)) % 65521; b = (b + a) % 65521 end
  return ("%08x"):format(b * 65536 + a)
end
G.b64, G.adler = b64, adler

local function clean(v) return (tostring(v == nil and "" or v):gsub("[\t\r\n]", " ")) end
function G.ExportCode(all)
  local d = db()
  local since = all and 0 or (d.expSeq or 0)
  local guild = select(2, pcall(GetGuildInfo, "player"))
  local rows = { table.concat({ "TB1", clean(guild), clean(ns.Me and ns.Me()), ns.Now(), ns.VERSION }, "\t") }
  local n, top = 0, d.seq or 0
  for tab, name in pairs(d.names) do rows[#rows + 1] = table.concat({ "N", tab, clean(name) }, "\t") end
  for tab, list in pairs(d.tabs) do
    for _, e in ipairs(list) do
      if (e.s or 0) > since or (all and true) then
        local id = e.l and tonumber(e.l:match("|Hitem:(%d+)")) or ""
        local iname = e.l and e.l:match("%[(.-)%]") or ""
        rows[#rows + 1] = table.concat({ "E", tab, clean(e.t), clean(e.n), id, clean(iname), clean(e.c), clean(e.t1), clean(e.t2), clean(e.a), math.floor(e.ts or 0) }, "\t")
        n = n + 1
      end
    end
  end
  d.expSeq = top
  d.expAt = ns.Now()
  local body = table.concat(rows, "\n")
  return "TB1:" .. adler(body) .. ":" .. b64(body), n
end

function G.ShowExport(all)
  if not canUse() then return end
  G.Show()
  local code, n = G.ExportCode(all)
  local f = G.frame
  f.mode = "export"
  f.tip:SetText(n > 0 and ("匯出 %d 筆。按「全選」再 Ctrl+C 複製，貼到網站「幹部專區」→「貼上代碼」。"):format(n)
    or "沒有新的紀錄可以匯出（上次匯出之後沒有新增）。要重傳全部請按「匯出全部」。")
  f.text = n > 0 and code or ""
  f.box:SetText(f.text)
  f.box:SetFocus(); f.box:HighlightText()
end

-- /tb 倉庫 檢查：看永恆版有沒有這些介面（測試用）
function G.Diagnose()
  local function has(f) return type(_G[f]) == "function" and "有" or "|cffff5555無|r" end
  ns.Print(("倉庫介面：分頁數 %s、讀取紀錄 %s、物品紀錄 %s／%s、金幣紀錄 %s／%s、分頁資訊 %s"):format(
    has("GetNumGuildBankTabs"), has("QueryGuildBankLog"), has("GetNumGuildBankTransactions"), has("GetGuildBankTransaction"),
    has("GetNumGuildBankMoneyTransactions"), has("GetGuildBankMoneyTransaction"), has("GetGuildBankTabInfo")))
  local gb = Enum and Enum.PlayerInteractionType and Enum.PlayerInteractionType.GuildBanker
  local d = db()
  ns.Print(("  金幣紀錄分頁 %d；新介面編號 %s；我%s幹部；已存 %d 筆、掃描 %d 次；順序判斷：%s"):format(moneyTab(), tostring(gb),
    canUse() and "是" or "不是", G.Count(), d.scans or 0, (function()
      local o = d.order or {}
      local function z(v) return v == nil and "未知" or (v and "新→舊" or "舊→新") end
      return "物品 " .. z(o.I) .. "、金幣 " .. z(o.M)
    end)()))
end

function G.Command(arg)
  arg = arg or ""
  if arg == "檢查" or arg == "check" then G.Diagnose()
  elseif arg == "更新" or arg == "scan" then G.Scan()
  elseif arg == "匯出" or arg == "export" then G.ShowExport(false)
  elseif arg == "匯出全部" or arg == "exportall" then G.ShowExport(true)
  else G.Show() end
end
