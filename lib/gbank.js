// 公會倉庫紀錄：解開天崩助手的匯出代碼、合併進資料庫
// 代碼格式：TB1:<adler32 檢查碼>:<base64>；內容一行一筆，欄位用 tab 分隔
//   TB1  公會 匯出者 匯出時間 版本
//   N    分頁編號 分頁名稱
//   E    分頁 類型 人名 物品ID 物品名 數量 來源頁 目的頁 金額 時間
const GUILD = "天崩開局穿越整頓聯盟";
const KEEP_DAYS = 180;
const MATCH_SEC = 2 * 3600; // 遊戲只給「幾小時前」，同一筆在不同人那裡的時間會差 1～2 小時

function adler(buf) {
  let a = 1, b = 0;
  for (const x of buf) { a = (a + x) % 65521; b = (b + a) % 65521; }
  return ((b * 65536 + a) >>> 0).toString(16).padStart(8, "0");
}

function decode(code) {
  code = String(code || "").replace(/\s+/g, "");
  const m = code.match(/^TB1:([0-9a-f]{8}):([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error("這不是天崩助手的倉庫代碼（應該以 TB1: 開頭）。");
  const buf = Buffer.from(m[2], "base64");
  if (adler(buf) !== m[1]) throw new Error("代碼不完整或被改過，請在遊戲裡重新按「全選」複製一次。");
  const lines = buf.toString("utf8").split("\n");
  const h = lines[0].split("\t");
  if (h[0] !== "TB1") throw new Error("代碼格式不對。");
  const out = { guild: h[1], by: h[2], at: Number(h[3]) || 0, ver: h[4] || "", names: {}, entries: [] };
  for (const line of lines.slice(1)) {
    const f = line.split("\t");
    if (f[0] === "N") out.names[f[1]] = f[2];
    else if (f[0] === "E") {
      const e = { k: f[1], t: f[2], n: f[3], ts: Number(f[10]) || 0 };
      if (f[4]) e.i = Number(f[4]);
      if (f[5]) e.in = f[5];
      if (f[6]) e.c = Number(f[6]);
      if (f[7]) e.t1 = f[7];
      if (f[8]) e.t2 = f[8];
      if (f[9]) e.a = Number(f[9]);
      // 分頁之間的移動不記（會長決定只記進出）
      if (e.t && e.n && e.ts && e.t !== "move") out.entries.push(e);
    }
  }
  return out;
}

// 人名不放進比對的 key：遊戲有時讀不到人名（記成 "?"），之後別人傳來有名字的同一筆就補上
const key = (e) => [e.k, e.t, e.i || "", e.c || "", e.t1 || "", e.t2 || "", e.a || ""].join("|");
const sameName = (a, b) => a.n === b.n || a.n === "?" || b.n === "?";

// 合併：同一筆（同分頁、類型、人、物品、數量、金額，時間差 2 小時內）只算一次，記下有誰傳過
// 一次貼上的代碼裡重複的（同一小時拿兩次一樣的東西）一對一配對，不會被併掉
function merge(data, dec, account, now) {
  data = data || {};
  data.entries = data.entries || [];
  data.names = Object.assign(data.names || {}, dec.names);
  const byKey = new Map();
  data.entries.forEach((e, idx) => { const k = key(e); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(idx); });
  const used = new Set();
  let added = 0, matched = 0;
  const incoming = dec.entries.slice().sort((a, b) => a.ts - b.ts);
  for (const e of incoming) {
    const cands = byKey.get(key(e)) || [];
    let best = -1, bestD = Infinity;
    for (const idx of cands) {
      if (used.has(idx) || !sameName(data.entries[idx], e)) continue;
      const d = Math.abs(data.entries[idx].ts - e.ts);
      if (d <= MATCH_SEC && d < bestD) { best = idx; bestD = d; }
    }
    if (best >= 0) {
      used.add(best);
      const s = data.entries[best];
      if (s.n === "?" && e.n !== "?") s.n = e.n;
      s.src = s.src || [];
      if (!s.src.includes(account)) s.src.push(account);
      matched++;
    } else {
      const s = Object.assign({}, e, { src: [account], add: now });
      data.entries.push(s);
      const k = key(s);
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(data.entries.length - 1);
      used.add(data.entries.length - 1);
      added++;
    }
  }
  const dup = dedupeUnknown(data);
  const cut = now - KEEP_DAYS * 86400;
  const before = data.entries.length;
  data.entries = data.entries.filter((e) => e.ts >= cut).sort((a, b) => a.ts - b.ts);
  return { data, added, matched, pruned: before - data.entries.length, dup };
}

// 舊版插件（0.3.0.test4 以前）同一筆有時記成兩筆：一筆有名字、一筆是 "?"。
// 把 "?" 那筆併進同一筆有名字的（一對一；同分頁、類型、物品、數量、金額、時間差 2 小時內）
function dedupeUnknown(data) {
  const named = new Map();
  data.entries.forEach((e, i) => { if (e.n !== "?") { const k = key(e); if (!named.has(k)) named.set(k, []); named.get(k).push(i); } });
  const taken = new Set(), drop = new Set();
  data.entries.forEach((e, i) => {
    if (e.n !== "?") return;
    let best = -1, bestD = Infinity;
    for (const j of named.get(key(e)) || []) {
      if (taken.has(j)) continue;
      const d = Math.abs(data.entries[j].ts - e.ts);
      if (d <= MATCH_SEC && d < bestD) { best = j; bestD = d; }
    }
    if (best >= 0) {
      taken.add(best); drop.add(i);
      const s = data.entries[best];
      for (const a of e.src || []) { s.src = s.src || []; if (!s.src.includes(a)) s.src.push(a); }
    }
  });
  if (drop.size) data.entries = data.entries.filter((_, i) => !drop.has(i));
  return drop.size;
}

module.exports = { GUILD, KEEP_DAYS, adler, decode, merge, key, dedupeUnknown };
