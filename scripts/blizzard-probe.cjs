// 暴雪 API 探測（第二輪）：wowfah 圖示路徑有 "forever-us"，試 forever 系列 namespace 與全區拍賣場路徑。只輸出摘要。
const fs = require("fs");
const ID = process.env.BLIZZARD_CLIENT_ID, SECRET = process.env.BLIZZARD_CLIENT_SECRET;
const out = { at: new Date().toISOString(), round: 2, rows: [] };
const save = () => { fs.mkdirSync("probe", { recursive: true }); fs.writeFileSync("probe/blizzard-probe.json", JSON.stringify(out, null, 2)); };
(async () => {
  const tr = await fetch("https://oauth.battle.net/token", { method: "POST", headers: { Authorization: "Basic " + Buffer.from(ID + ":" + SECRET).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
  out.token = tr.status; const T = (await tr.json()).access_token;
  const NS = ["dynamic-forever", "static-forever", "dynamic-forever1x", "dynamic-classicforever", "dynamic-forever-classic", "dynamic"];
  const PATHS = ["/data/wow/realm/index", "/data/wow/connected-realm/index", "/data/wow/auctions/commodities", "/data/wow/auctions/index", "/data/wow/auctions/2", "/data/wow/auctions/6", "/data/wow/auction-house/index", "/data/wow/region/index", "/data/wow/token/index", "/data/wow/item/2589", "/data/wow/playable-class/index"];
  for (const region of ["tw", "us"]) for (const base of NS) {
    const ns = `${base}-${region}`;
    for (const p of PATHS) {
      if (base.startsWith("static") !== (p.includes("/item/") || p.includes("playable-class"))) continue;
      const u = `https://${region}.api.blizzard.com${p}?namespace=${ns}&locale=${region === "tw" ? "zh_TW" : "en_US"}`;
      const r = await fetch(u, { headers: { Authorization: "Bearer " + T } });
      const txt = await r.text();
      const row = { ns, p, status: r.status, len: txt.length };
      if (r.status === 200) {
        try { const j = JSON.parse(txt); row.keys = Object.keys(j).slice(0, 12); if (j.auctions) { row.count = j.auctions.length; row.sample = j.auctions.slice(0, 2); } else row.head = txt.slice(0, 600); } catch { row.head = txt.slice(0, 300); }
      } else row.head = txt.slice(0, 160);
      out.rows.push(row);
    }
  }
  save();
})().catch(e => { out.error = String(e.message || e); save(); process.exit(1); });
