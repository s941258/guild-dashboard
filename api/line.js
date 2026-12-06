// LINE 機器人 webhook：公會委託單（請人做裝備、附魔）
// 群組裡的指令一律用「回覆」處理（不計 LINE 免費額度）；只有通知工匠、通知下單者時用推播（每人 1 則）。
const crypto = require("crypto");
const store = require("../lib/store.js");

const SECRET = process.env.LINE_CHANNEL_SECRET || "";
const TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN || "";
const SITE = process.env.SITE_URL || ""; // 例如 https://guild-dashboard.vercel.app
const API = "https://api.line.me/v2/bot";

let roster = { chars: [] };
try { roster = require("../data/roster.json"); } catch (e) {}

// 專業名稱與常見別名
const PROFS = {
  附魔: ["附魔"], 裁縫: ["裁縫", "裁缝"], 鍛造: ["鍛造", "打鐵", "锻造"], 製皮: ["製皮", "制皮", "皮革"],
  工程學: ["工程學", "工程"], 煉金術: ["煉金術", "鍊金術", "煉金", "鍊金", "炼金"], 珠寶設計: ["珠寶設計", "珠寶"],
  烹飪: ["烹飪", "烹饪", "料理"], 急救: ["急救"], 採礦: ["採礦", "挖礦"], 草藥學: ["草藥學", "採藥", "草藥"], 剝皮: ["剝皮"], 釣魚: ["釣魚"],
};
function profOf(word) {
  const w = String(word || "").trim();
  for (const [name, alias] of Object.entries(PROFS)) if (alias.some((a) => w.startsWith(a) || a.startsWith(w) && w.length >= 2)) return name;
  return null;
}
const sameProf = (a, b) => profOf(a) && profOf(a) === profOf(b);
const STATUS = { open: "待接單", doing: "製作中", done: "已完成", cancelled: "已取消" };

// ---------- LINE API ----------
async function line(path, body, method = "POST") {
  const r = await fetch(API + path, {
    method,
    headers: { authorization: "Bearer " + TOKEN, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error("LINE API " + path + " " + r.status + " " + (await r.text().catch(() => "")));
  return r.headers.get("content-type")?.includes("json") ? r.json() : null;
}
const text = (t) => ({ type: "text", text: t.length > 4900 ? t.slice(0, 4900) + "…" : t });
const reply = (token, t) => line("/message/reply", { replyToken: token, messages: [text(t)] });
const push = (to, t) => line("/message/push", { to, messages: [text(t)] }).catch(() => null); // 對方沒加好友時會失敗，略過
async function displayName(src) {
  try {
    const p = src.groupId ? `/group/${src.groupId}/member/${src.userId}` : src.roomId ? `/room/${src.roomId}/member/${src.userId}` : `/profile/${src.userId}`;
    return (await line(p, null, "GET")).displayName || "成員";
  } catch (e) { return "成員"; }
}

// ---------- 指令 ----------
const HELP = [
  "📜 公會委託單指令",
  "!下單 專業 內容　例：!下單 附魔 胸甲耐力+4 材料自備",
  "!接單 編號　　工匠接單",
  "!完成 編號　　製作完成",
  "!取消 編號　　下單者或接單者取消",
  "!訂單　　　　看進行中的委託",
  "!工匠 專業　　誰會做、技能幾點",
  "!綁定 角色名　把你的 LINE 綁到遊戲角色（才收得到私訊通知）",
].join("\n");

function crafters(prof) {
  return (roster.chars || [])
    .flatMap((c) => (c.profs || []).filter((p) => sameProf(p.name, prof)).map((p) => ({ c, p })))
    .sort((a, b) => (b.p.skill || 0) - (a.p.skill || 0));
}
const fmtOrder = (o) => `#${o.id}【${o.prof}】${o.item}\n下單：${o.requesterName}${o.assigneeName ? "　接單：" + o.assigneeName : ""}　狀態：${STATUS[o.status]}`;

async function handle(ev) {
  if (ev.type === "join") return reply(ev.replyToken, "大家好！我是公會委託單小幫手 🛠\n" + HELP);
  if (ev.type !== "message" || ev.message.type !== "text") return;
  const raw = ev.message.text.trim().replace(/^！/, "!");
  if (!raw.startsWith("!")) return; // 只處理 ! 開頭的指令，不打擾一般聊天
  const [cmdWord, ...rest] = raw.slice(1).trim().split(/\s+/);
  const arg = rest.join(" ").trim();
  const src = ev.source, uid = src.userId;

  if (["說明", "help", "指令"].includes(cmdWord)) return reply(ev.replyToken, HELP);

  if (cmdWord === "工匠") {
    const prof = profOf(arg);
    if (!prof) return reply(ev.replyToken, "請指定專業，例如：!工匠 附魔");
    const list = crafters(prof);
    return reply(ev.replyToken, list.length ? `🔨 ${prof}\n` + list.map(({ c, p }) => `・${c.name}${c.player ? "（" + c.player + "）" : ""} ${p.skill}/${p.max}`).join("\n") : `名冊裡還沒有人會${prof}。`);
  }

  if (!store.configured()) return reply(ev.replyToken, "訂單資料庫還沒設定好，請會長完成設定 🙏");

  if (cmdWord === "綁定") {
    const c = (roster.chars || []).find((x) => x.name === arg);
    if (!c) return reply(ev.replyToken, `名冊裡找不到「${arg}」，請確認角色名稱，或請會長先把角色加進名單。`);
    await store.setBinding(uid, { char: c.name, player: c.player || c.name, key: c.key });
    return reply(ev.replyToken, `✅ 已綁定：${c.name}\n有人下單你會做的專業時，我會私訊你（請先把我加為好友）。`);
  }

  if (cmdWord === "下單") {
    const [profWord, ...itemParts] = arg.split(/\s+/);
    const prof = profOf(profWord);
    const item = itemParts.join(" ").trim();
    if (!prof || !item) return reply(ev.replyToken, "格式：!下單 專業 內容\n例：!下單 附魔 胸甲耐力+4 材料自備");
    const me = await store.getBinding(uid);
    const o = {
      id: await store.newOrderId(), prof, item, status: "open",
      requester: uid, requesterName: me ? me.char : await displayName(src),
      assignee: null, assigneeName: null, chat: src.groupId || src.roomId || uid,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    await store.saveOrder(o);
    const list = crafters(prof);
    const who = list.slice(0, 5).map(({ c, p }) => `${c.name}（${p.skill}）`).join("、");
    await reply(ev.replyToken, `📦 委託 #${o.id} 已建立\n【${prof}】${item}\n${who ? "會做的人：" + who : "名冊裡還沒有人會" + prof}\n工匠請打：!接單 ${o.id}`);
    // 私訊已綁定、且會這項專業的工匠（每人 1 則）
    const binds = await store.allBindings();
    const names = new Set(list.map(({ c }) => c.key));
    for (const b of binds) if (names.has(b.key) && b.userId !== uid) await push(b.userId, `🛠 新委託 #${o.id}\n【${prof}】${item}\n下單：${o.requesterName}\n回群組打「!接單 ${o.id}」就能接單。`);
    return;
  }

  if (cmdWord === "訂單") {
    const os = (await store.allOrders()).filter((o) => o.status === "open" || o.status === "doing");
    return reply(ev.replyToken, os.length ? "📋 進行中的委託\n\n" + os.slice(0, 15).map(fmtOrder).join("\n\n") + (SITE ? `\n\n完整列表：${SITE}` : "") : "目前沒有進行中的委託 🎉");
  }

  if (["接單", "完成", "取消"].includes(cmdWord)) {
    const id = parseInt(arg.replace(/^#/, ""), 10);
    const o = id ? await store.getOrder(id) : null;
    if (!o) return reply(ev.replyToken, `找不到委託 #${arg}`);
    const me = await store.getBinding(uid);
    const myName = me ? me.char : await displayName(src);
    if (cmdWord === "接單") {
      if (o.status !== "open") return reply(ev.replyToken, `委託 #${o.id} 目前是「${STATUS[o.status]}」，無法接單。`);
      Object.assign(o, { status: "doing", assignee: uid, assigneeName: myName, updatedAt: Date.now() });
      await store.saveOrder(o);
      await reply(ev.replyToken, `👍 ${myName} 接下委託 #${o.id}\n【${o.prof}】${o.item}`);
      if (o.requester !== uid && o.chat === o.requester) await push(o.requester, `你的委託 #${o.id} 已由 ${myName} 接單。`);
      return;
    }
    if (cmdWord === "完成") {
      if (o.status !== "doing" && o.status !== "open") return reply(ev.replyToken, `委託 #${o.id} 已經是「${STATUS[o.status]}」。`);
      if (o.assignee && o.assignee !== uid && o.requester !== uid) return reply(ev.replyToken, `只有接單者 ${o.assigneeName} 或下單者能結案。`);
      Object.assign(o, { status: "done", assignee: o.assignee || uid, assigneeName: o.assigneeName || myName, doneAt: Date.now(), updatedAt: Date.now() });
      await store.saveOrder(o);
      return reply(ev.replyToken, `✅ 委託 #${o.id} 完成！\n【${o.prof}】${o.item}\n感謝 ${o.assigneeName} 🙌　${o.requesterName} 記得上線拿貨～`);
    }
    if (cmdWord === "取消") {
      if (o.requester !== uid && o.assignee !== uid) return reply(ev.replyToken, "只有下單者或接單者能取消。");
      if (o.status === "done" || o.status === "cancelled") return reply(ev.replyToken, `委託 #${o.id} 已經是「${STATUS[o.status]}」。`);
      Object.assign(o, { status: "cancelled", updatedAt: Date.now() });
      await store.saveOrder(o);
      return reply(ev.replyToken, `委託 #${o.id} 已取消。`);
    }
  }
  return reply(ev.replyToken, "看不懂這個指令，打「!說明」看看可以做什麼。");
}

// ---------- webhook 入口 ----------
async function rawBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === "string" ? Buffer.from(c) : c);
  return Buffer.concat(chunks);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("LINE webhook OK");
  if (!SECRET || !TOKEN) return res.status(500).send("LINE 金鑰尚未設定");
  const body = await rawBody(req);
  const sig = String(req.headers["x-line-signature"] || "");
  const expect = crypto.createHmac("sha256", SECRET).update(body).digest("base64");
  if (!sig || sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return res.status(401).send("bad signature");
  let events = [];
  try { events = JSON.parse(body.toString("utf8")).events || []; } catch (e) {}
  for (const ev of events) {
    try { await handle(ev); }
    catch (e) {
      console.error(e);
      if (ev.replyToken) await reply(ev.replyToken, "出了點問題，請稍後再試 🙏").catch(() => null);
    }
  }
  return res.status(200).send("ok");
};

// 讓 Vercel 不要先解析 body，簽章驗證需要原始內容
module.exports.config = { api: { bodyParser: false } };
module.exports._test = { handle, profOf, crafters, setRoster: (r) => { roster = r; } };
