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
  local c = store()[ns.Full(owner)]
  if not c then return false end
  for _, p in pairs(c.profs) do
    for _, id in ipairs(p.ids) do if id == recipeID then return true end end
  end
  return false
end

function Recipes.HasProf(owner, prof)
  local c = store()[ns.Full(owner)]
  return c ~= nil and c.profs[prof] ~= nil
end

local function encode(owner, prof, p)
  local ids = {}
  for i, id in ipairs(p.ids) do ids[i] = id end
  return { owner, prof, p.r, p.m, p.tu, table.concat(ids, ",") }
end
Recipes.Encode = encode

local function decode(f)
  local owner, prof = ns.Full(f[1]), ns.Clean(f[2], 30)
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
  local info = (T.GetBaseProfessionInfo and T.GetBaseProfessionInfo()) or (T.GetChildProfessionInfo and T.GetChildProfessionInfo())
  if not info or not info.professionName or info.professionName == "" then return end
  local ids = {}
  for _, id in ipairs(T.GetAllRecipeIDs() or {}) do
    local ok, r = pcall(T.GetRecipeInfo, id)
    if ok and r and r.learned then
      table.insert(ids, id)
      if r.name then nameCache[id] = r.name end
    end
  end
  table.sort(ids)
  local me, prof = ns.Me(), info.professionName
  local old = store()[me] and store()[me].profs[prof]
  local changed = not old or old.r ~= info.skillLevel or old.m ~= info.maxSkillLevel or #old.ids ~= #ids
  if not changed then
    for i, id in ipairs(ids) do if old.ids[i] ~= id then changed = true; break end end
  end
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
    for prof, p in pairs(c.profs) do
      list[prof] = list[prof] or {}
      table.insert(list[prof], { owner = owner, r = p.r, m = p.m, n = #p.ids })
    end
  end
  return list
end

-- 收到別人的配方：即時廣播只接受本人；同步補傳只比時間
ns.Comm.Handle("R", function(sender, f)
  local owner, prof, r, m, tu, ids = decode(f)
  if owner and owner == sender then Recipes.Store(owner, prof, r, m, tu, ids) end
end)
ns.Comm.Handle("RR", function(sender, f)
  local owner, prof, r, m, tu, ids = decode(f)
  if owner then Recipes.Store(owner, prof, r, m, tu, ids) end
end)
