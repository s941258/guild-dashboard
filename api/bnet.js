// 暴雪官方角色資料（測試／之後取代 MetaForge 的即時資料）。
// 只允許 members.json 裡登記過的角色，避免被當成任意代理伺服器。
const members = require("../members.json");
const { bnet, charPath } = require("../lib/bnet.js");

const slugOf = (u) => { try { return decodeURIComponent(new URL(u).pathname).split("/").filter(Boolean).pop().toLowerCase(); } catch { return ""; } };
const allowed = new Set(members.map((m) => slugOf(m.url)).filter(Boolean));

module.exports = async (req, res) => {
  const c = String(req.query.c || "").toLowerCase();
  if (!allowed.has(c)) { res.setHeader("Cache-Control", "no-store"); return res.status(404).json({ ok: false, error: "這個角色不在名單裡" }); }
  try {
    const p = await bnet(charPath(c));
    if (!p) { res.setHeader("Cache-Control", "public, s-maxage=300"); return res.status(404).json({ ok: false, error: "暴雪查不到這個角色（可能還沒登入過或改名了）" }); }
    const [eq, pr] = await Promise.all([bnet(charPath(c) + "/equipment").catch(() => null), bnet(charPath(c) + "/professions").catch(() => null)]);
    res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=600");
    return res.status(200).json({
      ok: true, source: "Blizzard Entertainment", fetchedAt: Date.now(),
      name: p.name, surname: p.surname, level: p.level, cls: p.character_class && p.character_class.name, race: p.race && p.race.name,
      guild: p.guild && p.guild.name, ruleset: p.ruleset, lastLogin: p.last_login_timestamp,
      equipped: eq && eq.equipped_items ? eq.equipped_items.map((x) => ({ slot: x.slot && x.slot.name, name: x.name, id: x.item && x.item.id, q: x.quality && x.quality.type, lv: x.level && x.level.value })) : null,
      professions: pr ? pr : null,
    });
  } catch (e) {
    res.setHeader("Cache-Control", "public, s-maxage=60");
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};
