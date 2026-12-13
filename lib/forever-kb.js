// 永恆版常用資料（整理自 wowf.io，2026/12/10）。直接放進系統提示，不用每次上網查。
// 資料有變動時改這裡即可。
const DUNGEONS = `永恆版副本與建議等級（wowf.io/tw/dungeons）：
族長之廳 13–16｜怒焰裂谷 13–16｜羅德隆廢墟 17–20｜死亡礦坑 18–21｜哀嚎洞穴 19–22｜影牙城堡 23–26｜黑澗深淵 25–28｜暴風城監獄 26–29｜挖掘場：濕地 28–31｜達拉然城 30–33｜剃刀沼澤 30–33｜諾姆瑞根 31–34｜血色修道院墓地 31–34｜血色修道院圖書館 34–37｜沉沒之城 35–40（即將開放）｜血色修道院軍械庫 37–40｜剃刀高地 38–41｜血色修道院大教堂 39–42｜克羅多克要塞 40–45（即將開放）｜奧達曼 44–47｜祖爾法拉克 45–48｜瑪拉頓 48–51｜奧卡茲監獄 48–53（即將開放）｜沉沒的神廟 52–55｜厄運之槌東 55–58｜黑喉要塞 55–60（即將開放）｜黑石深淵 56–59｜黑石塔下層 57–60｜塑造者殿堂 58–60｜厄運之槌西 59–60｜厄運之槌北 59–60｜斯坦索姆主門 59–60｜斯坦索姆僕從入口 59–60｜通靈學院 59–60｜黑石塔上層 60
團隊（即將開放）：地深獸穴 10人、海加爾山之巔 20人、奧妮克希亞的巢穴 40人
（「挖掘場：濕地」「達拉然城」「羅德隆廢墟」「沉沒之城」「克羅多克要塞」「奧卡茲監獄」「黑喉要塞」「塑造者殿堂」「地深獸穴」等是永恆版新增或改版的，經典版沒有。）`;

const HERB_SEEDS = `草藥種子（永恆版新增）：四階 普通／罕見／奇特／稀缺草藥種子（Commonplace/Uncommon/Unusual/Scarce Herb Seeds），採草藥時額外掉落。種在營地的「溫室」（草藥學 140，圖紙掉落）8 分鐘後可採收；「種子雜交機」放 2 顆同階種子可變多或升階（11/19 熱修後重開，有失敗機率，稀缺種子不能雜交）。`;

// 可以直接讀取的 wowf.io 頁面（AI 用 web_fetch 讀，比搜尋準）
const CLASSES = ["warrior", "paladin", "hunter", "rogue", "priest", "shaman", "mage", "warlock", "druid"];
const PROFS = ["alchemy", "blacksmithing", "enchanting", "engineering", "tailoring", "leatherworking", "herbalism", "mining", "skinning", "cooking", "first-aid", "fishing"];
const PAGES = [
  "https://wowf.io/tw/dungeons", "https://wowf.io/tw/level-up", "https://wowf.io/tw/level-up/zones",
  "https://wowf.io/tw/leveling", "https://wowf.io/tw/bis", "https://wowf.io/tw/classes", "https://wowf.io/tw/races",
  "https://wowf.io/tw/raid-comp", "https://wowf.io/tw/professions", "https://wowf.io/tw/pvp", "https://wowf.io/tw/pvp/ranks",
  "https://wowf.io/tw/pvp/gear", "https://wowf.io/tw/pvp/battlegrounds", "https://wowf.io/tw/quests", "https://wowf.io/tw/zones",
  "https://wowf.io/tw/hunter-pets", "https://wowf.io/tw/legacy", "https://wowf.io/tw/news", "https://wowf.io/tw/auction-house",
  ...CLASSES.map((c) => "https://wowf.io/tw/talents/" + c),
  ...CLASSES.map((c) => "https://wowf.io/tw/spellbook/" + c),
  ...PROFS.map((p) => "https://wowf.io/tw/professions/" + p),
];

// 專業攻略（和網站「專業攻略」分頁同一份資料）
function guidesText() {
  let g;
  try { g = require("../data/guides.json"); } catch (e) { return ""; }
  const out = [`專業升級攻略（${g.source}）：`];
  for (const p of g.professions || []) {
    out.push(`【${p.name} 1–300】${p.kind === "gather" ? "（技能區間 採集目標（地點））" : ""}`);
    for (const t of p.tiers || []) {
      out.push(`${t.range} ${t.label}（導師：${t.trainer}）：` + (t.steps || []).map((s) => `${s.skill} ${s.recipe}${s.tag ? "〔" + s.tag + "〕" : ""}（${s.mats}）`).join("；"));
    }
    for (const q of p.promotions || []) out.push(`・${q.title}${q.need ? "（" + q.need + "）" : ""}：${q.text}`);
  }
  return out.join("\n");
}

// 商人貢獻點／遭攔截的木箱（和網站「商人貢獻點」分頁同一份資料；配方太多，只放摘要）
function favorText() {
  let f;
  try { f = require("../data/favor.json"); } catch (e) { return ""; }
  const out = ["商人貢獻點與遭攔截的木箱：", "交件：部落 " + f.turnin.horde + "；聯盟 " + f.turnin.alliance, "流程：" + f.steps.join("→")];
  out.push("每箱貢獻點：" + f.favor.map(([a, b]) => a + " " + b).join("；"));
  out.push("聲望：" + f.rep.map(([a, b]) => a + " " + b).join("；"));
  for (const [cat, list] of Object.entries(f.crates)) out.push(cat + "木箱：" + list.map((c) => `${c.name}（${c.level}級：${c.fills.join("／")}）`).join("；"));
  for (const [prof, list] of Object.entries(f.recipes)) {
    if (!list.length) continue;
    out.push(`${prof}貢獻點配方 ${list.length} 張（部落商人 ${f.vendors[prof]}）：` + list.map((r) => `${r.skill} ${r.zh}(${r.en}) ${r.cost}點${r.rep === "無" ? "" : r.rep}`).join("；"));
  }
  return out.join("\n");
}

module.exports = { KB: DUNGEONS + "\n\n" + HERB_SEEDS + "\n\n" + guidesText() + "\n\n" + favorText(), PAGES };
