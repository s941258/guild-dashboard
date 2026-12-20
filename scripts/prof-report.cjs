// 手動報表：每個角色的專業（含釣魚、烹飪、急救）與等級。結果存 probe 分支。
const fs = require("fs");
const { bnet, charPath } = require("../lib/bnet.js");
(async () => {
  const list = JSON.parse(fs.readFileSync("members.json", "utf8"));
  const out = [];
  for (const m of list) {
    const slug = decodeURIComponent(new URL(m.url).pathname).split("/").filter(Boolean).pop().toLowerCase();
    const [p, pr] = await Promise.all([bnet(charPath(slug)).catch(() => null), bnet(charPath(slug) + "/professions").catch(() => null)]);
    const all = [...((pr && pr.primaries) || []), ...((pr && pr.secondaries) || [])].map((x) => {
      const t = (x.tiers || [])[0] || {}; return [x.profession && x.profession.name, t.skill_points ?? x.skill_points ?? null, t.max_skill_points ?? x.max_skill_points ?? null];
    });
    out.push({ slug, player: m.player || null, main: !!m.main, name: p && p.name, level: p && p.level, cls: p && p.character_class && p.character_class.name, profs: all });
  }
  fs.mkdirSync("pb", { recursive: true });
  fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
})();
