// 物品屬性：讀 wowf.io 的物品頁，取出屬性那幾行（繁中）。結果在 CDN 快取 7 天。
// 只接受數字 ID，只連 wowf.io，不能拿來當任意代理。
function htmlToLines(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d|span)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}

// 從頁面文字中找出物品面板：從「綁定」或「物品等級」附近開始，到「來源／與經典版相比／製造」前結束
function pickTooltip(lines) {
  const startRe = /(裝備後綁定|拾取後綁定|使用後綁定|物品等級|靈魂綁定)/;
  const endRe = /^(來源|與經典版相比|製造|掉落|販售|相關|評論|分享|說明|獲得方式)/;
  let i = lines.findIndex((l) => startRe.test(l));
  if (i < 0) return [];
  const out = [];
  for (let k = i; k < lines.length && out.length < 25; k++) {
    const l = lines[k];
    if (k > i && endRe.test(l)) break;
    if (l.length > 120) continue;
    const n = l.replace(/^\+ (\d)/, "+$1").replace(/：\s+/g, "：");
    if (n === "wowf.io" || / · /.test(n)) continue;
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

module.exports = async (req, res) => {
  const id = String((req.query && req.query.id) || "");
  if (!/^\d{1,7}$/.test(id)) return res.status(400).json({ ok: false, error: "id 必須是數字" });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch("https://wowf.io/tw/items/" + id, {
      signal: ctrl.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; TianBengGuildBot/1.0; +https://guild-dashboard-pearl.vercel.app)", accept: "text/html,application/xhtml+xml", "accept-language": "zh-TW,zh;q=0.9" },
    });
    clearTimeout(t);
    const html = await r.text();
    const debug = req.query && req.query.debug === "1";
    if (!r.ok) {
      if (debug) return res.status(200).json({ ok: false, status: r.status, server: r.headers.get("server"), head: html.slice(0, 600) });
      return res.status(r.status === 404 ? 404 : 502).json({ ok: false, error: "wowf.io 回應 " + r.status });
    }
    const all = htmlToLines(html);
    let lines = pickTooltip(all);
    // 中文名稱：從網頁標題「魔獸世界 永恆 〇〇 屬性與取得方式」取出
    const tm = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    let name = "";
    if (tm) { const m2 = tm[1].replace(/&amp;/g, "&").match(/永恆\s*(.+?)\s*屬性與取得方式/); if (m2) name = m2[1].trim(); }
    if (name) lines = lines.filter((l) => l !== name);
    // 製造：「急救 · 技能 275」這種行（wowf.io 的製造區塊）
    let craft = null;
    for (const l of all) { const m = l.match(/(?:^|\s)(急救|烹飪|鍊金術|鍛造|附魔|工程學|製皮|裁縫|採礦|釣魚|草藥學|剝皮)[^\d技]{0,4}技能\s*(\d+)/); if (m) { craft = { prof: m[1], skill: +m[2] }; break; } }
    res.setHeader("cache-control", (lines.length || name || craft) ? "public, s-maxage=604800, stale-while-revalidate=86400" : "public, s-maxage=3600");
    const body = { ok: true, id: +id, url: "https://wowf.io/tw/items/" + id, name, lines, craft };
    if (debug) { body.raw = all.slice(0, 150); body.htmlLen = html.length; }
    return res.status(200).json(body);
  } catch (e) {
    if (req.query && req.query.debug === "1") return res.status(200).json({ ok: false, error: String(e && e.message) });
    return res.status(502).json({ ok: false, error: "讀取失敗" });
  }
};
module.exports._pickTooltip = pickTooltip;
module.exports._htmlToLines = htmlToLines;
