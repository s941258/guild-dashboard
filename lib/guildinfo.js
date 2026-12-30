// 公會資料查詢（機器人用）：來自每日快照 data/roster.json、data/history.json 與 members.json
let roster = { chars: [] }, history = { chars: {} }, members = [];
try { roster = require("../data/roster.json"); } catch (e) {}
try { history = require("../data/history.json"); } catch (e) {}
try { members = require("../members.json"); } catch (e) {}

const CLASS_ZH = { Warrior: "戰士", Paladin: "聖騎士", Hunter: "獵人", Rogue: "盜賊", Priest: "牧師", Shaman: "薩滿", Mage: "法師", Warlock: "術士", Druid: "德魯伊" };
const zhClass = (c) => CLASS_ZH[c] || c || "?";

function chars() { return roster.chars || []; }
// 接受「Maat」「maat」「Maat Mia」「Maat-Mia」「Maat-mia」（名字＋姓氏）
function findChar(name, strict) {
  name = (name || "").trim().replace(/\s*[-－‐]\s*/g, "-").replace(/\s+/g, " ");
  if (!name) return null;
  const low = (s) => String(s || "").toLowerCase();
  const all = chars();
  const parts = name.split(/[ -]/);
  if (parts.length >= 2) {
    const [n, r] = [parts[0], parts.slice(1).join("")];
    const hit = all.find((c) => low(c.name) === low(n) && low(c.realm) === low(r));
    if (hit) return hit;
  }
  return all.find((c) => c.name === name) || all.find((c) => low(c.name) === low(name))
    || (parts.length >= 2 && all.find((c) => low(c.name) === low(parts[0])))
    || (!strict && all.find((c) => low(c.name).includes(low(name)))) || null;
}

function taipeiDay(offsetDays = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - offsetDays * 86400e3));
}

// 最近 N 天升級／裝等提升
function gains(days = 7) {
  const cutoff = taipeiDay(days);
  const out = [];
  for (const c of chars()) {
    const rows = (history.chars || {})[c.key] || [];
    if (rows.length < 2) continue;
    let base = null;
    for (const r of rows) if (r.d <= cutoff) base = r;
    if (!base) base = rows[0];
    const cur = rows[rows.length - 1];
    out.push({ c, dLv: (cur.lv || 0) - (base.lv || 0), dIl: +(((cur.il || 0) - (base.il || 0)).toFixed(1)), from: base.d });
  }
  return out;
}

function describe(c) {
  const profs = (c.profs || []).map((p) => `${p.name} ${p.skill}/${p.max}`).join("、");
  const lines = [`⚔️ ${c.name}　${c.level || "?"} 級 ${zhClass(c.className)}`];
  if (c.itemLevel) lines.push(`裝等 ${c.itemLevel}`);
  if (profs) lines.push(`專業：${profs}`);
  const m = members.find((x) => decodeURIComponent(x.url).endsWith("/" + String(c.key).split("/").pop()));
  if (m && m.player && m.main !== true) lines.push(`（${m.player} 的小號）`);
  if (m && m.title) lines.push(`稱號：${m.title}`);
  return lines.join("\n");
}

function rankText(days = 7) {
  const g = gains(days).filter((x) => x.dLv > 0).sort((a, b) => b.dLv - a.dLv).slice(0, 5);
  if (!g.length) return `最近 ${days} 天還沒有升級紀錄。`;
  const medal = ["👑", "🥈", "🥉", "4.", "5."];
  return `🏆 最近 ${days} 天升級排行\n` + g.map((x, i) => `${medal[i]} ${x.c.name} +${x.dLv} 級（現在 ${x.c.level} 級）`).join("\n");
}

// 給 AI 的精簡公會資料
function contextJSON() {
  const list = chars().map((c) => ({
    名字: c.name, 等級: c.level, 職業: zhClass(c.className),
    專業: (c.profs || []).filter((p) => !p.secondary).map((p) => `${p.name}${p.skill}`).join(" ") || undefined,
  }));
  const top = gains(7).filter((x) => x.dLv > 0).sort((a, b) => b.dLv - a.dLv).slice(0, 3).map((x) => `${x.c.name}+${x.dLv}`);
  return JSON.stringify({ 會長: "路易士 劉桑", 成員: list, 本週升級前三: top, 資料日期: (roster.updated || "").slice(0, 10) });
}

module.exports = { findChar, describe, rankText, contextJSON, chars };
