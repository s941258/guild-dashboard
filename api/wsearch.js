// 物品名稱搜尋（補暴雪資料庫缺的副本裝備）：成員搜尋時才問一次 Wowhead 的搜尋建議，CDN 快取 1 天。
// 只回物品編號、名稱、品質，不存資料。
const ALLOWED = new Set(["guild-dashboard-pearl.vercel.app"]);
module.exports = async (req, res) => {
  const q = String((req.query && req.query.q) || "").trim().slice(0, 40);
  const debug = req.query && req.query.debug === "1";
  if (!q) return res.status(400).json({ ok: false, error: "缺少關鍵字" });
  const tries = [
    `https://www.wowhead.com/forever/tw/search/suggestions-template?q=${encodeURIComponent(q)}`,
    `https://www.wowhead.com/forever/search/suggestions-template?q=${encodeURIComponent(q)}&locale=4`,
  ];
  const log = [];
  for (const u of tries) {
    try {
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0)", "Accept": "application/json" } });
      const t = await r.text(); log.push({ u, status: r.status, len: t.length, head: debug ? t.slice(0, 400) : undefined });
      if (!r.ok) continue;
      let j; try { j = JSON.parse(t); } catch { continue; }
      const items = (j.results || []).filter((x) => x.type === 3 || x.typeName === "物品" || x.typeName === "Item").slice(0, 30)
        .map((x) => ({ id: x.id, name: x.name, q: x.quality != null ? x.quality : null, icon: x.icon || null }));
      // 搜尋建議常被任務、NPC 佔滿：物品太少時，再查一次「物品」列表頁（名稱包含關鍵字）
      if (items.length < 5) {
        try {
          const r2 = await fetch(`https://www.wowhead.com/forever/tw/items/name:${encodeURIComponent(q)}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0)" } });
          const h = await r2.text(); log.push({ u: "items-list", status: r2.status, len: h.length });
          const m = h.match(/new Listview\(\{[^]*?"?data"?\s*:\s*(\[[^]*?\])\s*,?\s*\}\)/) || h.match(/WH\.Gatherer\.addData\(3,\s*\d+,\s*(\{[^]*?\})\);/);
          if (m) { let data = JSON.parse(m[1]); if (!Array.isArray(data)) data = Object.entries(data).map(([id, v]) => ({ id: +id, name: v.name_zhtw || v.name_enus || v.name, quality: v.quality }));
            const have = new Set(items.map((x) => +x.id));
            for (const x of data.slice(0, 40)) { const id = +x.id; if (!id || have.has(id)) continue; const nm = String(x.name || "").replace(/^\d/, ""); have.add(id); items.push({ id, name: nm || x.name_zhtw, q: x.quality != null ? (x.quality > 6 ? 7 - x.quality : x.quality) : null }); }
          } else if (debug) log.push({ note: "no listview", head: h.slice(0, 300) });
        } catch (e) { log.push({ u: "items-list", err: String(e) }); }
      }
      res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=86400");
      return res.status(200).json({ ok: true, source: "Wowhead", results: items, ...(debug ? { log, types: (j.results || []).map((x) => [x.type, x.typeName, x.name]) } : {}) });
    } catch (e) { log.push({ u, err: String(e) }); }
  }
  res.setHeader("Cache-Control", "public, s-maxage=600");
  return res.status(200).json({ ok: false, error: "讀不到搜尋建議", ...(debug ? { log } : {}) });
};
