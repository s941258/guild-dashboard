// 實測：永恆版暴雪 API 有沒有副本手冊（journal）——副本、首領、掉落裝備。結果存 probe 分支。
const fs = require("fs");
const { bnet } = require("../lib/bnet.js");
(async () => {
  const out = {};
  const tryGet = async (k, path, ns) => { try { const r = await bnet(path, ns); out[k] = { ok: true, keys: Object.keys(r || {}), sample: JSON.stringify(r).slice(0, 1500) }; return r; } catch (e) { out[k] = { ok: false, err: String(e.message || e).slice(0, 200) }; return null; } };
  for (const ns of ["static-forever-tw", "static-classic-tw", "static-classic1x-tw"]) {
    const idx = await tryGet(ns + " instance index", "/data/wow/journal-instance/index", ns);
    await tryGet(ns + " expansion index", "/data/wow/journal-expansion/index", ns);
    await tryGet(ns + " encounter index", "/data/wow/journal-encounter/index", ns);
    const first = idx && idx.instances && idx.instances[0];
    if (first) {
      const inst = await tryGet(ns + " instance " + first.id, `/data/wow/journal-instance/${first.id}`, ns);
      const enc = inst && inst.encounters && inst.encounters[0];
      if (enc) await tryGet(ns + " encounter " + enc.id, `/data/wow/journal-encounter/${enc.id}`, ns);
    }
    await tryGet(ns + " search encounter 死亡礦坑", `/data/wow/search/journal-encounter?instance.name.zh_TW=${encodeURIComponent("死亡礦井")}&_pageSize=5`, ns);
  }
  fs.mkdirSync("pb", { recursive: true }); fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
})();
