// === 解析 SvelteKit __data.json（devalue 壓縮格式）並擷取角色資料 ===
function wowUnflatten(arr) {
  const cache = new Map();
  const special = { "-1": undefined, "-2": null, "-3": NaN, "-4": Infinity, "-5": -Infinity, "-6": -0 };
  const h = (i) => {
    if (typeof i !== "number") return i;
    if (i < 0) return special[String(i)];
    if (cache.has(i)) return cache.get(i);
    const v = arr[i];
    if (v === null || typeof v !== "object") { cache.set(i, v); return v; }
    if (Array.isArray(v)) {
      if (v[0] === "Date" && v.length === 2 && typeof v[1] === "string") { const d = new Date(v[1]); cache.set(i, d); return d; }
      const out = []; cache.set(i, out); for (const x of v) out.push(h(x)); return out;
    }
    const o = {}; cache.set(i, o); for (const k in v) o[k] = h(v[k]); return o;
  };
  return h(0);
}

// 嘗試修補被截斷的 JSON（只保留 profile 節點中完整的元素）
function wowRepair(s) {
  const marker = s.indexOf('"profile"');
  if (marker < 0) throw new Error("找不到角色資料（profile）");
  let start = s.lastIndexOf('{"type":"data","data":[', marker);
  if (start < 0) throw new Error("格式不符");
  start += '{"type":"data","data":'.length;
  let depth = 0, inStr = false, esc = false, lastOk = -1;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") { depth--; if (depth === 0) { lastOk = i + 1; break; } }
    else if (c === "," && depth === 1) lastOk = i;
  }
  if (lastOk < 0) throw new Error("無法修補資料");
  const body = s[lastOk - 1] === "]" ? s.slice(start, lastOk) : s.slice(start, lastOk) + "]";
  return { nodes: [{ type: "data", data: JSON.parse(body) }] };
}

function wowParse(text) {
  let raw, repaired = false;
  try { raw = JSON.parse(text); } catch (e) { raw = wowRepair(text); repaired = true; }
  if (raw && raw.version === 1 && Array.isArray(raw.members)) return { backup: raw.members };
  if (raw && raw.profile && raw.profile.character) return { members: [wowExtract(raw)], repaired };
  const nodes = (raw && raw.nodes) || [];
  const out = [];
  for (const n of nodes) {
    if (!n || !Array.isArray(n.data) || !n.data[0] || n.data[0].profile === undefined) continue;
    out.push(wowExtract(wowUnflatten(n.data)));
  }
  if (!out.length) throw new Error("這份資料裡沒有角色資料");
  return { members: out, repaired };
}

function wowExtract(r) {
  const p = r.profile || {}, c = p.character || {};
  const arr = (x) => (Array.isArray(x) ? x : []);
  // 天賦：用職業天賦表把 spellId 對應到天賦樹
  const spellToTab = {}, tabName = {};
  const td = r.talents || {};
  for (const t of arr(td.tabs)) if (t) tabName[t.id] = t.name;
  for (const t of arr(td.classicTabs)) if (t) tabName[t.id] = tabName[t.id] || t.name;
  const classicList = Array.isArray(td.classic) ? td.classic : arr(td.classic && td.classic.talents);
  for (const t of arr(td.talents).concat(classicList)) {
    if (!t) continue;
    if (t.spellId) spellToTab[t.spellId] = t.tabId;
    for (const rk of arr(t.ranks)) if (rk && rk.spellId) spellToTab[rk.spellId] = t.tabId;
  }
  const active = arr(p.talents).find((t) => t && t.active) || arr(p.talents)[0];
  const talents = arr(active && active.talents).filter(Boolean).map((t) => ({ name: t.name, rank: t.rank, tab: tabName[spellToTab[t.spellId]] || null }));
  const trees = {};
  for (const t of talents) if (t.tab) trees[t.tab] = (trees[t.tab] || 0) + (t.rank || 0);
  // 依天賦樹順序（tier、column）排列，與 MetaForge 熱門配點字串的編碼一致
  const learned = {};
  for (const t of arr(active && active.talents)) if (t) learned[t.spellId] = Math.max(learned[t.spellId] || 0, t.rank || 0);
  const talentTrees = arr(td.tabs).filter(Boolean).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map((tab) => ({
    name: tab.name,
    talents: arr(td.talents).filter((t) => t && t.tabId === tab.id).sort((a, b) => a.tier - b.tier || a.column - b.column).map((t) => {
      let rank = 0;
      for (const id of [t.spellId].concat(arr(t.ranks).map((x) => x && x.spellId))) if (id && learned[id]) rank = Math.max(rank, learned[id]);
      return { name: t.name, tier: t.tier, max: t.maxRank, rank };
    }),
  }));
  const popular = arr(td.popular).filter((x) => x && typeof x.build === "string").map((x) => ({ name: x.name, build: x.build }));
  return {
    key: `${c.region || r.region}/${c.slug || r.slug}`,
    region: c.region || r.region,
    slug: c.slug || r.slug,
    name: c.name || r.first,
    realm: c.surname || r.last,
    level: c.level,
    classId: c.classId,
    className: c.className,
    raceId: c.raceId,
    raceName: c.raceName,
    gender: c.gender,
    faction: c.faction,
    ruleset: c.rulesetName || c.ruleset,
    guild: c.guild && typeof c.guild === "object" ? c.guild.name : c.guild,
    itemLevel: c.itemLevel,
    honorableKills: c.honorableKills,
    lastLogin: c.lastLogin,
    avatar: c.avatar,
    updatedAt: p.updatedAt || Date.now(),
    importedAt: Date.now(),
    powerType: p.powerType,
    gear: arr(p.gear).filter(Boolean).map((g) => ({ slot: g.slot, id: g.id, name: g.name, quality: g.quality, itemLevel: g.itemLevel, enchants: arr(g.enchants), lines: arr(g.lines).filter((l) => l && typeof l.text === "string").map((l) => ({ text: l.text, tone: l.tone || null })) })),
    talents, trees, talentTrees, popular,
    stats: p.stats || null,
    professions: arr(p.professions).filter(Boolean).map((x) => ({ name: x.name, skill: x.skill, max: x.max, secondary: !!x.secondary })),
    reputations: arr(p.reputations).filter(Boolean).map((x) => ({ name: x.name, standing: x.standing, value: x.value, max: x.max })),
    pvp: p.pvp ? { honorableKills: p.pvp.honorableKills, rank: p.pvp.rank, maps: arr(p.pvp.maps).filter(Boolean) } : null,
    totals: p.totals || null,
    achievements: p.achievements ? { total: p.achievements.total, recent: arr(p.achievements.recent).filter(Boolean).map((a) => ({ name: a.name, at: a.at })) } : null,
  };
}
if (typeof module !== "undefined") module.exports = { wowParse, wowExtract, wowUnflatten };
