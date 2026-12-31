# 給 Claude 的專案說明：天崩開局穿越整頓聯盟

這個專案包含公會的三樣東西，都由會長 Louis（署名 liuvr）和 Claude 一起維護：

1. **公會網站**（儀表板）：https://guild-dashboard-pearl.vercel.app/
2. **遊戲內插件「天崩助手」**（TianBeng）：`addon/TianBeng/`
3. **LINE 機器人「天崩小幫手」**：`api/line.js`、`lib/`（2026/12 暫時移出公會群組）

遊戲是 **魔獸世界：永恆（WoW Forever）台服**，公會在**部落、PvP 規則**伺服器。

## 溝通方式

- 一律用**繁體中文**回覆，用語照台灣玩家習慣（「UI」指的就是插件 AddOns）。
- Louis 會自己進遊戲測試，用截圖回報；改完要說清楚「要怎麼測」。
- 不用 Word 檔，結果直接寫在對話裡。

## 原則（一定要遵守）

- **暴雪官方 API 的規定**：標註資料來源；**所有暴雪資料最多保留 30 天**；只公開彙整後的數字。
- **管理原則**：插件和網站都**不越權**、**資訊透明**（管理動作要留紀錄）、**由人手動確認**，不做自動踢人或自動升降階。
- **網站不公開**：只給公會成員用，已擋搜尋引擎（`vercel.json` 的 noindex 標頭和頁面標籤）。一般頁面不做登入；只有「幹部專區」（`/officer`）要登入（2026/12 會長決定）。
- **不做「公會產業鏈」**這類牽涉分帳的功能。
- **委託單只在遊戲內下**：網站／LINE 那套委託單先不發展。
- **天崩助手的定位**：目標是幫成員玩遊戲，把**需要「公會」才有意義的功能**整合進來（成員之間分享資料、公會內部協作，例如委託單、專業名冊、同任務、帶人、價格分享、PvP 警報）。**單機就能用、市面上已有成熟插件的功能不做**（背包 Bagnon、副本地圖 Atlas／DungeonsForever、掉落查詢、任務導航 Questie、拍賣掃描 Auctionator 等），改在網站「插件」分頁推薦。成熟插件缺「公會」那一塊時，只補那一塊（例如價格由 Auctionator 掃描，助手只負責分享給公會）。
- 網站頁尾和插件都掛名「由 liuvr 製作」。
- 金鑰只放在 GitHub Secrets 和 Vercel 環境變數，**不能寫進程式碼**。

## 公會網站

- `index.html` + `app.js`：整個儀表板（單頁），分頁有成員、專業名冊、動態、排行、指南、插件推薦、商人貢獻點、拍賣場／物品查詢（全遊戲物品＋拍賣價格）等。
- `data/materials.json`：材料哪裡拿（布料、皮革、礦石、草藥；手動整理，附來源）。
- `members.json`：成員名單（MetaForge 角色頁網址，備註寫誰是誰的小號）。新增成員時，Louis 會貼角色網址給 Claude。
- `api/`（Vercel 伺服器函式）
  - `status.js`：伺服器狀態燈（暴雪 ruleset 狀態）。
  - `member.js`：角色資料（含大頭照、PvP、統計、角色面板、坐騎、獵人寵物）。即時資料用暴雪官方 API，天賦、成就、每日成長紀錄用 MetaForge（保留長期曲線）。
  - `bitem.js`：暴雪官方物品搜尋與說明框；`item.js`：wowf.io 物品屬性（暴雪資料庫缺的物品用它，含製造技能）；`wsearch.js`：Wowhead 搜尋建議（暴雪資料庫幾乎沒有副本掉落的裝備，名稱搜尋靠它補，成員搜尋時才查、快取 1 天）。
  - `line.js`、`orders.js`：LINE 機器人與它的委託單。**私訊不用打「!」**（會長決定，2026/12）：`lib/intent.js` 先用規則判斷常見問法（價格、查角色、傳承、伺服器、公告、閒聊），判斷不出來的交給 AI；AI 有 `guild_data` 工具可查即時價格／角色／傳承／伺服器／公告（用到即時資料的答案不快取）。**對話記憶**：私訊最近 3 輪存在 Redis `ai:hist:<userId>`，30 分鐘沒講話自動忘掉；有前文時不走過濾器也不用快取。群組／社群裡仍然只回「!」指令和 @（官方帳號應該加不進 LINE 社群）。暴雪即時指令在 `lib/linewow.js`：`!查`（公會成員打名字，其他角色打「名字-姓氏」，查不到時退回每日快照）、`!價格`（ah-data 的 ah.json）、`!傳承`、`!伺服器`、`!公告`；回覆都標「資料來源：Blizzard」，只即時查、不另外存。`scripts/line-probe.cjs`（probe.yml）可以在 GitHub Actions 上實測這些指令。
  - `lib/richmenu.js`：LINE 圖文選單（私訊才看得到的六格按鈕：查角色／查價格／問小幫手按了跳鍵盤預填指令，伺服器、公告、網站）。圖是 `img/line-richmenu.jpg`（2500×1686，原稿 `scripts/design/line-richmenu.html`）；**自動套用**：小幫手收到訊息時比對 Redis `rm:ver` 和 `richmenu.js` 的 `VERSION`，不同就換上新選單；改圖或按鈕時把 `VERSION` 加 1。幹部專區「公會日報」分頁有「重新套用 LINE 選單」按鈕可手動補救。
  - `daily.js` ＋ `lib/daily.js`：**公會日報**。Vercel 排程每天 UTC 0:00（台灣 8 點左右；免費方案排程可能晚到一小時內）產生前一天的動態（進出、階級變動、待升階、昨天升級、5 天沒上線、倉庫進出、拍賣場熱銷、官方公告＋Claude Haiku 寫 2～4 句重點），寄之前會直接向暴雪重查每隻角色的等級和上次上線（GitHub 的每日快照常晚好幾小時，不能只靠它；`snapshot.yml` 排了 01:17、04:17 兩次）。由 LINE 小幫手私訊給收件人（Redis `daily:to`，會長在幹部專區「公會日報」勾選，只能選綁定過角色的人）。一天最多寄一次（`daily:sent:<日期>` 鎖）；有設 `CRON_SECRET` 時只接受 Vercel 排程呼叫。
  - `officer.js` ＋ `officer.html`（網址 `/officer`，頁尾有小連結）＋ `lib/gbank.js`＋ `lib/profdata.js`（「配方送誰」分頁：輸入配方或在倉庫紀錄／報表的配方旁按「🎁 給誰」，列出能學／快能學／已會的成員；專業資料即時向暴雪查、Redis 快取 3 小時；**不放公開網站**，會長決定）：**幹部專區＝公會倉庫紀錄**，只給會長／幹部參考，不公開、不做貢獻點或分帳。
    - 帳號：會長第一次用設定碼（Vercel 環境變數 `OFFICER_SETUP_CODE`，至少 8 字）開會長帳號；會長在網站替幹部產生邀請碼（7 天有效），幹部自己設定密碼。密碼只存 scrypt 雜湊；登入 12 小時（Redis `off:sess:*`，Cookie 只送 `/api/officer`）；失敗 8 次鎖 15 分鐘。
    - 資料：天崩助手 `/tb 倉庫` →「匯出到網站」產生一行代碼（`TB1:<adler32>:<base64>`，tab 分隔），幹部貼到網站。存在 Redis `gb:data`（**不放 GitHub，因為 repo 是公開的**），同一筆（同分頁／類型／人／物品／數量／金額、時間差 2 小時內）只記一次並記下哪些帳號傳過（兩人以上＝「已比對」），保留 180 天。
    - 只記**進出**（存入、取出、金幣）；分頁之間的移動不記（會長決定），同一頁換格子遊戲本來就不記。「報表」分頁可自訂區間，看依成員／依物品的統計、下載 CSV、列印（統計只是管理參考，不是貢獻排名）。
    - 操作紀錄 `off:audit`（登入、貼代碼、帳號異動，所有幹部都看得到）。
    - 遊戲裡判斷能不能用靠公會階級（伺服器給的）：會長決定 **Guardian 以上**（階級編號 ≤ 3：0 Black Parade 會長、1 Sugar daddy、2 Avenger、3 Guardian；4 Power Ranger、5 Rookie 不行），寫在 `GBank.lua` 的 `MAX_RANK`，網站 `app.js` 的 `RANK_NAME` 也是這份名稱；會長調整階級順序時兩邊都要改。倉庫紀錄能看到什麼由遊戲權限決定，插件只是存下來。
- `lib/`：暴雪 API（`bnet.js`）、LINE 機器人 AI（`ai.js`，同一題的答案快取 3 天，**改了提示詞或內建資料要把 `ANS_VER` 加 1** 舊答案才會作廢；`forever-kb.js`、`slang.js`；`sitekb.js`＝AI 的 `site_search` 工具，搜網站頁面文字和 data/ 的攻略、材料、木箱、令狀、營地資料，檔案靠 `vercel.json` 的 `includeFiles` 打包進 `api/line.js`，新增 data 檔要記得加進去）；`gemini.js`＝AI 的 `google_search` 工具，請 Gemini 用 Google 搜尋整理重點，Vercel 有設 `GEMINI_API_KEY` 才會啟用，回答會標「含 Google 搜尋結果，由 Gemini 整理」；**會長要求：查不到就用 Gemini**，答案出現「找不到／查不到／沒有列出」等字眼而沒用過 Google 時，程式會自動請 Gemini 補查再重寫答案；Gemini 回 429（額度用完）時 Redis `gm:cool` 休息 1 小時，改用 Claude 的 web_search 補查，不跟成員提額度）、Redis（`store.js`）。
- `scripts/` + `.github/workflows/`（GitHub Actions 自動執行）
  - `snapshot.cjs`（每天）：成員快照 → `data/history.json`、`data/roster.json`。
  - `ah-fetch.cjs`（每小時）：部落拍賣場價格、黑水灣套利、配方中文對照、公會進出紀錄 → 存在 **`ah-data` 分支**（`ah.json`、`history.json`、`names.json`、`recipes.json`、`guildlog.json`、`sales.json`、`vendor.json`、`prev.json`、`equip.json`（拍賣場裝備的部位與屬性，升級推薦用）、`funhist.json`（成員每日 PvP／統計，趣味排行用）、`legacy.json`（傳承挑戰目錄，每 7 天重抓）、`recipecat.json`（全部配方目錄：成品物品 → 專業、分類、材料，每 7 天重抓，物品頁「怎麼做」用；需要的技能點數從 wowf.io 讀）、`news.json`（官方公告：魔獸世界台灣官網新聞裡《永恆》相關的＋美服論壇永恆版分區暴雪員工發的主題（員工名單寫在 ah-fetch 的 STAFF），公會動態最上面顯示）、`histall.json`（全部物品每日市價與掛單數，用物品 ID，物品頁走勢圖用；`history.json` 是舊格式，只記公會用得到的物品）），保留 30 天。GitHub 的 cron 一天只跑一兩次，所以 `ah.yml` 一次執行連抓 5 小時，結束前自己叫醒下一輪。熱銷榜是估計值：比對上一小時的掛單（`prev.json`，只有掛單編號／物品／數量／單價，沒有賣家），還剩很久卻消失＝賣掉；「做了賣最賺」用 `recipes.json` 裡的配方材料算成本。
  - 傳承挑戰＝永恆版的成就（帳號共用）。目錄在 `ah-data/legacy.json`，成員進度在 `member.js` 的 `legacy`；網站在「永恆新系統」→「🏅 傳承挑戰」以玩家（大小號合併）計點。暴雪 API 沒有傳承天賦樹的點法。
  - `data/news-manual.json`：會長手動貼的公告（例如官網還沒翻譯的熱修正，簡體用 OpenCC s2twp 轉繁體），和自動抓的官方公告一起顯示。
  - `data/camping.json`：營地藍圖（營火、三階營地物品、藍圖掉落），顯示在「永恆新系統」分頁（原「商人貢獻點」）。
  - `favor-enrich.cjs`、`writs-enrich.cjs`（每週）：商人貢獻點與工匠令狀資料 → `data/favor.json`、`data/writs.json`。
  - `lookup.cjs`（手動）：查任何角色。把「名字-姓氏」寫進根目錄的 `lookup.txt`（一行一個）推上去，結果存在 **`lookup` 分支**的 `lookup.json`（每次覆蓋）。
  - `probe.cjs`（手動，`probe.yml`）：實測永恆版暴雪 API 開了哪些端點，結果存 `probe` 分支。2026/12 實測：角色圖片、天賦、統計、PvP 摘要（只有榮譽擊殺和軍階，沒有戰場勝敗）、坐騎、獵人寵物都有；伺服器列表／人口、PvP 賽季、時光代幣沒有。
  - `check.cjs`（手動）：用暴雪官方名稱校對資料，結果存 `lookup` 分支的 `check.json`。比對名稱時，`ah-data` 的 `names.json`＋`recipes.json` 當字典比 Blizzard 搜尋準。
  - `addon-favor.cjs`：把 `data/favor.json` 的木箱資料轉成插件用的 `addon/TianBeng/FavorData.lua`（見下方）。
- `downloads/TianBeng-Install.bat`：Windows 一鍵安裝／更新天崩助手（批次檔外殼＋PowerShell），網站插件卡片上有「一鍵安裝／更新」按鈕（下載檔名為「安裝天崩助手.bat」）。讀 `downloads/version.json` 下載最新 zip，自動找永恆版的 AddOns 資料夾（找不到請使用者選一次，記在 `%APPDATA%\TianBeng\addons-path.txt`）。批次檔那幾行要保持純英文、檔案用 CRLF、不能有 BOM。
- **爆你個頭（CritOnYou）**：Louis 另做的獨立插件，想讓爆擊數字更醒目。2026/12 實測後**作罷**（Louis 也決定不推薦 Comix），已從一鍵安裝程式拿掉，程式碼留在 `critonyou-test` 分支（0.1.0.test9，有設定視窗）。實測結論：新版不准讀戰鬥紀錄（做不出自訂特效）；`DAMAGE_TEXT_FONT` 設了也不影響傷害數字（字型檔本身能載入）；永恆版設定名稱多了 `_v2`，`WorldTextScale_v2` 能放大全部數字，`WorldTextRampPowCrit_v2` 看不出能單獨放大爆擊。
- 推到 `main` 後，Vercel 會自動部署，大約一分鐘生效。

## 天崩助手（插件）

### 檔案

| 檔案 | 用途 |
|---|---|
| `Core.lua` | 共用函式、存檔（`TianBengDB`）、`/tb` 指令 |
| `Comm.lua` | 公會插件頻道收發（要比其他模組先載入，因為它們載入時就會註冊訊息） |
| `Prices.lua` | 讀 **Auctionator** 的價格、公會價格分享（`P` 訊息）、記下配方的材料與成品、算成本 |
| `FavorData.lua` | 遭攔截的木箱資料（**自動產生，不要手改**） |
| `Crates.lua` | 木箱裝箱建議（說明框比價、`/tb crate`） |
| `Orders.lua` | 委託單（含數量，舊版相容） |
| `Recipes.lua` | 專業名冊（打開專業視窗時掃描；只列現任公會成員） |
| `Catalog.lua` | 完整配方目錄（含還沒人學的），名冊的進度條與「已有人會／還沒人會」篩選用 |
| `Quests.lua` | 同任務：分享自己的任務（編號＋完成與否），比對公會成員誰也有同一個任務，菁英任務提醒 |
| `Guide.lua` | 帶人模式：同隊伍、雙方同意後，被帶的人把任務進度密語給大哥，大哥用小視窗監控（`/tb 帶人`） |
| `PartyCheck.lua` | 「一起解」（隊伍任務比對）：組隊、雙方同意後互相交換任務，小視窗依區域比對每個人的狀態（進行中／可交／已交過／沒接／缺前置，前置讀 Questie 的 `QuestieDB`）（`/tb 一起解`，舊的 `/tb 核對` 也能用） |
| `GBank.lua` | 公會倉庫紀錄（只有會長／幹部啟動）：打開公會倉庫時讀每頁的物品紀錄和金幣紀錄（永恆版金幣紀錄在第 9 頁），跟之前存的合併，存 180 天；`/tb 倉庫` 查看、「匯出到網站」產生代碼（測試中，`gbank-test` 分支） |
| `Sync.lua` | 上線同步（委託、配方、價格） |
| `Announce.lua` | 升級、配方播報 |
| `Alarm.lua` | PvP 警報器（含練習模式） |
| `UI.lua` | 主視窗（委託單、專業名冊、設定；可拉大小、底部狀態列放署名與版本） |
| `media/` | 自己畫的圖示（`icon.tga` 主圖示「天」字徽章，用在小地圖按鈕與 `.toc` 的 IconTexture；`guide.tga`、`together.tga` 是帶人、一起解的縮小圖示）。64×64、32 位元未壓縮 TGA |

### 永恆版的限制（踩過的坑）

- 插件**不能連網**。網站的資料只能打包進插件 zip，或在遊戲裡讀其他插件（例如 Auctionator）的資料。
- **拍賣場價格不打包進插件**（價格天天變，大家不會天天更新插件）。有裝 Auctionator 的成員掃描後，插件自動把「天崩助手用得到的物品」價格分享給公會；沒裝的人也收得到。自己的和分享來的取比較新的，說明框標示掃描者與日期，30 天後清掉。
- 插件裡的「市價」是 Auctionator 記下的**最低一口價**，跟網站的市價算法（掛單量前 15% 的平均）不同；Louis 決定用語維持「市價」。
- 永恆版聊天框改用 `ChatFrameUtil.InsertLink`，舊的 `ChatEdit_InsertLink` 可能不存在；插件兩個都掛。
- 只有**變動很慢的資料**才打包進插件（木箱裝法、未來的配方名單、小號對照）。
- 新版遊戲**不准插件自動發聊天訊息**，也**不准讀戰鬥紀錄**。自動訊息改走插件頻道，要發到公會頻道必須是玩家親手按按鈕或打指令（`/tb post`）。
- **一個 Lua 檔最多 200 個區域變數**。超過上限會讓整個檔案載入失敗。新增函式前留意檔案大小；接近上限就改用 table 欄位或全域名稱。
- 呼叫遊戲或其他插件的介面一律用 `pcall` 包起來，永恆版不一定有那個函式。

### 測試版（還沒發布）

- 新功能先給 Louis 測試，確認 OK 才發布。測試版的**程式碼不推 `main`**，放在測試分支（例如 `guide-test`）。
- 想讓成員試用時，把測試版 zip 放在 `downloads/test/`，並在 `downloads/version.json` 加上 `test`（`version`、`file`、`notes`）。一鍵安裝程式會讓成員選正式版或測試版，選測試版會先顯示警語、要輸入 Y 才裝。網站頁面不放測試版連結。
- 測試版也要有版本號：正式版號後面加 `.test` 和序號，例如 `0.2.4.test1`、`0.2.4.test2`（`Core.lua` 的 `ns.VERSION` 和兩個 `.toc` 一起改），zip 也用這個名字。發布時再換成正式版號。
- 插件之間比對版本只用前面的數字（`ns.BASE_VERSION`），所以測試版不會讓用正式版的成員跳出「有新版」提示。

### 發布新版本

1. 改 `Core.lua` 的 `ns.VERSION`，以及兩個 `.toc` 的 `## Version`。
2. `addon/README.md` 補上版本紀錄。
3. 打包：`rm -f downloads/TianBeng-*.zip && (cd addon && zip -qr ../downloads/TianBeng-X.Y.Z.zip TianBeng)`
4. `index.html` 裡的下載連結和「TianBeng · X.Y.Z · 由 liuvr 製作」一起改。
   同時改 `downloads/version.json`（`version`、`file`），一鍵安裝程式靠它找最新版；測試版已經併進正式版的話，刪掉 `test` 欄位和 `downloads/test/` 裡的舊檔。
5. 推到 `main`，再把 zip 傳給 Louis 測試。插件卡片目前標示「測試中」。

### 更新木箱資料

`data/favor.json` 的木箱有變動時：

```bash
git fetch --depth=1 origin ah-data && git show FETCH_HEAD:names.json > /tmp/names.json
node scripts/addon-favor.cjs /tmp/names.json
```

對不到物品編號的材料（拍賣場沒出現過），加進腳本裡的 `MANUAL`。

### 測試

沒有遊戲可以跑，所以用 Python 的 `lupa`（Lua）建一個模擬環境：假的 `CreateFrame`、`C_TradeSkillUI`、`Auctionator` 等，載入 `.toc` 列出的全部檔案，再模擬點按鈕、下單、滑鼠移到物品上。測試程式不放在專案裡，每次在工作環境重建。要測到：

- 全部檔案都能載入（也就是編譯得過）
- 其他插件不存在或出錯時，天崩助手不會跟著壞掉
- 舊版插件的成員收到新格式資料時，不會出問題

## 信箱調整（MailTweak）

- Louis 另做的獨立插件（`addon/MailTweak/`），**不放進天崩助手**，也**不在一鍵安裝程式裡**；網站「推薦插件」分頁有卡片和 zip（`downloads/MailTweak-X.Y.Z.zip`），旁邊推薦 Posty Forever（只放 CurseForge 連結）。
- 調整遊戲信箱（`MailFrame`、`OpenMailFrame`）的大小、位置、背景透明度、文字大小、按鈕配色；Posty 只調寄件紀錄視窗（`PostyForeverHistoryFrame`、`PostyForeverFont<大小>`、色表 `Skin.C`，色表要重新載入才生效）。
- 信箱和上面的按鈕都是**遊戲原本的介面**，Posty 只是加按鈕；Posty 自己的外觀只用在寄件紀錄視窗。
- Posty 的授權是 All Rights Reserved：只讀它公開在全域的名稱做相容，**不複製它的程式、圖、文字**，也不轉載它的 zip。
- 版號規則、測試版流程比照天崩助手（測試版放 `mailtweak-test` 分支）。

## 其他

- **新增推薦插件卡片時，一定要自己去 CurseForge 抓縮圖**（專案頁的 avatar，`media.forgecdn.net/avatars/thumbnails/.../256/256/...`，放進卡片的 `<img>`），不要留空、也不要再請會長提醒。
- 網站的「插件」分頁推薦了其他插件（Questie、Auctionator、TSM、WowHandbook 等）。成員反映過「跟 NPC 對話會自動接任務」，八成是 WowHandbook 的自動任務功能（Questie 的自動接任務是關著的）。
