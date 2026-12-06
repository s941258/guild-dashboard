// 從 MetaForge 抓單一角色資料，解析後回傳精簡 JSON。
// 只允許 members.json 裡登記過的網址，避免被當成任意代理伺服器。
const members = require("../members.json");
const { wowParse } = require("../lib/extract.js");

const HOST = "metaforge.app";
const CACHE_SECONDS = 1800; // Vercel CDN 快取 30 分鐘

function norm(u) {
  try {
    const x = new URL(String(u).trim());
    if (x.hostname !== HOST && x.hostname !== "www." + HOST) return "";
    const path = decodeURIComponent(x.pathname).replace(/\/__data\.json$/, "").replace(/\/+$/, "");
    return "https://" + HOST + path;
  } catch (e) {
    return "";
  }
}

const allowed = new Set(members.map((m) => norm(m.url)).filter(Boolean));

module.exports = async (req, res) => {
  const page = norm(req.query.u || "");
  if (!page || !allowed.has(page)) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).json({ ok: false, error: "這個網址不在 members.json 名單裡" });
  }
  try {
    const r = await fetch(encodeURI(page + "/__data.json"), {
      headers: { accept: "application/json", "user-agent": "guild-dashboard/1.0 (small guild roster, cached 30 min)" },
    });
    if (!r.ok) throw new Error("MetaForge 回應 HTTP " + r.status);
    const parsed = wowParse(await r.text());
    if (!parsed.members || !parsed.members.length) throw new Error("資料裡找不到角色");
    res.setHeader("Cache-Control", `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=600`);
    return res.status(200).json({ ok: true, fetchedAt: Date.now(), partial: !!parsed.repaired, member: parsed.members[0] });
  } catch (e) {
    res.setHeader("Cache-Control", "public, s-maxage=60");
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};
