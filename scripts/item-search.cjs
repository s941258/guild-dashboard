// 手動查物品：用暴雪官方物品搜尋（中文名稱模糊比對），結果存 probe 分支。用法：probe.yml，script=item-search.cjs，q=物品名稱
const fs = require("fs");
const { bnet } = require("../lib/bnet.js");
const S = "static-forever-tw";
(async () => {
  const q = process.env.Q || "", out = { q, at: new Date().toISOString(), hits: [] };
  if (/^\d+$/.test(q)) {   // 直接用物品編號查
    out.item = await bnet(`/data/wow/item/${q}`, S).catch((e) => ({ err: String(e) }));
    out.media = await bnet(`/data/wow/media/item/${q}`, S).catch((e) => ({ err: String(e) }));
    out.searchByName = out.item && out.item.name ? await bnet(`/data/wow/search/item?name.zh_TW=${encodeURIComponent(out.item.name)}&_pageSize=20`, S).catch((e) => ({ err: String(e) })) : null;
    fs.mkdirSync("pb", { recursive: true }); fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1)); return;
  }
  const keys = [q, ...q.length > 2 ? [q.slice(0, 2), q.slice(-2)] : []];
  const seen = new Set();
  for (const k of keys) {
    const r = await bnet(`/data/wow/search/item?name.zh_TW=${encodeURIComponent(k)}&_pageSize=100&orderby=id`, S).catch((e) => ({ err: String(e) }));
    for (const x of (r && r.results) || []) { const d = x.data || {}; if (seen.has(d.id)) continue; seen.add(d.id);
      const nm = d.name && (d.name.zh_TW || d.name.en_US); out.hits.push({ id: d.id, name: nm, en: d.name && d.name.en_US, q: d.quality && d.quality.type, lvl: d.level, req: d.required_level, inv: d.inventory_type && d.inventory_type.type, sub: d.item_subclass && (d.item_subclass.name && (d.item_subclass.name.zh_TW || d.item_subclass.name.en_US)) }); }
  }
  // 永恆新物品常常沒有中文名：再用英文「Scepter／Crest／Heraldic」從最新的物品往回找
  for (const k of ["Scepter", "Crest", "Herald", "Heraldic", "Sigil", "Emblem"]) {
    const r = await bnet(`/data/wow/search/item?name.en_US=${k}&_pageSize=100&orderby=id:desc`, S).catch(() => null);
    for (const x of (r && r.results) || []) { const d = x.data || {}; if (seen.has(d.id)) continue; seen.add(d.id);
      out.hits.push({ id: d.id, name: d.name && (d.name.zh_TW || d.name.en_US), en: d.name && d.name.en_US, q: d.quality && d.quality.type, lvl: d.level, req: d.required_level, inv: d.inventory_type && d.inventory_type.type, en2: k }); }
  }
  out.exact = out.hits.filter((h) => h.name === q);
  for (const h of out.exact.slice(0, 3)) h.detail = await bnet(`/data/wow/item/${h.id}`, S).catch(() => null);
  fs.mkdirSync("pb", { recursive: true });
  fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
  console.log("hits", out.hits.length, "exact", out.exact.length);
})();
