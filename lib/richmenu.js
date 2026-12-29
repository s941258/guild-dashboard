// LINE 圖文選單（聊天室下方的六格按鈕）。只在一對一聊天出現，群組不會顯示。
// 自動套用：小幫手收到任何訊息時（或每天日報排程時）檢查版本，版本號不同就自動換上新選單。
// 改了圖或按鈕，把 VERSION 加 1 就好；幹部專區的「套用 LINE 選單」是手動重新套用。
// 套用步驟：刪掉舊的天崩選單 → 建新的 → 上傳圖 → 設成所有人的預設。
// 圖檔：img/line-richmenu.jpg（2500×1686），原稿 scripts/design/line-richmenu.html。
const SITE = process.env.SITE_URL || "https://guild-dashboard-pearl.vercel.app";
const NAME = "天崩選單";
const VERSION = "1";

// 三欄寬 833/834/833，兩列各 843
const COL = [[0, 833], [833, 834], [1667, 833]];
const box = (r, c) => ({ x: COL[c][0], y: r * 843, width: COL[c][1], height: 843 });
// 需要接名字的按鈕：按下去跳出鍵盤並預先填好指令
const typeIn = (data, text) => ({ type: "postback", data, inputOption: "openKeyboard", fillInText: text });

function menuBody() {
  return {
    size: { width: 2500, height: 1686 },
    selected: true,
    name: NAME,
    chatBarText: "天崩選單",
    areas: [
      { bounds: box(0, 0), action: typeIn("rm=char", "!查 ") },
      { bounds: box(0, 1), action: typeIn("rm=price", "!價格 ") },
      { bounds: box(0, 2), action: typeIn("rm=ask", "!問 ") },
      { bounds: box(1, 0), action: { type: "message", text: "!伺服器" } },
      { bounds: box(1, 1), action: { type: "message", text: "!公告" } },
      { bounds: box(1, 2), action: { type: "uri", uri: SITE + "/" } },
    ],
  };
}

async function call(url, token, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { authorization: "Bearer " + token, ...(opt.headers || {}) } });
  const txt = await r.text();
  if (!r.ok) throw new Error(`LINE ${r.status}：${txt.slice(0, 200)}`);
  try { return JSON.parse(txt || "{}"); } catch (e) { return {}; }
}

async function install() {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN || "";
  if (!token) throw new Error("沒有設定 LINE_CHANNEL_ACCESS_TOKEN");
  const API = "https://api.line.me/v2/bot";
  // 1. 刪掉舊的天崩選單
  const list = await call(API + "/richmenu/list", token);
  let removed = 0;
  for (const m of list.richmenus || []) {
    if (m.name !== NAME) continue;
    await call(API + "/richmenu/" + m.richMenuId, token, { method: "DELETE" });
    removed++;
  }
  // 2. 建新的
  const { richMenuId } = await call(API + "/richmenu", token, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(menuBody()),
  });
  // 3. 上傳圖
  const img = await fetch(SITE + "/img/line-richmenu.jpg");
  if (!img.ok) throw new Error("讀不到選單圖檔（" + img.status + "）");
  const buf = Buffer.from(await img.arrayBuffer());
  await call("https://api-data.line.me/v2/bot/richmenu/" + richMenuId + "/content", token, {
    method: "POST", headers: { "content-type": "image/jpeg" }, body: buf,
  });
  // 4. 設成所有人的預設
  await call(API + "/user/all/richmenu/" + richMenuId, token, { method: "POST" });
  return { richMenuId, removed };
}

// 版本不同才套用；用 Redis 鎖避免同時跑兩次。失敗不影響機器人回覆。
async function ensure() {
  try {
    const store = require("./store");
    if (!store.configured() || !process.env.LINE_CHANNEL_ACCESS_TOKEN) return null;
    if ((await store.cmd("GET", "rm:ver")) === VERSION) return null;
    if (!(await store.cmd("SET", "rm:lock", "1", "NX", "EX", "120"))) return null;
    const r = await install();
    await store.cmd("SET", "rm:ver", VERSION);
    return r;
  } catch (e) {
    console.error("richmenu ensure", e);
    return null;
  }
}

async function markInstalled() {
  try { await require("./store").cmd("SET", "rm:ver", VERSION); } catch (e) {}
}

module.exports = { install, ensure, markInstalled, menuBody, VERSION };
