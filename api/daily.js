// 每天早上 8 點（台灣時間）由 Vercel 排程呼叫：產生公會日報，LINE 私訊給會長在幹部專區勾選的人
// 安全：有設定 CRON_SECRET 時只接受 Vercel 排程（帶 Authorization: Bearer <CRON_SECRET>）；
// 不論誰呼叫，一天最多寄一次（Redis 鎖 daily:sent:<台灣日期>），不會被拿來洗訊息
const store = require("../lib/store");
const daily = require("../lib/daily");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (code, obj) => { res.statusCode = code; res.setHeader("content-type", "application/json; charset=utf-8"); res.end(JSON.stringify(obj)); };
  const secret = process.env.CRON_SECRET || "";
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return send(401, { ok: false });
  if (!store.configured()) return send(200, { ok: false, error: "沒有設定 Redis" });
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const lock = await store.cmd("SET", "daily:sent:" + day, String(Date.now()), "NX", "EX", "600"); // 先鎖 10 分鐘；萬一中途被中斷，鎖會自己解開
  if (lock !== "OK") return send(200, { ok: true, skipped: "今天已經寄過了" });
  try {
    await require("../lib/richmenu.js").ensure();
    const r = await daily.run();
    await store.cmd("EXPIRE", "daily:sent:" + day, String(36 * 3600)); // 寄成功才鎖整天
    await store.cmd("LPUSH", "off:audit", JSON.stringify({ ts: Math.floor(Date.now() / 1000), who: "系統", act: "寄出公會日報", detail: `寄給 ${r.sent.length} 人${r.failed.length ? `，${r.failed.length} 人失敗` : ""}` }));
    await store.cmd("LTRIM", "off:audit", "0", "999");
    return send(200, { ok: true, sent: r.sent.length, failed: r.failed.length });
  } catch (e) {
    await store.cmd("DEL", "daily:sent:" + day);
    return send(500, { ok: false, error: e.message });
  }
};
