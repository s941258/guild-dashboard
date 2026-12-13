// 試抓 2：找令狀 → 物品英文代號的對照
const fs = require("fs");
fs.mkdirSync("data/_probe", { recursive: true });
const UA = { "user-agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0; +https://guild-dashboard-pearl.vercel.app)", "accept-language": "zh-TW,zh;q=0.9" };
const save = (f, s) => fs.writeFileSync("data/_probe/" + f, s);
(async () => {
  const out = {};
  const r = await fetch("https://wowcalc.net/zh-TW/forever/wiki/reputations/durotar-supply-and-logistics", { headers: UA });
  const h = await r.text();
  const i = h.indexOf("工匠令狀：防禦藥劑");
  save("wowcalc_row.txt", h.slice(Math.max(0, i - 2500), i + 1500));
  out.hrefs = [...new Set([...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((x) => /item|quest|writ/i.test(x)))].slice(0, 40);
  for (const [tag, url] of [
    ["mf_quests_q", "https://metaforge.app/wow-forever/zh-tw/database/quests/__data.json?q=%E5%B7%A5%E5%8C%A0%E4%BB%A4%E7%8B%80"],
    ["mf_quest_one", "https://metaforge.app/wow-forever/zh-tw/database/quests/craftsmans-writ-elixir-of-defense/__data.json"],
  ]) {
    try { const x = await fetch(url, { headers: UA }); const t = await x.text(); out[tag] = { status: x.status, len: t.length }; save(tag + ".txt", t.slice(0, 80000)); } catch (e) { out[tag] = e.message; }
  }
  save("_writs_report.json", JSON.stringify(out, null, 1));
  console.log(out);
})();
