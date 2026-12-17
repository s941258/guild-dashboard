// 單一角色資料：暴雪官方 API（等級、裝備、專業、已學配方、上線時間）＋ MetaForge（天賦、成就、聲望等）。
// 兩邊都抓，官方資料優先；MetaForge 抓不到時只用官方資料，官方抓不到時退回 MetaForge。
// 只允許 members.json 裡登記過的網址，避免被當成任意代理伺服器。
const members = require("../members.json");
const { wowParse } = require("../lib/extract.js");
const { bnet, charPath } = require("../lib/bnet.js");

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

const QUALITY = { POOR: 0, COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, ARTIFACT: 6, HEIRLOOM: 7 };
// 專業用 id 對照，跟網站其他地方的中文名稱一致
const PROF = { 164: "鍛造", 165: "製皮", 171: "鍊金術", 197: "裁縫", 202: "工程學", 333: "附魔", 182: "草藥學", 186: "採礦", 393: "剝皮", 185: "烹飪", 129: "急救", 356: "釣魚" };
const CLASS_EN = { 1: "Warrior", 2: "Paladin", 3: "Hunter", 4: "Rogue", 5: "Priest", 7: "Shaman", 8: "Mage", 9: "Warlock", 11: "Druid" };

async function fromMetaForge(page) {
  const r = await fetch(encodeURI(page + "/__data.json"), {
    headers: { accept: "application/json", "user-agent": "guild-dashboard/1.0 (small guild roster, cached 30 min)" },
  });
  if (!r.ok) throw new Error("MetaForge 回應 HTTP " + r.status);
  const parsed = wowParse(await r.text());
  if (!parsed.members || !parsed.members.length) throw new Error("MetaForge 資料裡找不到角色");
  return { m: parsed.members[0], partial: !!parsed.repaired };
}

async function fromBlizzard(slug) {
  const p = await bnet(charPath(slug));
  if (!p) return null;
  const sub = (x) => bnet(charPath(slug) + "/" + x).catch(() => null);
  const [eq, pr, rp, ac, md, pv, as, cs, mo, hp] = await Promise.all(["equipment", "professions", "reputations", "achievements", "character-media", "pvp-summary", "achievements/statistics", "statistics", "collections/mounts",
    p.character_class && p.character_class.id === 3 ? "hunter-pets" : null].map((x) => (x ? sub(x) : null)));
  // 角色圖片
  const asset = (k) => md && (md.assets || []).find((a) => a.key === k);
  const media = md ? { avatar: asset("avatar") && asset("avatar").value, inset: asset("inset") && asset("inset").value, main: (asset("main-raw") || asset("main") || {}).value || null } : null;
  // 統計：攤平成 { 統計 id: [名稱, 數量] }，只挑網站用得到的
  const flat = {};
  const walk = (cats) => { for (const c of cats || []) { for (const x of c.statistics || []) flat[x.id] = [x.name, x.quantity]; walk(c.sub_categories); } };
  if (as) walk(as.categories);
  const pick = (id) => (flat[id] ? flat[id][1] : null);
  const bosses = Object.entries(flat).filter(([, v]) => /擊殺數（/.test(v[0])).map(([, v]) => [v[0].replace(/擊殺數/, ""), v[1]]).sort((a, b) => b[1] - a[1]);
  const deathsAll = Object.values(flat).find((v) => /^死亡總數|^總死亡次數|死亡次數總計/.test(v[0]));
  const fun = as ? {
    pvpDeaths: pick(318) ?? pick(1501), kills: pick(107), dungeons: pick(932), deaths: deathsAll ? deathsAll[1] : pick(60),
    potions: (pick(345) || 0) + (pick(922) || 0), food: pick(347), drinks: pick(346), bosses: bosses.slice(0, 30), bossKills: bosses.reduce((a, b) => a + b[1], 0),
  } : null;
  const pvp = pv ? { hk: pv.honorable_kills ?? 0, rank: pv.pvp_rank ?? 0 } : null;
  // 角色面板數值
  const ev = (x) => (x && typeof x === "object" ? (x.effective ?? x.value) : x);
  const panel = cs ? {
    health: cs.health, power: cs.power, powerType: cs.power_type && cs.power_type.name,
    str: ev(cs.strength), agi: ev(cs.agility), sta: ev(cs.stamina), int: ev(cs.intellect), spi: ev(cs.spirit),
    armor: ev(cs.armor), ap: ev(cs.attack_power), rap: ev(cs.ranged_attack_power), sp: ev(cs.spell_power), heal: ev(cs.spell_healing),
    crit: ev(cs.melee_crit), rcrit: ev(cs.ranged_crit), scrit: ev(cs.spell_crit), dodge: ev(cs.dodge), parry: ev(cs.parry), block: ev(cs.block), def: ev(cs.defense),
    res: { 火焰: ev(cs.fire_resistance), 冰霜: ev(cs.frost_resistance), 自然: ev(cs.nature_resistance), 暗影: ev(cs.shadow_resistance), 秘法: ev(cs.arcane_resistance) },
  } : null;
  // 坐騎收藏是整個帳號共用的（小號也會列出大號的坐騎），只算這個角色現在「能用」的
  const mounts = mo && Array.isArray(mo.mounts) ? mo.mounts.filter((x) => x.is_useable !== false).map((x) => x.mount && x.mount.name).filter(Boolean) : null;
  const pets = hp && Array.isArray(hp.hunter_pets) ? hp.hunter_pets.map((x) => ({ name: x.name, level: x.level, creature: x.creature && x.creature.name, active: !!x.is_active })) : null;
  // 成就：暴雪官方的完整清單（MetaForge 只有最近幾個，總數也不準）
  let achievements = null;
  if (ac && Array.isArray(ac.achievements)) {
    const done = ac.achievements.filter((a) => a.completed_timestamp && a.achievement && a.achievement.name);
    done.sort((a, b) => b.completed_timestamp - a.completed_timestamp);
    achievements = { total: ac.total_quantity ?? done.length, points: ac.total_points ?? null, recent: done.slice(0, 5).map((a) => ({ name: a.achievement.name, at: a.completed_timestamp })), source: "blizzard" };
  }
  // 聲望：[陣營 id, 名稱, 階級代號, 階級名稱, 這階的值, 這階上限, 總值]
  const reps = rp && rp.reputations ? rp.reputations.map((r) => [r.faction && r.faction.id, r.faction && r.faction.name, r.standing && r.standing.tier, r.standing && r.standing.name, r.standing && r.standing.value, r.standing && r.standing.max, r.standing && r.standing.raw]).filter((r) => r[1]) : null;
  // 身上裝備的說明框：直接用角色裝備資料裡的屬性（永恆版新增的物品，暴雪物品資料庫常常查不到，但這裡有）
  const disp = (x) => (x ? (x.display_string || (x.display && x.display.display_string) || null) : null);
  const tipOf = (x) => {
    const lines = []; const push = (t, tone) => { if (t) lines.push({ t, tone: tone || null }); };
    push(x.binding && x.binding.name); push(x.unique_equipped);
    const slot = [x.inventory_type && x.inventory_type.name, x.item_subclass && x.item_subclass.name].filter(Boolean);
    if (slot.length) push(slot.join(" / "));
    if (x.weapon) { push(disp(x.weapon.damage)); push(disp(x.weapon.attack_speed)); push(disp(x.weapon.dps)); }
    push(disp(x.armor)); push(disp(x.shield_block));
    for (const st of x.stats || []) push(disp(st), st.is_negated ? "bad" : (st.is_equip_bonus ? "green" : null));
    for (const e of x.enchantments || []) push(e.display_string, "green");
    for (const sp of x.spells || []) push(sp.description, "green");
    push(x.durability && x.durability.display_string);
    push(x.requirements && x.requirements.level && x.requirements.level.display_string);
    push(x.set && x.set.display_string, "gold"); push(x.description, "gold");
    return { id: x.item && x.item.id, name: x.name, q: x.quality ? QUALITY[x.quality.type] ?? 1 : 1, level: x.level && x.level.value,
      req: x.requirements && x.requirements.level && x.requirements.level.value, cls: x.item_class && x.item_class.name, sub: x.item_subclass && x.item_subclass.name,
      slot: x.inventory_type && x.inventory_type.name, inv: x.inventory_type && x.inventory_type.type, icon: null, lines, fromGear: true };
  };
  // 裝備圖示（人物圖的格子用）
  const icons = {};
  if (eq && eq.equipped_items) await Promise.all(eq.equipped_items.map(async (x) => {
    const mid = (x.media && x.media.id) || (x.item && x.item.id); if (!mid) return;
    const md2 = await bnet(`/data/wow/media/item/${mid}`, "static-forever-tw").catch(() => null);
    const a = md2 && (md2.assets || []).find((z) => z.key === "icon"); if (a) icons[x.item && x.item.id] = a.value;
  }));
  const gear = eq && eq.equipped_items ? eq.equipped_items.map((x) => { const tip = tipOf(x); tip.icon = icons[x.item && x.item.id] || null; return {
    icon: tip.icon,
    slot: x.slot && x.slot.type, id: x.item && x.item.id, name: x.name,
    quality: x.quality ? QUALITY[x.quality.type] ?? 1 : 1, itemLevel: x.level && x.level.value,
    enchants: (x.enchantments || []).map((e) => e.display_string).filter(Boolean), lines: tip.lines.map((l) => ({ text: l.t, tone: l.tone })), tip,
  }; }) : null;
  const profs = [];
  const recipes = {};
  for (const [list, secondary] of [[pr && pr.primaries, false], [pr && pr.secondaries, true]]) {
    for (const x of list || []) {
      const id = x.profession && x.profession.id; const name = PROF[id] || (x.profession && x.profession.name); if (!name) continue;
      const tiers = x.tiers || []; const t = tiers.reduce((a, b) => ((b.skill_points || 0) > (a.skill_points || 0) ? b : a), tiers[0] || {});
      const skill = t.skill_points ?? x.skill_points, max = t.max_skill_points ?? x.max_skill_points;
      profs.push({ name, skill, max, secondary });
      const known = tiers.flatMap((tt) => (tt.known_recipes || []).map((k) => [k.id, k.name])).filter((k) => k[0] && k[1]);  // [配方 id, 英文名]
      if (known.length) recipes[name] = known;
    }
  }
  const ilv = gear ? gear.filter((g) => g.slot !== "SHIRT" && g.slot !== "TABARD" && g.itemLevel) : [];
  return {
    name: p.name, realm: p.surname, level: p.level,
    classId: p.character_class && p.character_class.id, className: CLASS_EN[p.character_class && p.character_class.id] || (p.character_class && p.character_class.name),
    raceId: p.race && p.race.id, raceName: p.race && p.race.name,
    faction: p.faction && String(p.faction.type || "").toLowerCase(), ruleset: p.ruleset && p.ruleset.name,
    guild: p.guild && p.guild.name, lastLogin: p.last_login_timestamp,
    gear, itemLevel: ilv.length ? Math.round((ilv.reduce((a, g) => a + g.itemLevel, 0) / ilv.length) * 10) / 10 : undefined,
    professions: pr ? profs : null, recipes: pr ? recipes : null, reps, achievements,
    media, fun, bpvp: pvp, panel, mounts, pets,
    // 傳承挑戰（永恆版成就，帳號共用）：[成就 id, 完成時間或 0, 未完成時各條件 [id, 目前數量, 是否完成]]
    legacy: ac && Array.isArray(ac.achievements) ? ac.achievements.map((x) => [x.id, x.completed_timestamp || 0,
      x.completed_timestamp ? null : ((x.criteria && x.criteria.child_criteria) || []).map((c) => [c.id, c.amount || 0, c.is_completed ? 1 : 0])]) : null,
  };
}

module.exports = async (req, res) => {
  const page = norm(req.query.u || "");
  if (!page || !allowed.has(page)) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(404).json({ ok: false, error: "這個網址不在 members.json 名單裡" });
  }
  const slug = page.split("/").pop();
  const [mf, bz] = await Promise.allSettled([fromMetaForge(page), fromBlizzard(slug)]);
  const off = bz.status === "fulfilled" ? bz.value : null;
  let m = mf.status === "fulfilled" ? mf.value.m : null;
  if (!m && !off) {
    res.setHeader("Cache-Control", "public, s-maxage=60");
    const why = [mf.reason && mf.reason.message, bz.reason && bz.reason.message, bz.status === "fulfilled" && !off ? "暴雪查不到這個角色" : ""].filter(Boolean).join("；");
    return res.status(502).json({ ok: false, error: why || "讀不到資料" });
  }
  if (!m) m = { key: "tw/" + slug, region: "tw", slug, updatedAt: Date.now(), importedAt: Date.now() };
  if (off) {
    for (const k of ["name", "realm", "level", "classId", "className", "raceId", "raceName", "faction", "ruleset", "guild", "lastLogin", "itemLevel"]) if (off[k] != null) m[k] = off[k];
    if (off.professions) m.professions = off.professions;
    if (off.recipes) m.recipes = off.recipes;
    if (off.reps) m.reps = off.reps;
    for (const k of ["media", "fun", "bpvp", "panel", "mounts", "pets", "legacy"]) if (off[k]) m[k] = off[k];
    // 成就：暴雪 API 目前只回英文名稱、總數也跟 MetaForge 一樣少，所以只在 MetaForge 沒有資料時才用
    if (off.achievements && !m.achievements) m.achievements = off.achievements;
    // 裝備：同一件物品保留 MetaForge 的屬性說明；換了裝備就用官方的（屬性由網站另外讀取）
    if (off.gear) {
      const old = new Map((m.gear || []).map((g) => [g.slot + ":" + g.id, g]));
      m.gear = off.gear.map((g) => { const o = old.get(g.slot + ":" + g.id); return o ? Object.assign({}, o, { itemLevel: g.itemLevel ?? o.itemLevel, tip: g.tip, icon: g.icon, lines: (o.lines && o.lines.length) ? o.lines : g.lines }) : g; });
    }
    m.updatedAt = Date.now();
  }
  m.sources = { blizzard: !!off, metaforge: mf.status === "fulfilled" };
  res.setHeader("Cache-Control", `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=600`);
  return res.status(200).json({ ok: true, fetchedAt: Date.now(), partial: mf.status === "fulfilled" ? mf.value.partial : true, member: m });
};
