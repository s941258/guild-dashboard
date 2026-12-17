// 實測：傳承挑戰（永恆版的成就）在暴雪 API 能拿到什麼。結果存 probe 分支 legacy.json。
const fs = require("fs");
const { bnet, charPath } = require("../lib/bnet.js");
const S = "static-forever-tw";
(async () => {
  const out = { at: new Date().toISOString() };
  const idx = await bnet("/data/wow/achievement/index", S).catch((e) => ({ err: String(e) }));
  const list = (idx && idx.achievements) || [];
  out.count = list.length;
  out.details = [];
  for (const a of list) { const d = await bnet("/data/wow/achievement/" + a.id, S).catch(() => null); out.details.push(d); }
  out.categories = await bnet("/data/wow/achievement-category/index", S).catch((e) => ({ err: String(e) }));
  const slugs = JSON.parse(fs.readFileSync("members.json", "utf8")).map((m) => decodeURIComponent(new URL(m.url).pathname).split("/").filter(Boolean).pop().toLowerCase());
  out.chars = {};
  for (const s of slugs.slice(0, 6)) out.chars[s] = await bnet(charPath(s) + "/achievements").catch((e) => ({ err: String(e) }));
  fs.mkdirSync("pb", { recursive: true });
  fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
  console.log("achievements", out.count);
})();
