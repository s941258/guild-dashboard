// 訂單與綁定資料存在 Upstash Redis（透過 REST API，不需額外套件）
// Vercel 的 Upstash 整合會自動設定 KV_REST_API_URL / KV_REST_API_TOKEN
// 優先用 REST 變數；只有 REDIS_URL（rediss://default:密碼@主機:6379）時，Upstash 的 REST 網址＝https://主機、token＝密碼
function fromRedisUrl() {
  const raw = process.env.REDIS_URL || process.env.KV_URL || "";
  try {
    const u = new URL(raw);
    if (!/upstash\.io$/.test(u.hostname) || !u.password) return {};
    return { url: "https://" + u.hostname, token: decodeURIComponent(u.password) };
  } catch (e) { return {}; }
}
const _r = fromRedisUrl();
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || _r.url || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || _r.token || "";

const configured = () => !!(URL_ && TOKEN);

async function cmd(...args) {
  if (!configured()) throw new Error("尚未設定資料庫（Upstash Redis）");
  const r = await fetch(URL_, {
    method: "POST",
    headers: { authorization: "Bearer " + TOKEN, "content-type": "application/json" },
    body: JSON.stringify(args.map(String)),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error("資料庫錯誤：" + (j.error || r.status));
  return j.result;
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
