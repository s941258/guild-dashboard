// 暴雪 API 探測：找出永恆版台服的拍賣場。只輸出摘要，不輸出金鑰或 token。（重跑）
const fs = require("fs");
const ID = process.env.BLIZZARD_CLIENT_ID, SECRET = process.env.BLIZZARD_CLIENT_SECRET;
const out = { at: new Date().toISOString(), token: null, namespaces: [], auctions: [] };
const save = () => { fs.mkdirSync("probe", { recursive: true }); fs.writeFileSync("probe/blizzard-probe.json", JSON.stringify(out, null, 2)); };

async function token() {
  const r = await fetch("https://oauth.battle.net/token", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(ID + ":" + SECRET).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  out.token = r.status;
  if (!r.ok) throw new Error("token " + r.status);
  return (await r.json()).access_token;
}

const KINDS = ["classic", "classic1x", "classicann", "classicforever", "classic-forever", "forever", "classicfr", "classicera", "classic2x", "classic3x", "classicsod", "classichc", "classicprog", "classicwow", "wowforever", "classic4x", "classic5x"];
const REGIONS = ["tw", "kr", "us", "eu"];

async function get(T, region, path, ns, locale) {
  const u = `https://${region}.api.blizzard.com${path}?namespace=${ns}&locale=${locale}`;
  const r = await fetch(u, { headers: { Authorization: "Bearer " + T } });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, j };
}

(async () => {
  if (!ID || !SECRET) { out.error = "缺少 BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET"; save(); process.exit(1); }
  const T = await token();
  for (const region of REGIONS) {
    const locale = region === "tw" ? "zh_TW" : region === "kr" ? "ko_KR" : "en_US";
    for (const k of KINDS) {
      const ns = `dynamic-${k}-${region}`;
      const { status, j } = await get(T, region, "/data/wow/realm/index", ns, locale);
      const row = { region, ns, status };
      if (status === 200 && j && j.realms) row.realms = j.realms.slice(0, 60).map(x => `${x.id}:${x.name}`);
      out.namespaces.push(row);
    }
  }
  // 對每個有結果的 namespace，找 connected realm 並試拍賣場
  for (const row of out.namespaces.filter(r => r.status === 200)) {
    const locale = row.region === "tw" ? "zh_TW" : row.region === "kr" ? "ko_KR" : "en_US";
    const { status, j } = await get(T, row.region, "/data/wow/connected-realm/index", row.ns, locale);
    row.connected = status;
    if (status !== 200) continue;
    const ids = (j.connected_realms || []).map(x => +(x.href.match(/connected-realm\/(\d+)/) || [])[1]).filter(Boolean);
    row.connectedIds = ids.slice(0, 40);
    for (const id of ids.slice(0, row.region === "tw" ? 20 : 2)) {
      const cr = await get(T, row.region, `/data/wow/connected-realm/${id}`, row.ns, locale);
      const names = cr.j && cr.j.realms ? cr.j.realms.map(x => x.name + (x.type ? `(${x.type.type})` : "")) : [];
      const idx = await get(T, row.region, `/data/wow/connected-realm/${id}/auctions/index`, row.ns, locale);
      const houses = idx.j && idx.j.auctions ? idx.j.auctions.map(a => `${a.id}:${a.name}`) : [];
      const rec = { region: row.region, ns: row.ns, id, names, indexStatus: idx.status, houses };
      const h = await get(T, row.region, `/data/wow/connected-realm/${id}/auctions/6`, row.ns, locale);
      rec.horde = h.status;
      if (h.status === 200 && h.j && h.j.auctions) {
        rec.hordeCount = h.j.auctions.length;
        rec.sample = h.j.auctions.slice(0, 3);
      }
      out.auctions.push(rec);
    }
  }
  save();
  console.log(JSON.stringify(out.namespaces.filter(r => r.status === 200), null, 1));
  console.log(JSON.stringify(out.auctions, null, 1));
})().catch(e => { out.error = String(e.message || e); save(); console.error(out.error); process.exit(1); });
