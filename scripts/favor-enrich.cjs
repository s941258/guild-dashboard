// 用 MetaForge 繁中資料庫補齊貢獻點配方：正式中文名、材料、做出的物品與屬性
// GitHub Actions 每週跑一次；抓不到的配方保留原本資料，列在 favor.json 的 enrichMisses
const fs = require("fs");
const { wowUnflatten } = require("../lib/extract.js");
const BASE = "https://metaforge.app/wow-forever/zh-tw/database/";
const UA = { "user-agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0; +https://guild-dashboard-pearl.vercel.app)", accept: "application/json" };
const PREFIX = { "附魔": ["formula-"], "裁縫": ["pattern-"], "製皮": ["pattern-"], "鍛造": ["plans-"], "鍊金術": ["recipe-"], "工程學": ["schematic-"], "烹飪": ["recipe-"] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugify = (s) => s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function getItem(path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(BASE + path + "/__data.json", { headers: UA });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      const raw = JSON.parse(await r.text());
      const nodes = (raw.nodes || []).filter((n) => n && Array.isArray(n.data)).map((n) => wowUnflatten(n.data));
      const last = nodes[nodes.length - 1];
      if (!last || !last.item) return null;
      return last.item;
    } catch (e) {
      await sleep(1500 * (attempt + 1));
    }
  }
  return null;
}

// 物品說明框的文字：去掉名稱、售價、英文說明這些不需要的行
function cleanLines(lines, name) {
  return (lines || []).filter((l) => typeof l === "string" && l.trim())
    .filter((l) => l !== name && !/^(Sell Price|售價)/i.test(l) && !/[A-Za-z]{4,}/.test(l.replace(/[+\d%.:\- ]/g, "")) )
    .slice(0, 14);
}

(async () => {
  const p = "data/favor.json";
  const d = JSON.parse(fs.readFileSync(p, "utf8"));
  const misses = [];
  let ok = 0, n = 0;
  for (const [prof, list] of Object.entries(d.recipes)) {
    for (const r of list) {
      n++;
      let it = null, used = "";
      for (const pre of PREFIX[prof] || []) {
        const slug = pre + slugify(r.en);
        it = await getItem("recipes/" + slug); used = slug;
        await sleep(500);
        if (it) break;
      }
      if (!it || !it.recipe) { misses.push(prof + "｜" + r.en + "｜" + used); continue; }
      ok++;
      r.slug = used;
      const off = it.item && it.item.name ? it.item.name.replace(/^[^：:]{1,4}[：:]\s*/, "") : "";
      if (off && /[\u4e00-\u9fff]/.test(off)) r.zh = off; // MetaForge 還沒翻成中文的保留暫譯
      const rc = it.recipe;
      if (rc.reagents && rc.reagents.length) r.mats = rc.reagents.map((x) => `${x.item && x.item.name} ${x.count}`).join("、");
      if (rc.creates && rc.creates.slug) {
        const c = rc.creates;
        r.creates = { name: c.name, id: c.id, quality: c.quality, slot: c.slotName || "", sub: c.subclass || "" };
        const ci = await getItem((c.tab || "items") + "/" + c.slug);
        await sleep(500);
        const lines = ci && ci.item ? cleanLines(ci.item.tooltip_lines, ci.item.name) : [];
        if (lines.length) { r.lines = lines; delete r.effect; }
      } else if (it.item && it.item.effects && it.item.effects.length) {
        const t = it.item.effects.map((e) => e.text).filter(Boolean).join(" ");
        if (t && !/^製造/.test(t)) r.effect = t;
      }
    }
    console.log(prof, "done");
  }
  d.enrichedAt = new Date().toISOString();
  d.enrichStats = { total: n, ok };
  d.enrichMisses = misses;
  d.detailNote = "名稱、材料、物品屬性來自 MetaForge 繁中資料庫（每週自動更新）；少數抓不到的配方保留暫譯。";
  fs.writeFileSync(p, JSON.stringify(d, null, 1));
  console.log({ total: n, ok, misses: misses.length });
})();
