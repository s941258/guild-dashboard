// 拍賣場價格（台服永恆版・PvP 部落拍賣場），資料：Blizzard 官方 Game Data API
// 每小時由 GitHub Actions 執行，結果存到 ah-data 分支（每次整個覆蓋，不留舊歷史）。
// 依暴雪條款：只公開彙整後的價格，標註來源，所有暴雪資料最多保留 30 天。 （金鑰更新後測試）
const fs = require("fs");
const path = require("path");

const ID = process.env.BLIZZARD_CLIENT_ID, SECRET = process.env.BLIZZARD_CLIENT_SECRET;
const OUT = process.argv[2] || "ahd";          // ah-data 分支的工作資料夾
const HOST = "https://tw.api.blizzard.com";
const NS_DYN = "dynamic-forever-tw", NS_STATIC = "static-forever-tw";
const RULESET = 1;                             // 1 = PvP
const HOUSE = 113;                             // PvP 部落拍賣場（對照 wowfah 掛單數確認）
const HOUSE_BW = 116;                          // PvP 黑水灣拍賣場（中立，兩個陣營都能用）
const FEE = 0.05, FEE_BW = 0.15;               // 拍賣場成交手續費：陣營 5%、中立 15%（經典版規則）
const KEEP_DAYS = 30;                          // 暴雪條款：資料最多保留 30 天
const NAME_TTL_DAYS = 25;                      // 物品名稱也是暴雪資料，25 天重抓一次
const MAX_NAME_FETCH = 5000;
const MISS_TTL_DAYS = 3;                        // 查無名稱的物品，3 天後再試

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

let T;
async function token() {
  const r = await fetch("https://oauth.battle.net/token", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(ID + ":" + SECRET).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error("token " + r.status);
  T = (await r.json()).access_token;
}
async function api(p, ns, tries = 3) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(`${HOST}${p}?namespace=${ns}&locale=zh_TW`, { headers: { Authorization: "Bearer " + T } });
    if (r.status === 429 || r.status >= 500) { await sleep(1500 * (i + 1)); continue; }
    return { status: r.status, j: r.ok ? await r.json() : null, lm: r.headers.get("last-modified") };
  }
  return { status: 0, j: null };
}

// 公會用得到的物品名稱（令狀成品與材料、木箱材料、配方材料），用來記每日走勢
function watchNames() {
  const s = new Set();
  const addMats = (str) => (str || "").split("、").forEach((x) => { const m = x.trim().match(/^(.+?)\s+\d+$/); if (m) s.add(m[1].replace(/\*$/, "").trim()); });
  const writs = readJson("data/writs.json", { writs: [] }).writs || [];
  for (const w of writs) { if (w.item) s.add(w.item); addMats(w.mats); }
  const favor = readJson("data/favor.json", {});
  for (const list of Object.values(favor.crates || {})) for (const c of list) for (const f of c.fills) addMats(f);
  for (const list of Object.values(favor.recipes || {})) for (const r of list) addMats(r.mats);
  return s;
}

(async () => {
  if (!ID || !SECRET) throw new Error("缺少 BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET");
  fs.mkdirSync(OUT, { recursive: true });
  await token();

  // 1) 下載拍賣場：一般物品 + 可堆疊材料
  const a = await api(`/data/wow/ruleset/${RULESET}/auctions/${HOUSE}`, NS_DYN);
  const c = await api(`/data/wow/ruleset/${RULESET}/auctions/${HOUSE}/commodities`, NS_DYN);
  if (a.status !== 200 || c.status !== 200) throw new Error(`auctions ${a.status} / commodities ${c.status}`);
  const listings = [...(a.j.auctions || []), ...(c.j.auctions || [])];
  if (listings.length < 1000) throw new Error("掛單太少，可能是暴雪那邊暫時有問題：" + listings.length);

  // 2) 每樣物品：最低單價、市價（最便宜 15% 數量的加權平均）、總數量
  const group = (list) => {
    const by = new Map();
    for (const x of list) {
      const id = x.item && x.item.id; if (!id) continue;
      const q = x.quantity || 1;
      const unit = x.unit_price != null ? x.unit_price : (x.buyout != null ? Math.round(x.buyout / q) : null);
      if (unit == null || unit <= 0) continue;
      if (!by.has(id)) by.set(id, []);
      by.get(id).push([unit, q]);
    }
    for (const arr of by.values()) arr.sort((p, q) => p[0] - q[0]);
    return by;
  };
  const by = group(listings);
  const stats = new Map();
  for (const [id, arr] of by) {
    const total = arr.reduce((s, z) => s + z[1], 0);
    const want = Math.max(1, Math.ceil(total * 0.15));
    let got = 0, sum = 0;
    for (const [u, q] of arr) { const take = Math.min(q, want - got); sum += u * take; got += take; if (got >= want) break; }
    stats.set(id, [arr[0][0], Math.round(sum / got), total]);
  }

  // 2b) 黑水灣拍賣場（套利用）；抓不到不影響其他功能
  let byBW = new Map();
  const ba = await api(`/data/wow/ruleset/${RULESET}/auctions/${HOUSE_BW}`, NS_DYN);
  const bc = await api(`/data/wow/ruleset/${RULESET}/auctions/${HOUSE_BW}/commodities`, NS_DYN);
  if (ba.status === 200 && bc.status === 200) byBW = group([...(ba.j.auctions || []), ...(bc.j.auctions || [])]);

  // 3) 物品名稱（官方繁中），快取在 ah-data 分支，25 天後重抓
  const namesFile = path.join(OUT, "names.json");
  const cache = readJson(namesFile, {});
  const now = Date.now(), ttl = NAME_TTL_DAYS * 864e5;
  for (const k of Object.keys(cache)) if (!stats.has(+k) && now - cache[k][1] > KEEP_DAYS * 864e5) delete cache[k];
  const stale = (id) => !cache[id] || now - cache[id][1] > (cache[id][0] ? ttl : MISS_TTL_DAYS * 864e5) || (cache[id][0] && cache[id].length < 3);
  // 可堆疊材料優先（公會最常查的），再來才是裝備
  const comIds = new Set((c.j.auctions || []).map((x) => x.item && x.item.id));
  const need = [...new Set([...stats.keys(), ...byBW.keys()])].filter(stale).sort((x, y) => (comIds.has(y) ? 1 : 0) - (comIds.has(x) ? 1 : 0)).slice(0, MAX_NAME_FETCH);
  let nameOk = 0, nameMiss = 0, nameErr = 0;
  for (let i = 0; i < need.length; i += 6) {
    await Promise.all(need.slice(i, i + 6).map(async (id) => {
      const r = await api(`/data/wow/item/${id}`, NS_STATIC, 4);
      if (r.status === 200 && r.j && r.j.name) { cache[id] = [r.j.name, now, r.j.sell_price || 0]; nameOk++; }
      else if (r.status === 404) { cache[id] = [null, now]; nameMiss++; }
      else nameErr++;                                // 暫時錯誤不記，下次再試
    }));
    await sleep(100);
  }
  fs.writeFileSync(namesFile, JSON.stringify(cache));

  // 3b) 裝備資料（升級推薦用）：拍賣場上的非堆疊物品，記部位、需求等級、品質、類別、屬性、護甲、DPS；25 天重抓
  const equipFile = path.join(OUT, "equip.json"), equip = readJson(equipFile, {});
  for (const k of Object.keys(equip)) if (now - equip[k][equip[k].length - 1] > ttl) delete equip[k];
  const STAT_ZH = { STRENGTH: "力量", AGILITY: "敏捷", STAMINA: "耐力", INTELLECT: "智力", SPIRIT: "精神", FIRE_RESISTANCE: "火焰抗性", FROST_RESISTANCE: "冰霜抗性", NATURE_RESISTANCE: "自然抗性", SHADOW_RESISTANCE: "暗影抗性", ARCANE_RESISTANCE: "秘法抗性" };
  const eqNeed = [...stats.keys()].filter((id) => !comIds.has(id) && !equip[id]).slice(0, 1500);
  let eqOk = 0;
  for (let i = 0; i < eqNeed.length; i += 6) {
    await Promise.all(eqNeed.slice(i, i + 6).map(async (id) => {
      const r = await api(`/data/wow/item/${id}`, NS_STATIC, 3);
      if (r.status === 404) { equip[id] = [0, now]; return; }
      if (r.status !== 200 || !r.j) return;
      const j = r.j, inv = j.inventory_type && j.inventory_type.type;
      if (!inv || inv === "NON_EQUIP" || inv === "BAG" || inv === "AMMO" || inv === "QUIVER") { equip[id] = [0, now]; return; }
      const pi = j.preview_item || {}, st = {};
      for (const x of pi.stats || []) { const k = STAT_ZH[x.type && x.type.type] || (x.type && x.type.name); if (k && x.value) st[k] = (st[k] || 0) + (x.is_negated ? -x.value : x.value); }
      const dps = pi.weapon && pi.weapon.dps && pi.weapon.dps.value;
      equip[id] = [inv, j.required_level || 0, { POOR: 0, COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5 }[j.quality && j.quality.type] ?? 1,
        j.item_class && j.item_class.id, j.item_subclass && j.item_subclass.id, st, (pi.armor && pi.armor.value) || 0, dps ? Math.round(dps * 10) / 10 : 0, now];
      eqOk++;
    }));
    await sleep(100);
  }
  fs.writeFileSync(equipFile, JSON.stringify(equip));

  // 4) 依名稱輸出（同名多個 id 時取數量多的那個）
  const p = {};
  for (const [id, s] of stats) {
    const nm = cache[id] && cache[id][0]; if (!nm) continue;
    if (!p[nm] || p[nm][2] < s[2]) p[nm] = [s[0], s[1], s[2], id, cache[id][2] || 0];
  }

  // 5) 撿便宜：拍賣場一口價比商人收購價還低的掛單（買下直接賣 NPC 就賺）
  const flipBy = new Map();
  for (const [id, arr] of by) {
    const sell = cache[id] && cache[id][0] && cache[id][2]; if (!sell) continue;
    let units = 0, profit = 0;
    for (const [u, q] of arr) if (u < sell) { units += q; profit += (sell - u) * q; }
    if (profit >= 100) flipBy.set(id, [cache[id][0], id, arr[0][0], sell, units, profit]);
  }
  const flip = [...flipBy.values()].sort((x, y) => y[5] - x[5]).slice(0, 80);

  // 5b) 黑水灣套利：一邊買、另一邊用「目前最低價」賣出，扣掉賣方拍賣場手續費還有賺的
  //     可賣數量不超過對面現在掛的總數（避免一次灌爆市場）
  const arb = (from, to, fee) => {
    const out = [];
    for (const [id, src] of from) {
      const dst = to.get(id); const nm = cache[id] && cache[id][0]; if (!dst || !nm) continue;
      const sellAt = dst[0][0], net = Math.floor(sellAt * (1 - fee));
      if (sellAt > src[0][0] * 4) continue;      // 對面開價比這邊貴 4 倍以上，多半是亂開價、賣不掉，不列
      const depth = dst.reduce((s, z) => s + z[1], 0);
      let units = 0, profit = 0;
      for (const [u, q] of src) { if (u >= net || units >= depth) break; const take = Math.min(q, depth - units); units += take; profit += (net - u) * take; }
      if (profit >= 100) out.push([nm, id, src[0][0], sellAt, units, profit, depth]);
    }
    return out.sort((x, y) => y[5] - x[5]).slice(0, 60);
  };
  const arbToBW = byBW.size ? arb(by, byBW, FEE_BW) : [];
  const arbFromBW = byBW.size ? arb(byBW, by, FEE) : [];

  // 5b2) 傳承挑戰目錄（永恆版的成就；暴雪靜態資料，每 7 天重抓一次）
  const legFile = path.join(OUT, "legacy.json");
  let legacy = readJson(legFile, null);
  if (!legacy || now - (legacy.ts || 0) > 7 * 864e5) {
    try {
      const idx = await api("/data/wow/achievement/index", NS_STATIC, 3);
      const cats = await api("/data/wow/achievement-category/index", NS_STATIC, 3);
      const items = new Map();
      const ids = (idx.j && idx.j.achievements || []).map((a) => a.id);
      for (let i = 0; i < ids.length; i += 6) {
        await Promise.all(ids.slice(i, i + 6).map(async (id) => {
          const r = await api(`/data/wow/achievement/${id}`, NS_STATIC, 3); if (r.status !== 200 || !r.j) return;
          const a = r.j, pm = /(\d+)\s*點傳承點數/.exec(a.reward_description || ""), cat = a.category && a.category.name || "其他";
          const kids = ((a.criteria && a.criteria.child_criteria) || []).map((c) => [c.id, c.description || "", c.amount || 0, c.show_progress_bar ? 1 : 0]);
          const key = cat + "|" + a.name;
          const it = items.get(key) || { key, name: a.name, desc: a.description || "", cat, catId: a.category && a.category.id, pts: pm ? +pm[1] : 0, acct: !!a.is_account_wide, order: a.display_order || 0, kids: kids.map((k) => [k[1], k[2], k[3]]), v: {} };
          it.v[id] = kids.map((k) => k[0]);
          if (pm) it.pts = Math.max(it.pts, +pm[1]);
          items.set(key, it);
        }));
        await sleep(100);
      }
      if (items.size) legacy = { ts: now, updatedAt: new Date().toISOString(), cats: (cats.j && cats.j.categories || []).map((c) => [c.id, c.name]), items: [...items.values()].sort((a, b) => (a.catId - b.catId) || (a.order - b.order) || (a.name < b.name ? -1 : 1)) };
    } catch (e) { console.log("傳承挑戰目錄失敗", e.message); }
    if (legacy) fs.writeFileSync(legFile, JSON.stringify(legacy));
  }

  // 5b4) 全部配方目錄（暴雪官方，每 7 天重抓）：成品物品 → 哪個專業、分類、材料。物品頁的「怎麼做」用
  const rcFile = path.join(OUT, "recipecat.json");
  let rcat = readJson(rcFile, null);
  if (!rcat || now - (rcat.ts || 0) > 7 * 864e5) {
    try {
      const idx = await api("/data/wow/profession/index", NS_STATIC, 3);
      const byItem = {}; let n = 0;
      for (const p of (idx.j && idx.j.professions) || []) {
        if (!p.name) continue;
        const pj = await api(`/data/wow/profession/${p.id}`, NS_STATIC, 3);
        for (const t of (pj.j && pj.j.skill_tiers) || []) {
          const tj = await api(`/data/wow/profession/${p.id}/skill-tier/${t.id}`, NS_STATIC, 3);
          const recs = []; for (const c of (tj.j && tj.j.categories) || []) for (const r of c.recipes || []) recs.push([r.id, r.name, c.name]);
          for (let i = 0; i < recs.length; i += 6) {
            await Promise.all(recs.slice(i, i + 6).map(async ([rid, rname, cname]) => {
              const r = await api(`/data/wow/recipe/${rid}`, NS_STATIC, 3); if (r.status !== 200 || !r.j) return;
              const ci = r.j.crafted_item && r.j.crafted_item.id; if (!ci) return;
              const cq = r.j.crafted_quantity || {};
              (byItem[ci] = byItem[ci] || []).push([p.name, cname, rid, rname, (r.j.reagents || []).map((x) => [x.reagent && x.reagent.id, x.reagent && x.reagent.name, x.quantity || 1]), cq.value || cq.minimum || 1]);
              n++;
            }));
            await sleep(80);
          }
        }
      }
      if (n) rcat = { ts: now, updatedAt: new Date().toISOString(), items: byItem };
      console.log("配方目錄", n, "個配方");
    } catch (e) { console.log("配方目錄失敗", e.message); }
    if (rcat) fs.writeFileSync(rcFile, JSON.stringify(rcat));
  }

  // 5b3) 官方公告：魔獸世界台灣官網新聞（robots.txt 允許），只留《永恆》相關。熱修正文章會持續更新，用日期判斷有沒有更新
  try {
    const nf = path.join(OUT, "news.json"), news = readJson(nf, { items: [] });
    const r = await fetch("https://worldofwarcraft.blizzard.com/zh-tw/news", { headers: { "User-Agent": "TianBengGuildBot/1.0 (guild dashboard)" } });
    if (r.ok) {
      const html = await r.text(), dec = (x) => x.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      const re = /<article class="NewsBlog">([\s\S]*?)<\/article>/g; let m, n = 0;
      while ((m = re.exec(html))) {
        const a = m[1], title = dec(((/NewsBlog-title">([^<]*)</.exec(a)) || [])[1] || "").trim(), desc = dec(((/NewsBlog-desc[^>]*>([^<]*)</.exec(a)) || [])[1] || "").trim();
        const iso = ((/iso8601&quot;:&quot;([^&]+)&quot;/.exec(a)) || [])[1] || null, href = ((/href="(\/news\/(\d+)[^"]*)"/.exec(a)) || []);
        if (!title || !href[2] || !/永恆/.test(title + desc)) continue;
        const id = href[2], old = news.items.find((x) => x.id === id), url = "https://worldofwarcraft.blizzard.com/zh-tw" + href[1];
        if (old) { if (iso && iso !== old.date) { old.updated = iso; } Object.assign(old, { title, desc, url, date: iso || old.date }); }
        else news.items.push({ id, title, desc, url, date: iso, seen: new Date().toISOString() });
        n++;
      }
      // 熱修正文章：中文版常常翻譯落後（標題日期會更新、內容卻還停在舊的），比對中英文版最新的修正日期
      const MON = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
      const latest = (txt, en) => { let best = null;
        const reZh = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, reEn = /(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s*(\d{4})/g; let x;
        if (!en) while ((x = reZh.exec(txt))) { const d = `${x[1]}-${String(x[2]).padStart(2, "0")}-${String(x[3]).padStart(2, "0")}`; if (!best || d > best) best = d; }
        else while ((x = reEn.exec(txt))) { const d = `${x[3]}-${String(MON[x[1]]).padStart(2, "0")}-${String(x[2]).padStart(2, "0")}`; if (!best || d > best) best = d; }
        return best; };
      for (const it of news.items.filter((x) => /hotfix|修正項目|熱修正/i.test(x.title)).slice(0, 2)) {
        try {
          const [zh, en] = await Promise.all([it.url, `https://worldofwarcraft.blizzard.com/en-us/news/${it.id}`].map((u) => fetch(u, { headers: { "User-Agent": "TianBengGuildBot/1.0 (guild dashboard)" } }).then((r) => (r.ok ? r.text() : ""))));
          const body = (h) => { const i = h.indexOf("detail"); return h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " "); };
          it.zhLatest = latest(body(zh), false); it.enLatest = latest(body(en), true);
          it.enUrl = `https://worldofwarcraft.blizzard.com/en-us/news/${it.id}`;
        } catch {}
      }
      // 美服論壇永恆版分區：暴雪員工發的主題（藍帖）。robots.txt 允許讀主題列表的 JSON（不允許 RSS 和藍帖追蹤頁）
      try {
        const STAFF = /^(kaivax|linxy|aggrend|ythisens|brak|holinka|randolph|elerdae|gorkun|blizzard)/i;
        const fr = await fetch("https://us.forums.blizzard.com/en/wow/c/wow-forever/346.json", { headers: { "User-Agent": "TianBengGuildBot/1.0 (guild dashboard)" } });
        if (fr.ok) { const fj = await fr.json(); const users = new Map((fj.users || []).map((u) => [u.id, u]));
          for (const t of (fj.topic_list && fj.topic_list.topics) || []) {
            const op = (t.posters || []).find((p) => /Original Poster/i.test(p.description || "")); const u = op && users.get(op.user_id);
            const who = (t.topic_creator && t.topic_creator.alias_name) || (u && (u.name || u.username)) || "";
            if (!(STAFF.test(who) || STAFF.test((u && u.username) || "") || t.pinned_globally)) continue;
            const id = "f" + t.id, url = `https://us.forums.blizzard.com/en/wow/t/${t.slug}/${t.id}`;
            const old = news.items.find((x) => x.id === id);
            const it = { id, title: t.title, desc: (t.excerpt || "").replace(/&hellip;|…/g, "…").replace(/<[^>]+>/g, "").slice(0, 200), url, date: t.created_at, src: `美服論壇藍帖（${who.replace(/-.*/, "") || "暴雪"}），英文原文`, en: 1 };
            if (old) Object.assign(old, it); else news.items.push(Object.assign(it, { seen: new Date().toISOString() }));
            n++;
          } }
      } catch (e) { console.log("論壇藍帖讀取失敗", e.message); }
      news.items.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      const cut = Date.now() - KEEP_DAYS * 864e5; news.items = news.items.filter((x) => Date.parse(x.date || x.seen) > cut).slice(0, 40);
      news.updatedAt = new Date().toISOString();
      fs.writeFileSync(nf, JSON.stringify(news));
      console.log("官方公告", n, "篇永恆相關");
    }
  } catch (e) { console.log("官方公告讀取失敗", e.message); }

  // 5c) 熱銷榜（估計）：比對上一小時的掛單。掛單還剩很久卻消失＝多半被買走；
  //     剩餘時間到了才消失＝過期，不算。同物品同數量、價格差不多的新掛單視為「取消重掛」，也不算。
  //     只存掛單編號、物品、數量、單價（沒有賣家），1 小時後覆蓋；彙整後的成交量保留 30 天。
  const TLV = { SHORT: 0, MEDIUM: 1, LONG: 2, VERY_LONG: 3 };
  const curA = {};
  const addCur = (list, pre) => { for (const x of list || []) {
    if (!x.id || !x.item || !x.item.id) continue;
    const q = x.quantity || 1;
    const u = x.unit_price != null ? x.unit_price : (x.buyout != null ? Math.round(x.buyout / q) : 0);
    curA[pre + x.id] = [x.item.id, q, u || 0, TLV[x.time_left] ?? 0];
  } };
  addCur(a.j.auctions, "a"); addCur(c.j.auctions, "c");
  const lmT = Date.parse(a.lm || "") || Date.now();
  const prevFile = path.join(OUT, "prev.json"), salesFile = path.join(OUT, "sales.json");
  const prev = readJson(prevFile, null);
  const sales = readJson(salesFile, { hours: [], days: {} });
  let salesNote = "沒有上一小時資料";
  if (prev && prev.a && prev.lmT === lmT) salesNote = "暴雪資料還沒更新";
  else if (prev && prev.a && lmT - prev.lmT > 0 && lmT - prev.lmT < 2.6 * 3600e3) {
    const minTl = lmT - prev.lmT > 2.1 * 3600e3 ? 3 : 2;
    const fresh = new Map();                     // 物品 → 新掛單 [數量, 單價]
    for (const [k, v] of Object.entries(curA)) if (!prev.a[k]) { if (!fresh.has(v[0])) fresh.set(v[0], []); fresh.get(v[0]).push([v[1], v[2]]); }
    const s = {}; let relist = 0;
    for (const [k, o] of Object.entries(prev.a)) {
      const cur = curA[k]; let q = 0;
      if (cur) { if (cur[1] < o[1]) q = o[1] - cur[1]; }
      else if (o[3] >= minTl) {
        const arr = fresh.get(o[0]);
        const i = arr ? arr.findIndex(([nq, nu]) => nq === o[1] && nu <= o[2] * 1.05 && nu >= o[2] * 0.6) : -1;
        if (i >= 0) { arr.splice(i, 1); relist++; continue; }
        q = o[1];
      }
      if (q > 0 && o[2] > 0) { const e = s[o[0]] || (s[o[0]] = [0, 0]); e[0] += q; e[1] += q * o[2]; }
    }
    sales.hours.push({ t: new Date(lmT).toISOString(), s });
    const d = today(), dd = sales.days[d] || (sales.days[d] = {});
    for (const [id, [q, v]] of Object.entries(s)) { const e = dd[id] || (dd[id] = [0, 0]); e[0] += q; e[1] += v; }
    salesNote = `估計賣出 ${Object.keys(s).length} 樣・排除重掛 ${relist} 張`;
  } else if (prev && prev.a) salesNote = "上次資料太舊，重新開始";
  if (!(prev && prev.a && prev.lmT === lmT)) fs.writeFileSync(prevFile, JSON.stringify({ lmT, a: curA }));
  sales.hours = sales.hours.filter((h) => Date.parse(h.t) > Date.now() - 7 * 864e5);
  { const cut = new Date(Date.now() - (KEEP_DAYS - 1) * 864e5).toISOString().slice(0, 10); for (const k of Object.keys(sales.days)) if (k < cut) delete sales.days[k]; }
  fs.writeFileSync(salesFile, JSON.stringify(sales));
  const sumSince = (ms) => { const m = new Map(); let n = 0;
    for (const h of sales.hours) if (Date.parse(h.t) > Date.now() - ms) { n++; for (const [id, [q, v]] of Object.entries(h.s)) { const e = m.get(+id) || [0, 0]; e[0] += q; e[1] += v; m.set(+id, e); } }
    return [m, n]; };
  const [s24, h24] = sumSince(864e5), [s7, h7] = sumSince(7 * 864e5);
  const hotIds = new Set([...[...s24].sort((x, y) => y[1][0] - x[1][0]).slice(0, 100).map((x) => x[0]), ...[...s24].sort((x, y) => y[1][1] - x[1][1]).slice(0, 100).map((x) => x[0]),
    ...[...s7].sort((x, y) => y[1][0] - x[1][0]).slice(0, 100).map((x) => x[0]), ...[...s7].sort((x, y) => y[1][1] - x[1][1]).slice(0, 100).map((x) => x[0])]);
  const hot = [];
  for (const id of hotIds) { const nm = cache[id] && cache[id][0]; if (!nm) continue;
    const a1 = s24.get(id) || [0, 0], a7 = s7.get(id) || [0, 0], st = stats.get(id);
    hot.push([nm, id, a1[0], a1[0] ? Math.round(a1[1] / a1[0]) : 0, a1[1], a7[0], a7[0] ? Math.round(a7[1] / a7[0]) : 0, a7[1], st ? st[2] : 0, st ? st[1] : 0]); }

  // 5d) 做了賣最賺：公會成員會的配方，成品市價（扣 5% 手續費）減材料成本。
  //     材料拍賣場沒有的，用暴雪的商人售價估（多半是線、瓶子這類商人材料）；都沒有就不算。
  const recNow = readJson(path.join(OUT, "recipes.json"), {});
  const vendFile = path.join(OUT, "vendor.json"), vend = readJson(vendFile, {});
  for (const k of Object.keys(vend)) if (now - vend[k][2] > ttl) delete vend[k];
  const needV = new Set();
  for (const r of Object.values(recNow)) if (r && Array.isArray(r[5])) for (const [mid] of r[5]) if (!stats.has(mid) && !vend[mid]) needV.add(mid);
  for (const ids = [...needV].slice(0, 400), i0 = { i: 0 }; i0.i < ids.length; i0.i += 6) {
    await Promise.all(ids.slice(i0.i, i0.i + 6).map(async (id) => {
      const r = await api(`/data/wow/item/${id}`, NS_STATIC, 3);
      if (r.status === 200 && r.j) vend[id] = [r.j.name || null, r.j.purchase_price || 0, now];
      else if (r.status === 404) vend[id] = [null, 0, now];
    }));
    await sleep(100);
  }
  fs.writeFileSync(vendFile, JSON.stringify(vend));
  const mname = (id) => (cache[id] && cache[id][0]) || (vend[id] && vend[id][0]) || null;
  const craft = [];
  for (const [rid, r] of Object.entries(recNow)) {
    if (!r || !r[1] || !Array.isArray(r[5]) || !r[5].length) continue;
    const out = stats.get(r[1]); const nm = cache[r[1]] && cache[r[1]][0] || r[0]; if (!out || !nm) continue;
    let cost = 0, ok = true, usedVend = false; const mats = [];
    for (const [mid, mq] of r[5]) {
      const st = stats.get(mid); let u = st ? st[1] : null, v = false;
      if (u == null && vend[mid] && vend[mid][1] > 0) { u = vend[mid][1]; v = usedVend = true; }
      const mn = mname(mid);
      if (u == null || !mn) { ok = false; break; }
      cost += u * mq; mats.push([mn, mid, mq, u, v ? 1 : 0]);
    }
    if (!ok) continue;
    const cq = r[6] || 1, net = Math.floor(out[1] * cq * (1 - FEE)), profit = net - cost;
    if (profit <= 0) continue;
    const sold = s24.get(r[1]), sold7 = s7.get(r[1]);
    craft.push([+rid, nm, r[1], r[2] ?? 1, cost, out[1], cq, profit, usedVend ? 1 : 0, out[2], sold ? sold[0] : 0, sold7 ? sold7[0] : 0, mats]);
  }
  craft.sort((x, y) => y[7] - x[7]); craft.splice(150);
  const updatedAt = new Date().toISOString();
  fs.writeFileSync(path.join(OUT, "ah.json"), JSON.stringify({
    source: "Blizzard Entertainment 官方 API・魔獸世界：永恆 台服・PvP 部落拍賣場",
    updatedAt, blizzardLastModified: a.lm || null,
    listings: listings.length, items: stats.size, named: Object.keys(p).length,
    unit: "銅（1 金 = 10000 銅）", fields: ["最低單價", "市價", "總數量", "物品ID", "商人收購價"], p,
    flipFields: ["名稱", "物品ID", "最低單價", "商人收購價", "可撿數量", "總利潤"], flip,
    arbFields: ["名稱", "物品ID", "買入最低單價", "賣出參考價（對面最低價）", "可做數量", "總利潤（已扣手續費）", "對面掛單數"],
    arbFee: { faction: FEE, blackwater: FEE_BW }, arbToBW, arbFromBW, blackwaterListings: [...byBW.values()].reduce((s, a) => s + a.length, 0),
    hotFields: ["名稱", "物品ID", "24h 估計賣出", "24h 均價", "24h 成交額", "7 天估計賣出", "7 天均價", "7 天成交額", "現在掛單數", "現在市價"],
    hotHours: { h24, h7 }, hot,
    craftFields: ["配方ID", "成品", "成品ID", "品質", "材料成本", "成品市價", "一次做幾個", "每次利潤（已扣手續費）", "含商人材料", "成品掛單數", "24h 估計賣出", "7 天估計賣出", "材料[名稱,ID,數量,單價,商人價]"],
    craft,
  }));

  // 6) 每日走勢（只記公會用得到的物品的市價），最多 30 天
  const histFile = path.join(OUT, "history.json");
  const hist = readJson(histFile, {});
  const watch = watchNames(), d = today(), day = {};
  for (const nm of watch) if (p[nm]) day[nm] = p[nm][1];
  hist[d] = day;
  const cutoff = new Date(Date.now() - (KEEP_DAYS - 1) * 864e5).toISOString().slice(0, 10);
  for (const k of Object.keys(hist)) if (k < cutoff) delete hist[k];
  fs.writeFileSync(histFile, JSON.stringify(hist));
  // 6b) 全部物品的每日走勢（市價＋掛單數，用物品 ID）：{ dates:[...], m:{id:[...]}, q:{id:[...]} }，最多 30 天
  const haFile = path.join(OUT, "histall.json");
  const ha = readJson(haFile, { dates: [], m: {}, q: {} });
  if (ha.dates[ha.dates.length - 1] !== d) { ha.dates.push(d); for (const k of Object.keys(ha.m)) ha.m[k].push(null); for (const k of Object.keys(ha.q)) ha.q[k].push(null); }
  const L = ha.dates.length;
  for (const [, v] of Object.entries(p)) { const id = v[3]; if (!id) continue;
    if (!ha.m[id]) { ha.m[id] = new Array(L).fill(null); ha.q[id] = new Array(L).fill(null); }
    ha.m[id][L - 1] = v[1]; ha.q[id][L - 1] = v[2]; }
  while (ha.dates.length && ha.dates[0] < cutoff) { ha.dates.shift(); for (const k of Object.keys(ha.m)) { ha.m[k].shift(); ha.q[k].shift(); } }
  for (const k of Object.keys(ha.m)) if (ha.m[k].every((x) => x == null)) { delete ha.m[k]; delete ha.q[k]; }
  fs.writeFileSync(haFile, JSON.stringify(ha));

  // 7) 配方中文對照：暴雪「已學配方」只有英文名，用配方 → 成品物品對照出中文名稱與分類
  //    配方 id 來自名單成員的專業資料；結果快取 25 天（暴雪資料最多保留 30 天）
  const recFile = path.join(OUT, "recipes.json");
  const rec = readJson(recFile, {});
  for (const k of Object.keys(rec)) if (now - rec[k][4] > ttl) delete rec[k];
  const slugs = readJson("members.json", []).map((m) => { try { return decodeURIComponent(new URL(m.url).pathname).split("/").filter(Boolean).pop().toLowerCase(); } catch { return ""; } }).filter(Boolean);
  const recIds = new Set();
  const funFile = path.join(OUT, "funhist.json"), funHist = readJson(funFile, {}), funDay = {};
  for (const sl of slugs) {
    try {   // 趣味排行用：每天記一筆（榮譽擊殺、被敵對陣營殺死、殺怪、進地城、首領擊殺），保留 30 天
      const [pv, as] = await Promise.all([api(`/profile/wow/character/${encodeURIComponent(sl)}/pvp-summary`, "profile-forever-tw", 2), api(`/profile/wow/character/${encodeURIComponent(sl)}/achievements/statistics`, "profile-forever-tw", 2)]);
      if (pv.status === 200 && as.status === 200 && pv.j && as.j) {
        const flat = {}; const walk = (cats) => { for (const c of cats || []) { for (const x of c.statistics || []) flat[x.id] = [x.name, x.quantity]; walk(c.sub_categories); } }; walk(as.j.categories);
        const q = (id) => (flat[id] ? flat[id][1] : 0);
        const boss = Object.values(flat).filter((v) => /擊殺數（/.test(v[0])).reduce((a, v) => a + v[1], 0);
        funDay[sl] = [pv.j.honorable_kills || 0, q(318) || q(1501), q(107), q(932), boss];
      }
    } catch {}
    const r = await api(`/profile/wow/character/${encodeURIComponent(sl)}/professions`, "profile-forever-tw", 2);
    if (r.status !== 200 || !r.j) continue;
    for (const x of [...(r.j.primaries || []), ...(r.j.secondaries || [])]) for (const t of x.tiers || []) for (const k of t.known_recipes || []) if (k.id) recIds.add(k.id);
    await sleep(60);
  }
  const reag = (j) => (j.reagents || []).map((x) => [x.reagent && x.reagent.id, x.quantity || 1]).filter((x) => x[0]);
  const cqty = (j) => { const c = j.crafted_quantity || {}; return c.value || (c.minimum && c.maximum ? (c.minimum + c.maximum) / 2 : c.minimum) || 1; };
  if (Object.keys(funDay).length) { funHist[today()] = Object.assign(funHist[today()] || {}, funDay);
    const cut = new Date(Date.now() - (KEEP_DAYS - 1) * 864e5).toISOString().slice(0, 10); for (const k of Object.keys(funHist)) if (k < cut) delete funHist[k];
    fs.writeFileSync(funFile, JSON.stringify(funHist)); }
  const recNeed = [...recIds].filter((id) => !rec[id] || (rec[id][1] && rec[id].length < 6)).slice(0, 2500);
  let recOk = 0;
  for (let i = 0; i < recNeed.length; i += 6) {
    await Promise.all(recNeed.slice(i, i + 6).map(async (id) => {
      const r = await api(`/data/wow/recipe/${id}`, NS_STATIC, 3);
      if (r.status === 404) { rec[id] = [null, null, null, null, now]; return; }
      if (r.status !== 200 || !r.j) return;
      if (rec[id] && rec[id][1]) { rec[id][5] = reag(r.j); rec[id][6] = cqty(r.j); recOk++; return; }   // 舊資料補材料
      const ci = r.j.crafted_item && r.j.crafted_item.id;
      if (!ci) { rec[id] = [/[一-鿿]/.test(r.j.name || "") ? r.j.name : null, null, null, null, now]; recOk++; return; }
      const it = await api(`/data/wow/item/${ci}`, NS_STATIC, 3);
      if (it.status !== 200 || !it.j) return;
      const q = it.j.quality && it.j.quality.type;
      const inv = it.j.inventory_type && it.j.inventory_type.type !== "NON_EQUIP" ? it.j.inventory_type.name : null;
      const group = inv || (it.j.item_subclass && it.j.item_subclass.name) || (it.j.item_class && it.j.item_class.name) || null;
      rec[id] = [it.j.name || null, ci, { POOR: 0, COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5 }[q] ?? 1, group, now, reag(r.j), cqty(r.j)];
      recOk++;
    }));
    await sleep(100);
  }
  fs.writeFileSync(recFile, JSON.stringify(rec));
  console.log(`配方對照：名單配方 ${recIds.size}・新對照 ${recOk}・快取 ${Object.keys(rec).length}`);

  // 8) 公會進出紀錄：比對上一小時的公會名單，記下加入、離開、階級變動（保留 30 天）
  try {
    const gl = path.join(OUT, "guildlog.json");
    const log = readJson(gl, { roster: null, events: [] });
    const r = await api(`/data/wow/guild/${encodeURIComponent("天崩開局穿越整頓聯盟")}/roster`, "profile-forever-tw", 2);
    if (r.status === 200 && r.j && Array.isArray(r.j.members) && r.j.members.length) {
      const cur = {};
      for (const x of r.j.members) { const c = x.character || {}; if (c.slug) cur[c.slug] = { name: c.name, surname: c.surname, level: c.level, cls: c.playable_class && c.playable_class.id, rank: x.rank }; }
      const t = new Date().toISOString();
      if (log.roster) {
        for (const [k, v] of Object.entries(cur)) {
          const o = log.roster[k];
          if (!o) log.events.push({ t, type: "join", slug: k, name: v.name, level: v.level, cls: v.cls, rank: v.rank });
          else if (o.rank !== v.rank) log.events.push({ t, type: "rank", slug: k, name: v.name, from: o.rank, to: v.rank });
        }
        for (const [k, o] of Object.entries(log.roster)) if (!cur[k]) log.events.push({ t, type: "leave", slug: k, name: o.name, level: o.level, cls: o.cls });
      }
      log.roster = cur; log.updatedAt = t; log.count = Object.keys(cur).length;
      const cut = Date.now() - KEEP_DAYS * 864e5;
      log.events = log.events.filter((e) => Date.parse(e.t) >= cut);
      fs.writeFileSync(gl, JSON.stringify(log));
      console.log(`公會名單 ${log.count} 人・紀錄 ${log.events.length} 筆`);
    }
  } catch (e) { console.log("公會名單略過：" + (e.message || e)); }

  console.log(`裝備資料 +${eqOk}・熱銷 ${salesNote}・榜 ${hot.length}・做了賣 ${craft.length}・套利 ${arbToBW.length}+${arbFromBW.length}・撿便宜 ${flip.length} 樣・掛單 ${listings.length}・物品 ${stats.size}・有名稱 ${Object.keys(p).length}・新抓名稱 ${nameOk}（查無 ${nameMiss}、暫時失敗 ${nameErr}）・走勢 ${Object.keys(day).length}/${watch.size} 樣`);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
