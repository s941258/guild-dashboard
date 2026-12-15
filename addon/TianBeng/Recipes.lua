-- 天崩助手：專業名冊（打開專業視窗時自動掃描，並同步給公會）
local ADDON, ns = ...
local Recipes = {}
ns.Recipes = Recipes

local nameCache = {}
function Recipes.Name(id)
  id = tonumber(id)
  if not id then return "?" end
  if nameCache[id] then return nameCache[id] end
  local name
  if C_Spell and C_Spell.GetSpellName then name = C_Spell.GetSpellName(id)
  elseif GetSpellInfo then name = GetSpellInfo(id) end
  if name then nameCache[id] = name end
  return name or ("配方 #" .. id)
end

local function store() return ns.db.recipes end

-- 只算目前還在公會的人（公會名單還沒載入時全部都算，自己一定算）
local function member(owner)
  if not next(ns.roster) then return true end
  return ns.InGuild(owner) or ns.SamePlayer(owner, ns.Me())
end
Recipes.IsMember = member


-- 存一個專業（owner 的 prof），tu 較新才覆蓋
function Recipes.Store(owner, prof, r, m, tu, ids)
  local c = store()[owner]
  if not c then c = { profs = {} }; store()[owner] = c end
  local p = c.profs[prof]
  if p and p.tu >= tu then return false end
  c.profs[prof] = { r = r, m = m, tu = tu, ids = ids }
  if ns.UI and ns.UI.Refresh then ns.UI.Refresh() end
  return true
end

function Recipes.Knows(owner, recipeID)
  local c = store()[ns.Canon(owner) or ""]
  if not c then return false end
  for _, p in pairs(c.profs) do
    for _, id in ipairs(p.ids) do if id == recipeID then return true end end
  end
  return false
end

function Recipes.HasProf(owner, prof)
  local c = store()[ns.Canon(owner) or ""]
  return c ~= nil and c.profs[prof] ~= nil
end

local function encode(owner, prof, p)
  local ids = {}
  for i, id in ipairs(p.ids) do ids[i] = id end
  return { owner, prof, p.r, p.m, p.tu, table.concat(ids, ",") }
end
Recipes.Encode = encode

local function decode(f)
  local owner, prof = ns.Canon(f[1]), ns.Clean(f[2], 30)
  local r, m, tu = tonumber(f[3]) or 0, tonumber(f[4]) or 0, tonumber(f[5]) or 0
  if not owner or prof == "" then return nil end
  local ids = {}
  for id in (f[6] or ""):gmatch("%d+") do
    if #ids >= 600 then break end
    table.insert(ids, tonumber(id))
  end
  return owner, prof, r, m, tu, ids
end

function Recipes.Broadcast(owner, prof, channel, target, kind)
  local c = store()[owner]
  local p = c and c.profs[prof]
  if p then ns.Comm.Send(kind or "R", encode(owner, prof, p), channel, target) end
end

-- ---------- 掃描自己的專業視窗（永恆版使用新版 C_TradeSkillUI） ----------
local function viewingOwn()
  local T = C_TradeSkillUI
  if not T then return false end
  local function yes(fn) return fn and select(2, pcall(fn)) == true end
  if yes(T.IsTradeSkillLinked) or yes(T.IsTradeSkillGuild) or yes(T.IsNPCCrafting) then return false end
  return true
end

function Recipes.Scan()
  local T = C_TradeSkillUI
  if not (T and T.GetAllRecipeIDs and T.GetRecipeInfo) then return end
  if T.IsTradeSkillReady and not T.IsTradeSkillReady() then return end
  if not viewingOwn() then return end
  local base = T.GetBaseProfessionInfo and select(2, pcall(T.GetBaseProfessionInfo))
  local child = T.GetChildProfessionInfo and select(2, pcall(T.GetChildProfessionInfo))
  if type(base) ~= "table" then base = nil end
  if type(child) ~= "table" then child = nil end
  local info = base or child
  if not info or not info.professionName or info.professionName == "" then
    ns.Debug("讀不到專業名稱，略過掃描")
    return
  end
  if child and (child.skillLevel or 0) > (info.skillLevel or 0) then
    info = { professionName = info.professionName, skillLevel = child.skillLevel, maxSkillLevel = child.maxSkillLevel }
  end
  local ids, all = {}, {}
  for _, id in ipairs(T.GetAllRecipeIDs() or {}) do
    local ok, r = pcall(T.GetRecipeInfo, id)
    if ok and type(r) == "table" then
      all[id] = r
      if r.name then nameCache[id] = r.name end
      if r.learned then table.insert(ids, id) end
    end
  end
  table.sort(ids)
  -- 完整配方目錄（包括還沒學的）
  if ns.Catalog then pcall(ns.Catalog.Capture, info.professionName, all) end
  -- 順便記下每個配方的材料與成品（給委託單算成本用）
  if ns.Prices then
    local got = 0
    for _, id in ipairs(ids) do if ns.Prices.Capture(id) then got = got + 1 end end
    ns.Debug(("記下 %d/%d 個配方的材料"):format(got, #ids))
  end
  local me, prof = ns.Me(), info.professionName
  local old = store()[me] and store()[me].profs[prof]
  local changed = not old or old.r ~= info.skillLevel or old.m ~= info.maxSkillLevel or #old.ids ~= #ids
  if not changed then
    for i, id in ipairs(ids) do if old.ids[i] ~= id then changed = true; break end end
  end
  ns.Debug(("掃描 %s：%d 個已學配方%s"):format(prof, #ids, changed and "（有變動，已同步）" or "（沒有變動）"))
  if changed then
    Recipes.Store(me, prof, info.skillLevel or 0, info.maxSkillLevel or 0, ns.Now(), ids)
    Recipes.Broadcast(me, prof)
    ns.Debug(("已更新 %s：%d 個配方"):format(prof, #ids))
  end
end

local scanPending = false
local function scanSoon()
  if scanPending then return end
  scanPending = true
  C_Timer.After(1, function() scanPending = false; Recipes.Scan() end)
end
ns.On("TRADE_SKILL_SHOW", scanSoon)
-- 永恆版的專業視窗：視窗一打開就掃描（不只靠事件）
local hooked = {}
local function hookFrames()
  for _, name in ipairs({ "ProfessionsFrame", "TradeSkillFrame", "CraftFrame" }) do
    local f = _G[name]
    if f and not hooked[name] and f.HookScript then
      f:HookScript("OnShow", scanSoon)
      hooked[name] = true
    end
  end
end
ns.On("ADDON_LOADED", hookFrames)
ns.On("PLAYER_LOGIN", hookFrames)

-- ---------- 不開視窗也能讀：專業名稱與技能點數 ----------
local PROF_NAMES = {
  ["附魔"] = true, ["裁縫"] = true, ["鍛造"] = true, ["製皮"] = true, ["工程學"] = true, ["鍊金術"] = true, ["煉金術"] = true,
  ["珠寶設計"] = true, ["銘文學"] = true, ["草藥學"] = true, ["採礦"] = true, ["剝皮"] = true, ["烹飪"] = true, ["急救"] = true, ["釣魚"] = true,
  ["Enchanting"] = true, ["Tailoring"] = true, ["Blacksmithing"] = true, ["Leatherworking"] = true, ["Engineering"] = true, ["Alchemy"] = true,
  ["Jewelcrafting"] = true, ["Inscription"] = true, ["Herbalism"] = true, ["Mining"] = true, ["Skinning"] = true, ["Cooking"] = true,
  ["First Aid"] = true, ["Fishing"] = true,
}
local function readSkills()
  local out = {}
  if GetProfessions and GetProfessionInfo then
    for _, idx in ipairs({ GetProfessions() }) do
      if idx then
        local name, _, rank, max = GetProfessionInfo(idx)
        if name then out[name] = { rank or 0, max or 0 } end
      end
    end
  end
  if next(out) == nil and GetNumSkillLines and GetSkillLineInfo then
    for i = 1, GetNumSkillLines() do
      local name, isHeader, _, rank, _, _, max = GetSkillLineInfo(i)
      if name and not isHeader and PROF_NAMES[name] then out[name] = { rank or 0, max or 0 } end
    end
  end
  return out
end
Recipes._readSkills = readSkills

function Recipes.ScanSkills(force)
  local me = ns.Me()
  if not me then return end
  local c = store()[me]
  for name, v in pairs(readSkills()) do
    local p = c and c.profs[name]
    if force or not p or p.r ~= v[1] or p.m ~= v[2] then
      local ids = p and p.ids or {}
      Recipes.Store(me, name, v[1], v[2], ns.Now(), ids)
      Recipes.Broadcast(me, name)
      c = store()[me]
      ns.Debug(("技能點數 %s：%d/%d"):format(name, v[1], v[2]))
    end
  end
end
ns.On("PLAYER_LOGIN", function() C_Timer.After(8, function() Recipes.ScanSkills() end) end)
ns.On("SKILL_LINES_CHANGED", function()
  if Recipes._skillTimer then return end
  Recipes._skillTimer = true
  C_Timer.After(5, function() Recipes._skillTimer = nil; Recipes.ScanSkills() end)
end)
ns.On("TRADE_SKILL_LIST_UPDATE", scanSoon)
ns.On("TRADE_SKILL_DATA_SOURCE_CHANGED", scanSoon)

-- 學會新配方：先記下來，播報，下次開視窗再完整掃描
ns.On("NEW_RECIPE_LEARNED", function(recipeID)
  recipeID = tonumber(recipeID)
  if not recipeID then return end
  local me = ns.Me()
  local prof
  if C_TradeSkillUI and C_TradeSkillUI.GetTradeSkillLineForRecipe then
    -- 回傳：skillLineID, skillLineName, parentSkillLineID, parentSkillLineName
    local ok, _, lineName, _, parentName = pcall(C_TradeSkillUI.GetTradeSkillLineForRecipe, recipeID)
    if ok then prof = parentName or lineName end
  end
  local c = store()[me]
  local p = prof and c and c.profs[prof]
  if p and not Recipes.Knows(me, recipeID) then
    local ids = {}
    for i, id in ipairs(p.ids) do ids[i] = id end
    table.insert(ids, recipeID)
    table.sort(ids)
    Recipes.Store(me, prof, p.r, p.m, ns.Now(), ids)
    Recipes.Broadcast(me, prof)
  end
  if ns.Announce then ns.Announce.Recipe(prof, Recipes.Name(recipeID)) end
end)

-- ---------- 搜尋 ----------
-- 回傳 { { id, name, prof, crafters = { {owner, r} ... } } ... }
function Recipes.Search(query, profFilter)
  query = (query or ""):lower()
  local byId = {}
  for owner, c in pairs(store()) do
    if member(owner) then
    for prof, p in pairs(c.profs) do
      if not profFilter or profFilter == prof then
        for _, id in ipairs(p.ids) do
          local e = byId[id]
          if not e then
            local name = Recipes.Name(id)
            if query == "" or name:lower():find(query, 1, true) then
              e = { id = id, name = name, prof = prof, crafters = {} }
              byId[id] = e
            end
          end
          if e then table.insert(e.crafters, { owner = owner, r = p.r }) end
        end
      end
    end
    end
  end
  local out = {}
  for _, e in pairs(byId) do
    table.sort(e.crafters, function(a, b)
      local oa, ob = ns.IsOnline(a.owner) and 1 or 0, ns.IsOnline(b.owner) and 1 or 0
      if oa ~= ob then return oa > ob end
      return a.r > b.r
    end)
    table.insert(out, e)
  end
  table.sort(out, function(a, b) if a.prof ~= b.prof then return a.prof < b.prof end return a.name < b.name end)
  return out
end

-- 公會裡有哪些專業、每個專業誰最高
function Recipes.Professions()
  local list = {}
  for owner, c in pairs(store()) do
    if member(owner) then
    for prof, p in pairs(c.profs) do
      list[prof] = list[prof] or {}
      table.insert(list[prof], { owner = owner, r = p.r, m = p.m, n = #p.ids })
    end
    end
  end
  return list
end

-- 收到別人的配方：即時廣播只接受本人；同步補傳只比時間
ns.Comm.Handle("R", function(sender, f)
  local owner, prof, r, m, tu, ids = decode(f)
  if owner and ns.SamePlayer(owner, sender) then
    owner = sender
    Recipes.Store(owner, prof, r, m, tu, ids)
    ns.Debug(("收到 %s 的 %s：%d 個配方"):format(ns.Short(owner), prof, #ids))
  else
    ns.Debug(("拒收配方：發送者 %s，資料屬於 %s"):format(tostring(sender), tostring(owner)))
  end
end)
ns.Comm.Handle("RR", function(sender, f)
  local owner, prof, r, m, tu, ids = decode(f)
  if not owner then return end
  -- 轉傳的資料：主人不在公會就不收（避免已退會成員的舊資料一直被傳來傳去）
  if next(ns.roster) and not ns.InGuild(owner) then
    ns.Debug("拒收轉傳配方：" .. tostring(owner) .. " 不在公會名單上")
    return
  end
  Recipes.Store(owner, prof, r, m, tu, ids)
end)

-- 清掉已經不在公會的人的配方資料
-- 公會名單太少（還沒載入完整）時不動，避免誤刪
function Recipes.Prune()
  local n = 0
  for _ in pairs(ns.roster) do n = n + 1 end
  if n < 3 then return 0 end
  local removed = 0
  for owner in pairs(store()) do
    if not ns.InGuild(owner) and not ns.SamePlayer(owner, ns.Me()) then
      store()[owner] = nil
      removed = removed + 1
      ns.Debug("移除已不在公會的成員配方：" .. tostring(owner))
    end
  end
  return removed
end
ns.On("GUILD_ROSTER_UPDATE", function() Recipes.Prune() end)
