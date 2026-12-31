// 請 Gemini 用 Google 搜尋回答（小幫手的「google_search」工具）。
// 金鑰放 Vercel 環境變數 GEMINI_API_KEY；沒設定時這個工具不會出現。
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

const enabled = () => !!process.env.GEMINI_API_KEY;

function logErr(msg) {
  try { require("./store.js").cmd("SET", "ai:lasterr", JSON.stringify({ t: Date.now(), msg: "Google 搜尋：" + String(msg).slice(0, 250) }), "EX", 7 * 86400).catch(() => null); } catch (e) {}
}

async function googleSearch(query) {
  if (!enabled()) return "（Google 搜尋沒有啟用）";
  // 額度用完（429）後休息 1 小時，不要每題都去撞
  try { if (await require("./store.js").cmd("GET", "gm:cool")) return "（Google 搜尋失敗：暫時不能用，請改用 web_search）"; } catch (e) {}
  const prompt = `用 Google 搜尋回答這個《魔獸世界》問題，優先找《魔獸世界：永恆》（WoW Forever，經典版 60 級）或經典版的資料，不要用正式版（零售版）的資料。全部用繁體中文（不要夾英文句子，技能、天賦、物品名稱用遊戲的繁體中文名稱）、條列重點，300 字內，不確定的地方要說明。\n\n問題：${query}`;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      signal: ctl.signal,
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
    });
    clearTimeout(timer);
    if (!r.ok) {
      const m = `HTTP ${r.status} ${(await r.text()).slice(0, 150)}`; logErr(m);
      if (r.status === 429) { try { await require("./store.js").cmd("SET", "gm:cool", "1", "EX", "3600"); } catch (e) {} }
      return "（Google 搜尋失敗：暫時不能用，請改用 web_search）";
    }
    const j = await r.json();
    const c = (j.candidates || [])[0] || {};
    const text = ((c.content && c.content.parts) || []).map((p) => p.text || "").join("").trim();
    const src = ((c.groundingMetadata && c.groundingMetadata.groundingChunks) || [])
      .map((g) => g.web && g.web.title).filter(Boolean).slice(0, 5);
    return (text || "（沒有找到結果）") + (src.length ? `\n\n參考網站：${src.join("、")}` : "");
  } catch (e) {
    logErr(e.message);
    return "（Google 搜尋失敗：" + e.message + "）";
  }
}

module.exports = { enabled, googleSearch };
