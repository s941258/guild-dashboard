// LINE 機器人 webhook：公會委託單（請人做裝備、附魔）
// 群組裡的指令一律用「回覆」處理（不計 LINE 免費額度）；只有通知工匠、通知下單者時用推播（每人 1 則）。
const crypto = require("crypto");
const store = require("../lib/store.js");
const ai = require("../lib/ai.js");
const guild = require("../lib/guildinfo.js");
const wow = require("../lib/linewow.js");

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
// t 可以是文字，或 { text, quick: [[按鈕文字, 點了送出的訊息], …] }（LINE 快速回覆按鈕，最多 13 個）
const reply = (token, t) => {
  if (t && typeof t === "object") {
    const m = text(t.text);
    if (t.quick && t.quick.length) m.quickReply = { items: t.quick.slice(0, 13).map(([label, msg]) => ({ type: "action", action: { type: "message", label: String(label).slice(0, 20), text: msg } })) };
    return line("/message/reply", { replyToken: token, messages: [m] });
  }
  return line("/message/reply", { replyToken: token, messages: [text(t)] });
};
const push = (to, t) => line("/message/push", { to, messages: [text(t)] }).catch(() => null); // 對方沒加好友時會失敗，略過
async function displayName(src) {
  try {
    const p = src.groupId ? `/group/${src.groupId}/member/${src.userId}` : src.roomId ? `/room/${src.roomId}/member/${src.userId}` : `/profile/${src.userId}`;
    return (await line(p, null, "GET")).displayName || "成員";
  } catch (e) { return "成員"; }
}

// ---------- 指令 ----------
const HELP = [
  "🛠 天崩小幫手",
  "",
  "私訊直接問就好，不用打指令，例如：",
  "「符文布多少錢」「夜曲幾級」「伺服器有開嗎」「術士 40 級去哪練」",
  "",
  "【指令（習慣用的也可以）】",
  "!問 問題　　問魔獸相關問題（AI 回答），也可以直接 @我",
  "",
  "【公會】",
  "!查 角色名　即時等級、裝等、專業（其他公會打「名字-姓氏」）",
  "!價格 物品　部落拍賣場現價、24 小時賣出量",
  "!傳承 角色名　傳承點數、最接近完成的挑戰",
  "!伺服器　　伺服器狀態（是不是在維護）",
  "!公告　　　最新官方公告、熱修正",
  "!排行　　　最近 7 天升級排行",
  "!工匠 專業　誰會做、技能幾點",
  "!網站　　　公會儀表板",
  "!黑話　　　簡稱對照表（GG谷＝荊棘谷…）",
  "",
  "【委託單】",
  "!下單 專業 內容　例：!下單 附魔 胸甲耐力+4 材料自備",
  "!接單 編號／!完成 編號／!取消 編號",
  "!訂單　　　看進行中的委託",
  "!綁定 角色名　有人下你會做的委託時私訊你",
  "",
  "【常見問題】",
  "!插件　天崩助手怎麼裝　!警報　PvP 警報器怎麼用",
].join("\n");

const FAQ = {
  插件: [
    "🧩 天崩助手安裝",
    "1. 到公會網站「推薦插件」下載天崩助手 zip",
    "2. 解壓縮到永恆版的 Interface\\AddOns（和 Questie 同一層），路徑要是 AddOns\\TianBeng\\TianBeng_Forever.toc",
    "3. 重開遊戲，角色選擇畫面左下「插件」確認有勾選",
    "4. 進遊戲輸入 /tb，並把自己的專業視窗各打開一次",
    "其他插件建議用 CurseForge App 安裝，會自動更新。",
  ].join("\n"),
  警報: [
    "🚨 PvP 警報器（天崩助手）",
    "・被聯盟玩家攻擊或擊殺時，自動通知有裝插件的成員：地點、座標、敵人",
    "・同地圖的成員會聽到警報音效，輸入 /tb go 設導航點過去支援",
    "・/tb sos 手動求救，/tb post 把警報發到公會頻道",
    "・記得開敵方名條（Ctrl+V），插件才看得到敵人",
    "・/tb practice 練習模式：10 分鐘內怪物也算敵人，用來測試",
  ].join("\n"),
};

function crafters(prof) {
  return (roster.chars || [])
    .flatMap((c) => (c.profs || []).filter((p) => sameProf(p.name, prof)).map((p) => ({ c, p })))
    .sort((a, b) => (b.p.skill || 0) - (a.p.skill || 0));
}
const fmtOrder = (o) => `#${o.id}【${o.prof}】${o.item}\n下單：${o.requesterName}${o.assigneeName ? "　接單：" + o.assigneeName : ""}　狀態：${STATUS[o.status]}`;

async function handle(ev) {
  if (ev.type === "join") return reply(ev.replyToken, "大家好！我是天崩小幫手 ⚔️ 打 !說明 看我會做什麼。");
  if (ev.type !== "message" || ev.message.type !== "text") return;
  const raw = ev.message.text.trim().replace(/^！/, "!");
  const src = ev.source, uid = src.userId;

  // 被 @ 的時候，把整句話當成問題
  const mention = ev.message.mention && (ev.message.mention.mentionees || []).find((m) => m.isSelf);
  if (mention && !raw.startsWith("!")) {
    const q = (raw.slice(0, mention.index) + raw.slice(mention.index + mention.length)).trim();
    return reply(ev.replyToken, await ai.ask(uid, q, guild.contextJSON()));
  }
  if (!raw.startsWith("!")) {
    // 群組／社群裡只處理「!」指令和 @；私訊不用打「!」，小幫手自己判斷題型
    if (src.type !== "user") return;
    const it = require("../lib/intent.js").route(raw);
    if (!it) return reply(ev.replyToken, await ai.ask(uid, raw, guild.contextJSON()));
    if (it.kind === "small") return reply(ev.replyToken, ["不客氣~", "👍", "收到~", "有問題再叫我"][Math.floor(Math.random() * 4)]);
    if (it.kind === "hello") return reply(ev.replyToken, "嗨~ 直接問就好，例如「符文布多少錢」「夜曲幾級」「伺服器有開嗎」「術士 40 級去哪練」。");
    if (it.kind === "help") return reply(ev.replyToken, HELP);
    if (it.kind === "price") return reply(ev.replyToken, await wow.price(it.arg));
    if (it.kind === "server") return reply(ev.replyToken, await wow.server());
    if (it.kind === "news") return reply(ev.replyToken, await wow.news());
    if (it.kind === "legacy") return reply(ev.replyToken, await wow.legacy(it.arg));
    if (it.kind === "lookup") return reply(ev.replyToken, await wow.lookup(it.arg));
    return;
  }
  const [cmdWord, ...rest] = raw.slice(1).trim().split(/\s+/);
  const arg = rest.join(" ").trim();

  if (["說明", "help", "指令"].includes(cmdWord)) return reply(ev.replyToken, HELP);
  if (["問", "q", "ask"].includes(cmdWord)) return reply(ev.replyToken, await ai.ask(uid, arg, guild.contextJSON()));
  if (cmdWord === "查") {
    if (!arg) return reply(ev.replyToken, "請輸入角色名，例如：!查 夜曲（其他公會的角色打「名字-姓氏」）");
    return reply(ev.replyToken, await wow.lookup(arg));
  }
  if (["價格", "價錢", "行情"].includes(cmdWord)) return reply(ev.replyToken, await wow.price(arg));
  if (["伺服器", "server", "維護"].includes(cmdWord)) return reply(ev.replyToken, await wow.server());
  if (["傳承", "成就"].includes(cmdWord)) {
    if (!arg) return reply(ev.replyToken, "請輸入角色名，例如：!傳承 夜曲");
    return reply(ev.replyToken, await wow.legacy(arg));
  }
  if (["公告", "熱修正", "新聞"].includes(cmdWord)) return reply(ev.replyToken, await wow.news());
  if (["排行", "肝帝", "升級"].includes(cmdWord)) return reply(ev.replyToken, guild.rankText(7));
  if (cmdWord === "黑話" || cmdWord === "簡稱") return reply(ev.replyToken, "📖 簡稱對照（想新增跟會長說）\n" + require("../lib/slang.js").slangText());
  if (cmdWord === "網站") return reply(ev.replyToken, "🌐 公會儀表板：" + (SITE || "（尚未設定網址）"));
  if (FAQ[cmdWord]) return reply(ev.replyToken, FAQ[cmdWord]);
  if (cmdWord === "額度") {
    if (!store.configured() || !ai.enabled()) return reply(ev.replyToken, "AI 問答尚未啟用。");
    const r = await ai.monthReport();
    return reply(ev.replyToken, `🤖 ${r.month} AI 用量：約 ${r.spent.toFixed(2)} / ${r.cap} 美元`);
  }

  if (cmdWord === "工匠") {
    const prof = profOf(arg);
    if (!prof) return reply(ev.replyToken, "請指定專業，例如：!工匠 附魔");
    const list = crafters(prof);
    return reply(ev.replyToken, list.length ? `🔨 ${prof}\n` + list.map(({ c, p }) => `・${c.name}${c.player ? "（" + c.player + "）" : ""} ${p.skill}/${p.max}`).join("\n") : `名冊裡還沒有人會${prof}。`);
  }

  if (!store.configured()) return reply(ev.replyToken, "訂單資料庫還沒設定好，請會長完成設定 🙏");

  if (cmdWord === "綁定") {
    const c = require("../lib/guildinfo").findChar(arg, true); // 名字、名字 姓氏、名字-姓氏、大小寫都可以
    if (!c) return reply(ev.replyToken, `名冊裡找不到「${arg}」。打角色名字就好（例如 !綁定 Maat），如果確定沒打錯，可能是名單還沒更新，請找會長。`);
    const taken = (await store.allBindings()).find((b) => b.char === c.name && b.userId !== uid);
    if (taken) return reply(ev.replyToken, `「${c.name}」已經被其他 LINE 帳號綁定了。如果那不是你本人，請找會長處理。`);
    await store.setBinding(uid, { char: c.name, player: c.player || c.name, key: c.key });
    return reply(ev.replyToken, `✅ 已綁定：${c.name}\n有人下單你會做的專業時，我會私訊你（請先把我加為好友）。`);
  }

  if (cmdWord === "下單") {
    const [profWord, ...itemParts] = arg.split(/\s+/);
    const prof = profOf(profWord);
    const item = itemParts.join(" ").trim();
    if (!prof || !item) return reply(ev.replyToken, "格式：!下單 專業 內容\n例：!下單 附魔 胸甲耐力+4 材料自備");
    if (item.length > 60) return reply(ev.replyToken, "委託內容最多 60 個字，請精簡一點。");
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
      if (!o.assignee && o.requester !== uid) return reply(ev.replyToken, `委託 #${o.id} 還沒有人接單，請先打「!接單 ${o.id}」。`);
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
  await require("../lib/richmenu.js").ensure(); // 選單版本不同時自動換新（平常只讀一次 Redis）
  let events = [];
  try { events = JSON.parse(body.toString("utf8")).events || []; } catch (e) {}
  for (const ev of events) {
    try { await handle(ev); }
    catch (e) {
      console.error(e);
      if (ev.replyToken) await reply(ev.replyToken, "出了點問題，請稍後再試 🙏\n（錯誤：" + String((e && e.message) || e).replace(/sk-ant-[\w-]+/g, "***").replace(/rediss?:\/\/\S+/gi, "***").replace(/[\w.-]+\.(?:redis|redislabs|upstash|cloud)[\w.-]*(?::\d+)?/gi, "***").replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, "***").slice(0, 120) + "）").catch(() => null);
    }
  }
  return res.status(200).send("ok");
};

// 讓 Vercel 不要先解析 body，簽章驗證需要原始內容
module.exports.config = { api: { bodyParser: false } };
module.exports._test = { handle, profOf, crafters, setRoster: (r) => { roster = r; } };
