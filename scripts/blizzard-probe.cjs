// 暴雪 API 探測（第四輪）：永恆版用 ruleset（1 PvP / 2 Normal），另試角色與公會。只輸出摘要。
const fs = require("fs");
const ID = process.env.BLIZZARD_CLIENT_ID, SECRET = process.env.BLIZZARD_CLIENT_SECRET;
const out = { at: new Date().toISOString(), round: 4, rows: [], houses: [] };
const save = () => { fs.mkdirSync("probe", { recursive: true }); fs.writeFileSync("probe/blizzard-probe.json", JSON.stringify(out, null, 2)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let T;
async function get(path, ns) {
  const u = `https://tw.api.blizzard.com${path}${path.includes("?") ? "&" : "?"}namespace=${ns}&locale=zh_TW`;
  const r = await fetch(u, { headers: { Authorization: "Bearer " + T } });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
  await sleep(120);
  return { status: r.status, j, txt, lm: r.headers.get("last-modified") };
}
(async () => {
  const tr = await fetch("https://oauth.battle.net/token", { method: "POST", headers: { Authorization: "Basic " + Buffer.from(ID + ":" + SECRET).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
  T = (await tr.json()).access_token;
  const D = "dynamic-forever-tw", P = "profile-forever-tw";
  let x = await get("/data/wow/ruleset/index", D); out.rows.push({ p: "ruleset/index", status: x.status, head: x.txt.slice(0, 800) });
  for (const rs of [1, 2]) {
    x = await get(`/data/wow/ruleset/${rs}/auctions/`, D);
    out.rows.push({ p: `ruleset/${rs}/auctions/`, status: x.status, head: x.txt.slice(0, 1500) });
    if (rs !== 1 || x.status !== 200) continue;
    for (const a of (x.j.auctions || [])) {
      const hid = a.id;
      const items = await get(`/data/wow/ruleset/1/auctions/${hid}`, D);
      const com = await get(`/data/wow/ruleset/1/auctions/${hid}/commodities`, D);
      const ia = items.j && items.j.auctions || [], ca = com.j && com.j.auctions || [];
      const has = id => [...ia, ...ca].filter(z => z.item && z.item.id === id).map(z => z.unit_price || z.buyout).sort((p, q) => p - q)[0] || null;
      out.houses.push({ id: hid, name: a.name, itemsStatus: items.status, itemsN: ia.length, comStatus: com.status, comN: ca.length, lm: items.lm,
        linen: has(2589), copperOre: has(2770), sampleItem: ia[0] || null, sampleCom: ca[0] || null, bytes: items.txt.length + com.txt.length });
    }
  }
  for (const c of ["路易士-劉桑", "夜曲-樹"]) {
    x = await get(`/profile/wow/character/${encodeURIComponent(c)}`, P);
    out.rows.push({ p: "character " + c, status: x.status, keys: x.j ? Object.keys(x.j) : null, head: x.txt.slice(0, 900) });
  }
  for (const g of ["天崩開局穿越整頓聯盟"]) {
    x = await get(`/data/wow/guild/${encodeURIComponent(g)}`, P);
    out.rows.push({ p: "guild " + g, status: x.status, head: x.txt.slice(0, 600) });
    x = await get(`/data/wow/guild/${encodeURIComponent(g)}/roster`, P);
    out.rows.push({ p: "roster " + g, status: x.status, n: x.j && x.j.members ? x.j.members.length : null, head: x.txt.slice(0, 900) });
  }
  save();
})().catch(e => { out.error = String(e.message || e); save(); process.exit(1); });
