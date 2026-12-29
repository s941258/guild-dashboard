// LINE 小幫手的暴雪即時資料指令：!查（即時）、!價格、!伺服器、!傳承、!公告
// 暴雪資料照官方規定標註來源；小幫手只即時查詢，不另外存下來。
const { bnet, charPath } = require("./bnet.js");
const guild = require("./guildinfo.js");
const { suggest } = require("./fuzzy.js");
const { aliasMap } = require("./slang.js");
let members = []; try { members = require("../members.json"); } catch (e) {}

const RAW = "https://raw.githubusercontent.com/s941258/guild-dashboard";
const SRC = "（資料來源：Blizzard）";
const PROF_ZH = { Alchemy: "鍊金術", Blacksmithing: "鍛造", Enchanting: "附魔", Engineering: "工程學", Herbalism: "草藥學", Leatherworking: "製皮", Mining: "採礦", Skinning: "剝皮", Tailoring: "裁縫", Cooking: "烹飪", Fishing: "釣魚", "First Aid": "急救" };
const CLS = { 1: "戰士", 2: "聖騎士", 3: "獵人", 4: "盜賊", 5: "牧師", 7: "薩滿", 8: "法師", 9: "術士", 11: "德魯伊" };

const getJson = async (url) => { try { const r = await fetch(url, { cache: "no-store" }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
const gold = (c) => { c = Math.round(Number(c) || 0); const g = Math.floor(c / 10000), s = Math.floor(c % 10000 / 100), b = c % 100; return [g ? g + "金" : "", s ? s + "銀" : "", (!g && b) ? b + "銅" : ""].join("") || "0銅"; };
const ago = (ts) => { if (!ts) return "?"; const d = (Date.now() - ts) / 1000; return d < 3600 ? Math.max(1, Math.floor(d / 60)) + " 分鐘前" : d < 86400 ? Math.floor(d / 3600) + " 小時前" : Math.floor(d / 86400) + " 天前"; };

// 名字 → 暴雪用的「名字-姓氏」：公會成員只打名字就行；其他角色要打完整的「名字-姓氏」
function resolve(arg) {
  arg = String(arg || "").trim().replace(/[\s　]+/g, "-");
  if (!arg) return null;
  const c = guild.findChar(arg.split("-")[0]);
  if (c && (!arg.includes("-") || String(c.key).toLowerCase().endsWith(arg.toLowerCase()))) return { slug: String(c.key).split("/").pop(), member: c };
  if (arg.includes("-")) return { slug: arg, member: null };
  return null;
}

// 公會成員的名字（每日快照＋成員名單），給「你是不是要找…」用
function memberNames() {
  const a = guild.chars().map((c) => c.name);
  for (const m of members) { const slug = decodeURIComponent(String(m.url || "").split("/").pop() || ""); a.push(slug.split("-")[0]); }
  return [...new Set(a.filter(Boolean))];
}
// 找不到人時：有相似的名字就問「是不是要找」，附上可以直接點的按鈕
function notFound(arg, cmd, extra) {
  const s = suggest(String(arg).split(/[-\s]/)[0], memberNames(), 3, 0.5);
  if (s.length) return { text: `公會裡找不到「${arg}」，你是不是要找：${s.join("、")}？（點下面的按鈕）`, quick: s.map((n) => [n, `!${cmd} ${n}`]) };
  return extra;
}

async function lookup(arg) {
  const r = resolve(arg);
  if (!r) return notFound(arg, "查", `公會裡找不到「${arg}」。查其他角色要打完整的「名字-姓氏」，例如：!查 路易士-劉桑`);
  let p;
  try { p = await bnet(charPath(r.slug)); } catch (e) { p = undefined; }
  if (!p) {
    if (r.member) return guild.describe(r.member) + "\n（暴雪暫時查不到，這是每日快照的資料。10 級以下的角色暴雪通常查不到）";
    return `暴雪查不到「${r.slug}」。請確認名字和姓氏，例如：!查 路易士-劉桑（10 級以下的角色暴雪通常查不到）`;
  }
  const [eq, pr] = await Promise.all([bnet(charPath(r.slug) + "/equipment").catch(() => null), bnet(charPath(r.slug) + "/professions").catch(() => null)]);
  const L = [`⚔️ ${p.name}${p.surname ? "・" + p.surname : ""}　${p.level} 級 ${p.race ? p.race.name : ""} ${p.character_class ? p.character_class.name : ""}`];
  L.push(`公會：${p.guild ? p.guild.name : "（沒有公會）"}　上次上線：${ago(p.last_login_timestamp)}`);
  if (p.equipped_item_level) L.push(`裝等 ${p.equipped_item_level}`);
  const profs = pr ? [...(pr.primaries || []), ...(pr.secondaries || [])].map((x) => { const t = (x.tiers || [])[0] || {}; const nm = x.profession ? x.profession.name : "?"; return `${PROF_ZH[nm] || nm} ${t.skill_points ?? "?"}/${t.max_skill_points ?? "?"}`; }) : [];
  if (profs.length) L.push("專業：" + profs.join("、"));
  const items = eq && eq.equipped_items ? eq.equipped_items.filter((x) => x.quality && ["EPIC", "LEGENDARY", "RARE"].includes(x.quality.type)) : [];
  if (items.length) L.push(`藍裝以上 ${items.length} 件：` + items.slice(0, 6).map((x) => x.name).join("、") + (items.length > 6 ? "…" : ""));
  if (r.member && r.member.main === false && r.member.player) L.push(`（${r.member.player} 的小號）`);
  L.push(SRC);
  return L.join("\n");
}

async function price(arg) {
  const q = String(arg || "").trim();
  if (!q) return "請輸入物品名稱，例如：!價格 符文布";
  const ah = await getJson(`${RAW}/ah-data/ah.json`);
  if (!ah || !ah.p) return "暫時讀不到拍賣場資料，等一下再試。";
  const names = Object.keys(ah.p);
  const alias = aliasMap("物品")[q];
  const want = alias || q;
  const exact = names.find((n) => n === want);
  const hits = exact ? [exact] : names.filter((n) => n.includes(want)).sort((a, b) => a.length - b.length);
  if (!hits.length) {
    // 打錯字、同音字：問「是不是要找」，附上可以直接點的按鈕
    const s = suggest(want, names, 3, 0.6);
    if (s.length) return { text: `找不到「${q}」，你是不是要找：${s.join("、")}？（點下面的按鈕）`, quick: s.map((n) => [n, `!價格 ${n}`]) };
    return `部落拍賣場目前沒有「${q}」的掛單，也找不到相似的物品。可能是名稱不同，或這個物品現在沒人在賣。`;
  }
  const hot = new Map((ah.hot || []).map((h) => [h[0], h]));
  const line = (n) => { const v = ah.p[n], h = hot.get(n); return `・${n}：市價 ${gold(v[1])}（最低 ${gold(v[0])}，掛單 ${v[2]} 個）` + (h ? `，24 小時約賣出 ${h[2]} 個` : ""); };
  const shown = hits.slice(0, 5);
  return (alias ? `（「${q}」＝${alias}）\n` : "") + `💰 部落拍賣場（${new Date(ah.updatedAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} 更新）\n` + shown.map(line).join("\n")
    + (hits.length > shown.length ? `\n…還有 ${hits.length - shown.length} 項，打完整名稱比較準` : "") + "\n走勢圖在網站「拍賣場／物品查詢」" + SRC;
}

async function server() {
  try {
    const idx = await bnet("/data/wow/ruleset/index", "dynamic-forever-tw");
    const out = [];
    for (const r of (idx && idx.rulesets) || []) {
      const id = r.id || (r.key && (String(r.key.href).match(/ruleset\/(\d+)/) || [])[1]);
      if (!id) continue;
      const d = await bnet("/data/wow/ruleset/" + id, "dynamic-forever-tw").catch(() => null);
      if (d) out.push(`${d.status && d.status.type === "UP" ? "🟢" : "🔴"} ${d.name}：${d.status ? d.status.name : "?"}`);
    }
    return out.length ? "🖥 伺服器狀態\n" + out.join("\n") + SRC : "暫時讀不到伺服器狀態。";
  } catch (e) { return "暫時讀不到伺服器狀態。"; }
}

async function legacy(arg) {
  const r = resolve(arg);
  if (!r) return notFound(arg, "傳承", `找不到「${arg}」。請打公會成員的名字，或完整的「名字-姓氏」。`);
  const [cat, ac] = await Promise.all([getJson(`${RAW}/ah-data/legacy.json`), bnet(charPath(r.slug) + "/achievements").catch(() => null)]);
  if (!cat || !cat.items) return "暫時讀不到傳承挑戰目錄。";
  if (!ac || !ac.achievements) return `暴雪查不到「${r.slug}」的傳承挑戰。`;
  const byId = new Map(ac.achievements.map((x) => [String(x.id), x]));
  let pts = 0, done = 0; const near = [];
  for (const it of cat.items) {
    const ids = Object.keys(it.v || {});
    if (ids.some((id) => byId.get(id) && byId.get(id).completed_timestamp)) { pts += it.pts || 0; done++; continue; }
    if (!it.pts) continue;
    let best = 0;
    for (const id of ids) {
      const a = byId.get(id); if (!a) continue;
      const crit = new Map(((a.criteria && a.criteria.child_criteria) || []).map((c) => [c.id, c]));
      const cids = it.v[id] || [];
      let frac = 0;
      if (it.kids.length === 1 && it.kids[0][1] > 0) { const c = crit.get(cids[0]); frac = Math.min(1, ((c && c.amount) || 0) / it.kids[0][1]); }
      else if (it.kids.length) frac = cids.filter((cid) => crit.get(cid) && crit.get(cid).is_completed).length / it.kids.length;
      best = Math.max(best, frac);
    }
    if (best > 0) near.push({ name: it.name, pts: it.pts, frac: best });
  }
  near.sort((a, b) => b.frac - a.frac);
  const total = cat.items.reduce((a, it) => a + (it.pts || 0), 0);
  return `🏅 ${r.member ? r.member.name : r.slug} 的傳承挑戰（帳號共用）\n已完成 ${done} 項，傳承點數 ${pts} / ${total}`
    + (near.length ? "\n最接近完成：\n" + near.slice(0, 3).map((x) => `・${x.name}（${Math.round(x.frac * 100)}%，+${x.pts} 點）`).join("\n") : "")
    + "\n完整清單在網站「永恆新系統」→「傳承挑戰」" + SRC;
}

async function news() {
  const [auto, manual] = await Promise.all([getJson(`${RAW}/ah-data/news.json`), getJson(`${RAW}/main/data/news-manual.json`)]);
  const items = [...((auto && auto.items) || []), ...((manual && manual.items) || [])]
    .filter((n) => n.title).sort((a, b) => Date.parse(b.date || b.seen || 0) - Date.parse(a.date || a.seen || 0)).slice(0, 5);
  if (!items.length) return "暫時沒有官方公告。";
  return "📢 最新官方公告\n" + items.map((n) => `・${new Date(n.date || n.seen).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" })} ${n.title}${n.en ? "（英文）" : ""}${n.url ? "\n  " + n.url : ""}`).join("\n");
}

module.exports = { lookup, price, server, legacy, news, resolve };
