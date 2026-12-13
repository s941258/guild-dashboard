// 試抓：看令狀頁面有沒有物品編號、wowf.io 物品頁有沒有「製作專業／技能」
const fs = require("fs");
fs.mkdirSync("data/_probe", { recursive: true });
const UA = { "user-agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0; +https://guild-dashboard-pearl.vercel.app)", "accept-language": "zh-TW,zh;q=0.9", accept: "text/html,application/json" };
const save = (f, s) => fs.writeFileSync("data/_probe/" + f, s);
(async () => {
  const out = {};
  try {
    const r = await fetch("https://wowcalc.net/zh-TW/forever/wiki/reputations/durotar-supply-and-logistics", { headers: UA });
    const h = await r.text(); out.wowcalc = { status: r.status, len: h.length };
    const i = h.indexOf("精製實心彈丸");
    save("wowcalc_snip.txt", i >= 0 ? h.slice(Math.max(0, i - 3000), i + 3000) : h.slice(0, 6000));
    const ids = [...h.matchAll(/(item[=\/]|items\/)(\d{3,7})/g)].slice(0, 30).map((m) => m[0]);
    out.wowcalcIds = ids;
  } catch (e) { out.wowcalcErr = e.message; }
  for (const [tag, url] of [["wowf_3389", "https://wowf.io/tw/items/3389"], ["mf_item", "https://metaforge.app/wow-forever/zh-tw/database/consumables/elixir-of-defense/__data.json"]]) {
    try { const r = await fetch(url, { headers: UA }); const t = await r.text(); out[tag] = { status: r.status, len: t.length }; save(tag + ".txt", t.slice(0, 60000)); } catch (e) { out[tag] = e.message; }
  }
  save("_writs_report.json", JSON.stringify(out, null, 1));
  console.log(out);
})();
