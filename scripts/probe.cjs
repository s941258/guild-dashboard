// 一次性實測：永恆版的暴雪 API 開了哪些端點、給哪些欄位。結果存到 probe 分支（每次覆蓋）。
// 只記狀態碼與內容樣本，不改網站。
const fs = require("fs");
const { bnet, charPath } = require("../lib/bnet.js");
const short = (j) => { const s = JSON.stringify(j); return s.length > 2500 ? s.slice(0, 2500) + "…" : s; };
async function hit(path, ns) {
  try { const j = await bnet(path, ns); return j ? { ok: true, keys: Object.keys(j), sample: short(j) } : { ok: false, status: 404 }; }
  catch (e) { return { ok: false, error: String(e.message || e) }; }
}
(async () => {
  const out = { at: new Date().toISOString(), character: {}, data: {}, guild: {} };
  const slugs = JSON.parse(fs.readFileSync("members.json", "utf8")).map((m) => decodeURIComponent(new URL(m.url).pathname).split("/").filter(Boolean).pop().toLowerCase());
  // 找一個獵人、一個 60 以下最高等的人
  let hunter = null; const info = [];
  for (const s of slugs) { const p = await bnet(charPath(s)).catch(() => null); if (!p) continue;
    info.push([s, p.level, p.character_class && p.character_class.id]);
    if (!hunter && p.character_class && p.character_class.id === 3) hunter = s; }
  info.sort((a, b) => b[1] - a[1]);
  const top = info[0] && info[0][0];
  out.picked = { top, hunter };
  const subs = ["character-media", "specializations", "statistics", "pvp-summary", "hunter-pets", "appearance", "titles", "achievements/statistics", "collections", "collections/mounts", "collections/pets", "encounters", "encounters/dungeons", "encounters/raids", "quests", "quests/completed", "soulbinds", "mythic-keystone-profile"];
  for (const s of subs) out.character[s] = await hit(charPath(top) + "/" + s);
  if (hunter) out.character["hunter-pets（獵人）"] = await hit(charPath(hunter) + "/hunter-pets");
  const S = "static-forever-tw", D = "dynamic-forever-tw";
  const data = [
    ["/data/wow/item-set/index", S], ["/data/wow/creature-family/index", S], ["/data/wow/creature-type/index", S],
    ["/data/wow/creature/3100", S], ["/data/wow/search/creature?name.zh_TW=狼&_pageSize=5", S],
    ["/data/wow/playable-class/index", S], ["/data/wow/playable-race/index", S], ["/data/wow/playable-specialization/index", S],
    ["/data/wow/talent-tree/index", S], ["/data/wow/talent/index", S], ["/data/wow/spell/133", S], ["/data/wow/search/spell?name.zh_TW=火球術&_pageSize=3", S],
    ["/data/wow/profession/index", S], ["/data/wow/mount/index", S], ["/data/wow/pet/index", S], ["/data/wow/title/index", S],
    ["/data/wow/journal-instance/index", S], ["/data/wow/journal-encounter/index", S], ["/data/wow/quest/index", S], ["/data/wow/achievement/index", S],
    ["/data/wow/reputation-faction/index", S], ["/data/wow/item-class/index", S], ["/data/wow/media/item/2589", S],
    ["/data/wow/realm/index", D], ["/data/wow/connected-realm/index", D], ["/data/wow/region/index", D], ["/data/wow/pvp-season/index", D],
    ["/data/wow/pvp-region/index", D], ["/data/wow/token/index", D], ["/data/wow/ruleset/index", D], ["/data/wow/ruleset/1", D],
    ["/data/wow/ruleset/1/auctions/index", D], ["/data/wow/mythic-keystone/index", D],
  ];
  for (const [p, ns] of data) out.data[p] = await hit(p, ns);
  const g = encodeURIComponent("天崩開局穿越整頓聯盟");
  for (const s of ["", "/achievements", "/activity", "/roster"]) out.guild["guild" + (s || "（本體）")] = await hit(`/data/wow/guild/${g}${s}`);
  // 真實的子結構：若 realm / pvp-season 有資料，再往下一層
  try { const r = await bnet("/data/wow/connected-realm/index", D); const href = r && r.connected_realms && r.connected_realms[0] && r.connected_realms[0].href;
    if (href) { const id = href.match(/connected-realm\/(\d+)/)[1]; out.data["connected-realm/" + id] = await hit("/data/wow/connected-realm/" + id, D); } } catch {}
  try { const r = await bnet("/data/wow/pvp-season/index", D); const id = r && r.current_season && r.current_season.id;
    if (id) { out.data["pvp-season/" + id] = await hit("/data/wow/pvp-season/" + id, D); out.data["pvp-season/" + id + "/pvp-leaderboard/index"] = await hit(`/data/wow/pvp-season/${id}/pvp-leaderboard/index`, D); } } catch {}
  fs.mkdirSync("pb", { recursive: true });
  fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
  const ok = (o) => Object.entries(o).map(([k, v]) => `${v.ok ? "✔" : "✘"} ${k}`).join("\n");
  console.log(ok(out.character) + "\n" + ok(out.data) + "\n" + ok(out.guild));
})();
