// 資料校對（手動執行）：用暴雪官方中文名稱檢查專業攻略、商人貢獻點、令狀的名稱；順便探測聲望與公會名單格式。
// 結果存到 lookup 分支的 check.json（每次覆蓋）。
const fs = require("fs");
const { bnet, charPath } = require("../lib/bnet.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NS = "static-forever-tw";
(async () => {
  const out = { at: new Date().toISOString(), names: {}, probe: {} };
  const names = new Set();
  const addMats = (s) => String(s || "").split(/[、；;]/).forEach((x) => { const m = x.trim().match(/^(.+?)\s+\d+/); if (m) names.add(m[1].replace(/\*$/, "").trim()); });
  const g = JSON.parse(fs.readFileSync("data/guides.json", "utf8"));
  for (const p of g.professions) for (const t of p.tiers || []) for (const st of t.steps || []) { if (p.kind !== "gather") names.add(String(st.recipe).replace(/（.*?）|\(.*?\)/g, "").trim()); addMats(st.mats); }
  const f = JSON.parse(fs.readFileSync("data/favor.json", "utf8"));
  for (const list of Object.values(f.recipes || {})) for (const r of list) if (/附魔雙手武器|防禦/.test(r.zh)) names.add(r.zh);
  for (const extra of ["附魔雙手武器", "附魔披風 - 超級防禦", "附魔披風 - 超強防禦", "戈多克巨魔裝", "巨型瑟銀戰斧", "帝國鎧甲護胸", "輻光頭環", "符文布包", "符文布靴"]) names.add(extra);
  for (const n of names) {
    if (!n || n.length > 30) continue;
    try {
      const j = await bnet(`/data/wow/search/item?name.zh_TW=${encodeURIComponent(n)}&orderby=id&_pageSize=10`, NS);
      const res = ((j && j.results) || []).map((r) => (r.data && r.data.name && r.data.name.zh_TW) + "#" + (r.data && r.data.id));
      out.names[n] = { exact: res.some((x) => x.split("#")[0] === n || x.split("#")[0].endsWith("：" + n)), hits: res.slice(0, 6) };
    } catch (e) { out.names[n] = { error: String(e.message || e) }; }
    await sleep(80);
  }
  for (const [k, p] of [["rep", charPath("路易士-劉桑") + "/reputations"], ["roster", "/data/wow/guild/" + encodeURIComponent("天崩開局穿越整頓聯盟") + "/roster"]]) {
    try { const j = await bnet(p, "profile-forever-tw"); out.probe[k] = JSON.stringify(j).slice(0, 4000); } catch (e) { out.probe[k] = "ERR " + e.message; }
  }
  // 6 張令狀的配方：用暴雪配方搜尋
  for (const n of ["戈多克巨魔裝", "巨型瑟銀戰斧", "帝國鎧甲護胸", "輻光頭環", "符文布包", "符文布靴"]) {
    try { const j = await bnet(`/data/wow/search/item?name.zh_TW=${encodeURIComponent(n)}&_pageSize=5`, NS);
      const ids = ((j && j.results) || []).map((r) => r.data && r.data.id).filter(Boolean);
      out.probe["writ:" + n] = ids;
    } catch (e) { out.probe["writ:" + n] = "ERR " + e.message; }
  }
  fs.mkdirSync("lk", { recursive: true });
  fs.writeFileSync("lk/check.json", JSON.stringify(out, null, 1));
})();
