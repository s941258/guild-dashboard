// 測試 LINE 小幫手的暴雪指令（手動，probe.yml），結果存 probe 分支
const fs = require("fs");
const w = require("../lib/linewow.js");
(async () => {
  const out = {};
  for (const [k, f] of [["查 夜曲", () => w.lookup("夜曲")], ["查 Gita", () => w.lookup("Gita")], ["查 路易士-劉桑", () => w.lookup("路易士-劉桑")], ["伺服器", () => w.server()], ["傳承 Maat", () => w.legacy("Maat")]]) {
    try { out[k] = await f(); } catch (e) { out[k] = "ERROR " + e.message; }
  }
  fs.mkdirSync("pb", { recursive: true }); fs.writeFileSync("pb/probe.json", JSON.stringify(out, null, 1));
})();
