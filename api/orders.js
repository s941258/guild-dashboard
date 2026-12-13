// 儀表板讀取委託單列表（不含 LINE 使用者 ID）
const store = require("../lib/store.js");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=30");
  if (!store.configured()) return res.status(200).json({ ok: true, configured: false, orders: [] });
  try {
    const orders = (await store.allOrders()).slice(0, 200).map((o) => ({
      id: o.id, prof: o.prof, item: o.item, status: o.status,
      requesterName: o.requesterName, assigneeName: o.assigneeName,
      createdAt: o.createdAt, updatedAt: o.updatedAt, doneAt: o.doneAt || null,
    }));
    return res.status(200).json({ ok: true, configured: true, orders });
  } catch (e) {
    console.error("orders failed:", e && e.message);
    return res.status(502).json({ ok: false, error: "暫時讀不到委託單" });
  }
};
