// 打錯字、同音字（注音打錯）、別稱時的「你是不是要找…」
// 比對方式：字面相似度＋拼音相似度（福文布 → 符文布 同音），取兩者較高的
const { pinyin } = require("pinyin-pro");

const pyCache = new Map();
function py(s) {
  if (pyCache.has(s)) return pyCache.get(s);
  let a;
  try { a = pinyin(s, { toneType: "none", type: "array" }); } catch (e) { a = [...s]; }
  if (pyCache.size > 20000) pyCache.clear();
  pyCache.set(s, a);
  return a;
}
// 最長共同子序列長度
function lcs(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return 0;
  let prev = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    const cur = new Array(n + 1).fill(0);
    for (let j = 1; j <= n; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  return prev[n];
}
const clean = (s) => String(s || "").replace(/[\s　・·\-－]/g, "").toLowerCase();

function score(q, c) {
  q = clean(q); c = clean(c);
  if (!q || !c) return 0;
  if (c === q) return 1;
  if (c.includes(q)) return 0.9 - Math.min(0.3, (c.length - q.length) * 0.03);
  const chars = lcs([...q], [...c]) / Math.max(q.length, c.length);
  const pq = py(q), pc = py(c);
  const sound = lcs(pq, pc) / Math.max(pq.length, pc.length);
  // 開頭一樣的加一點分（多半是同一個東西）
  const head = pq[0] && pq[0] === pc[0] ? 0.05 : 0;
  return Math.max(chars, sound * 0.97) + head;
}

// 回傳最像的幾個（分數高到低）
function suggest(q, list, n = 3, min = 0.6) {
  const seen = new Set();
  return list.filter((c) => c && !seen.has(c) && seen.add(c))
    .map((c) => ({ c, s: score(q, c) }))
    .filter((x) => x.s >= min)
    .sort((a, b) => b.s - a.s || a.c.length - b.c.length)
    .slice(0, n)
    .map((x) => x.c);
}

module.exports = { suggest, score };
