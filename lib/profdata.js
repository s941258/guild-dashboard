// 幹部專區「配方送誰」用：每隻公會角色的專業點數和已學配方（暴雪官方 API，即時查，Redis 快取 3 小時）
const store = require("./store");
const { bnet, charPath } = require("./bnet.js");
const RAW = "https://raw.githubusercontent.com/s941258/guild-dashboard/main";
const PROF = { 164: "鍛造", 165: "製皮", 171: "鍊金術", 197: "裁縫", 202: "工程學", 333: "附魔", 182: "草藥學", 186: "採礦", 393: "剝皮", 185: "烹飪", 129: "急救", 356: "釣魚" };
const KEY = "off:profdata";

async function build() {
  const [roster, members] = await Promise.all([
    fetch(RAW + "/data/roster.json", { cache: "no-store" }).then((r) => r.json()),
    fetch(RAW + "/members.json", { cache: "no-store" }).then((r) => r.json()),
  ]);
  const info = {};   // slug → { player, main }
  for (const m of members || []) {
    const slug = decodeURIComponent(String(m.url || "").split("/").pop() || "").toLowerCase();
    if (slug) info[slug] = { player: m.player || "", main: m.main === true };
  }
  const chars = [];
  const list = (roster && roster.chars) || [];
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async (c) => {
      const slug = String(c.key || "").split("/").pop().toLowerCase();
      const pr = await bnet(charPath(slug) + "/professions").catch(() => null);
      const p = [], k = {};
      for (const x of [...((pr && pr.primaries) || []), ...((pr && pr.secondaries) || [])]) {
        const name = PROF[x.profession && x.profession.id] || (x.profession && x.profession.name); if (!name) continue;
        const tiers = x.tiers || [];
        const t = tiers.reduce((a, b) => ((b.skill_points || 0) > (a.skill_points || 0) ? b : a), tiers[0] || {});
        p.push([name, t.skill_points ?? 0, t.max_skill_points ?? 0]);
        const ids = tiers.flatMap((tt) => (tt.known_recipes || []).map((r) => r.id)).filter(Boolean);
        if (ids.length) k[name] = ids;
      }
      const inf = info[slug] || {};
      chars.push({ n: c.name, realm: c.realm, lv: c.level, player: inf.player || c.name, main: inf.main, p, k, ok: !!pr });
    }));
  }
  // 大號：members.json 標 main:true，沒標就取同玩家裡等級最高的
  const best = {};
  for (const c of chars) if (!best[c.player] || c.main || (!best[c.player].main && c.lv > best[c.player].lv)) best[c.player] = c;
  for (const c of chars) c.alt = best[c.player] !== c;
  return { at: Date.now(), chars };
}

async function get(force) {
  if (!force) {
    try { const c = JSON.parse((await store.cmd("GET", KEY)) || "null"); if (c) return c; } catch (e) {}
  }
  const d = await build();
  await store.cmd("SET", KEY, JSON.stringify(d), "EX", String(3 * 3600)).catch(() => null);
  return d;
}

module.exports = { get };
