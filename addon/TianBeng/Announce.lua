-- 天崩助手：公會播報（只由當事人自己的插件發出，不會重複）
-- 自動播報走插件頻道；跳出按鈕讓玩家手動發到公會頻道（新版遊戲不允許插件自動發聊天訊息）
local ADDON, ns = ...
local Announce = {}
ns.Announce = Announce

local GAP = 20          -- 兩則播報至少間隔 20 秒，避免洗頻
local last = 0
local queue = {}

local function flush()
  if #queue == 0 then return end
  local wait = GAP - (ns.Now() - last)
  if wait > 0 then C_Timer.After(wait + 0.1, flush); return end
  local msg = table.remove(queue, 1)
  ns.GuildNews(msg, true)
  last = ns.Now()
  if #queue > 0 then C_Timer.After(GAP + 0.1, flush) end
end

local function say(msg)
  if #queue >= 3 then return end
  table.insert(queue, msg)
  flush()
end
Announce._queue = queue

ns.On("PLAYER_LEVEL_UP", function(level)
  local s = ns.db.settings
  level = tonumber(level)
  if not s.announceLevel or not level then return end
  if s.everyLevel or level % 10 == 0 then
    say(("【天崩助手】恭喜 %s 升到 %d 級！"):format(UnitName("player"), level))
  end
end)

function Announce.Recipe(prof, name)
  if not ns.db.settings.announceRecipe or not name then return end
  local p = prof and ("【" .. prof .. "】") or ""
  say(("【天崩助手】%s 學會了 %s%s"):format(UnitName("player"), p, name))
end
