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
    if (a && a.lv > 0 && b.lv > a.lv) facts.levels.push({ name: rc ? rc.name : key.split("/").pop().split("-")[0], from: a.lv, to: b.lv });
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

function format(f, summary, now = Date.now()) {
  const L = [`📜 天崩公會日報｜${twDate(now)}`];
  if (summary) L.push("", "🤖 AI 彙整", summary.trim(), "", "──────────");
  const sec = (title, arr) => { if (arr && arr.length) L.push("", title, ...arr.map((x) => "・" + x)); };
  sec("👋 新加入", f.joins);
  sec("🧸 成員的小號加入", f.altJoins);
  sec("🚪 離開", f.leaves);
  sec("🎖 階級變動", f.ranks);
  sec("⬆ 待升階（Rookie 滿 7 天可升 Power Ranger）", f.promote);
  sec("📈 最近一天升級", f.levels.slice(0, 8).map((x) => `${x.name} ${x.from} → ${x.to}`));
  sec(`💤 ${IDLE_DAYS} 天以上沒上線`, f.idle.slice(0, 6).map((x) => `${x.p}（${x.days} 天）`));
  if (f.gb) {
    if (f.gb.n) sec("🏦 公會倉庫（過去 24 小時）", [`存入 ${f.gb.dep} 個、取出 ${f.gb.wd} 個`, ...f.gb.topWd.map(([w, q]) => `${w} 取出 ${q} 個`)]);
    else if (f.gb.last && Date.now() - f.gb.last > 3 * 86400e3) L.push("", "🏦 公會倉庫：超過 3 天沒有幹部貼代碼，紀錄可能不完整");
  }
  sec("🔥 拍賣場熱銷", f.hot);
  sec("📢 官方公告", f.news);
  if (L.length <= 3) L.push("", "昨天公會很平靜，沒有特別的變動。");
  L.push("", `詳細：${SITE}`);
  return L.join("\n");
}

// AI 重點摘要（失敗或沒設定就省略）
async function aiSummary(f) {
  const KEY = process.env.ANTHROPIC_API_KEY;
  aiSummary.err = "";
  if (!KEY) { aiSummary.err = "Vercel 沒有設定 ANTHROPIC_API_KEY"; return ""; }
  const prompt = `你是魔獸世界《永恆》公會「天崩開局穿越整頓聯盟」的小幫手，每天早上替會長寫一段「AI 彙整」。根據下面的公會資料（昨日動態＋背景 ctx：玩家數、昨天 0 點到現在、7 天內上線人數、近 7 天升級最多的人），用繁體中文、台灣玩家用語寫給會長看。

格式（純文字，LINE 會直接顯示，不要用 Markdown 的 # 或 **）：
🧭 公會概況：2～3 句，整體活躍度和昨天的氣氛。
🌟 值得表揚：1～2 句，點名表現亮眼的人（升級多、新加入、拍賣場或倉庫有貢獻）。
💬 需要關心：1～2 句，例如待升階、很久沒上線的人、倉庫異常；沒有就寫「沒有特別需要注意的」。
✅ 今天可以做：1～2 個具體小建議（例如幫誰升階、歡迎新人、找沒上線的人聊聊）。

欄位說明：levels＝最近一天的升級（from→to）；ctx.onlineSinceYesterday＝昨天 0 點到現在有上線的玩家數（大小號算一人）；ctx.week＝近 7 天升級最多的人（gain＝7 天共升幾級）；gb.dep／gb.wd＝倉庫過去 24 小時存入／取出的「物品個數」（不是次數），gb.topWd＝誰取出幾個；idle＝玩家幾天沒上線；promote＝可以從 Rookie 升 Power Ranger 的人。說「昨天」和「這週」時要用對應的欄位，不要混在一起。joins＝新成員（可以建議歡迎）；altJoins＝老成員開的小號，不是新人，不要建議歡迎、也不要算進新成員人數。

規則：只根據資料，不要編造；不要逐條重複下面清單已有的所有數字；不要建議踢人或懲罰；口吻輕鬆友善、精簡，全部不超過 250 字。

${JSON.stringify(f)}`;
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

module.exports = { run, build, format, gather, recipients };
