// 每日快照：抓 members.json 每位成員的資料，追加到 data/history.json
// 由 GitHub Actions 每天執行一次；也可本機執行：node scripts/snapshot.cjs
const fs = require("fs");
const path = require("path");
const { wowParse } = require("../lib/extract.js");

const ROOT = path.join(__dirname, "..");
const FILE = path.join(ROOT, "data", "history.json");
const ROSTER = path.join(ROOT, "data", "roster.json"); // 專業名冊，給 LINE 機器人派單用
const KEEP_DAYS = 400; // 每個角色最多保留約一年多的紀錄

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pageUrl(u) {
  const x = new URL(String(u).trim());
  return "https://metaforge.app" + decodeURIComponent(x.pathname).replace(/\/__data\.json$/, "").replace(/\/+$/, "");
}

(async () => {
  const members = JSON.parse(fs.readFileSync(path.join(ROOT, "members.json"), "utf8"));
  let hist = { updated: null, chars: {} };
  try { hist = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) {}
  hist.chars = hist.chars || {};
  let oldRoster = [];
  try { oldRoster = JSON.parse(fs.readFileSync(ROSTER, "utf8")).chars || []; } catch (e) {}
  const roster = [];
  let ok = 0, fail = 0;
  for (const entry of members) {
    const page = pageUrl(entry.url);
    try {
      const r = await fetch(encodeURI(page + "/__data.json"), {
        headers: { accept: "application/json", "user-agent": "guild-dashboard/1.0 (daily snapshot)" },
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const m = wowParse(await r.text()).members[0];
      const row = {
        d: today,
        lv: m.level ?? null,
        il: m.itemLevel ?? null,
        hk: m.honorableKills ?? null,
        q: (m.totals && m.totals.quests) ?? null,
        a: (m.achievements && m.achievements.total) ?? null,
      };
      const list = (hist.chars[m.key] = (hist.chars[m.key] || []).filter((x) => x.d !== today));
      list.push(row);
      list.sort((a, b) => (a.d < b.d ? -1 : 1));
      if (list.length > KEEP_DAYS) list.splice(0, list.length - KEEP_DAYS);
      roster.push({
        key: m.key, name: m.name, player: entry.player || "", main: entry.main === true,
        className: m.className, classId: m.classId, raceId: m.raceId, raceName: m.raceName, realm: m.realm, level: m.level, itemLevel: m.itemLevel, lastLogin: m.lastLogin,
        profs: (m.professions || []).map((p) => ({ name: p.name, skill: p.skill, max: p.max, secondary: !!p.secondary })),
      });
      ok++;
      console.log("✓", m.key, "Lv", row.lv, "iLv", row.il);
    } catch (e) {
      fail++;
      const prev = oldRoster.find((c) => pageUrl(entry.url).endsWith("/" + String(c.key).split("/").pop()));
      if (prev) roster.push(prev); // 抓不到時沿用昨天的資料
      console.log("✗", page, String((e && e.message) || e));
    }
    await sleep(1500); // 對 MetaForge 客氣一點
  }
  hist.updated = new Date().toISOString();
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(hist) + "\n");
  fs.writeFileSync(ROSTER, JSON.stringify({ updated: hist.updated, chars: roster }) + "\n");
  console.log(`完成：成功 ${ok}、失敗 ${fail}`);
})();
