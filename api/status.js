// 伺服器狀態（暴雪官方 API・永恆版規則）：只回狀態，快取 2 分鐘。
const { bnet } = require("../lib/bnet.js");
module.exports = async (req, res) => {
  try {
    const idx = await bnet("/data/wow/ruleset/index", "dynamic-forever-tw");
    const list = (idx && idx.rulesets) || [];
    const out = [];
    for (const r of list) {
      const id = r.id || (r.key && (String(r.key.href).match(/ruleset\/(\d+)/) || [])[1]);
      if (!id) continue;
      const d = await bnet("/data/wow/ruleset/" + id, "dynamic-forever-tw").catch(() => null);
      if (d) out.push({ id: +id, name: d.name, up: d.status && d.status.type === "UP", status: d.status && d.status.name });
    }
    res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=120");
    return res.status(200).json({ ok: true, at: Date.now(), rulesets: out });
  } catch (e) {
    res.setHeader("Cache-Control", "public, s-maxage=60");
    return res.status(200).json({ ok: false, error: "讀不到伺服器狀態" });
  }
};
