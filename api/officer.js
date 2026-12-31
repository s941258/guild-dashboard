// 幹部專區（公會倉庫紀錄）：只有登入的會長／幹部能用
// - 第一次：會長用「設定碼」（Vercel 環境變數 OFFICER_SETUP_CODE，至少 8 個字）開會長帳號
// - 會長在網站上替幹部產生「邀請碼」，幹部用邀請碼自己設定密碼；密碼只存雜湊值
// - 登入狀態存在 Redis（12 小時），Cookie 只送到 /api/officer
// - 所有登入、貼上代碼、帳號異動都記在操作紀錄
const crypto = require("crypto");
const store = require("../lib/store");
const gb = require("../lib/gbank");
const daily = require("../lib/daily");
const richmenu = require("../lib/richmenu");

const SESSION_SEC = 12 * 3600;
const INVITE_SEC = 7 * 86400;
const now = () => Math.floor(Date.now() / 1000);
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const cleanName = (s) => String(s || "").trim().replace(/\s+/g, " ").slice(0, 24);

function hash(secret, salt) {
  salt = salt || crypto.randomBytes(16).toString("hex");
  return { salt, h: crypto.scryptSync(String(secret), salt, 32).toString("hex") };
}
function check(secret, rec) {
  if (!rec || !rec.salt || !rec.h) return false;
  const a = Buffer.from(hash(secret, rec.salt).h, "hex"), b = Buffer.from(rec.h, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const safeEq = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };

async function getUser(name) { return parse(await store.cmd("HGET", "off:users", name)); }
async function saveUser(u) { await store.cmd("HSET", "off:users", u.name, JSON.stringify(u)); }
async function allUsers() {
  const flat = (await store.cmd("HGETALL", "off:users")) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) { const u = parse(flat[i]); if (u) out.push(u); }
  return out;
}
async function audit(who, act, detail) {
  await store.cmd("LPUSH", "off:audit", JSON.stringify({ ts: now(), who, act, detail: detail || "" }));
  await store.cmd("LTRIM", "off:audit", "0", "999");
}

function cookie(res, token, maxAge) {
  res.setHeader("Set-Cookie", `tbo=${token}; Path=/api/officer; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`);
}
function readCookie(req) {
  const m = String(req.headers.cookie || "").match(/(?:^|;\s*)tbo=([a-f0-9]{48})/);
  return m ? m[1] : null;
}
async function session(req) {
  const t = readCookie(req);
  if (!t) return null;
  const s = parse(await store.cmd("GET", "off:sess:" + t));
  if (!s) return null;
  const u = await getUser(s.name);
  if (!u || u.disabled || !u.pw) return null;
  return { token: t, user: u };
}
async function newSession(res, name) {
  const t = crypto.randomBytes(24).toString("hex");
  await store.cmd("SET", "off:sess:" + t, JSON.stringify({ name, ts: now() }), "EX", String(SESSION_SEC));
  cookie(res, t, SESSION_SEC);
}

// 登入失敗太多次就暫停 15 分鐘
async function tooMany(name) { return Number(await store.cmd("GET", "off:fail:" + name)) >= 8; }
async function failed(name) { await store.cmd("INCR", "off:fail:" + name); await store.cmd("EXPIRE", "off:fail:" + name, "900"); }

const pub = (u) => ({ name: u.name, role: u.role, disabled: !!u.disabled, invited: !u.pw && !!u.inv, invExp: u.inv ? u.inv.exp : null, created: u.created, last: u.last || null });

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  const send = (code, obj) => { res.statusCode = code; res.setHeader("content-type", "application/json; charset=utf-8"); res.end(JSON.stringify(obj)); };
  if (!store.configured()) return send(200, { ok: false, error: "網站還沒設定資料庫（Redis），幹部專區暫時不能用。" });
  try {
    let body = req.body;
    if (typeof body === "string") body = parse(body);
    body = body || {};
    const act = String((req.query && req.query.action) || body.action || "status");
    const me = await session(req);

    if (act === "status") {
      const users = await allUsers();
      const raw = process.env.OFFICER_SETUP_CODE;
      // 只回報「有沒有讀到、夠不夠長」和部署資訊，不回傳設定碼本身
      const setupState = raw === undefined ? "missing" : raw.trim().length < 8 ? "short" : "ok";
      return send(200, { ok: true, hasAdmin: users.some((u) => u.role === "admin" && u.pw), setupReady: setupState === "ok", setupState, env: process.env.VERCEL_ENV || "", commit: (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7), me: me ? pub(me.user) : null });
    }

    if (act === "setup") {
      const code = (process.env.OFFICER_SETUP_CODE || "").trim();
      if (code.length < 8) return send(400, { ok: false, error: "還沒在 Vercel 設定 OFFICER_SETUP_CODE（至少 8 個字）。" });
      const users = await allUsers();
      if (users.some((u) => u.role === "admin" && u.pw)) return send(400, { ok: false, error: "會長帳號已經建立過了。" });
      if (await tooMany("_setup")) return send(429, { ok: false, error: "試太多次了，請 15 分鐘後再試。" });
      if (!safeEq(body.code || "", code)) { await failed("_setup"); return send(403, { ok: false, error: "設定碼不對。" }); }
      const name = cleanName(body.name), pw = String(body.password || "");
      if (!name) return send(400, { ok: false, error: "請輸入名字。" });
      if (pw.length < 8) return send(400, { ok: false, error: "密碼至少 8 個字。" });
      await saveUser({ name, role: "admin", pw: hash(pw), created: now() });
      await audit(name, "建立會長帳號");
      await newSession(res, name);
      return send(200, { ok: true });
    }

    if (act === "login") {
      const name = cleanName(body.name);
      if (await tooMany(name)) return send(429, { ok: false, error: "試太多次了，請 15 分鐘後再試。" });
      const u = await getUser(name);
      if (!u || u.disabled || !check(body.password || "", u.pw)) { await failed(name); return send(403, { ok: false, error: "名字或密碼不對。" }); }
      u.last = now(); await saveUser(u);
      await audit(name, "登入");
      await newSession(res, name);
      return send(200, { ok: true });
    }

    if (act === "accept") {
      const name = cleanName(body.name);
      if (await tooMany(name)) return send(429, { ok: false, error: "試太多次了，請 15 分鐘後再試。" });
      const u = await getUser(name);
      if (!u || u.disabled || !u.inv || u.inv.exp < now() || !check(String(body.code || "").trim().toUpperCase(), u.inv)) {
        await failed(name); return send(403, { ok: false, error: "名字或邀請碼不對，或邀請碼已過期（7 天），請會長重新產生。" });
      }
      const pw = String(body.password || "");
      if (pw.length < 8) return send(400, { ok: false, error: "密碼至少 8 個字。" });
      u.pw = hash(pw); delete u.inv; u.last = now();
      await saveUser(u);
      await audit(name, "用邀請碼設定密碼");
      await newSession(res, name);
      return send(200, { ok: true });
    }

    // 以下都要登入
    if (!me) return send(401, { ok: false, error: "請先登入。" });
    const isAdmin = me.user.role === "admin";

    if (act === "logout") {
      await store.cmd("DEL", "off:sess:" + me.token);
      cookie(res, "", 0);
      return send(200, { ok: true });
    }

    if (act === "password") {
      if (!check(body.old || "", me.user.pw)) return send(403, { ok: false, error: "舊密碼不對。" });
      const pw = String(body.password || "");
      if (pw.length < 8) return send(400, { ok: false, error: "密碼至少 8 個字。" });
      me.user.pw = hash(pw); await saveUser(me.user);
      await audit(me.user.name, "變更自己的密碼");
      return send(200, { ok: true });
    }

    if (act === "log") {
      const data = parse(await store.cmd("GET", "gb:data")) || { entries: [], names: {} };
      data.entries = data.entries || [];
      const moves = data.entries.length;
      data.entries = data.entries.filter((e) => e.t !== "move");   // 只記進出，分頁之間的移動不留
      const dup = gb.dedupeUnknown(data) + (moves - data.entries.length);   // 舊版插件留下的「?」重複紀錄，讀取時順便整理
      if (dup) { await store.cmd("SET", "gb:data", JSON.stringify(data)); await audit("系統", "整理紀錄", `合併人名讀不到（?）的重複紀錄、移除分頁之間的移動，共 ${dup} 筆`); }
      const meta = parse(await store.cmd("GET", "gb:meta")) || {};
      return send(200, { ok: true, entries: data.entries || [], names: data.names || {}, meta, keepDays: gb.KEEP_DAYS });
    }

    if (act === "import") {
      let dec;
      try { dec = gb.decode(body.code); } catch (e) { return send(400, { ok: false, error: e.message }); }
      if (dec.guild && dec.guild !== gb.GUILD) return send(400, { ok: false, error: `這份代碼是「${dec.guild}」的倉庫紀錄，不是本公會的。` });
      const data = parse(await store.cmd("GET", "gb:data"));
      const r = gb.merge(data, dec, me.user.name, now());
      await store.cmd("SET", "gb:data", JSON.stringify(r.data));
      const meta = { last: now(), by: me.user.name, char: dec.by, total: r.data.entries.length };
      await store.cmd("SET", "gb:meta", JSON.stringify(meta));
      await audit(me.user.name, "貼上倉庫代碼", `角色 ${dec.by || "?"}：代碼 ${dec.entries.length} 筆，新增 ${r.added}、已有 ${r.matched}${r.pruned ? `、清掉超過 ${gb.KEEP_DAYS} 天的 ${r.pruned}` : ""}${r.dup ? `、合併人名讀不到的重複 ${r.dup}` : ""}`);
      return send(200, { ok: true, got: dec.entries.length, added: r.added, matched: r.matched, pruned: r.pruned, dup: r.dup, total: r.data.entries.length });
    }

    if (act === "audit") {
      const list = ((await store.cmd("LRANGE", "off:audit", "0", "299")) || []).map(parse).filter(Boolean);
      return send(200, { ok: true, list });
    }

    // 公會日報（LINE 私訊）：收件人只有會長能改
    if (act === "dailyList") {
      const binds = await store.allBindings();
      const to = new Set(await daily.recipients());
      return send(200, { ok: true, canEdit: isAdmin, people: binds.map((b) => ({ id: b.userId, char: b.char, player: b.player, on: to.has(b.userId) })), extra: [...to].filter((u) => !binds.some((b) => b.userId === u)).length });
    }
    if (act === "dailySet") {
      if (!isAdmin) return send(403, { ok: false, error: "只有會長能設定日報收件人。" });
      const binds = await store.allBindings();
      const b = binds.find((x) => x.userId === body.id);
      if (!b) return send(404, { ok: false, error: "找不到這個 LINE 使用者。" });
      await store.cmd(body.on ? "SADD" : "SREM", "daily:to", b.userId);
      await audit(me.user.name, body.on ? "新增日報收件人" : "移除日報收件人", `${b.player || b.char}（角色 ${b.char}）`);
      return send(200, { ok: true });
    }
    if (act === "dailyPreview") {
      const r = await daily.run({ dry: true });
      return send(200, { ok: true, text: r.text, aiErr: r.aiErr });
    }
    if (act === "dailyTest") {
      if (!isAdmin) return send(403, { ok: false, error: "只有會長能寄測試日報。" });
      const r = await daily.run();
      await audit(me.user.name, "寄出測試日報", `寄給 ${r.sent.length} 人${r.failed.length ? `，失敗 ${r.failed.length}：${r.failed.map((f) => f.err).join("；")}` : ""}`);
      return send(200, { ok: true, sent: r.sent.length, failed: r.failed, text: r.text, aiErr: r.aiErr });
    }

    if (act === "profData") {
      try { return send(200, { ok: true, ...(await require("../lib/profdata").get(!!body.force)) }); }
      catch (e) { return send(500, { ok: false, error: "讀不到專業資料：" + e.message }); }
    }

    if (act === "botStatus") {
      let err = null;
      try { err = JSON.parse((await store.cmd("GET", "ai:lasterr")) || "null"); } catch (e) {}
      return send(200, { ok: true, gemini: !!process.env.GEMINI_API_KEY, lastErr: err });
    }

    if (act === "richmenu") {
      if (!isAdmin) return send(403, { ok: false, error: "只有會長能設定 LINE 選單。" });
      try {
        const r = await richmenu.install();
        await richmenu.markInstalled();
        await audit(me.user.name, "套用 LINE 選單", r.removed ? `取代舊選單 ${r.removed} 個` : "");
        return send(200, { ok: true, removed: r.removed });
      } catch (e) {
        return send(500, { ok: false, error: String(e.message || e) });
      }
    }

    // 帳號管理：只有會長
    if (act === "users") {
      if (!isAdmin) return send(403, { ok: false, error: "只有會長能管理帳號。" });
      return send(200, { ok: true, users: (await allUsers()).map(pub) });
    }
    if (act === "invite") {
      if (!isAdmin) return send(403, { ok: false, error: "只有會長能管理帳號。" });
      const name = cleanName(body.name);
      if (!name) return send(400, { ok: false, error: "請輸入幹部的名字。" });
      let u = await getUser(name);
      if (u && u.role === "admin") return send(400, { ok: false, error: "不能重設會長帳號。" });
      const code = Array.from(crypto.randomBytes(10), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
      const isNew = !u;
      u = u || { name, role: "officer", created: now() };
      u.inv = Object.assign(hash(code), { exp: now() + INVITE_SEC });
      delete u.pw; delete u.disabled;
      await saveUser(u);
      await audit(me.user.name, isNew ? "新增幹部帳號" : "重新產生邀請碼", name);
      return send(200, { ok: true, name, code, exp: u.inv.exp });
    }
    if (act === "disable" || act === "enable") {
      if (!isAdmin) return send(403, { ok: false, error: "只有會長能管理帳號。" });
      const u = await getUser(cleanName(body.name));
      if (!u) return send(404, { ok: false, error: "找不到這個帳號。" });
      if (u.role === "admin") return send(400, { ok: false, error: "不能停用會長帳號。" });
      u.disabled = act === "disable";
      await saveUser(u);
      await audit(me.user.name, u.disabled ? "停用幹部帳號" : "恢復幹部帳號", u.name);
      return send(200, { ok: true });
    }
    return send(400, { ok: false, error: "不認得的動作。" });
  } catch (e) {
    return send(500, { ok: false, error: "伺服器錯誤：" + e.message });
  }
};
