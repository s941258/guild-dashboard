// 訂單、綁定與 AI 用量存在 Redis。支援兩種連法：
// 1) Upstash REST：KV_REST_API_URL / KV_REST_API_TOKEN（或 UPSTASH_REDIS_REST_*）
// 2) 一般 Redis 連線字串：REDIS_URL（Vercel Marketplace 的 Redis 會自動設定這個）
const REST_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
const TCP_URL = process.env.REDIS_URL || process.env.KV_URL || "";

const configured = () => !!((REST_URL && REST_TOKEN) || TCP_URL);

let clientP = null; // 同一個函式實例重複使用連線
function tcpClient() {
  if (!clientP) {
    const { createClient } = require("redis");
    const c = createClient({ url: TCP_URL, socket: { connectTimeout: 5000, reconnectStrategy: (n) => (n > 2 ? false : 200) } });
    c.on("error", () => {});
    clientP = c.connect().then(() => c).catch((e) => { clientP = null; throw e; });
  }
  return clientP;
}

async function cmd(...args) {
  if (!configured()) throw new Error("尚未設定資料庫（Redis）");
  args = args.map(String);
  if (REST_URL && REST_TOKEN) {
    const r = await fetch(REST_URL, {
      method: "POST",
      headers: { authorization: "Bearer " + REST_TOKEN, "content-type": "application/json" },
      body: JSON.stringify(args),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error("資料庫錯誤：" + (j.error || r.status));
    return j.result;
  }
  try {
    const c = await tcpClient();
    return await c.sendCommand(args);
  } catch (e) {
    clientP = null;
    throw new Error("資料庫錯誤：" + e.message);
  }
}

const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

async function newOrderId() { return Number(await cmd("INCR", "order:seq")); }
async function getOrder(id) { return parse(await cmd("HGET", "orders", id)); }
async function saveOrder(o) { await cmd("HSET", "orders", o.id, JSON.stringify(o)); return o; }
async function allOrders() {
  const flat = (await cmd("HGETALL", "orders")) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) { const o = parse(flat[i]); if (o) out.push(o); }
  return out.sort((a, b) => b.id - a.id);
}
async function getBinding(userId) { return parse(await cmd("HGET", "bind", userId)); }
async function setBinding(userId, b) { await cmd("HSET", "bind", userId, JSON.stringify(b)); }
async function allBindings() {
  const flat = (await cmd("HGETALL", "bind")) || [];
  const out = [];
  for (let i = 0; i < flat.length; i += 2) { const b = parse(flat[i + 1]); if (b) out.push(Object.assign({ userId: flat[i] }, b)); }
  return out;
}

module.exports = { cmd, configured, newOrderId, getOrder, saveOrder, allOrders, getBinding, setBinding, allBindings };
