// 單次查角色（暴雪官方 API）：讀 lookup.txt 的角色（名字-姓氏），結果存到 lookup 分支（每次覆蓋）。
const fs = require("fs");
const { bnet, charPath } = require("../lib/bnet.js");
(async () => {
  const out = { at: new Date().toISOString(), results: [] };
  const list = fs.readFileSync("lookup.txt", "utf8").split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#"));  // # 開頭是註解
  for (const slug of list) {
    const r = { query: slug };
    try {
      const p = await bnet(charPath(slug));
      const st = await bnet(charPath(slug) + "/status").catch((e) => ({ error: String(e.message || e) }));
      r.status = st ? { id: st.id, is_valid: st.is_valid, error: st.error } : "404";
      if (!p) { r.found = false; out.results.push(r); continue; }
      const [eq, pr] = await Promise.all([bnet(charPath(slug) + "/equipment").catch(() => null), bnet(charPath(slug) + "/professions").catch(() => null)]);
      Object.assign(r, {
        found: true, name: p.name, surname: p.surname, level: p.level, cls: p.character_class && p.character_class.name, race: p.race && p.race.name,
        gender: p.gender && p.gender.name, faction: p.faction && p.faction.name, ruleset: p.ruleset && p.ruleset.name, guild: p.guild && p.guild.name,
        lastLogin: p.last_login_timestamp ? new Date(p.last_login_timestamp).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }) : null,
        achievementPoints: p.achievement_points, ilvl: p.equipped_item_level, avgIlvl: p.average_item_level,
        gear: eq && eq.equipped_items ? eq.equipped_items.map((x) => `${x.slot && x.slot.name}：${x.name}（${x.quality && x.quality.name}）`) : null,
        professions: pr ? [...(pr.primaries || []), ...(pr.secondaries || [])].map((x) => `${x.profession && x.profession.name} ${((x.tiers || [])[0] || {}).skill_points ?? ""}/${((x.tiers || [])[0] || {}).max_skill_points ?? ""}`) : null,
      });
    } catch (e) { r.error = String(e.message || e); }
    out.results.push(r);
  }
  fs.mkdirSync("lk", { recursive: true });
  fs.writeFileSync("lk/lookup.json", JSON.stringify(out, null, 2));
})();
