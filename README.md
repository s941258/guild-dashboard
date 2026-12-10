# 天崩開局穿越整頓聯盟｜公會成員儀表板（魔獸世界：永恆）

**網址：https://guild-dashboard-pearl.vercel.app/**

從 [MetaForge](https://metaforge.app/wow-forever) 讀取公會成員的角色資料，整合成一頁儀表板：等級、職業、裝等、最後上線、裝備、天賦、專業、聲望、PvP。

## 功能

- **成員**：等級、職業、裝等、最後上線；大號／小號分開統計。
- **專業名冊**：每項專業有誰、技能幾點。
- **成就動態**：大家最近達成的成就（MetaForge 每人只提供最近 3 個）。
- **升級排行**：最近 7／30／90 天升級最多、裝等提升最多。
- **角色詳情**：裝備、天賦（可和 MetaForge 三系熱門配點比較）、成長曲線、屬性、專業、聲望、PvP。

## 運作方式

- `members.json`：成員名單，每位成員一行 MetaForge 角色頁網址。
- `api/member.js`：Vercel 伺服器函式，代替瀏覽器去 MetaForge 抓角色資料並解析。只接受 `members.json` 裡登記過的網址。
- 每位成員的資料在 Vercel CDN 快取 30 分鐘，大家同時打開也只會向 MetaForge 抓一次。
- `index.html` + `app.js`：儀表板頁面，開著時每 30 分鐘自動更新。
- `.github/workflows/snapshot.yml` + `scripts/snapshot.cjs`：每天台灣時間 04:17 由 GitHub Actions 抓一次所有成員，存進 `data/history.json`，供排行榜與成長曲線使用。修改 `members.json` 時也會自動多跑一次。要手動執行：GitHub 程式庫 → Actions → 每日快照 → Run workflow。

## 第一次部署

1. 登入 [vercel.com](https://vercel.com)（可直接用 GitHub 帳號登入）。
2. 按 **Add New → Project**，選這個 GitHub 程式庫，按 **Deploy**。設定都不用改。
3. 部署完成後會得到一個 `xxx.vercel.app` 網址，分享給公會成員即可。

之後每次改動 GitHub 上的檔案，Vercel 會自動重新部署。

## 新增或移除成員

1. 在 MetaForge 打開成員的角色頁，複製瀏覽器網址列的網址（不要加 `/__data.json`）。網址裡的中文被轉成 `%E8%B7...` 這類編碼也沒關係，直接貼上即可。
2. 在 GitHub 打開 `members.json`，按鉛筆圖示編輯，照格式加一行：

```json
[
  { "url": "https://metaforge.app/wow-forever/zh-tw/characters/tw/角色名-伺服器", "note": "" },
  { "url": "https://metaforge.app/wow-forever/zh-tw/characters/tw/另一位-伺服器", "note": "坦克" }
]
```

`note` 可以寫職位或備註，會顯示在名字旁邊；不需要就留空字串。

### 大號與小號

同一位玩家的角色，`player` 填一樣的名字，大號再加上 `"main": true`：

```json
{ "url": ".../路易士-劉桑", "note": "", "player": "Louis", "main": true },
{ "url": ".../某小號-劉桑", "note": "", "player": "Louis" }
```

- 沒填 `player` 的角色視為獨立玩家。
- 同一位玩家沒標 `main` 時，自動以等級最高的角色當大號。
- 儀表板的「玩家人數」以玩家計算，「只看大號」可以排除小號的統計。每一行之間要有逗號，最後一行後面不要逗號。

3. 按 **Commit changes**，約一分鐘後網站就會更新。

## 資料多久更新

- 成員登出遊戲後，MetaForge 才會同步到最新狀態（實際延遲依 MetaForge 而定）。
- 儀表板再加上最多 30 分鐘快取。要改快取時間，修改 `api/member.js` 的 `CACHE_SECONDS`；不建議低於 600（10 分鐘），以免對 MetaForge 造成負擔。

## 注意

`__data.json` 是 MetaForge 網站內部使用的資料，不是公開 API。MetaForge 改版時可能需要調整 `lib/extract.js`。某位成員讀取失敗時，儀表板會顯示紅色卡片和錯誤原因。

## LINE 機器人「天崩小幫手」

公會成員在 LINE 群組可以問魔獸問題（AI 回答）、查公會資料、看常見問題，以及用指令互相委託做裝備、附魔（儀表板的「委託單」分頁會同步顯示）。機器人只回應 `!` 開頭的指令或被 @ 的訊息，不打擾一般聊天。

| 指令 | 用途 |
|---|---|
| `!下單 附魔 胸甲耐力+4 材料自備` | 建立委託，機器人會列出誰會做 |
| `!接單 12` | 工匠接下 #12 |
| `!完成 12` | 結案（接單者或下單者） |
| `!取消 12` | 取消（接單者或下單者） |
| `!訂單` | 看進行中的委託 |
| `!工匠 附魔` | 誰會附魔、技能幾點 |
| `!綁定 角色名` | 把自己的 LINE 綁到遊戲角色，有人下單你會做的專業時會私訊你 |
| `!問 問題` 或 @機器人 | 問魔獸世界相關問題，AI 回答（會上網查魔獸網站） |
| `!查 角色名` | 看等級、職業、專業 |
| `!排行` | 最近 7 天升級排行 |
| `!網站` | 公會儀表板網址 |
| `!插件`、`!警報` | 常見問題 |
| `!額度` | 本月 AI 用量 |
| `!說明` | 指令列表 |

群組裡的指令都用「回覆」處理，不計 LINE 免費額度；只有私訊通知工匠時每人算 1 則（免費方案每月 200 則）。

### 設定步驟

1. **建立 LINE 官方帳號**：到 [LINE Official Account Manager](https://manager.line.biz) 建立帳號（免費方案）。
2. **開啟 Messaging API**：官方帳號後台 → 設定 → Messaging API → 啟用，選擇或建立一個 Provider。
3. **官方帳號後台設定**：
   - 設定 → 帳號設定 → 功能切換 → 「加入群組或多人聊天室」→ 接受邀請
   - 設定 → 回應設定 → 「Webhook」開啟；「自動回應訊息」「加入好友的歡迎訊息」可關閉，避免干擾
4. **取得金鑰**：到 [LINE Developers](https://developers.line.biz/console/) 打開這個頻道
   - Basic settings → **Channel secret**
   - Messaging API → **Channel access token** → Issue
5. **建立資料庫**：Vercel 專案 → Storage → Marketplace 的 Redis（Free）→ 連到這個專案（會自動加上 `REDIS_URL`；用 Upstash REST 的 `KV_REST_API_URL`、`KV_REST_API_TOKEN` 也可以）。
6. **Vercel 環境變數**：專案 → Settings → Environment Variables，新增
   - `LINE_CHANNEL_SECRET`：步驟 4 的 Channel secret
   - `LINE_CHANNEL_ACCESS_TOKEN`：步驟 4 的 Channel access token
   - `ANTHROPIC_API_KEY`：（選填，要 AI 問答才需要）Anthropic API 金鑰
   - `AI_MONTHLY_CAP_USD`：（選填）每月 AI 花費上限，預設 10 美元
   - `AI_DAILY_PER_USER`：（選填）每人每天提問上限，預設 20 題
   - `SITE_URL`：儀表板網址，`https://guild-dashboard-pearl.vercel.app`
   然後到 Deployments 對最新一次部署按 Redeploy。
7. **設定 Webhook**：LINE Developers → Messaging API → Webhook URL 填 `https://guild-dashboard-pearl.vercel.app/api/line`，按 Verify 應顯示 Success，並開啟 Use webhook。
8. **邀請機器人進群組**：用官方帳號的 QR Code 加好友，再邀進公會群組，打 `!說明` 測試。

金鑰只放在 Vercel 的環境變數，不要貼到群組或公開的地方。

### AI 問答的運作與費用

- 先用便宜的模型判斷是不是魔獸世界／公會相關問題，不是就婉拒（幾乎不花錢）。
- 是的話用 Claude Haiku 5.5 回答，必要時上網搜尋（只限 metaforge.app、wowhead.com 等魔獸網站），附上來源。
- 每題成本約 0.02 美元（含上網搜尋）；超過每月上限自動暫停到下個月，`!額度` 可看目前用量。
