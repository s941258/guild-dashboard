// 每日公會動態報告：程式整理數字 ＋ AI 寫幾句重點，由 LINE 小幫手私訊給會長指定的人
// 收件人存在 Redis 的 daily:to（LINE userId），由會長在幹部專區勾選
const store = require("./store");

const RAW = "https://raw.githubusercontent.com/s941258/guild-dashboard";
const SITE = process.env.SITE_URL || "https://guild-dashboard-pearl.vercel.app";
const RANK = ["Black Parade", "Sugar daddy", "Avenger", "Guardian", "Power Ranger", "Rookie"];
const ROOKIE = 5, PROMOTE_DAYS = 7, IDLE_DAYS = 5;
const CLS = { 1: "戰士", 2: "聖騎士", 3: "獵人", 4: "盜賊", 5: "牧師", 7: "薩滿", 8: "法師", 9: "術士", 11: "德魯伊" };

const getJson = async (url) => { try { const r = await fetch(url, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const gold = (c) => { c = Math.round(Number(c) || 0); const g = Math.floor(c / 10000), s = Math.floor(c % 10000 / 100); return g ? `${g}金${s ? s + "銀" : ""}` : `${s}銀`; };
const twDate = (d) => new Date(d).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", weekday: "short" });

async function gather() {
  const [glog, hist, roster, members, ah, news, manual] = await Promise.all([
    getJson(`${RAW}/ah-data/guildlog.json`), getJson(`${RAW}/main/data/history.json`), getJson(`${RAW}/main/data/roster.json`),
    getJson(`${RAW}/main/members.json`), getJson(`${RAW}/ah-data/ah.json`), getJson(`${RAW}/ah-data/news.json`), getJson(`${RAW}/main/data/news-manual.json`),
  ]);
  const gb = store.configured() ? parse(await store.cmd("GET", "gb:data")) : null;
  const live = await refreshLive(roster);
  return { glog, hist, roster, members, ah, news, manual, gb, live };
}

// 每日快照（GitHub 排程）常常晚好幾個小時才跑，所以寄日報前直接向暴雪查一次每隻角色的等級和上次上線
async function refreshLive(roster) {
  const list = (roster && roster.chars) || [];
  if (!list.length || !process.env.BLIZZARD_CLIENT_ID) return 0;
  let ok = 0;
  try {
    const { bnet, charPath } = require("./bnet.js");
    for (let i = 0; i < list.length; i += 8) {
      await Promise.all(list.slice(i, i + 8).map(async (c) => {
        try {
          const p = await bnet(charPath(String(c.key || "").split("/").pop()));
          if (!p) return;
          if (p.level) { c.liveLevel = p.level; }
          if (p.last_login_timestamp) c.lastLogin = Math.max(c.lastLogin || 0, p.last_login_timestamp);
          ok++;
        } catch (e) {}
      }));
    }
  } catch (e) { console.error("daily live refresh", e.message); }
  return ok;
}

// 角色 key（tw/名字-姓氏）→ 玩家名稱（大小號合併）
function playerMap(members) {
  const out = {};
  for (const m of members || []) {
    const slug = decodeURIComponent(String(m.url || "").split("/").pop() || "").toLowerCase();
    out[slug] = m.player || slug.split("-")[0];
  }
  return out;
}

function build(d, now = Date.now()) {
  const day = 86400e3, since = now - day;
  const P = playerMap(d.members);
  const facts = { joins: [], altJoins: [], leaves: [], ranks: [], levels: [], promote: [], idle: [], gb: null, hot: [], news: [] };
  // 小號判斷：成員名單裡有標玩家、而且跟角色名不同；或角色名和公會裡某位玩家同名（例如同名不同姓氏）
  const playersAll = new Set(Object.values(P));
  // 同一位玩家已經有別的角色比這隻更早在公會裡 → 這隻是小號
  const joinAt = {}; for (const e of ((d.glog && d.glog.events) || [])) if (e.type === "join") joinAt[e.slug] = Math.min(joinAt[e.slug] || Infinity, Date.parse(e.t));
  const inGuild = (d.glog && d.glog.roster) || {};
  const altOf = (slug, name, t) => {
    const p = P[slug] || [...playersAll].find((q) => q && q === name);
    if (!p) return null;
    const others = Object.keys(P).filter((k) => k !== slug && P[k] === p && inGuild[k]);
    return others.some((k) => (joinAt[k] || 0) < t) ? p : null;
  };


  // 進出與階級變動（過去 24 小時）
  for (const e of (d.glog && d.glog.events) || []) {
    if (Date.parse(e.t) < since) continue;
    if (e.type === "join") { const a = altOf(e.slug, e.name, Date.parse(e.t)); if (a) facts.altJoins.push(`${e.name}（${e.level} 級${CLS[e.cls] || ""}，${a} 的小號）`); else facts.joins.push(`${e.name}（${e.level} 級${CLS[e.cls] || ""}）`); }
    else if (e.type === "leave") facts.leaves.push(`${e.name}（${e.level} 級${CLS[e.cls] || ""}）`);
    else if (e.type === "rank") facts.ranks.push(`${e.name}：${RANK[e.from] || e.from} → ${RANK[e.to] || e.to}`);
  }
  // 待升階：Rookie 加入滿 7 天（查不到加入時間＝更早加入）
  const roster = (d.glog && d.glog.roster) || {};
  for (const [slug, r] of Object.entries(roster)) {
    if (r.rank !== ROOKIE) continue;
    const j = ((d.glog.events) || []).filter((e) => e.type === "join" && e.slug === slug).map((e) => Date.parse(e.t)).sort((a, b) => b - a)[0];
    const days = j ? Math.floor((now - j) / day) : null;
    if (days == null || days >= PROMOTE_DAYS) facts.promote.push(`${r.name}（${days == null ? "加入超過 30 天" : "加入 " + days + " 天"}）`);
  }
  // 最近一天升級：有即時資料時＝現在等級 vs 昨天（含）以前最後一次快照；沒有就用快照最後兩筆
  const today = new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
  for (const [key, arr] of Object.entries((d.hist && d.hist.chars) || {})) {
    if (!arr || !arr.length) continue;
    const rc = ((d.roster && d.roster.chars) || []).find((c) => String(c.key).toLowerCase() === key.toLowerCase());
    let a, b;
    if (rc && rc.liveLevel) { a = [...arr].reverse().find((x) => x.d < today && x.lv > 0); b = { lv: rc.liveLevel }; }
    else if (arr.length >= 2) { a = arr[arr.length - 2]; b = arr[arr.length - 1]; }
    if (a && a.lv > 0 && b.lv > a.lv) facts.levels.push({ name: rc ? rc.name : key.split("/").pop().split("-")[0], realm: rc && rc.realm, from: a.lv, to: b.lv });
  }
  facts.levels.sort((x, y) => (y.to - y.from) - (x.to - x.from) || y.to - x.to);
  // 好幾天沒上線（以玩家計：大小號裡最近一次登入）
  const last = {};
  for (const c of (d.roster && d.roster.chars) || []) {
    const slug = String(c.key || "").split("/").pop().toLowerCase(), p = P[slug] || c.player || c.name;
    if (!c.lastLogin) continue;
    if (!last[p] || c.lastLogin > last[p].t) last[p] = { t: c.lastLogin, name: c.name };
  }
  for (const [p, v] of Object.entries(last)) {
    const days = Math.floor((now - v.t) / day);
    if (days >= IDLE_DAYS) facts.idle.push({ p, days });
  }
  facts.idle.sort((a, b) => b.days - a.days);
  // 給 AI 的背景：人數、活躍度、近 7 天升級
  const ps = Object.values(last);
  facts.ctx = {
    players: ps.length, chars: ((d.roster && d.roster.chars) || []).length,
    onlineSinceYesterday: ps.filter((v) => v.t >= Date.parse(new Date(now + 8 * 3600e3 - day).toISOString().slice(0, 10) + "T00:00:00+08:00")).length,
    live: !!d.live, online7d: ps.filter((v) => now - v.t < 7 * day).length,
    week: Object.entries((d.hist && d.hist.chars) || {}).map(([k, arr]) => {
      if (!arr || arr.length < 2) return null;
      const b = arr[arr.length - 1], a = arr.find((x) => Date.parse(x.d) >= now - 8 * day && x.lv > 0);
      if (!a || !(b.lv > a.lv)) return null;
      const rc = ((d.roster && d.roster.chars) || []).find((c) => String(c.key).toLowerCase() === k.toLowerCase());
      return { name: rc ? rc.name : k.split("/").pop().split("-")[0], gain: b.lv - a.lv, lv: b.lv };
    }).filter(Boolean).sort((x, y) => y.gain - x.gain).slice(0, 5),
  };
  // 公會倉庫（過去 24 小時，只記進出）
  if (d.gb && d.gb.entries) {
    const list = d.gb.entries.filter((e) => e.ts * 1000 >= since && e.t !== "move" && e.t !== "withdrawForTab");
    const items = list.filter((e) => e.k !== "M");
    const dep = items.filter((e) => e.t === "deposit"), wd = items.filter((e) => e.t === "withdraw");
    const byWho = {};
    for (const e of wd) { const w = e.n === "?" ? "（名字讀不到）" : e.n; byWho[w] = (byWho[w] || 0) + (e.c || 1); }
    facts.gb = { n: list.length, dep: dep.reduce((s, e) => s + (e.c || 1), 0), wd: wd.reduce((s, e) => s + (e.c || 1), 0),
      topWd: Object.entries(byWho).sort((a, b) => b[1] - a[1]).slice(0, 3), last: d.gb.entries.length ? Math.max(...d.gb.entries.map((e) => e.ts)) * 1000 : 0 };
  }
  // 拍賣場熱銷（24 小時估計成交額前 3）
  if (d.ah && d.ah.hot) facts.hot = d.ah.hot.slice().sort((a, b) => b[4] - a[4]).slice(0, 3).map((h) => `${h[0]}（賣出約 ${h[2]} 個，均價 ${gold(h[3])}）`);
  // 官方公告（過去 24 小時新看到的）
  for (const n of ((d.news && d.news.items) || []).concat((d.manual && d.manual.items) || d.manual || [])) {
    const t = Date.parse(n.seen || n.date || 0);
    if (t >= since && n.title) facts.news.push(n.title);
  }
  return facts;
}

// 規則產生的待辦（AI 失敗時直接用；AI 成功時給它當素材）
function todos(f) {
  const t = [];
  for (const x of f.promote) t.push(`把 ${x.replace(/（.*/, "")} 升 Power Ranger（${(x.match(/（(.*)）/) || [])[1] || "滿 7 天"}）`);
  for (const x of f.joins) t.push(`歡迎新人 ${x}`);
  for (const x of f.idle.filter((v) => v.days >= 14).slice(0, 2)) t.push(`私訊「${x.p}」問候一下（${x.days} 天沒上線）`);
  if (f.gb && f.gb.topWd && f.gb.topWd[0] && f.gb.topWd[0][1] >= 20) t.push(`確認倉庫：${f.gb.topWd[0][0]} 昨天取出 ${f.gb.topWd[0][1]} 個`);
  if (f.gb && !f.gb.n && f.gb.last && Date.now() - f.gb.last > 3 * 86400e3) t.push("請幹部貼一次倉庫代碼（超過 3 天沒更新）");
  return t;
}

// 日報格式（會長選的 B 版：待辦清單在最上面，數字當參考）
function format(f, ai, now = Date.now()) {
  ai = typeof ai === "string" ? parseAi(ai) : (ai || {});
  const list = (ai.todo && ai.todo.length ? ai.todo : todos(f)).slice(0, 5);
  const L = [`📜 天崩日報｜${twDate(now)}`, "", "✅ 今天可以做"];
  L.push(...(list.length ? list.map((x) => "☐ " + x) : ["今天沒有特別要處理的事，好好玩~"]));
  if (ai.note) L.push("", "🧭 " + ai.note);
  L.push("", "📊 數字");
  const row = (label, arr, n = 6) => { if (arr && arr.length) L.push(`・${label}：${arr.slice(0, n).join("、")}${arr.length > n ? ` 等 ${arr.length} 人` : ""}`); };
  if (f.ctx) L.push(`・上線：昨天起 ${f.ctx.onlineSinceYesterday} 人（7 天 ${f.ctx.online7d} 人，共 ${f.ctx.players} 位玩家）`);
  const dup = (n) => f.levels.filter((y) => y.name === n).length > 1; // 同名大小號加姓氏區分
  row("升級", f.levels.map((x) => `${x.name}${dup(x.name) && x.realm ? "-" + x.realm : ""} ${x.from}→${x.to}`));
  row("新加入", f.joins);
  row("小號加入", f.altJoins);
  row("離開", f.leaves);
  row("階級變動", f.ranks);
  row("待升階", f.promote);
  row("沒上線", f.idle.map((x) => `${x.p} ${x.days} 天`), 4);
  if (f.gb && f.gb.n) L.push(`・倉庫：存入 ${f.gb.dep} 個、取出 ${f.gb.wd} 個${f.gb.topWd.length ? `（${f.gb.topWd.map(([w, q]) => `${w} ${q}`).join("、")}）` : ""}`);
  if (f.hot && f.hot.length) L.push(`・熱銷：${f.hot.map((h) => h.replace(/（賣出約 (\d+) 個.*）/, " $1 個")).join("、")}`);
  row("公告", f.news, 3);
  L.push("", `🔗 詳細：${SITE}`);
  return L.join("\n");
}

// AI 回傳：「☐ 」開頭的是待辦，「🧭 」開頭的是一句話概況
function parseAi(t) {
  const lines = String(t || "").split("\n").map((x) => x.trim()).filter(Boolean);
  return {
    todo: lines.filter((x) => /^[☐□-]/.test(x)).map((x) => x.replace(/^[☐□-]\s*/, "")).filter(Boolean),
    note: (lines.find((x) => x.startsWith("🧭")) || "").replace(/^🧭\s*/, ""),
  };
}

// AI 重點摘要（失敗或沒設定就省略）
async function aiSummary(f) {
  const KEY = process.env.ANTHROPIC_API_KEY;
  aiSummary.err = "";
  if (!KEY) { aiSummary.err = "Vercel 沒有設定 ANTHROPIC_API_KEY"; return ""; }
  const prompt = `你是魔獸世界《永恆》公會「天崩開局穿越整頓聯盟」的小幫手，每天早上替會長整理「今天可以做」的待辦清單。根據下面的公會資料，用繁體中文、台灣玩家用語寫。

輸出格式（純文字，不要 Markdown，不要其他段落）：
☐ 待辦 1
☐ 待辦 2
（2～4 項，每項一行、20 字內、具體到人名，例如「把吼一升 Power Ranger」「私訊我這一生問候」「歡迎新人吼一」「找北境、Maat 組隊衝 60」）
🧭 一句話概況（30 字內，昨天整體氣氛）

素材：candidates＝程式依規則整理的待辦，優先採用（可以改寫得更自然）；不夠再從資料補（例如表揚升級很多的人、拍賣場商機）。
欄位說明：levels＝最近一天的升級；ctx.onlineSinceYesterday＝昨天 0 點到現在上線的玩家數；ctx.week＝近 7 天升級最多的人；gb.wd＝倉庫取出的物品個數；idle＝玩家幾天沒上線；promote＝可以從 Rookie 升 Power Ranger 的人；joins＝新成員；altJoins＝老成員的小號，不要建議歡迎。

規則：只根據資料，不要編造；不要建議踢人、降階或懲罰；升階只能建議，由會長決定。

${JSON.stringify({ ...f, candidates: todos(f) })}`;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: process.env.AI_MODEL || "claude-haiku-5-5", max_tokens: 2000, thinking: { type: "disabled" }, messages: [{ role: "user", content: prompt }] }),
    });
    if (!r.ok) { aiSummary.err = `AI 回應 ${r.status}：${(await r.text()).slice(0, 300)}`; return ""; }
    const j = await r.json();
    const t = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    if (!t) aiSummary.err = `AI 沒有回傳文字（stop_reason=${j.stop_reason}，內容類型=${(j.content || []).map((c) => c.type).join(",") || "空"}）`;
    return t;
  } catch (e) { aiSummary.err = "連不到 AI：" + e.message; return ""; }
}

async function recipients() { return (await store.cmd("SMEMBERS", "daily:to")) || []; }

async function pushTo(to, text) {
  const TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN || "";
  if (!TOKEN) throw new Error("沒有設定 LINE_CHANNEL_ACCESS_TOKEN");
  const r = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ to, messages: [{ type: "text", text: text.slice(0, 4900) }] }),
  });
  if (!r.ok) throw new Error(`LINE 回應 ${r.status}：${(await r.text()).slice(0, 120)}`);
}

// 產生報告並寄出；only = 只寄給這些 userId（測試用）
async function run({ only, dry } = {}) {
  const data = await gather();
  const facts = build(data);
  const summary = await aiSummary(facts);
  const text = format(facts, summary);
  if (dry) return { text, sent: [], aiErr: aiSummary.err };
  const to = only && only.length ? only : await recipients();
  const sent = [], failed = [];
  for (const u of to) { try { await pushTo(u, text); sent.push(u); } catch (e) { failed.push({ u, err: e.message }); } }
  return { text, sent, failed, aiErr: aiSummary.err };
}

module.exports = { run, build, format, gather, recipients, todos, parseAi };
