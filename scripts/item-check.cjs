// 實測：一批物品編號在暴雪物品資料庫查不查得到。結果存 probe 分支。
const fs = require("fs");
const { bnet } = require("../lib/bnet.js");
const S = "static-forever-tw";
(async () => {
  const ids = (process.env.Q || "").split(/[ ,]+/).filter(Boolean);
  const out = [];
  for (const id of ids) { const it = await bnet(`/data/wow/item/${id}`, S).catch(() => null);
    const sr = it && it.name ? await bnet(`/data/wow/search/item?name.zh_TW=${encodeURIComponent(it.name)}&_pageSize=10`, S).catch(() => null) : null;
    out.push({ id, ok: !!it, name: it && it.name, q: it && it.quality && it.quality.type, bind: it && it.preview_item && it.preview_item.binding && it.preview_item.binding.type, inSearch: !!(sr && (sr.results||[]).some((x)=>x.data.id==id)) }); }
  fs.mkdirSync("pb", { recursive: true }); fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
})();
