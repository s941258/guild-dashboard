// 實測：暴雪專業資料（全部配方、技能需求）長什麼樣。結果存 probe 分支。
const fs = require("fs");
const { bnet } = require("../lib/bnet.js");
const S = "static-forever-tw";
(async () => {
  const out = {};
  out.index = await bnet("/data/wow/profession/index", S).catch((e) => ({ err: String(e) }));
  out.alch = await bnet("/data/wow/profession/171", S).catch((e) => ({ err: String(e) }));
  const tiers = (out.alch && out.alch.skill_tiers) || [];
  if (tiers[0]) out.tier = await bnet(`/data/wow/profession/171/skill-tier/${tiers[0].id}`, S).catch((e) => ({ err: String(e) }));
  const cats = (out.tier && out.tier.categories) || [];
  let rid = null; for (const c of cats) for (const r of c.recipes || []) if (/極效治療|治療藥水/.test(r.name) && !rid) rid = r.id;
  rid = rid || (cats[0] && cats[0].recipes && cats[0].recipes[0] && cats[0].recipes[0].id);
  if (rid) out.recipe = await bnet(`/data/wow/recipe/${rid}`, S).catch((e) => ({ err: String(e) }));
  out.recipeCount = cats.reduce((a, c) => a + (c.recipes || []).length, 0);
  fs.mkdirSync("pb", { recursive: true }); fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
})();
