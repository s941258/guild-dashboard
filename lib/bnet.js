// 暴雪官方 API（台服永恆版）共用：取得 token（快取到過期前）、呼叫 API。
// 金鑰只從環境變數讀取（Vercel / GitHub Secrets），絕不寫進程式或回傳給前端。
const HOST = "https://tw.api.blizzard.com";
let tok = null, tokExp = 0;

async function token() {
  if (tok && Date.now() < tokExp - 60000) return tok;
  const id = process.env.BLIZZARD_CLIENT_ID, secret = process.env.BLIZZARD_CLIENT_SECRET;
  if (!id || !secret) throw new Error("伺服器沒有設定暴雪金鑰");
  const r = await fetch("https://oauth.battle.net/token", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(id + ":" + secret).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error("暴雪登入失敗（HTTP " + r.status + "）");
  const j = await r.json();
  tok = j.access_token; tokExp = Date.now() + (j.expires_in || 3600) * 1000;
  return tok;
}

async function bnet(path, ns = "profile-forever-tw") {
  const t = await token();
  const r = await fetch(`${HOST}${path}${path.includes("?") ? "&" : "?"}namespace=${ns}&locale=zh_TW`, { headers: { Authorization: "Bearer " + t } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("暴雪 API 回應 HTTP " + r.status);
  return r.json();
}

const charPath = (slug) => "/profile/wow/character/" + encodeURIComponent(String(slug).toLowerCase());
module.exports = { bnet, charPath };
