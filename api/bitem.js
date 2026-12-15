// 物品查詢（暴雪官方 API，永恆版台服）：
//   ?q=名稱  → 搜尋所有物品（最多 30 筆）
//   ?id=數字 → 單一物品的說明框資料（屬性、效果、圖示等）
// 只接受名稱字串或數字 ID，不能拿來當任意代理。結果在 CDN 快取。
const { bnet } = require("../lib/bnet.js");
const NS = "static-forever-tw";
const Q = { POOR: 0, COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, ARTIFACT: 6, HEIRLOOM: 7 };

const disp = (x) => (x && (x.display_string || (x.display && x.display.display_string))) || null;

function tooltip(it, media) {
  const pv = it.preview_item || {};
  const lines = [];
  const push = (t, tone) => { if (t) lines.push({ t, tone: tone || null }); };
  push(pv.binding && pv.binding.name);
  push(pv.unique_equipped);
  const slot = [pv.inventory_type && pv.inventory_type.name, pv.item_subclass && pv.item_subclass.name].filter(Boolean);
  if (pv.inventory_type && pv.inventory_type.type !== "NON_EQUIP" && slot.length) push(slot.join(" / "));
  if (pv.weapon) { push(disp(pv.weapon.damage)); push(disp(pv.weapon.attack_speed)); push(disp(pv.weapon.dps)); }
  push(disp(pv.armor));
  push(disp(pv.shield_block));
  for (const s of pv.stats || []) push(disp(s), s.is_negated ? "bad" : (s.is_equip_bonus ? "green" : null));
  for (const s of pv.spells || []) push(s.description, "green");
  push(pv.durability && pv.durability.display_string);
  push(pv.requirements && pv.requirements.level && pv.requirements.level.display_string);
  push(pv.requirements && pv.requirements.skill && pv.requirements.skill.display_string);
  if (pv.level && pv.level.display_string) push(pv.level.display_string);
  push(pv.set && pv.set.display_string, "gold");
  push(pv.description, "gold");
  const icon = media && (media.assets || []).find((a) => a.key === "icon");
  return {
    id: it.id, name: it.name, q: it.quality ? Q[it.quality.type] ?? 1 : 1,
    level: it.level, req: it.required_level,
    cls: it.item_class && it.item_class.name, sub: it.item_subclass && it.item_subclass.name,
    slot: it.inventory_type && it.inventory_type.type !== "NON_EQUIP" ? it.inventory_type.name : null,
    inv: it.inventory_type ? it.inventory_type.type : null,   // 部位代號，網站比較裝備用
    buy: it.purchase_price || 0, sell: it.sell_price || 0, stack: it.max_count || null,
    icon: icon ? icon.value : null, lines,
  };
}

module.exports = async (req, res) => {
  try {
    const id = String(req.query.id || "");
    const q = String(req.query.q || "").trim().slice(0, 40);
    if (/^\d{1,7}$/.test(id)) {
      const it = await bnet(`/data/wow/item/${id}`, NS);
      if (!it) { res.setHeader("Cache-Control", "public, s-maxage=86400"); return res.status(404).json({ ok: false, error: "暴雪資料庫查不到這個物品" }); }
      const media = await bnet(`/data/wow/media/item/${id}`, NS).catch(() => null);
      res.setHeader("Cache-Control", "public, s-maxage=604800, stale-while-revalidate=86400");
      return res.status(200).json({ ok: true, source: "Blizzard Entertainment", item: tooltip(it, media) });
    }
    if (q.length >= 1) {
      const j = await bnet(`/data/wow/search/item?name.zh_TW=${encodeURIComponent(q)}&orderby=id&_pageSize=30`, NS);
      const results = ((j && j.results) || []).map((r) => {
        const d = r.data || {};
        return { id: d.id, name: (d.name && (d.name.zh_TW || d.name.en_US)) || "", q: d.quality ? Q[d.quality.type] ?? 1 : 1, level: d.level, req: d.required_level };
      }).filter((r) => r.id && r.name);
      res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=3600");
      return res.status(200).json({ ok: true, source: "Blizzard Entertainment", total: j ? j.resultCountCapped || j.pageCount * 30 : 0, results });
    }
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).json({ ok: false, error: "請輸入物品名稱或 ID" });
  } catch (e) {
    res.setHeader("Cache-Control", "public, s-maxage=60");
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};
