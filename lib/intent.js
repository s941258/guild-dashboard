// 私訊不用打「!」：先用規則判斷常見問法（免費、秒回），判斷不出來的交給 AI。
const guild = require("./guildinfo.js");

const CLEAN = /[\s？?！!。，,~～]+/g;
const strip = (s, re) => s.replace(re, "").replace(/^(現在|目前|最近|請問|幫我|幫忙|查一下|查詢)/, "").replace(/(的|嗎|呢|啊|喔|哦|是|大概|大約|一個|一組|一下)$/g, "").replace(CLEAN, "").trim();

const SMALL = /^(謝謝|謝啦|感謝|感恩|3q|thx|thanks|ok|okay|好|好的|好喔|收到|了解|知道了|哈+|呵+|嗯+|恩+|讚|棒|👍|🙏|晚安|早安|午安|掰|bye)$/i;
const HELLO = /^(hi|hello|嗨|哈囉|你好|安安|在嗎)$/i;

function route(text) {
  const t = String(text || "").trim();
  const c = t.replace(CLEAN, "");
  if (!c) return null;
  if (SMALL.test(c)) return { kind: "small" };
  if (HELLO.test(c)) return { kind: "hello" };
  if (/^(說明|指令|help|怎麼用|你會什麼|你能做什麼|功能)$/i.test(c)) return { kind: "help" };
  if (c.length <= 14 && /(伺服器|維護|開服|開了嗎|server)/i.test(c) && !/(價|錢)/.test(c)) return { kind: "server" };
  if (c.length <= 14 && /(公告|熱修正|新聞|patch)/i.test(c)) return { kind: "news" };
  if (/(多少錢|價格|價錢|行情|市價|賣多少|怎麼賣|多少金|幾金)/.test(c)) {
    const arg = strip(t, /(拍賣場|拍賣|的)?(多少錢|價格|價錢|行情|市價|賣多少|怎麼賣|多少金|幾金)/g);
    if (arg && arg.length <= 15) return { kind: "price", arg };
  }
  if (/傳承/.test(c)) {
    const arg = strip(t, /(的)?(傳承)(點數|進度|挑戰|成就)?(多少|幾點|如何|怎樣)?/g);
    if (arg && guild.findChar(arg, true)) return { kind: "legacy", arg };
  }
  // 查角色：「查 夜曲」「夜曲幾級」「夜曲」（整句就是成員名字）
  const tt = t.replace(/[？?！!。，,~～]+/g, "").trim();
  let m = tt.match(/^查\s*(.+)$/) || tt.match(/^(.+?)\s*(現在)?(幾級|幾等|等級|裝等|在線嗎|有上線嗎)$/);
  const who = m ? m[1].trim() : tt;
  if (who && guild.findChar(who, true)) return { kind: "lookup", arg: who };
  if (m && m[1] && /-/.test(t)) return { kind: "lookup", arg: m[1] };
  return null;   // 交給 AI
}

module.exports = { route };
