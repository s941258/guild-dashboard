// 讓小幫手讀公會網站的內容：網站頁面上的說明文字＋data/ 底下手動整理的資料。
// 用法：search("木箱 亞麻布") → 找出最相關的幾段文字給 AI 參考。
// 檔案靠 vercel.json 的 includeFiles 打包進 api/line.js。
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SITE = process.env.SITE_URL || "https://guild-dashboard-pearl.vercel.app";

// 網站分頁說明（給 AI 指路用）
const TABS = `公會網站 ${SITE}/ 的分頁：
・成員：每位成員的卡片（職業、等級、裝等、公會階級、專業、大小號），本週表揚，待升階提醒（Rookie 加入滿 7 天可升 Power Ranger）。點卡片看角色面板、PvP、坐騎、成長曲線。
・專業名冊：公會誰會什麼專業、技能幾點、會哪些配方（天崩助手插件掃描上傳）。
・專業攻略：各專業 1～300 的衝點路線、材料哪裡拿（布、皮、礦、草藥）。
・永恆新系統：商人貢獻點、遭攔截的木箱怎麼裝最便宜、工匠令狀、營地藍圖、傳承挑戰（永恆版成就，大小號合併計點）。
・拍賣場／物品查詢：部落拍賣場每小時更新的價格、熱銷榜、做了賣最賺、黑水灣套利、全遊戲物品查詢（屬性、怎麼做、價格走勢圖）、裝備升級推薦。
・公告與動態：官方公告與熱修正、公會進出與階級變動、升級動態。
・排行榜：升級、榮譽擊殺等趣味排行。
・委託單：說明委託單在遊戲裡用天崩助手下。
・推薦插件：天崩助手（公會自製，一鍵安裝）、信箱調整，以及 Questie、Auctionator、TSM 等推薦插件與安裝教學。
・幹部專區 ${SITE}/officer：只給幹部（公會倉庫紀錄、公會日報），一般成員用不到。`;

let CHUNKS = null;

function strip(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d|summary|details)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

// JSON 拆成一段一段（每段是一個小物件或陣列元素）
function jsonChunks(node, label, out, trail = "") {
  const s = JSON.stringify(node);
  if (s.length <= 1200 || typeof node !== "object" || node === null) {
    if (s.length < 25) return; // 太短的欄位（圖示、代號）沒資訊量
    out.push({ src: label, text: (trail ? trail + "：" : "") + s.replace(/[{}"[\]]/g, " ").replace(/\s+/g, " ").trim() });
    return;
  }
  if (Array.isArray(node)) node.forEach((v) => {
    const nm = v && typeof v === "object" && (v.name || v.zh || v.title || (v.range ? v.range + " " + (v.label || "") : v.label));
    jsonChunks(v, label, out, nm ? (trail ? trail + "／" : "") + nm : trail);
  });
  else for (const k of Object.keys(node)) jsonChunks(node[k], label, out, /^\d+$/.test(k) ? trail : (trail ? trail + "／" : "") + k);
}

function load() {
  if (CHUNKS) return CHUNKS;
  const out = [];
  try {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    // 依標題切段
    const body = html.slice(html.indexOf("<body"));
    for (const part of body.split(/(?=<h[1-4][ >]|<summary[ >])/i)) {
      const t = strip(part);
      if (t.length < 15) continue;
      for (let i = 0; i < t.length; i += 900) out.push({ src: "網站頁面", text: t.slice(i, i + 1000) });
    }
  } catch (e) { console.error("sitekb index.html", e.message); }
  const files = { guides: "專業攻略", materials: "材料哪裡拿", favor: "商人貢獻點／木箱", writs: "工匠令狀", camping: "營地藍圖", "news-manual": "會長貼的公告" };
  for (const [f, label] of Object.entries(files)) {
    try { jsonChunks(JSON.parse(fs.readFileSync(path.join(ROOT, "data", f + ".json"), "utf8")), label, out); }
    catch (e) { console.error("sitekb", f, e.message); }
  }
  CHUNKS = out;
  return out;
}

// 中文沒有空白，用兩字一組比對
function grams(s) {
  const g = new Set();
  const t = String(s).toLowerCase().replace(/[\s，,。、！!？?：:（）()「」]/g, " ");
  for (const w of t.split(" ").filter(Boolean)) {
    if (/^[\x00-\x7f]+$/.test(w)) { if (w.length > 1) g.add(w); continue; }
    if (w.length === 1) g.add(w);
    for (let i = 0; i + 1 < w.length; i++) g.add(w.slice(i, i + 2));
  }
  return g;
}

function search(query, max = 6) {
  const q = grams(query);
  if (!q.size) return TABS;
  const scored = [];
  for (const c of load()) {
    const low = c.text.toLowerCase();
    let sc = 0;
    for (const g of q) if (low.includes(g)) sc += g.length > 2 ? 3 : 1;
    if (sc) scored.push([sc / Math.sqrt(1 + c.text.length / 400), c]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const picked = scored.slice(0, max).map(([, c]) => `【${c.src}】${c.text.slice(0, 900)}`);
  return (picked.length ? picked.join("\n\n") : "網站上沒找到相關內容。") + "\n\n" + TABS;
}

module.exports = { search, TABS, _load: load };
