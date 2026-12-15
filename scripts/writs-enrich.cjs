// 工匠令狀：從 MetaForge 繁中資料庫查出每張令狀要交的成品、哪個專業做、技能、材料
const fs = require("fs");
const { wowUnflatten } = require("../lib/extract.js");
const BASE = "https://metaforge.app/wow-forever/zh-tw/database/";
const UA = { "user-agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0; +https://guild-dashboard-pearl.vercel.app)", accept: "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PROF = { Alchemy: "鍊金術", Blacksmithing: "鍛造", Enchanting: "附魔", Engineering: "工程學", Leatherworking: "製皮", Tailoring: "裁縫", Cooking: "烹飪", "First Aid": "急救", Mining: "採礦" };
const TABS = ["consumables", "armor", "weapons", "trade-goods", "miscellaneous", "containers", "quivers", "projectiles"];
// MetaForge 沒有製作資料的幾張，手動補專業（不猜技能數字）
// MetaForge 查不到的 6 張：手動補專業；有查證到的也補技能與材料（來源：warcraft.wiki.gg）
const MANUAL = { "戈多克巨魔裝": "製皮", "巨型瑟銀戰斧": "鍛造", "帝國鎧甲護胸": "鍛造", "輻光頭環": "鍛造", "符文布包": "裁縫", "符文布靴": "裁縫" };
const MANUAL_SKILL = { "戈多克巨魔裝": { skill: 275 }, "符文布靴": { skill: 280, mats: "符文布卷 4、硬甲皮 2、符文線 1" }, "符文布包": { skill: 260 } };
const norm = (s) => String(s || "").replace(/^工匠令狀[：:\s-]*/, "").replace(/\s+/g, "").trim();

async function getData(path) {
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(BASE + path, { headers: UA });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      const raw = JSON.parse(await r.text());
      return (raw.nodes || []).filter((n) => n && Array.isArray(n.data)).map((n) => wowUnflatten(n.data));
    } catch (e) { await sleep(1500 * (a + 1)); }
  }
  return null;
}
function findList(nodes) {
  for (const n of nodes || []) {
    const st = [n];
    while (st.length) { const o = st.pop(); if (!o || typeof o !== "object") continue; if (Array.isArray(o.entries) && "pages" in o) return o; for (const v of Object.values(o)) if (v && typeof v === "object") st.push(v); }
  }
  return null;
}

(async () => {
  const p = "data/writs.json";
  const d = JSON.parse(fs.readFileSync(p, "utf8"));
  // 1. 抓「製作」類任務清單，找出所有「工匠令狀：」
  const quests = new Map();
  let page = 1, pages = 1;
  do {
    const nodes = await getData(`quests/__data.json?sub=Crafting&page=${page}`);
    const list = findList(nodes);
    if (!list) { console.log("list not found on page", page); break; }
    pages = list.pages || 1;
    for (const q of list.entries || []) if (q && /^工匠令狀[：:]/.test(q.name || "")) quests.set(norm(q.name), q);
    console.log("page", page, "/", pages, "writ quests so far", quests.size);
    page++; await sleep(500);
  } while (page <= pages && page <= 80);

  // 2. 對每張令狀找成品 → 專業／技能／材料
  let ok = 0; const misses = [];
  for (const w of d.writs) {
    const q = quests.get(norm(w.name)) || quests.get(norm(w.item));
    if (!q) { misses.push(w.name + "（找不到任務）"); continue; }
    w.quest = q.slug;
    const obj = (q.objectives || []).find((o) => o && o.item_slug && o.item_slug !== q.slug) || null;
    if (obj) { w.itemSlug = obj.item_slug; if (obj.text) w.item = obj.text; if (obj.target_count > 1) w.qty = obj.target_count; }
    if (!w.itemSlug) { misses.push(w.name + "（任務沒有成品）"); continue; }
    let it = null;
    for (const tab of TABS) {
      const nodes = await getData(`${tab}/${w.itemSlug}/__data.json`);
      await sleep(400);
      const last = nodes && nodes[nodes.length - 1];
      if (last && last.item && last.item.item) { it = last.item.item; w.itemTab = tab; break; }
    }
    if (!it) { misses.push(w.name + "（找不到成品頁）"); continue; }
    w.itemId = it.id; w.quality = it.quality;
    const pb = (it.produced_by || [])[0];
    if (pb) {
      w.prof = PROF[pb.profession] || pb.profession;
      w.skill = pb.skill || pb.skill_yellow || null;
      w.mats = (pb.inputs || []).map((x) => `${x.item_name} ${x.count}`).join("、");
      ok++;
    } else misses.push(w.name + "（沒有製作資料）");
  }
  for (const w of d.writs) if (!w.prof && MANUAL[w.name]) { w.prof = MANUAL[w.name]; w.manual = true; }
  for (const w of d.writs) { const x = MANUAL_SKILL[w.name]; if (x && w.manual) { if (w.skill == null) w.skill = x.skill; if (!w.mats && x.mats) w.mats = x.mats; } }
  d.enrichedAt = new Date().toISOString();
  d.enrichStats = { total: d.writs.length, ok, questsFound: quests.size };
  d.enrichMisses = misses;
  fs.writeFileSync(p, JSON.stringify(d, null, 1));
  console.log(d.enrichStats, "misses", misses.length);
})();
