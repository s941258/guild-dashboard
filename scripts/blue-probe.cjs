// 實測：哪些官方公告來源可以合法自動讀取（先看 robots.txt，再試資料格式）。結果存 probe 分支。
const fs = require("fs");
const UA = { "User-Agent": "TianBengGuildBot/1.0 (guild dashboard; contact via GitHub s941258)" };
const get = async (u) => { try { const r = await fetch(u, { headers: UA, redirect: "follow" }); const t = await r.text(); return { status: r.status, type: r.headers.get("content-type"), len: t.length, head: /robots|categories|news$|346\.json|latest\.rss/.test(u) ? t.slice(0, 400000) : t.slice(0, 2500) }; } catch (e) { return { err: String(e) }; } };
(async () => {
  const out = {};
  const urls = [
    "https://tw.forums.blizzard.com/robots.txt", "https://us.forums.blizzard.com/robots.txt",
    "https://worldofwarcraft.blizzard.com/robots.txt", "https://news.blizzard.com/robots.txt",
    "https://tw.forums.blizzard.com/zh/wow/categories.json",
    "https://us.forums.blizzard.com/en/wow/c/wow-forever/346.json",
    "https://us.forums.blizzard.com/en/wow/c/wow-forever/346.rss",
    "https://tw.forums.blizzard.com/zh/wow/latest.rss",
    "https://news.blizzard.com/zh-tw/feed", "https://news.blizzard.com/en-us/feed",
    "https://worldofwarcraft.blizzard.com/zh-tw/news", "https://tw.forums.blizzard.com/zh/wow/latest.json",
  ];
  for (const u of urls) out[u] = await get(u);
  fs.mkdirSync("pb", { recursive: true });
  fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
  for (const [u, v] of Object.entries(out)) console.log(v.status || v.err, v.type, v.len, u);
})();
