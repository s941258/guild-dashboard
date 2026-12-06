# 公會成員儀表板（魔獸世界：永恆）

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
