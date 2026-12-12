// 第一步：先抓幾張配方頁，看 MetaForge 的資料長什麼樣（結果存到 data/_probe/）
const fs = require("fs");
const { wowUnflatten } = require("../lib/extract.js");
const BASE = "https://metaforge.app/wow-forever/zh-tw/database/recipes/";
const SLUGS = ["formula-brilliant-wand", "formula-idol-of-the-dream", "pattern-menders-leather-gloves", "plans-enriched-thorium-helm", "recipe-elixir-of-the-grizzly", "schematic-ultralight-goblin-glider", "recipe-wicked-smoothie", "pattern-flame-boots"];
const UA = { "user-agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0; +https://guild-dashboard-pearl.vercel.app)", accept: "application/json" };
fs.mkdirSync("data/_probe", { recursive: true });
(async () => {
  const report = [];
  for (const slug of SLUGS) {
    try {
      const r = await fetch(BASE + slug + "/__data.json?x-sveltekit-invalidated=01", { headers: UA });
      const text = await r.text();
      report.push({ slug, status: r.status, bytes: text.length });
      if (!r.ok) continue;
      const raw = JSON.parse(text);
      const nodes = (raw.nodes || []).filter((n) => n && Array.isArray(n.data)).map((n) => wowUnflatten(n.data));
      fs.writeFileSync(`data/_probe/${slug}.json`, JSON.stringify(nodes, null, 1).slice(0, 60000));
    } catch (e) { report.push({ slug, error: String(e.message) }); }
    await new Promise((r) => setTimeout(r, 800));
  }
  fs.writeFileSync("data/_probe/_report.json", JSON.stringify(report, null, 1));
  console.log(report);
})();
