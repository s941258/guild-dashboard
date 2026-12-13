// 暴雪 API 探測（第三輪）：dynamic-forever-tw 有效（region 94），找拍賣場路徑。只輸出摘要。
const fs = require("fs");
const ID = process.env.BLIZZARD_CLIENT_ID, SECRET = process.env.BLIZZARD_CLIENT_SECRET;
const out = { at: new Date().toISOString(), round: 3, rows: [] };
const save = () => { fs.mkdirSync("probe", { recursive: true }); fs.writeFileSync("probe/blizzard-probe.json", JSON.stringify(out, null, 2)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const tr = await fetch("https://oauth.battle.net/token", { method: "POST", headers: { Authorization: "Basic " + Buffer.from(ID + ":" + SECRET).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
  const T = (await tr.json()).access_token;
  const ns = "dynamic-forever-tw";
  const PATHS = ["/data/wow/region/94", "/data/wow/region/index",
    "/data/wow/connected-realm/94", "/data/wow/connected-realm/94/auctions", "/data/wow/connected-realm/94/auctions/index", "/data/wow/connected-realm/94/auctions/6",
    "/data/wow/region/94/auctions", "/data/wow/region/94/auctions/index", "/data/wow/region/94/auctions/6",
    "/data/wow/auctions", "/data/wow/auctions/commodities/6", "/data/wow/auction/index", "/data/wow/auctions/pvp/horde", "/data/wow/auctions/1/6", "/data/wow/auctions/2/6",
    "/data/wow/realm/94", "/data/wow/search/connected-realm", "/data/wow/search/realm", "/data/wow/mythic-keystone/index", "/data/wow/pvp-season/index", "/data/wow/guild-crest/index"];
  for (const p of PATHS) {
    const u = `https://tw.api.blizzard.com${p}?namespace=${ns}&locale=zh_TW`;
    const r = await fetch(u, { headers: { Authorization: "Bearer " + T } });
    const txt = await r.text();
    const row = { p, status: r.status, len: txt.length };
    if (r.status === 200) { try { const j = JSON.parse(txt); row.keys = Object.keys(j); if (j.auctions) { row.count = j.auctions.length; row.sample = j.auctions.slice(0, 2); row.head = txt.slice(0, 400); } else row.head = txt.slice(0, 1500); } catch { row.head = txt.slice(0, 300); } }
    out.rows.push(row); await sleep(150);
  }
  // 試小範圍 connected-realm id 的拍賣場 index
  for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const r = await fetch(`https://tw.api.blizzard.com/data/wow/connected-realm/${id}/auctions/index?namespace=${ns}&locale=zh_TW`, { headers: { Authorization: "Bearer " + T } });
    const txt = await r.text(); out.rows.push({ p: `cr${id}/auctions/index`, status: r.status, head: r.status === 200 ? txt.slice(0, 600) : "" }); await sleep(150);
  }
  save();
})().catch(e => { out.error = String(e.message || e); save(); process.exit(1); });
