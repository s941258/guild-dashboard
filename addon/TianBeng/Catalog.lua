-- 天崩助手：完整配方目錄
-- 打開專業視窗時，遊戲會列出這個專業的全部配方（包括還沒學的）。把整份清單記下來並分享給公會，
-- 名冊就能顯示「已有人會／還沒人會」和每個專業的進度。
-- ns.db.catalog[專業] = { tu = 時間, by = 誰掃的, cats = { 分類名稱 }, list = { { 配方, 分類序號, 需求技能, 名稱 }, ... } }
local ADDON, ns = ...
local Catalog = {}
ns.Catalog = Catalog

-- 名冊左邊固定列出的專業（沒人學的也列，顯示「沒人學」）
Catalog.ALL = { "急救", "烹飪", "釣魚", "採礦", "草藥學", "剝皮", "鍊金術", "鍛造", "附魔", "工程學", "製皮", "裁縫" }

local MAX = 800
local function db()
  ns.db.catalog = ns.db.catalog or {}
  return ns.db.catalog
end

-- 配方資料裡的「需求技能」欄位，永恆版叫什麼不確定，依序試這些名稱
local SKILL_FIELDS = { "requiredSkillRank", "skillRequired", "requiredSkill", "minSkillRank", "minSkillLevel", "learnSkill", "skillLevel" }
local function skillOf(info)
  for _, k in ipairs(SKILL_FIELDS) do
    local v = info[k]
    if type(v) == "number" and v > 0 and v < 1000 then return v end
  end
  return 0
end

local catNames = {}
local function catName(catID)
  if not catID then return "其他" end
  if catNames[catID] then return catNames[catID] end
  local T, name = C_TradeSkillUI, nil
  if T and T.GetCategoryInfo then
    local ok, c = pcall(T.GetCategoryInfo, catID)
    if ok and type(c) == "table" then name = c.name end
  end
  name = (type(name) == "string" and name ~= "") and name or "其他"
  catNames[catID] = name
  return name
end

local function clean(s)
  return (tostring(s or ""):gsub("[%^~\t\r\n]", " "))
end

-- 掃描時呼叫：infos = { [配方] = GetRecipeInfo 的結果 }（全部，包括未學）
-- 傳回 true 表示目錄有變動（已存並廣播）
function Catalog.Capture(prof, infos)
  if not prof or prof == "" then return false end
  local cats, catIdx, list = {}, {}, {}
  local ids = {}
  for id in pairs(infos) do ids[#ids + 1] = id end
  table.sort(ids)
  for _, id in ipairs(ids) do
    local info = infos[id]
    local cn = catName(info.categoryID)
    if not catIdx[cn] then cats[#cats + 1] = cn; catIdx[cn] = #cats end
    list[#list + 1] = { id, catIdx[cn], skillOf(info), clean(info.name) }
    if #list >= MAX then break end
  end
  if #list == 0 then return false end
  local old = db()[prof]
  local changed = not old or #old.list ~= #list
  if not changed then
    for i, e in ipairs(list) do
      local o = old.list[i]
      if not o or o[1] ~= e[1] or o[2] ~= e[2] or o[3] ~= e[3] then changed = true; break end
    end
    if not changed and #old.cats ~= #cats then changed = true end
  end
  if not changed then return false end
  db()[prof] = { tu = ns.Now(), by = ns.Me(), cats = cats, list = list }
  ns.Debug(("配方目錄 %s：共 %d 個配方，%d 個分類（已分享）"):format(prof, #list, #cats))
  Catalog.Send(prof)
  return true
end

-- ---------- 分享 ----------
function Catalog.Send(prof, channel, target)
  local c = db()[prof]
  if not c then return end
  local entries = {}
  for i, e in ipairs(c.list) do entries[i] = e[1] .. "~" .. e[2] .. "~" .. e[3] .. "~" .. e[4] end
  ns.Comm.Send("CT", { prof, c.tu, c.by or "", table.concat(c.cats, "^"), table.concat(entries, "^") }, channel, target)
end

ns.Comm.Handle("CT", function(sender, f)
  local prof, tu = ns.Clean(f[1], 30), tonumber(f[2]) or 0
  if prof == "" or tu <= 0 or tu > ns.Now() + 300 then return end
  local old = db()[prof]
  if old and old.tu >= tu then return end
  local cats = {}
  for cn in (f[4] or ""):gmatch("[^%^]+") do cats[#cats + 1] = cn end
  local list = {}
  for entry in (f[5] or ""):gmatch("[^%^]+") do
    local id, ci, sk, name = entry:match("^(%d+)~(%d+)~(%d+)~(.*)$")
    id, ci, sk = tonumber(id), tonumber(ci), tonumber(sk)
    if id and ci and cats[ci] then list[#list + 1] = { id, ci, sk or 0, name or "" } end
    if #list >= MAX then break end
  end
  if #list == 0 then return end
  db()[prof] = { tu = tu, by = ns.Canon(f[3]) or sender, cats = cats, list = list }
  ns.Debug(("收到 %s 的配方目錄：%s %d 個"):format(ns.Short(sender), prof, #list))
  if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
end)

-- 上線同步：告訴別人我有哪些專業的目錄、是什麼時候的
function Catalog.Digest()
  local parts = {}
  for prof, c in pairs(db()) do parts[#parts + 1] = prof .. ":" .. c.tu end
  return table.concat(parts, ",")
end

-- 回應上線者：比他新的、或他沒有的專業目錄，密語補給他
function Catalog.SendNewer(requester, digest)
  local theirs = {}
  for prof, tu in (digest or ""):gmatch("([^,:]+):(%d+)") do theirs[prof] = tonumber(tu) end
  local n = 0
  for prof, c in pairs(db()) do
    if not theirs[prof] or theirs[prof] < c.tu then
      Catalog.Send(prof, "WHISPER", requester)
      n = n + 1
    end
  end
  return n
end

-- ---------- 名冊用的資料 ----------
-- 傳回 entries（依專業、分類、需求技能、名稱排序）與 stats[專業] = { known = 已有人會, total = 全部 }
-- mode：nil = 全部、"known" = 已有人會、"unknown" = 還沒人會
function Catalog.Browse(query, profFilter, mode)
  local q = (query or ""):lower()
  -- 誰會哪些配方（只算現任成員）
  local crafters, knownProf = {}, {}
  for owner, c in pairs(ns.db.recipes) do
    if ns.Recipes.IsMember(owner) then
      for prof, p in pairs(c.profs) do
        for _, id in ipairs(p.ids) do
          crafters[id] = crafters[id] or {}
          table.insert(crafters[id], { owner = owner, r = p.r })
          knownProf[id] = prof
        end
      end
    end
  end
  local entries, stats, seen = {}, {}, {}
  local function add(prof, id, cat, skill, name)
    seen[id] = true
    local cs = crafters[id] or {}
    local st = stats[prof] or { known = 0, total = 0 }
    stats[prof] = st
    st.total = st.total + 1
    if #cs > 0 then st.known = st.known + 1 end
    if profFilter and profFilter ~= prof then return end
    if mode == "known" and #cs == 0 then return end
    if mode == "unknown" and #cs > 0 then return end
    if name == "" then name = ns.Recipes.Name(id) end
    if q ~= "" and not name:lower():find(q, 1, true) then return end
    table.sort(cs, function(a, b)
      local oa, ob = ns.IsOnline(a.owner), ns.IsOnline(b.owner)
      if oa ~= ob then return oa end
      return a.r > b.r
    end)
    entries[#entries + 1] = { id = id, prof = prof, cat = cat, skill = skill, name = name, crafters = cs }
  end
  for prof, c in pairs(db()) do
    for _, e in ipairs(c.list) do add(prof, e[1], c.cats[e[2]] or "其他", e[3] or 0, e[4] or "") end
  end
  -- 有人會、但還沒有目錄的配方（還沒人用新版掃描過那個專業）
  for id, prof in pairs(knownProf) do
    if not seen[id] then add(prof, id, "其他", 0, "") end
  end
  table.sort(entries, function(a, b)
    if a.prof ~= b.prof then return a.prof < b.prof end
    if a.cat ~= b.cat then return a.cat < b.cat end
    if a.skill ~= b.skill then return a.skill < b.skill end
    return a.name < b.name
  end)
  return entries, stats
end

-- 這個專業有沒有完整目錄
function Catalog.Has(prof) return db()[prof] ~= nil end

-- /tb recipeinfo：把遊戲給的配方資料欄位印出來（找需求技能欄位用）
function Catalog.Diagnose()
  local T = C_TradeSkillUI
  if not (T and T.GetAllRecipeIDs and T.GetRecipeInfo) then ns.Print("讀不到專業介面。") return end
  local ids = T.GetAllRecipeIDs() or {}
  if #ids == 0 then ns.Print("請先打開一個專業視窗再輸入這個指令。") return end
  local shownLearned, shownNot, learned, notLearned = false, false, 0, 0
  for _, id in ipairs(ids) do
    local ok, info = pcall(T.GetRecipeInfo, id)
    if ok and type(info) == "table" then
      if info.learned then learned = learned + 1 else notLearned = notLearned + 1 end
      if (info.learned and not shownLearned) or (not info.learned and not shownNot) then
        if info.learned then shownLearned = true else shownNot = true end
        local parts = {}
        for k, v in pairs(info) do
          if type(v) ~= "table" and type(v) ~= "function" then parts[#parts + 1] = k .. "=" .. tostring(v) end
        end
        table.sort(parts)
        ns.Print((info.learned and "【已學】" or "【未學】") .. table.concat(parts, " "))
      end
    end
  end
  ns.Print(("這個專業共 %d 個配方：已學 %d、未學 %d"):format(#ids, learned, notLearned))
end
