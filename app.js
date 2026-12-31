{
const CLASSES = {1:["戰士","#C69B6D"],2:["聖騎士","#F48CBA"],3:["獵人","#AAD372"],4:["盜賊","#FFF468"],5:["牧師","#FFFFFF"],7:["薩滿","#0070DD"],8:["法師","#3FC7EB"],9:["術士","#8788EE"],11:["德魯伊","#FF7C0A"]};
const RACES = {1:"人類",2:"獸人",3:"矮人",4:"夜精靈",5:"不死族",6:"牛頭人",7:"地精",8:"食人妖"};
const SLOTS = {HEAD:"頭部",NECK:"頸部",SHOULDER:"肩膀",SHIRT:"襯衣",CHEST:"胸部",WAIST:"腰部",LEGS:"腿部",FEET:"腳",WRIST:"手腕",HANDS:"手",FINGER_1:"手指",FINGER_2:"手指",TRINKET_1:"飾品",TRINKET_2:"飾品",BACK:"背部",MAIN_HAND:"主手",OFF_HAND:"副手",RANGED:"遠程",TABARD:"外袍"};
const STANDING = {Hated:"仇恨",Hostile:"敵對",Unfriendly:"冷淡",Neutral:"中立",Friendly:"友好",Honored:"尊敬",Revered:"崇敬",Exalted:"崇拜"};
const STORE = "wow-guild-dashboard-v1";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(t){ const el=$("#toast"); el.textContent=t; el.style.display="block"; clearTimeout(toast.t); toast.t=setTimeout(()=>el.style.display="none",3200); }
const cls = (m) => CLASSES[m.classId] || [m.className || "未知", "#888"];

// 成員卡片背景的職業剪影（原創圖，2026/12 會長選定）
const CLASS_WM = {
  9: '<path d="M14 8 C22 22 26 30 34 36 C40 32 60 32 66 36 C74 30 78 22 86 8 C88 26 84 38 76 46 C80 54 80 64 76 72 L64 90 L58 84 L50 92 L42 84 L36 90 L24 72 C20 64 20 54 24 46 C16 38 12 26 14 8 Z M34 54 L46 60 L36 64 Z M66 54 L54 60 L64 64 Z M44 74 L50 80 L56 74 Z" fill-rule="evenodd"/>',
  3: '<path d="M22 8 C62 18 82 38 92 78 L86 80 C77 44 58 26 24 15 Z"/><path d="M23 11 L89 79" stroke="currentColor" stroke-width="2" fill="none"/><path d="M10 90 L74 26 L70 20 L86 14 L80 30 L76 28 L14 94 Z"/><path d="M10 90 L4 88 L8 82 L14 86 Z M14 94 L12 100 L18 96 Z"/>',
  2: '<path d="M30 10 L70 10 L78 18 L78 36 L70 44 L30 44 L22 36 L22 18 Z M44 44 L56 44 L56 92 L50 98 L44 92 Z"/>',
  1: '<path d="M50 2 L58 14 L58 64 L42 64 L42 14 Z M24 64 L76 64 L76 72 L24 72 Z M45 72 L55 72 L55 90 L45 90 Z M50 88 A7 7 0 1 1 49.9 88 Z"/>',
  5: '<path d="M50 4 C66 4 74 9 74 14 C74 19 66 24 50 24 C34 24 26 19 26 14 C26 9 34 4 50 4 Z M50 9 C38 9 32 12 32 14 C32 16 38 19 50 19 C62 19 68 16 68 14 C68 12 62 9 50 9 Z" fill-rule="evenodd"/><path d="M46 34 L54 34 L56 92 L44 92 Z"/><path d="M44 40 C30 30 16 32 4 44 C14 44 20 48 24 54 C18 54 12 58 8 64 C20 62 28 64 34 70 C36 62 40 54 44 50 Z"/><path d="M56 40 C70 30 84 32 96 44 C86 44 80 48 76 54 C82 54 88 58 92 64 C80 62 72 64 66 70 C64 62 60 54 56 50 Z"/>',
  7: '<path d="M36 4 L64 4 L66 26 L34 26 Z M41 12 L47 12 L47 17 L41 17 Z M53 12 L59 12 L59 17 L53 17 Z M10 26 L90 26 L80 36 L20 36 Z M34 36 L66 36 L68 62 L32 62 Z M40 44 L48 50 L40 54 Z M60 44 L52 50 L60 54 Z M42 56 L58 56 L58 59 L42 59 Z M32 62 L68 62 L64 98 L36 98 Z M42 72 L58 72 L58 76 L42 76 Z M42 82 L58 82 L58 86 L42 86 Z" fill-rule="evenodd"/>',
  11: '<ellipse cx="50" cy="66" rx="22" ry="18"/><ellipse cx="24" cy="40" rx="9" ry="12" transform="rotate(-20 24 40)"/><ellipse cx="40" cy="26" rx="9" ry="12" transform="rotate(-6 40 26)"/><ellipse cx="60" cy="26" rx="9" ry="12" transform="rotate(6 60 26)"/><ellipse cx="76" cy="40" rx="9" ry="12" transform="rotate(20 76 40)"/>',
  8: '<path d="M50 2 L56 14 L70 16 L60 26 L62 40 L50 33 L38 40 L40 26 L30 16 L44 14 Z"/><path d="M46 38 L54 38 L56 98 L44 98 Z"/><path d="M40 48 L60 48 L58 54 L42 54 Z"/>',
  4: '<g transform="rotate(-35 50 50)"><path d="M50 4 L57 20 L57 62 L43 62 L43 20 Z M34 62 L66 62 L66 68 L34 68 Z M46 68 L54 68 L54 90 L46 90 Z"/></g><g transform="rotate(35 50 50)"><path d="M50 4 L57 20 L57 62 L43 62 L43 20 Z M34 62 L66 62 L66 68 L34 68 Z M46 68 L54 68 L54 90 L46 90 Z"/></g>',
};
const classWm = (m) => CLASS_WM[m.classId] ? `<svg class="cwm" viewBox="0 0 100 100" aria-hidden="true">${CLASS_WM[m.classId]}</svg>` : "";
function ago(ts){ if(!ts) return "—"; const d=(Date.now()-ts)/1000; if(d<0) return "剛剛"; if(d<3600) return Math.max(1,Math.floor(d/60))+" 分鐘前"; if(d<86400) return Math.floor(d/3600)+" 小時前"; if(d<86400*30) return Math.floor(d/86400)+" 天前"; return new Date(ts).toLocaleDateString("zh-TW"); }
const fmtDate = (ts) => ts ? new Date(ts).toLocaleString("zh-TW",{hour12:false}) : "—";
const CACHE_KEY = "guild-site-cache-v1";
let members = [], failed = [], loading = true;

function bars(el, entries, colorOf){
  const max = Math.max(1, ...entries.map((e)=>e[1]));
  el.innerHTML = entries.length ? entries.map(([k,v])=>`<div class="bar"><span>${esc(k)}</span><div class="track"><div class="fill" style="width:${v/max*100}%;background:${colorOf(k)}"></div></div><span style="text-align:right">${v}</span></div>`).join("") : '<div class="help">尚無資料</div>';
}


// 玩家／大小號：members.json 的 player 相同即為同一人；main:true 為大號，沒標就以最高等角色當大號
function tagPlayers(){
  const groups = {};
  for (const m of members){ m._player = (m.player || "").trim() || ("#" + m.key); (groups[m._player] = groups[m._player] || []).push(m); }
  for (const g of Object.values(groups)){
    const main = g.find((m)=>m.main) || g.slice().sort((a,b)=>(b.level||0)-(a.level||0))[0];
    for (const m of g){ m._isMain = (m === main); m._mainName = main.name; m._alts = g.length - 1; }
  }
  return Object.keys(groups).length;
}

// ===== 稱號：把排行榜結果直接掛在成員卡片上 =====
const AWARD_STYLE = { 升級王:"a-king", 裝等暴漲:"a-rich", 衝刺中:"a-fire", 新血:"a-new", 公會最高等:"a-top", 專業大師:"a-master", 野外殺手:"a-pvp", 副本常客:"a-dun", 傳承獵人:"a-leg" };
// 顯示用的誇張稱號（內部仍用原本的名稱計算）
const AWARD_META = {
  升級王:   { icon:"👑", label:"本週肝帝",   desc:"本週升最多級" },
  裝等暴漲: { icon:"💎", label:"一夜暴富",   desc:"本週裝等提升最多" },
  衝刺中:   { icon:"🔥", label:"火力全開",   desc:"本週升 5 級以上" },
  新血:     { icon:"✨", label:"剛穿越來的", desc:"最近加入公會" },
  公會最高等:{ icon:"⚔️", label:"公會天花板", desc:"全公會等級最高" },
  專業大師: { icon:"⚒️", label:"專業宗師",   desc:"單一專業點數全公會最高" },
  野外殺手: { icon:"⚔️", label:"野外殺手",   desc:"本週榮譽擊殺增加最多" },
  副本常客: { icon:"🏰", label:"副本常客",   desc:"本週進地城最多次" },
  傳承獵人: { icon:"🏅", label:"傳承獵人",   desc:"本週傳承點數拿最多（以玩家計）" },
};
// 本週表揚卡片的背景剪影（原創圖）
const HONOR_WM = {
  升級王: '<path d="M8 30 L28 52 L50 18 L72 52 L92 30 L84 80 L16 80 Z M16 86 L84 86 L84 94 L16 94 Z"/>',
  裝等暴漲: '<path d="M28 10 L72 10 L92 34 L50 94 L8 34 Z M8 34 L92 34 M36 10 L28 34 L50 94 L72 34 L64 10" stroke="#000" stroke-opacity=".25" stroke-width="2"/>',
  衝刺中: '<path d="M52 4 C58 22 76 30 78 54 C80 78 64 96 48 96 C30 96 18 82 20 64 C22 48 34 42 36 28 C44 36 46 44 46 52 C54 44 56 26 52 4 Z"/>',
  新血: '<path d="M50 4 L58 38 L94 46 L58 54 L50 92 L42 54 L6 46 L42 38 Z M82 8 L85 18 L95 21 L85 24 L82 34 L79 24 L69 21 L79 18 Z"/>',
  專業大師: '<path d="M20 30 L64 30 L76 42 L76 50 L58 50 L54 58 L66 58 L66 66 L28 66 L28 58 L40 58 L36 50 L20 50 Z M30 74 L66 74 L70 88 L26 88 Z"/>',
  野外殺手: '<g transform="rotate(-40 50 50)"><path d="M47 6 L53 6 L54 66 L46 66 Z M36 66 L64 66 L64 71 L36 71 Z M47 71 L53 71 L53 90 L47 90 Z"/></g><g transform="rotate(40 50 50)"><path d="M47 6 L53 6 L54 66 L46 66 Z M36 66 L64 66 L64 71 L36 71 Z M47 71 L53 71 L53 90 L47 90 Z"/></g>',
  副本常客: '<path d="M10 92 L10 36 L18 36 L18 28 L26 28 L26 36 L34 36 L34 20 L42 20 L42 12 L50 12 L50 4 L58 12 L58 20 L66 20 L66 36 L74 36 L74 28 L82 28 L82 36 L90 36 L90 92 L60 92 L60 70 C60 62 40 62 40 70 L40 92 Z"/>',
  傳承獵人: '<path d="M32 4 L46 4 L54 30 L46 34 Z M68 4 L54 4 L46 30 L54 34 Z M50 30 A30 30 0 1 1 49.9 30 Z M50 42 L56 54 L69 55 L59 64 L62 77 L50 70 L38 77 L41 64 L31 55 L44 54 Z" fill-rule="evenodd"/>',
};
const awardText = (t)=>{ const a = AWARD_META[t]; return a ? `${a.icon} ${a.label}` : t; };
let awards = {}, awardList = [];
function computeAwards(){
  awards = {}; awardList = [];
  const give = (m, title, detail)=>{ (awards[m.key] = awards[m.key] || []).push({ title, detail }); awardList.push({ m, title, detail }); };
  if (!members.length) return;
  const cutoff = taipeiDate(new Date(Date.now() - 7*86400e3));
  const newSince = taipeiDate(new Date(Date.now() - 6*86400e3));
  let earliest = null;
  for (const rows of Object.values((history && history.chars) || {})) if (rows.length && (!earliest || rows[0].d < earliest)) earliest = rows[0].d;
  const g = [];
  for (const m of members){
    const s = seriesOf(m);
    if (s.length < 2) { g.push({ m, dLv: 0, dIl: 0, first: s[0] && s[0].d }); continue; }
    let base = null; for (const r of s) if (r.d <= cutoff) base = r;
    if (!base) base = s[0];
    const cur = s[s.length-1];
    g.push({ m, dLv: (cur.lv||0)-(base.lv||0), dIl: +(((cur.il||0)-(base.il||0)).toFixed(1)), first: s[0].d });
  }
  const top = (key, min)=>{ const best = Math.max(...g.map((x)=>x[key])); return best >= min ? g.filter((x)=>x[key] === best) : []; };
  const kings = top("dLv", 1);
  for (const x of kings) give(x.m, "升級王", `本週 +${x.dLv} 級`);
  for (const x of top("dIl", 1)) give(x.m, "裝等暴漲", `本週裝等 +${x.dIl}`);
  for (const x of g) if (x.dLv >= 5 && !kings.includes(x)) give(x.m, "衝刺中", `本週 +${x.dLv} 級`);
  // 新血：網站開始記錄兩天後才出現、且是最近 7 天加入的
  if (earliest){
    const e2 = taipeiDate(new Date(Date.parse(earliest) + 2*86400e3));
    // 小號不算新血（老成員開的角色，不是新人）
    for (const x of g) if (x.m._isMain && x.first && x.first >= newSince && x.first > e2) give(x.m, "新血", "");
  }
  // 「公會天花板」每週都是同一個人，2026/12 換成每週會變的獎項
  // 野外殺手、副本常客：暴雪官方統計（funhist，每天一筆）7 天內的增加量
  if (funHist) {
    const dates = Object.keys(funHist).sort(), last = dates[dates.length-1];
    let base = null; for (const d of dates) if (d <= cutoff) base = d; if (!base) base = dates[0];
    if (last && base && last !== base) {
      const delta = (i)=>members.map((m)=>{ const a = funHist[base][slugOf(m)], b = funHist[last][slugOf(m)]; return a && b ? { m, v: (b[i]||0)-(a[i]||0) } : null; }).filter((x)=>x && x.v > 0);
      const best = (arr)=>{ const mx = Math.max(0, ...arr.map((x)=>x.v)); return mx > 0 ? arr.filter((x)=>x.v === mx) : []; };
      for (const x of best(delta(0))) give(x.m, "野外殺手", `本週 +${x.v} 殺`);
      for (const x of best(delta(3))) give(x.m, "副本常客", `本週 ${x.v} 次`);
    }
  }
  // 傳承獵人：本週完成的傳承挑戰點數（帳號共用，以玩家計，掛在大號）
  if (legacyCat && legById) {
    const since = Date.now() - 7*86400e3, rows = [];
    for (const m of members) { if (!m._isMain) continue;
      const L = playerLegacy(m._player); let v = 0;
      for (const it of legacyCat.items) { const ts = L.done.get(it.key); if (ts && ts >= since) v += it.pts; }
      if (v > 0) rows.push({ m, v }); }
    const mx = Math.max(0, ...rows.map((x)=>x.v));
    for (const x of rows) if (x.v === mx && mx > 0) give(x.m, "傳承獵人", `本週 +${x.v} 點`);
  }
  let best = 0, bestList = [];
  for (const m of members) for (const p of m.professions||[]){
    if (p.secondary) continue;
    if ((p.skill||0) > best){ best = p.skill; bestList = [{ m, p }]; }
    else if (p.skill === best && best > 0) bestList.push({ m, p });
  }
  for (const { m, p } of bestList) give(m, "專業大師", `${p.name} ${p.skill}`);
}
const awardBadges = (m)=>(awards[m.key]||[]).map((a)=>` <span class="award ${AWARD_STYLE[a.title]||""}" title="${esc((AWARD_META[a.title]||{}).desc||"")}${a.detail?"："+esc(a.detail):""}">${esc(awardText(a.title))}</span>`).join("");
const cardGlow = (m)=>{ const t = (awards[m.key]||[]).map((a)=>a.title); return t.includes("升級王") ? " glow-king" : t.includes("裝等暴漲") ? " glow-rich" : t.includes("公會最高等") ? " glow-top" : t.length ? " glow-any" : ""; };
function renderHonors(){
  const box = $("#honors"); if (!box) return;
  if (!awardList.length){ box.innerHTML = ""; return; }
  if (!funTried) loadFun().then(()=>{ if (funHist) render(); });
  if (!legacyTried) loadLegacy().then(()=>{ if (legacyCat) render(); });
  const order = ["升級王","裝等暴漲","衝刺中","野外殺手","副本常客","傳承獵人","專業大師","新血"];
  const byTitle = {};
  for (const a of awardList) (byTitle[a.title] = byTitle[a.title] || []).push(a);
  box.innerHTML = `<div class="panel honors"><h2 class="honors-title">🏆 本週表揚 🏆</h2><div class="honor-grid">${order.filter((t)=>byTitle[t]).map((t)=>
    `<div class="honor ${AWARD_STYLE[t]}" style="--cc:${cls(byTitle[t][0].m)[1]}">${HONOR_WM[t] ? `<svg class="hwm" viewBox="0 0 100 100" aria-hidden="true">${HONOR_WM[t]}</svg>` : ""}<div class="honor-body"><div class="honor-label">${esc(AWARD_META[t].label)}</div><div class="honor-desc">${esc(AWARD_META[t].desc)}</div><div class="honor-names">${byTitle[t].map((a)=>`<span class="link" data-open="${esc(a.m.key)}" style="color:${cls(a.m)[1]}">${esc(a.m.name)}</span>${a.detail?`<span class="meta"> ${esc(a.detail)}</span>`:""}`).join("、")}</div></div></div>`).join("")}</div></div>`;
}

function render(){
  const players = tagPlayers(), now = Date.now();
  computeAwards(); renderHonors();
  const mainsOnly = $("#fMain").value === "main";
  const base = mainsOnly ? members.filter((m)=>m._isMain) : members;
  const n = members.length;
  const mains = members.filter((m)=>m._isMain);
  const avgLv = mains.length ? (mains.reduce((a,m)=>a+(m.level||0),0)/mains.length).toFixed(1) : "—";
  const onlineSet = (ms)=>new Set(members.filter((m)=>m.lastLogin && now-m.lastLogin<ms).map((m)=>m._player)).size;
  const maxLv = base.filter((m)=>m.level>=60).length;
  $("#kpis").innerHTML = [[players,"玩家人數"],[n,"角色總數"],[avgLv,"大號平均等級"],[onlineSet(86400e3),"24 小時內上線（人）"],[onlineSet(7*86400e3),"7 天內上線（人）"],[maxLv,"60 級角色"]].map(([v,t])=>`<div class="kpi"><b>${v}</b><span>${t}</span></div>`).join("");

  const cc = {}; for (const m of base){ const k=cls(m)[0]; cc[k]=(cc[k]||0)+1; }
  const colorByName = Object.fromEntries(Object.values(CLASSES).map(([a,b])=>[a,b]));
  bars($("#classBars"), Object.entries(cc).sort((a,b)=>b[1]-a[1]), (k)=>colorByName[k]||"#888");
  const lv = {"1–19 級":0,"20–39 級":0,"40–59 級":0,"60 級":0};
  for (const m of base){ const l=m.level||0; lv[l>=60?"60 級":l>=40?"40–59 級":l>=20?"20–39 級":"1–19 級"]++; }
  bars($("#lvBars"), Object.entries(lv), ()=>"var(--gold)");
  const pc = {}; for (const m of base) for (const p of m.professions||[]) if(!p.secondary) pc[p.name]=(pc[p.name]||0)+1;
  bars($("#profBars"), Object.entries(pc).sort((a,b)=>b[1]-a[1]), ()=>"#7a5a2e");

  const sel = $("#fClass"), cur = sel.value;
  sel.innerHTML = '<option value="">全部職業</option>' + Object.keys(cc).map((k)=>`<option ${k===cur?"selected":""}>${esc(k)}</option>`).join("");

  const q = $("#q").value.trim().toLowerCase(), s = $("#sort").value;
  const list = base.filter((m)=>(!q || (m.name||"").toLowerCase().includes(q) || (m.player||"").toLowerCase().includes(q)) && (!sel.value || cls(m)[0]===sel.value));
  const key = {player:(m)=>0, level:(m)=>-(m.level||0), ilvl:(m)=>-(m.itemLevel||0), login:(m)=>-(m.lastLogin||0), hk:(m)=>-(m.honorableKills||0), name:(m)=>m.name||""}[s];
  const cmp = (a,b)=>{ const x=key(a), y=key(b); return x<y?-1:x>y?1:0; };
  if (s === "player"){
    // 依玩家：大號排序，小號緊跟在自己大號後面
    const lvl = (m)=>-(m.level||0); const mainOf = {}; for (const m of members) if (m._isMain) mainOf[m._player] = m;
    list.sort((a,b)=>{ const ma=mainOf[a._player], mb=mainOf[b._player]; if (ma!==mb) return lvl(ma)-lvl(mb) || (ma.name<mb.name?-1:1); if (a._isMain!==b._isMain) return a._isMain?-1:1; return lvl(a)-lvl(b); });
  } else list.sort(cmp);
  list.sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)); // 會長置頂（穩定排序，其餘順序不變）
  if (!glogTried) loadGlog().then(()=>{ if (glog) render(); });
  { const el = document.getElementById("promote"); if (el) el.innerHTML = promoteHtml(); }
  $("#cards").innerHTML = list.length ? list.map((m)=>{
    const [cn,color]=cls(m), online = m.lastLogin && now-m.lastLogin<86400e3;
    return `<div class="card${m._isMain?"":" is-alt"}${cardGlow(m)}${m.titleStyle?" aura-"+esc(m.titleStyle):""}" style="--cc:${color}" data-key="${esc(m.key)}">${classWm(m)}${(awards[m.key]||[]).some((a)=>a.title==="升級王")?`<div class="ribbon">MVP</div>`:""}
      ${avatarHtml(m, cn, color)}
      <div><div class="name" style="color:${color}">${esc(m.name)}${m.title?` <span class="ctitle t-${esc(m.titleStyle||"gold")}" title="公會會長">${m.titleStyle==="thunder"?"⚡":"★"} ${esc(m.title)}</span>`:""}${awardBadges(m)}${m.note?` <span class="tag">${esc(m.note)}</span>`:""}${rankTag(m)}${m._stale?` <span class="tag alt" title="MetaForge 暫時沒回應">上次資料</span>`:""}${!m._isMain?` <span class="tag alt">${esc(m.player || m._mainName)} 的小號</span>`:(m._alts?` <span class="tag">大號${m.player?" · "+esc(m.player):""}</span>`:"")}</div>
      <div class="meta">${esc(RACES[m.raceId]||m.raceName||"")} ${esc(cn)} · ${esc(m.realm||"")}</div>
      <div class="meta"><span class="dot" style="background:${online?"var(--green)":"#555"}"></span>${ago(m.lastLogin)} · 裝等 ${m.itemLevel ?? "—"}</div></div>
      <div class="lv">${m.level ?? "?"}<div class="meta" style="text-align:right">級</div></div></div>`;
  }).join("") : `<div class="empty">${n ? "沒有符合條件的成員" : (loading ? "載入中…" : "名單裡還沒有成員")}</div>`;
  $("#errors").innerHTML = failed.map((f)=>`<div class="card err"><div class="avatar">!</div><div><div class="name">${esc(f.label)}</div><div class="meta">${esc(f.error)}</div></div><a class="btn" href="${esc(f.url)}" target="_blank" rel="noopener">開啟</a></div>`).join("");
}



// ===== 裝備屬性 =====
const STAT_ZH = [
  [/^\+?(-?\d+) Strength$/i, "+$1 力量"], [/^\+?(-?\d+) Agility$/i, "+$1 敏捷"], [/^\+?(-?\d+) Stamina$/i, "+$1 耐力"],
  [/^\+?(-?\d+) Intellect$/i, "+$1 智力"], [/^\+?(-?\d+) Spirit$/i, "+$1 精神"], [/^\+?(\d+) Armor$/i, "$1 點護甲"],
  [/^\+?(\d+) (Fire|Frost|Nature|Shadow|Arcane) Resistance$/i, (m, n, t) => `+${n} ${{fire:"火焰",frost:"冰霜",nature:"自然",shadow:"暗影",arcane:"秘法"}[t.toLowerCase()]}抗性`],
  [/^\+?(\d+) Spell Damage(?: and Healing)?$/i, "+$1 法術傷害"], [/^\+?(\d+) Spell Power$/i, "+$1 法術能量"], [/^\+?(\d+) (?:Spell )?Healing(?: Spells)?$/i, "+$1 治療"], [/^\+?(\d+) (?:Mana|mana) (?:per|every) 5 sec\.?$/i, "每 5 秒 +$1 法力"],
  [/^\+?(\d+) Attack Power$/i, "+$1 攻擊強度"], [/^\+?(\d+) Defense$/i, "+$1 防禦"],
  [/^(\d+) - (\d+) Damage$/i, "$1 - $2 傷害"], [/^Speed ([\d.]+)$/i, "速度 $1"], [/^\(([\d.]+) damage per second\)$/i, "（每秒傷害 $1）"],
  [/^\+?(\d+) (Fire|Frost|Shadow|Nature|Arcane|Holy) (?:Spell )?Damage$/i, (m, n, t) => `+${n} ${{fire:"火焰",frost:"冰霜",shadow:"暗影",nature:"自然",arcane:"秘法",holy:"神聖"}[t.toLowerCase()]}法術傷害`],
  [/^\+?(\d+) Health (?:per|every) 5 sec\.?$/i, "每 5 秒 +$1 生命"], [/^\+?(\d+) Ranged Attack Power$/i, "+$1 遠程攻擊強度"],
  [/^Increases damage done by (Fire|Frost|Shadow|Nature|Arcane|Holy) spells and effects by up to (\d+)\.?$/i, (m, t, n) => `+${n} ${{fire:"火焰",frost:"冰霜",shadow:"暗影",nature:"自然",arcane:"秘法",holy:"神聖"}[t.toLowerCase()]}法術傷害`],
  [/^Enchanted: (.+)$/i, (m, x) => "附魔：" + x.split(/ and |, /).map((p)=>{ p = p.trim().replace(/^(\w[\w ]*?) \+(\d+)$/, "+$2 $1"); const a = p.match(/^\+(\d+) Armor$/i); return a ? `+${a[1]} 護甲` : statZh(p); }).join("、")],
  [/^附魔：(.+)$/, (m, x) => /[A-Za-z]{3}/.test(x) ? statZh("Enchanted: " + x) : m],
];
function statZh(t){ for (const [re, to] of STAT_ZH) if (re.test(t)) return t.replace(re, to); return t; }
// 只留屬性相關的行（綁定、耐久、需要等級、部位這些不顯示）
const SKIP_LINE = /^(Binds|Durability|Requires|Item Level|Unique|Sell Price|裝備後綁定|拾取後綁定|使用後綁定|靈魂綁定|耐久度|需要等級|物品等級|售價|唯一)/i;
function statLines(lines){
  return (lines||[]).map((l)=>typeof l==="string"?{text:l}:l).filter((l)=>l&&l.text&&!SKIP_LINE.test(l.text)&&(/\d/.test(l.text)||/^(裝備|使用|擊中時可能|Equip|Use|Chance on hit)/i.test(l.text))&&!/ · /.test(l.text))
    .map((l)=>`<div class="stat${l.tone==="green"?" g":""}">${esc(statZh(l.text))}</div>`).join("");
}
// 隨機屬性後綴（of the Owl 這種）翻成中文，放在名稱後面括號
const SUFFIX_ZH = { Owl:"梟", Eagle:"鷹", Bear:"熊", Monkey:"猴", Tiger:"虎", Wolf:"狼", Boar:"野豬", Falcon:"獵鷹", Gorilla:"猩猩", Whale:"鯨", Sorcerer:"巫師", Invoker:"祈求者", Physician:"醫師", Prophet:"先知", Elder:"長者",
  Bandit:"強盜", Beast:"野獸", Soldier:"士兵", Vision:"洞察", Shadow:"暗影", Healing:"治療", Fire:"火焰", Frost:"冰霜", Nature:"自然", Arcane:"秘法",
  "Arcane Wrath":"秘法之怒", "Fiery Wrath":"火焰之怒", "Frozen Wrath":"冰霜之怒", "Nature's Wrath":"自然之怒", "Shadow Wrath":"暗影之怒", Sorcery:"巫術",
  Strength:"力量", Agility:"敏捷", Stamina:"耐力", Intellect:"智力", Spirit:"精神", Power:"強度", Defense:"防禦", Blocking:"格擋", Marksmanship:"射擊",
  "Eagle Eye":"鷹眼", Champion:"勇士", Knight:"騎士", Monk:"武僧", Twin:"雙生" };
function suffixOf(enName){ const m = String(enName||"").match(/ of (?:the )?(.+)$/i); if (!m) return ""; return SUFFIX_ZH[m[1]] || ""; }
const hasCJK = (t)=>/[\u4e00-\u9fff]/.test(t||"");
const itemCache = {};
async function loadItem(id){
  if (itemCache[id]) return itemCache[id];
  try { const c = sessionStorage.getItem("item2:"+id); if (c) return (itemCache[id] = JSON.parse(c)); } catch(e) {}
  const p = fetch("/api/item?id="+id).then((r)=>r.ok?r.json():null).then((j)=>{ const v={ name:(j&&j.name)||"", lines:(j&&j.lines)||[] }; try{ sessionStorage.setItem("item2:"+id, JSON.stringify(v)); }catch(e){} return v; }).catch(()=>({name:"",lines:[]}));
  itemCache[id] = p; return p;
}
async function fillItemStats(){
  const rows = [...document.querySelectorAll("#detail [data-iid]")]; let touched = false;
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(rows.slice(i, i+4).map(async (row) => {
      const it = await loadItem(row.dataset.iid);
      const nameEl = row.querySelector(".iname");
      if (nameEl && it.name && !hasCJK(nameEl.dataset.en)) {
        const suf = suffixOf(nameEl.dataset.en);
        nameEl.textContent = it.name + (suf ? `（${suf}）` : "");
        nameEl.title = nameEl.dataset.en;
      }
      const st = row.querySelector("[data-need]");
      if (st) { const m = members.find((x)=>x.key===$("#detail").dataset.key); const g = m && (m.gear||[]).find((x)=>String(x.id)===String(decodeURIComponent(row.dataset.iid)));
        if (g && it.lines && it.lines.length) { g.lines = it.lines; const p = parseGear(g); st.outerHTML = (baseLine(p.base)?`<div class="gl-s">${baseLine(p.base)}</div>`:"") + (p.fx.length?`<div class="gl-fx">${p.fx.map((x)=>`✦ ${esc(x)}`).join("　")}</div>`:""); touched = true; }
        else st.remove(); }
    }));
  }
  if (touched) { const m = members.find((x)=>x.key===$("#detail").dataset.key); const t = document.querySelector("#gearList .gl-tot"), nt = m && gearTotals(m);
    if (t && nt) t.outerHTML = nt; else if (!t && nt) { const gl = $("#gearList"); if (gl) gl.insertAdjacentHTML("afterbegin", nt); } }
}

// Wowhead 官方說明框（只在打開角色詳細頁時載入一次）
function loadWowheadTooltips(){
  if (window.__whLoaded) return; window.__whLoaded = true;
  window.whTooltips = { colorLinks: false, iconizeLinks: true, renameLinks: false, iconSize: "small" };
  const sc = document.createElement("script"); sc.src = "https://wow.zamimg.com/js/tooltips.js"; sc.async = true;
  document.head.appendChild(sc);
}

// 角色大頭照（暴雪官方渲染圖）；讀不到就顯示職業字
function avatarHtml(m, cn, color, big){
  const src = m.media && m.media.avatar;
  return `<div class="avatar${src?" has-img":""}${big?" big":""}" style="background:${color}22;border-color:${color};color:${color}">${src?`<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('has-img');this.remove()">`:""}<b>${esc(cn.slice(0,1))}</b></div>`;
}
const PVP_RANK = ["","斥候","步兵","中士","高階中士","一等軍士長","石衛士","血衛士","軍團士兵","百夫長","勇士","中校","將軍","督軍","高階督軍"];
const num = (v)=> v==null ? "—" : Number(v).toLocaleString();
function funHtml(m){
  const f = m.fun, p = m.bpvp; if (!f && !p) return "";
  const kv = [["榮譽擊殺", p&&num(p.hk)], ["PvP 軍階", p ? (p.rank ? (PVP_RANK[p.rank]||p.rank+" 階") : "還沒有") : null], ["被敵對陣營殺死", f&&num(f.pvpDeaths)], ["擊殺生物", f&&num(f.kills)],
    ["進入 5 人地城", f&&(num(f.dungeons)+" 次")], ["首領擊殺", f&&num(f.bossKills)], ["喝過的藥水", f&&num(f.potions)], ["吃過的食物", f&&num(f.food)]].filter((x)=>x[1]!=null);
  const boss = f && f.bosses && f.bosses.length ? `<details class="rec"><summary>打過的首領（${f.bosses.length}）</summary><div class="who-c">${f.bosses.map(([n,q])=>`<span>${esc(n)}<small>×${q}</small></span>`).join("")}</div></details>` : "";
  return `<h3>戰績 <span class="meta">暴雪官方統計</span></h3><div class="grid2">${kv.map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join("")}</div>${boss}`;
}
function legDetailHtml(m){
  if (!m.legacy || !legacyCat) { if (m.legacy && !legacyTried) loadLegacy().then(()=>{ const b = $("#legBox"); if (b) b.outerHTML = legDetailHtml(m); }); return m.legacy ? '<div id="legBox"></div>' : ""; }
  const st = playerLegacy(m._player), near = legNearHtml(st, 3);
  return `<div id="legBox"><h3>傳承 <span class="meta">帳號共用・${st.pts} / ${legTotal()} 點</span></h3>${near?`<div class="fv-box">${near}</div>`:""}<p style="margin:6px 0 0"><span class="it-link" data-legp="${esc(m._player)}" style="cursor:pointer">看全部傳承挑戰 →</span></p></div>`;
}
function extrasHtml(m){
  let h = "";
  if (m.mounts) h += `<h3>坐騎</h3>${m.mounts.length && (m.level||0)>=40 ? `<div class="who-c">${m.mounts.map((x)=>`<span>🐎 ${esc(x)}</span>`).join("")}</div>` : `<p class="help">還沒有坐騎${(m.level||0)>=40?"（已經 40 級，可以去學騎術了）":`（40 級可以學騎術，還差 ${40-(m.level||0)} 級）`}</p>`}`;
  if (m.pets && m.pets.length) h += `<h3>獵人寵物</h3><div class="who-c">${m.pets.map((x)=>`<span>${x.active?"⭐ ":""}${esc(x.name)}<small>（${x.level} 級 ${esc(x.creature||"")}）</small></span>`).join("")}</div>`;
  return h;
}
// ===== 裝備人物圖（暴雪官方全身渲染圖＋物品圖示，跟英雄榜一樣的排法）=====
let gearView = (()=>{ try { return localStorage.getItem("tb_gv") || "doll"; } catch(e) { return "doll"; } })();
const DOLL_L = ["HEAD","NECK","SHOULDER","BACK","CHEST","SHIRT","TABARD","WRIST"], DOLL_R = ["HANDS","WAIST","LEGS","FEET","FINGER_1","FINGER_2","TRINKET_1","TRINKET_2"], DOLL_B = ["MAIN_HAND","OFF_HAND","RANGED"];
const dollOk = (m)=> !!(m.media && m.media.main && (m.gear||[]).length);
function dollHtml(m, color){
  const by = {}; for (const g of m.gear||[]) by[g.slot] = g;
  const SH = {HEAD:"頭",NECK:"頸",SHOULDER:"肩",BACK:"背",CHEST:"胸",SHIRT:"衫",TABARD:"袍",WRIST:"腕",HANDS:"手",WAIST:"腰",LEGS:"腿",FEET:"腳",FINGER_1:"戒",FINGER_2:"戒",TRINKET_1:"飾",TRINKET_2:"飾",MAIN_HAND:"主",OFF_HAND:"副",RANGED:"遠"};
  const cell = (sl)=>{ const g = by[sl]; const nm = SLOTS[sl]||sl, sh = SH[sl]||nm.slice(0,1);
    return g ? `<button class="doll-s q${g.quality??1}" data-dslot="${sl}" aria-label="${esc(nm)}：${esc(g.name)}">${g.icon?`<img src="${esc(g.icon)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:`<span>${sh}</span>`}${g.itemLevel?`<i>${g.itemLevel}</i>`:""}</button>`
      : `<div class="doll-s none" title="${esc(nm)}：沒穿"><span>${sh}</span></div>`; };
  return `<div class="doll" style="--cc:${color}"><div class="doll-col">${DOLL_L.map(cell).join("")}</div>
    <div class="doll-fig"><img data-fig src="${esc(m.media.main)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()"></div>
    <div class="doll-col">${DOLL_R.map(cell).join("")}</div>
    <div class="doll-bot">${DOLL_B.map(cell).join("")}</div>
    <div class="doll-pop" hidden></div></div>
    <p class="help" style="margin:6px 0 0">電腦：滑鼠移到裝備上看屬性，點一下打開物品頁（價格、比較）。手機：點一下看屬性，再點一下打開物品頁。</p>`;
}
// 全身圖四周有很多透明空白：試著讀圖算出人物範圍再放大；讀不到（跨網域限制）就用固定比例放大
function fitFigure(img){
  const box = img.parentNode; if (!box) return;
  const H = box.clientHeight, W = box.clientWidth;
  const apply = (bx)=>{ const iw = img.naturalWidth, ih = img.naturalHeight; if (!iw || !ih) return;
    const [x0,y0,x1,y1] = bx || [iw*0.3, ih*0.12, iw*0.7, ih*0.92];
    const sc = Math.min(H*0.96/(y1-y0), W*1.6/(x1-x0));
    img.style.width = iw*sc + "px"; img.style.height = ih*sc + "px";
    img.style.left = (W/2 - (x0+x1)/2*sc) + "px"; img.style.top = (H*0.02 - y0*sc) + "px"; img.style.transform = "none"; };
  const probe = new Image(); probe.crossOrigin = "anonymous";
  probe.onload = ()=>{ try { const w = 160, h = Math.round(probe.naturalHeight/probe.naturalWidth*160), c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.drawImage(probe, 0, 0, w, h); const d = x.getImageData(0,0,w,h).data; let a=w,b2=h,c2=0,d2=0;
      for (let yy=0; yy<h; yy++) for (let xx=0; xx<w; xx++) if (d[(yy*w+xx)*4+3] > 20) { if (xx<a) a=xx; if (xx>c2) c2=xx; if (yy<b2) b2=yy; if (yy>d2) d2=yy; }
      const k = probe.naturalWidth/w; apply(c2 > a ? [a*k, b2*k, (c2+1)*k, (d2+1)*k] : null);
    } catch(e) { apply(null); } };
  probe.onerror = ()=>apply(null);
  if (img.complete) probe.src = img.src; else img.addEventListener("load", ()=>{ probe.src = img.src; }, { once: true });
}
function dollGear(el){ const k = $("#detail").dataset.key, m = members.find((x)=>x.key===k); return m && (m.gear||[]).find((x)=>x.slot===el.dataset.dslot); }
async function dollShow(el){
  const g = dollGear(el); const doll = el.closest(".doll"), pop = doll && doll.querySelector(".doll-pop"); if (!g || !pop) return;
  for (const b of doll.querySelectorAll(".doll-s.sel")) b.classList.remove("sel"); el.classList.add("sel");
  let it = g.tip; if (!it) { pop.innerHTML = '<p class="help" style="margin:0">讀取中…</p>'; it = await fetchItemInfo(g.name, g.id); }
  if (!el.classList.contains("sel")) return;
  pop.innerHTML = it ? tooltipHtml(Object.assign({}, it, { name: hasCJK(it.name) ? it.name : (hasCJK(g.name) ? g.name : it.name), icon: null, lines: (it.lines||[]).map((l)=>({ t: statZh(l.t), tone: l.tone })) })) : '<p class="help" style="margin:0">讀不到這件的屬性。</p>';
  pop.hidden = false;
  // 放在圖示旁邊：左排往右開、右排往左開、下排往上開，不超出框
  const D = doll.getBoundingClientRect(), r = el.getBoundingClientRect(), pw = Math.min(280, D.width - 16); pop.style.width = pw + "px";
  const ph = pop.offsetHeight; let x, y;
  if (el.closest(".doll-bot")) { x = r.left - D.left + r.width/2 - pw/2; y = r.top - D.top - ph - 6; }
  else if (r.left - D.left < D.width/2) { x = r.right - D.left + 6; y = r.top - D.top; }
  else { x = r.left - D.left - pw - 6; y = r.top - D.top; }
  x = Math.max(8, Math.min(x, D.width - pw - 8)); y = Math.max(8, Math.min(y, D.height - ph - 8));
  pop.style.left = x + "px"; pop.style.top = y + "px";
}
function dollHide(doll){ const pop = doll && doll.querySelector(".doll-pop"); if (pop) pop.hidden = true; if (doll) for (const b of doll.querySelectorAll(".doll-s.sel")) b.classList.remove("sel"); }
document.addEventListener("mouseover", (e)=>{ if (!canHover) return; const ds = e.target.closest && e.target.closest("[data-dslot]"); if (ds && !ds.classList.contains("sel")) dollShow(ds); });
document.addEventListener("mouseout", (e)=>{ if (!canHover) return; const ds = e.target.closest && e.target.closest("[data-dslot]"); if (ds && !(e.relatedTarget && ds.contains(e.relatedTarget))) dollHide(ds.closest(".doll")); });
document.addEventListener("click", (e)=>{
  const gv = e.target.closest("[data-gv]");
  if (gv) { gearView = gv.dataset.gv; try { localStorage.setItem("tb_gv", gearView); } catch(_) {}
    const d = $("#gearDoll"), l = $("#gearList"); if (d) d.hidden = gearView !== "doll"; if (l) l.hidden = gearView === "doll";
    for (const b of document.querySelectorAll("[data-gv]")) b.classList.toggle("on", b.dataset.gv === gearView);
    const fig = document.querySelector("#gearDoll [data-fig]"); if (fig && gearView === "doll") fitFigure(fig); return; }
  const ds = e.target.closest("[data-dslot]");
  if (!ds) { const doll = e.target.closest(".doll"); if (doll && !e.target.closest(".doll-pop")) dollHide(doll); return; }
  // 電腦：點一下打開物品頁；手機：第一下看屬性，再點一下打開物品頁
  if (canHover || ds.classList.contains("sel")) { const g = dollGear(ds); if (g && g.id) showItem(hasCJK(g.name) ? g.name : ((g.tip && g.tip.name) || g.name), g.id); return; }
  dollShow(ds);
});
// ===== 裝備清單：每件兩三行（基本屬性一行、特效／附魔一行），最上面全身加總 =====
const BASE_ORDER = ["每秒傷害","護甲","力量","敏捷","耐力","智力","精神","火焰抗性","冰霜抗性","自然抗性","暗影抗性","秘法抗性"];
const normLine = (l)=> typeof l === "string" ? { text: l } : { text: l.text ?? l.t, tone: l.tone };
function parseGear(g){
  const src = (g.tip && g.tip.lines && g.tip.lines.length ? g.tip.lines : g.lines) || [];
  const base = {}, fx = [], ench = [];
  for (const raw of src.map(normLine)) {
    if (!raw.text) continue;
    const t0 = statZh(String(raw.text).trim()), t = t0.replace(/\s+/g, "");
    let m;
    if (SKIP_LINE.test(t0) || /^需要(級別|等級)|^耐久度|^物品等級|^職業[:：]|綁定$/.test(t) || !/\d/.test(t) && !/^(裝備|使用|擊中時)/.test(t)) continue;
    if (/^[^\d+]*\/[^\d]*$/.test(t) || / · /.test(t0)) continue;                       // 部位 / 類型
    if ((m = t.match(/^(\d+)點?護甲$/))) base["護甲"] = (base["護甲"]||0) + +m[1];
    else if ((m = t.match(/^[（(]?每秒傷害([\d.]+)[）)]?$/))) base["每秒傷害"] = +m[1];
    else if (/^\d+-\d+(點)?傷害$|^速度[\d.]+$/.test(t)) continue;
    else if ((m = t.match(/^([+-])(\d+)點?(力量|敏捷|耐力|智力|精神)$/))) base[m[3]] = (base[m[3]]||0) + (m[1]==="-"?-1:1) * +m[2];
    else if ((m = t.match(/^\+(\d+)點?(火焰|冰霜|自然|暗影|秘法)抗性$/))) base[m[2]+"抗性"] = (base[m[2]+"抗性"]||0) + +m[1];
    else if (/^附魔[:：]/.test(t0)) ench.push(t0.replace(/^附魔[:：]\s*/, ""));
    else fx.push(t0.replace(/^([+-]\d+)(?=[^\d\s])/, "$1 "));
  }
  return { base, fx, ench };
}
const baseLine = (b)=> BASE_ORDER.filter((k)=>b[k]).map((k)=> k==="每秒傷害" ? `每秒傷害 ${b[k]}` : k==="護甲" ? `護甲 ${b[k]}` : `${k.replace("抗性","抗")} ${b[k]>0?"+":""}${b[k]}`).join(" · ");
function gearTotals(m){
  const tot = {}, fxSum = {};
  for (const g of m.gear||[]) { if (g.slot==="SHIRT"||g.slot==="TABARD") continue; const p = parseGear(g);
    for (const [k,v] of Object.entries(p.base)) if (k !== "每秒傷害") tot[k] = (tot[k]||0) + v;
    for (const x of p.fx) { const mm = x.match(/^\+(\d+)\s*(.+)$/); if (mm && !/[。，,]/.test(mm[2])) fxSum[mm[2]] = (fxSum[mm[2]]||0) + +mm[1]; } }
  const parts = BASE_ORDER.filter((k)=>tot[k]).map((k)=> k==="護甲" ? `護甲 <b>${tot[k]}</b>` : `${k.replace("抗性","抗")} <b>${tot[k]>0?"+":""}${tot[k]}</b>`)
    .concat(Object.entries(fxSum).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,v])=>`${esc(k)} <b>+${v}</b>`));
  return parts.length ? `<div class="gl-tot"><span class="meta">全身加總</span> ${parts.join(" · ")}</div>` : "";
}
function gearListHtml(m){
  const order = [...DOLL_L, ...DOLL_R, ...DOLL_B];
  const list = (m.gear||[]).slice().sort((a,b)=>((order.indexOf(a.slot)+1)||99)-((order.indexOf(b.slot)+1)||99));
  if (!list.length) return '<p class="help">無資料</p>';
  return gearTotals(m) + `<div class="gl-grid">${list.map((g)=>{ const p = parseGear(g), bl = baseLine(p.base);
    const nm = `<span class="iname" data-en="${esc(g.name)}">${esc(g.name)}</span>`;
    const link = g.id ? `<a href="https://www.wowhead.com/forever/tw/item=${encodeURIComponent(g.id)}" data-wh-rename-link="false" target="_blank" rel="noopener" style="color:inherit">${nm}</a>` : nm;
    const empty = !bl && !p.fx.length && !p.ench.length;
    return `<div class="gl-it"${g.id?` data-iid="${encodeURIComponent(g.id)}"`:""}><div class="doll-s q${g.quality??1}" style="cursor:default">${g.icon?`<img src="${esc(g.icon)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:""}</div>
      <div class="gl-b"><div class="gl-h"><span class="meta">${esc(SLOTS[g.slot]||g.slot)}</span> <span style="color:var(--q${g.quality??1})">${link}</span><span class="gl-lv">${g.itemLevel??""}</span></div>
      ${bl?`<div class="gl-s">${bl}</div>`:""}${p.fx.length||p.ench.length?`<div class="gl-fx">${p.fx.map((x)=>`✦ ${esc(x)}`).concat(p.ench.map((x)=>`✦ 附魔：${esc(x)}`)).join("　")}</div>`:""}
      ${empty && g.id ? `<div class="gl-s" data-need="1"><span class="meta">讀取屬性中…</span></div>` : ""}</div></div>`; }).join("")}</div>`;
}
function showDetail(k){
  const m = members.find((x)=>x.key===k); if(!m) return;
  const [cn,color]=cls(m), st=m.stats||{}, t=m.totals||{};
  const gear = gearListHtml(m);
  const trees = Object.entries(m.trees||{}).map(([k,v])=>`${esc(k)} ${v}`).join(" / ");
  const tal = (m.talents||[]).map((x)=>`<span class="tag">${esc(x.name)} ${x.rank}</span>`).join("");
  const kv = (pairs)=>`<div class="grid2">${pairs.filter(p=>p[1]!==undefined&&p[1]!==null).map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join("")}</div>`;
  const prof = (m.professions||[]).map((p)=>`<tr><td>${esc(p.name)}${p.secondary?' <span class="meta">（次要）</span>':""}</td><td>${profBar(p.skill, p.max)}</td><td class="n">${p.skill}/${p.max}</td></tr>`).join("");
  const rep = (m.reputations||[]).map((r)=>`<tr><td>${esc(r.name)}</td><td>${esc(STANDING[r.standing]||r.standing)}</td><td class="n">${r.value}/${r.max}</td></tr>`).join("");
  const pvp = m.pvp ? kv([["榮譽擊殺",m.pvp.honorableKills],["軍階",m.pvp.rank]]) + (m.pvp.maps||[]).map((x)=>`<div class="meta">${esc(x.name)}：${x.played} 場，勝 ${x.won}、敗 ${x.lost}</div>`).join("") : "";
  const ach = m.achievements ? (m.achievements.recent||[]).map((a)=>`<tr><td>${esc(a.name)}</td><td class="n">${a.at?new Date(a.at).toLocaleDateString("zh-TW"):""}</td></tr>`).join("") : "";
  $("#detail").innerHTML = `
  <div class="dlg-head">${avatarHtml(m, cn, color, true)}
    <div><div class="name" style="color:${color};font-size:18px">${esc(m.name)}</div>
    <div class="meta">${m.level} 級 ${esc(RACES[m.raceId]||m.raceName||"")} ${esc(cn)} · ${esc(m.realm||"")} · ${m.faction==="horde"?"部落":m.faction==="alliance"?"聯盟":esc(m.faction||"")} · ${esc(m.ruleset||"")}</div></div>
    <button class="x" data-close>✕</button></div>
  <div class="dlg-body">
    ${kv([["最後上線",fmtDate(m.lastLogin)],["資料更新",fmtDate(m.updatedAt)],["公會",m.guild||"—"],["裝備等級",m.itemLevel],["擊殺總數",t.kills],["死亡",t.deaths],["完成任務",t.quests],["傳承挑戰數",m.achievements&&m.achievements.total]])}
    <h3>裝備 ${dollOk(m)?`<span class="fv-filter" style="display:inline-flex;margin:0 0 0 8px;vertical-align:middle"><button data-gv="doll" class="${gearView==="doll"?"on":""}">人物圖</button><button data-gv="list" class="${gearView==="list"?"on":""}">清單</button></span>`:""}</h3>
    ${dollOk(m) ? `<div id="gearDoll"${gearView==="doll"?"":" hidden"}>${dollHtml(m, color)}</div>` : ""}
    <div id="gearList"${dollOk(m)&&gearView==="doll"?" hidden":""}>${gear}</div>
    <h3>天賦 ${trees?`<span class="meta">（${trees}）</span>`:""}</h3><div>${tal||'<span class="help">無資料</span>'}</div>
    <h3>和熱門配點比較</h3><div id="talentCmp">${talentCompare(m) || '<span class="help">無資料</span>'}</div>
    <h3>成長曲線</h3><div id="growth"></div>
    ${m.panel ? (()=>{ const P = m.panel, pc = (v)=>v==null?null:(Math.round(v*100)/100)+"%"; const res = Object.entries(P.res||{}).filter(([,v])=>v).map(([k,v])=>`${k} ${v}`).join("、");
      return `<h3>屬性 <span class="meta">暴雪官方</span></h3>${kv([["生命",P.health],[P.powerType||"能量",P.power],["力量",P.str],["敏捷",P.agi],["耐力",P.sta],["智力",P.int],["精神",P.spi],["護甲",P.armor],["攻擊強度",P.ap||null],["遠程攻擊強度",P.rap||null],["法術能量",P.sp||null],["治療加成",P.heal||null],["近戰爆擊",pc(P.crit)],["遠程爆擊",[3].includes(m.classId)?pc(P.rcrit):null],["法術爆擊",[2,5,7,8,9,11].includes(m.classId)?pc(P.scrit):null],["閃躲",pc(P.dodge)],["招架",P.parry?pc(P.parry):null],["格擋",P.block?pc(P.block):null]])}${res?`<p class="meta" style="margin:4px 0 0">抗性：${esc(res)}</p>`:""}`; })() :
    `<h3>屬性</h3>${kv([["生命",st.health],[m.powerType==="Mana"?"法力":"能量",st.power],["力量",st.strength],["敏捷",st.agility],["耐力",st.stamina],["智力",st.intellect],["精神",st.spirit],["護甲",st.armor],["法術能量",st.spellPower],["法術爆擊 %",st.spellCrit],["近戰爆擊 %",st.meleeCrit],["攻擊強度",st.attackPower]])}`}
    ${funHtml(m)}${legDetailHtml(m)}${extrasHtml(m)}
    <h3>專業技能</h3><table>${prof||'<tr><td class="help">無資料</td></tr>'}</table>
    <div id="recBox">${recipesHtml(m)}</div>
    ${m.reps && m.reps.length ? repsDetailHtml(m) : `<h3>聲望</h3><table>${rep||'<tr><td class="help">無資料</td></tr>'}</table>`}
    ${m.bpvp ? "" : `<h3>PvP</h3>${pvp||'<span class="help">無資料</span>'}`}
    <h3>近期傳承挑戰</h3><table>${ach||'<tr><td class="help">無資料</td></tr>'}</table>${m._alts?'<p class="help" style="margin:4px 0 0">傳承挑戰是帳號共用的，這裡可能包含同帳號其他角色完成的。</p>':""}
    <div class="row" style="margin-top:18px"><a class="btn" href="${esc(m.pageUrl||"")}" target="_blank" rel="noopener">在 MetaForge 開啟</a></div>
  </div>`;
  $("#detail").dataset.key = m.key;
  $("#dlgDetail").showModal();
  { const fig = document.querySelector("#gearDoll:not([hidden]) [data-fig]"); if (fig) fitFigure(fig); }
  $("#growth").innerHTML = growthHtml(m);
  if (m.recipes && !recMap) loadRec().then(()=>{ const b = $("#recBox"); if (b) b.innerHTML = recipesHtml(m); });
  fillItemStats();
  loadWowheadTooltips();
  const pp = $("#popPick"); if (pp) pp.onchange = function onPick(){ $("#talentCmp").innerHTML = talentCompare(m, +this.value); const n=$("#popPick"); if(n) n.onchange = onPick; };
}



// ===== 材料來源（data/materials.json）與練功花費估算 =====
let materials = null, matTried = false;
async function loadMats(){ if (matTried) return materials; matTried = true;
  try { materials = await fetch("data/materials.json", {cache:"no-cache"}).then((r)=>r.json()); } catch(e) {} return materials; }
function matInfo(name){ for (const g of (materials && materials.groups) || []) for (const it of g.items) if (it.name === name) return Object.assign({ group: g.name, how: g.how }, it); return null; }
// 一步的材料花費：「；」後面是說明，不算；沒有拍賣場價格的材料另外記
function stepCost(str){
  let total = 0, miss = [];
  for (const seg of String(str||"").split("；")[0].split("、")) {
    const m = seg.trim().match(/^(.+?)\s+(\d+)/); if (!m) continue;
    const pr = ahPrice(m[1]); if (pr == null) miss.push(m[1].replace(/\*$/,"")); else total += pr * +m[2];
  }
  return { total, miss };
}
function matsPageHtml(){
  if (!materials) return '<div class="empty">材料資料讀取中…</div>';
  return `<p class="help" style="margin:0 0 10px">${esc(materials.note)}點材料名稱看拍賣場價格和走勢。</p>` + materials.groups.map((g)=>`
    <section class="g-tier mat-g"><header><b>${esc(g.icon)} ${esc(g.name)}</b><span class="tr">${esc(g.how)}</span></header>
    ${g.items.map((it)=>{ const pr = ahPrice(it.name); return `<div class="g-step mat-r">
      <div class="sk"><span class="it-link"${itemAttr(it.name)}>${esc(it.name)}</span></div>
      <div class="rc">${esc(it.levels)}${pr!=null?`<span class="mat-p">≈ ${money(pr)}／個</span>`:""}</div>
      <div class="mt">📍 ${esc(it.where)}</div></div>`; }).join("")}</section>`).join("")
    + `<p class="help" style="margin-top:10px">資料來源：${materials.sources.map((x)=>x.url?`<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`:esc(x.name)).join("・")}${ah?"・"+esc(ahNote()):""}</p>`;
}

// ===== 專業攻略（資料：data/guides.json）=====
let guides = null, guideKey = "enchanting";
const TIER_COLOR = ["#4caf50", "#d9a441", "#4f8fd8", "#a77bdb"];
function stepRange(sk){ const m = String(sk).match(/(\d+)(?:\s*[–-]\s*(\d+))?/); return m ? [+m[1], +(m[2]||m[1])] : [0,0]; }
async function renderGuides(){
  if (!guides) {
    try { guides = await fetch("data/guides.json", {cache:"no-cache"}).then((r)=>r.json()); }
    catch(e) { $("#guideBody").innerHTML = '<div class="empty">攻略資料讀取失敗，請重新整理</div>'; return; }
  }
  const list = guides.professions || [];
  if (!ahTried || !matTried) Promise.all([loadAh(), loadMats()]).then(()=>{ if (currentTab === "guides") renderGuides(); });
  const pickMats = `<div class="gp-row"><span class="gp-label">材料</span><button data-guide="_mats" class="${guideKey==="_mats"?"on":""}">📦 材料哪裡拿</button></div>`;
  if (guideKey === "_mats") {
    const GR = [["製作", (x)=>x.kind!=="gather" && !["cooking","fishing","firstaid"].includes(x.key)], ["採集", (x)=>x.kind==="gather" && x.key!=="fishing"], ["次要技能", (x)=>["cooking","fishing","firstaid"].includes(x.key)]];
    $("#guidePick").innerHTML = GR.map(([label, f])=>{ const xs = list.filter(f); return xs.length ? `<div class="gp-row"><span class="gp-label">${label}</span>${xs.map((x)=>`<button data-guide="${esc(x.key)}">${esc(x.icon||"")} ${esc(x.name)}</button>`).join("")}</div>` : ""; }).join("") + pickMats;
    $("#guideBody").innerHTML = matsPageHtml();
    return;
  }
  const g = list.find((x)=>x.key===guideKey) || list[0];
  if (!g) return;
  const GROUPS = [["製作", (x)=>x.kind!=="gather" && !["cooking","fishing","firstaid"].includes(x.key)], ["採集", (x)=>x.kind==="gather" && x.key!=="fishing"], ["次要技能", (x)=>["cooking","fishing","firstaid"].includes(x.key)]];
  $("#guidePick").innerHTML = GROUPS.map(([label, f])=>{ const xs = list.filter(f); return xs.length ? `<div class="gp-row"><span class="gp-label">${label}</span>${xs.map((x)=>`<button data-guide="${esc(x.key)}" class="${x.key===g.key?"on":""}">${esc(x.icon||"")} ${esc(x.name)}</button>`).join("")}</div>` : ""; }).join("") + pickMats;
  // 公會裡學這個專業的人，標在他目前所在的那一步
  const ppl = [];
  const seenKey = new Set();
  for (const m of members) for (const p of m.professions||[]) if (p.name === g.name && p.skill < 300 && !seenKey.has(m.key)) { seenKey.add(m.key); ppl.push({ id: m.key, name: m.name, skill: p.skill }); }
  const placed = new Set();
  const tierSum = [];
  const tiers = (g.tiers||[]).map((t, ti)=>{
    const steps = (t.steps||[]).map((st)=>{
      const [lo, hi] = stepRange(st.skill);
      const here = ppl.filter((x)=>!placed.has(x.id) && x.skill >= lo && x.skill <= hi);
      here.forEach((x)=>placed.add(x.id));
      return `<div class="g-step${st.key?" key":""}${here.length?" here":""}">
        <div class="sk">${esc(st.skill)}</div>
        <div class="rc">${esc(st.recipe)}${st.tag?`<span class="badge">${esc(st.tag)}</span>`:""}${st.key&&!st.tag?'<span class="badge">關鍵</span>':""}</div>
        <div class="mt">${g.kind==="gather"?"📍 ":""}${esc(st.mats)}${(()=>{ if (!ah || g.kind==="gather") return ""; const c = stepCost(st.mats); tierSum[ti] = tierSum[ti] || {total:0, miss:new Set()}; tierSum[ti].total += c.total; c.miss.forEach((n)=>tierSum[ti].miss.add(n)); return c.total ? `<span class="mat-p">≈ ${money(c.total)}${c.miss.length?"＋":""}</span>` : ""; })()}</div>
        ${here.length?`<div class="who">${here.map((x)=>`<span>📍 ${esc(x.name)} ${x.skill}</span>`).join("")}</div>`:""}
      </div>`;
    }).join("");
    const ts = tierSum[ti];
    return `<section class="g-tier" style="--tc:${TIER_COLOR[ti%4]}"><header><b>${esc(t.range)}　${esc(t.label)}</b><span class="tr">導師：${esc(t.trainer)}${ts&&ts.total?`・這段材料約 ${money(ts.total)}`:""}</span></header>${steps}</section>`;
  }).join("");
  const promos = (g.promotions||[]).map((p)=>`<div class="g-promo"><h4>${esc(p.title)}</h4>${p.need?`<div class="need">${esc(p.need)}</div>`:""}<p>${esc(p.text)}</p></div>`).join("");
  $("#guideBody").innerHTML = `
    <p class="help" style="margin:0 0 10px">${esc(g.note||"")}${ppl.length?` 📍 是公會裡學${esc(g.name)}的人目前在的位置。`:""}</p>
    ${(()=>{ if (!ah || g.kind==="gather" || !tierSum.length) return ""; const tot = tierSum.reduce((a,x)=>a+(x?x.total:0),0); const miss = new Set(); tierSum.forEach((x)=>x&&x.miss.forEach((n)=>miss.add(n)));
      return tot ? `<div class="ah-delay">💰 照這份路線，現在材料在拍賣場大約要 <b>${money(tot)}</b>（每段的花費標在右邊）。${miss.size?`沒算到：${[...miss].slice(0,8).map(esc).join("、")}${miss.size>8?"等":""}（拍賣場沒有價格，多半是商人有賣）。`:""}商人有賣的材料（線、染料、空瓶等）通常比拍賣場便宜；前面做的成品拿來當後面的材料時，會重複計算。價格約每小時更新，以遊戲內為準。</div>` : ""; })()}
    ${tiers}
    ${g.buffs ? (()=>{ const B = g.buffs; return `<h3 style="margin:16px 0 8px">${esc(B.title)}</h3><p class="help" style="margin:0 0 8px">${esc(B.intro)}</p>
      ${B.rows.map((r)=>`<div class="g-promo"><h4>${esc(r.attr)} <span class="meta" style="font-weight:400">${esc(r.ladder)}</span></h4>${r.note?`<div class="need">${esc(r.note)}</div>`:""}
        ${r.dishes.map((x)=>{ const c = ah ? stepCost(x.mats.split("、").map((p)=>p.trim().replace(/\s*×\s*(\d+)$/, " $1")).map((p)=>/\s\d+$/.test(p) ? p : p + " 1").join("、")) : null; return `<div class="ah-r" style="padding:4px 0"><span class="nm"><span class="it-link"${itemAttr(x.name)}>${esc(x.name)}</span> <span class="meta">${esc(x.need)}</span><span class="sub">${esc(x.mats)}</span></span>${c&&c.total?`<span class="pr">${money(c.total)}${c.miss.length?"＋":""}<small>材料</small></span>`:""}</div>`; }).join("")}</div>`).join("")}
      <p class="help">${esc(B.source)}</p>`; })() : ""}
    <h3 style="margin:16px 0 8px">${g.kind==="gather"?"導師與小提醒":"轉階與配方"}</h3>${promos}
    <p class="help" style="margin-top:10px">${esc(guides.source||"")}・更新 ${esc(guides.updated||"")}・改版後可能有變動，以遊戲內為準。</p>`;
}


// ===== 拍賣場價格（資料：Blizzard 官方 API，ah-data 分支，每小時更新）=====
const AH_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/ah.json";
let ah = null, ahTried = false;
async function loadAh(){ if (ahTried) return ah; ahTried = true;
  try { const r = await fetch(AH_URL, {cache:"no-cache"}); if (r.ok) ah = await r.json(); } catch(e) {} return ah; }
const ahPrice = (name)=>{ if (!ah || !name) return null; const v = ah.p[String(name).replace(/\*$/,"").trim()]; return v ? v[1] : null; }; // 市價（銅）
function money(c){ if (c==null) return ""; c = Math.round(c); const g = Math.floor(c/10000), s = Math.floor(c%10000/100), b = c%100;
  if (g >= 100) return `${g.toLocaleString()}金`; if (g) return `${g}金${s?s+"銀":""}`; if (s) return `${s}銀${b&&s<10?b+"銅":""}`; return `${b}銅`; }
// "毛布卷 8、細線 2" → [{name, n, price}]
function parseMats(str){ return (str||"").split("、").map((x)=>{ const m = x.trim().match(/^(.+?)\s+(\d+)$/); return m ? { name: m[1].trim(), n: +m[2], price: ahPrice(m[1]) } : null; }).filter(Boolean); }
function matsCost(str){ const ms = parseMats(str); if (!ms.length || ms.some((m)=>m.price==null)) return null; return ms.reduce((a,m)=>a+m.price*m.n,0); }
function matsHtml(str, times=1){ const ms = parseMats(str); if (!ms.length) return esc(str||"");
  const total = ms.every((m)=>m.price!=null) ? ms.reduce((a,m)=>a+m.price*m.n,0)*times : null;
  return ms.map((m)=>`<div class="tip-mat"><span>${esc(m.name)} ×${m.n*times}</span><span class="pc">${m.price!=null?"≈ "+money(m.price*m.n*times):"—"}</span></div>`).join("")
    + (total!=null?`<div class="tip-mat tot"><span>合計</span><span class="pc">≈ ${money(total)}</span></div>`:""); }
// 令狀：買成品 vs 自己做，取便宜的
const slugEn = (t)=>String(t||"").toLowerCase().replace(/['’]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
const writItem = (w)=>(w.item||w.name).replace(/^工匠令狀：/,"");   // 少數資料把令狀本身當成品，改回真正要交的物品
function writCost(w){ const q = w.qty||1; const buy = ahPrice(writItem(w)); const make = matsCost(w.mats);
  const b = buy!=null ? buy*q : null, m = make!=null ? make*q : null;
  const best = b==null ? m : m==null ? b : Math.min(b,m);
  return { buy: b, make: m, best, way: best==null ? "" : best===b ? "買成品" : "自己做" }; }
const ahNote = ()=> ah ? `價格：Blizzard 官方 API・PvP 部落拍賣場市價・非即時，約每小時更新，以遊戲內為準・${new Date(ah.updatedAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})} 更新` : "";

// 搜尋框：注音／拼音選字中（組字中）不要重畫，選完字才更新，不然注音會被打斷變成符號
function bindSearch(sel, set, rerender){
  const qi = $(sel); if (!qi) return;
  let composing = false;
  const go = (el)=>{ set(el.value); const pos = el.selectionStart; Promise.resolve(rerender()).then(()=>{ const n=$(sel); if(n){ n.focus(); try{n.setSelectionRange(pos,pos);}catch(_){} } }); };
  qi.addEventListener("compositionstart", ()=>{ composing = true; });
  qi.addEventListener("compositionend", (e)=>{ composing = false; go(e.target); });
  qi.addEventListener("input", (e)=>{ if (composing || e.isComposing) return; go(e.target); });
}

// ===== 配方（暴雪已學配方 + 中文對照 recipes.json）=====
const REC_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/recipes.json";
let recMap = null, recTried = false;
async function loadRec(){ if (recTried) return recMap; recTried = true;
  try { const r = await fetch(REC_URL, {cache:"no-cache"}); if (r.ok) recMap = await r.json(); } catch(e) {} return recMap; }
// 舊格式是字串（英文名），新格式是 [id, 英文名]
const recId = (k)=>Array.isArray(k) ? k[0] : null;
const recEn = (k)=>Array.isArray(k) ? k[1] : k;
function recInfo(k){ const v = recMap && recId(k)!=null && recMap[recId(k)];
  return { id: recId(k), en: recEn(k), zh: v && v[0] || null, item: v && v[1] || null, q: v && v[2] != null ? v[2] : 1, group: v && v[3] || "其他" }; }
const recLabel = (r)=> r.zh ? esc(r.zh) : `${esc(r.en)} <span class="meta" title="暫時沒有中文名稱">ⓘ</span>`;

// ===== 聲望（暴雪官方）：商人貢獻點陣營 =====
const FAVOR_FACTION = /物資流通|貿易協會/;
const TIER_TOTAL = [-42000, -6000, -3000, 0, 3000, 9000, 21000, 42000];   // 各階起點（總值）；崇拜從 42000 開始
function memberFavorRep(m){ const r = (m.reps||[]).find((x)=>FAVOR_FACTION.test(x[1])); return r || null; }
function repBar(r){ const pct = r[5] ? Math.max(0, Math.min(100, Math.round(r[4]/r[5]*100))) : 100;
  return `<div class="rep-bar"><i style="width:${pct}%"></i></div>`; }
function repLine(r){ const toEx = Math.max(0, 42000 - (r[6]||0));
  return `${esc(r[3])} ${(r[4]||0).toLocaleString()} / ${(r[5]||0).toLocaleString()}${r[2] >= 7 ? "・已崇拜" : `・離崇拜還差 ${toEx.toLocaleString()}`}`; }
function favorRepRankHtml(){
  const rows = members.map((m)=>({ m, r: memberFavorRep(m) })).filter((x)=>x.r).sort((a,b)=>(b.r[6]||0)-(a.r[6]||0));
  if (!rows.length) return '<div class="fv-box"><h4>🏅 公會聲望進度</h4><p class="help" style="margin:0">還沒有成員有這個聲望的資料（角色登出遊戲後才會同步）。</p></div>';
  const row = ({m,r})=>`<div class="rep-r" data-open="${esc(m.key)}"><span class="nm">${esc(m.name)}<small>${m.level||"?"} 級</small></span><span class="rv">${repLine(r)}</span>${repBar(r)}</div>`;
  return `<div class="fv-box"><h4>🏅 公會聲望進度 <span class="meta">${esc(rows[0].r[1])}</span></h4>${rows.slice(0,6).map(row).join("")}${rows.length>6?`<details class="rec"><summary><span>其他 ${rows.length-6} 人</span><span class="meta"></span></summary>${rows.slice(6).map(row).join("")}</details>`:""}
    <p class="help" style="margin:6px 0 0">資料：Blizzard 官方 API，角色登出遊戲後更新。</p></div>`;
}
function repsDetailHtml(m){
  if (!m.reps || !m.reps.length) return "";
  const fav = memberFavorRep(m);
  const others = m.reps.filter((r)=>r!==fav).sort((a,b)=>(b[6]||0)-(a[6]||0));
  return `<h3>聲望</h3>${fav?`<div class="rep-r hi"><span class="nm">${esc(fav[1])}<small>商人貢獻點</small></span><span class="rv">${repLine(fav)}</span>${repBar(fav)}</div>`:""}
    <details class="rec"><summary><span>其他聲望</span><span class="meta">${others.length} 個</span></summary>${others.map((r)=>`<div class="rep-r"><span class="nm">${esc(r[1])}</span><span class="rv">${esc(r[3])} ${(r[4]||0).toLocaleString()} / ${(r[5]||0).toLocaleString()}</span>${repBar(r)}</div>`).join("")}</details>`;
}

// ===== 商人貢獻點（資料：data/favor.json）=====
let favor = null, favorView = "crates", favorQ = "", favorProf = "附魔", favorRep = "全部";
let writs = null, writProf = "全部", writRep = 0, writSort = "prof";
// ===== 傳承挑戰（永恆版的成就，帳號共用）：目錄 ah-data/legacy.json（暴雪官方，每週更新）＋成員的完成與進度 =====
const LEG_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/legacy.json";
let legacyCat = null, legacyTried = false, legPlayer = "", legById = null;
async function loadLegacy(){ if (legacyTried) return legacyCat; legacyTried = true;
  try { const r = await fetch(LEG_URL, {cache:"no-cache"}); if (r.ok) legacyCat = await r.json(); } catch(e) {}
  if (legacyCat) { legById = new Map(); for (const it of legacyCat.items) for (const id of Object.keys(it.v)) legById.set(+id, it); }
  return legacyCat; }
const playerMains = ()=>{ const mp = new Map(); for (const m of members) if (m._isMain) mp.set(m._player, m); return [...mp.values()]; };
// 一個玩家（大小號合併）的傳承狀態：done = 完成的挑戰 key；prog = 未完成挑戰的進度
function playerLegacy(pk){
  const done = new Map(), prog = new Map(); let has = false;
  for (const m of members) { if (m._player !== pk || !m.legacy || !legById) continue; has = true;
    for (const [id, ts, crit] of m.legacy) { const it = legById.get(id); if (!it) continue;
      if (ts) { if (!done.has(it.key) || done.get(it.key) > ts) done.set(it.key, ts); continue; }
      const ids = it.v[id] || [], cm = new Map((crit||[]).map((c)=>[c[0], c])); let frac = 0, label = "";
      if (it.kids.length === 1 && it.kids[0][1] > 0) { const c = cm.get(ids[0]); const a = c ? c[1] : 0; frac = Math.min(1, a / it.kids[0][1]); label = `${a} / ${it.kids[0][1]}`; }
      else if (it.kids.length) { const n = ids.filter((cid)=>{ const c = cm.get(cid); return c && c[2]; }).length; frac = n / it.kids.length; label = `${n} / ${it.kids.length}`; }
      const left = it.kids.map((k,i)=>{ const c = cm.get(ids[i]); return c && c[2] ? null : k[0]; }).filter(Boolean);
      const old = prog.get(it.key); if (!old || old.frac < frac) prog.set(it.key, { frac, label, left }); } }
  for (const k of done.keys()) prog.delete(k);
  const pts = legacyCat ? legacyCat.items.filter((it)=>done.has(it.key)).reduce((a,it)=>a+it.pts, 0) : 0;
  return { has, done, prog, pts };
}
const legTotal = ()=> legacyCat ? legacyCat.items.reduce((a,it)=>a+it.pts, 0) : 0;
function legNearHtml(st, n){
  const near = legacyCat.items.filter((it)=>it.pts && st.prog.has(it.key) && st.prog.get(it.key).frac > 0).sort((a,b)=>st.prog.get(b.key).frac - st.prog.get(a.key).frac).slice(0, n);
  return near.map((it)=>{ const p = st.prog.get(it.key); return `<div class="ah-r"><span class="nm"><b>${esc(it.name)}</b><span class="lg-pt">+${it.pts}</span><span class="sub">${esc(it.desc)}${p.left.length && p.left.length <= 6 && it.kids.length > 1 ? `　還差：${p.left.map(esc).join("、")}` : ""}</span><div class="lg-bar"><i style="width:${Math.round(p.frac*100)}%"></i></div></span><span class="pr">${esc(p.label)}</span></div>`; }).join("");
}
function legacyHtml(){
  if (!legacyCat) return '<div class="empty">傳承挑戰資料下次整點更新後就會出現</div>';
  const mains = playerMains(), total = legTotal();
  const stats = new Map(mains.map((m)=>[m._player, playerLegacy(m._player)]));
  const sel = `<label class="cmp-sel">👤 看誰 <select id="legSel"><option value="">公會總覽</option>${mains.map((m)=>`<option value="${esc(m._player)}"${m._player===legPlayer?" selected":""}>${esc(m.name)}</option>`).join("")}</select></label>`;
  const intro = `<p class="help" style="margin:0 0 8px">傳承是永恆版的成就系統：完成「傳承挑戰」拿<b>傳承點數</b>，點數拿去點三棵傳承天賦樹（冒險、專業、資源）。點數<b>整個帳號共用</b>，所以這裡以「玩家」計算，大小號合併。目前目錄共 ${legacyCat.items.length} 個挑戰、${total} 點。</p>`;
  let body = "";
  const cats = []; for (const it of legacyCat.items) { let c = cats.find((x)=>x[0]===it.cat); if (!c) cats.push(c = [it.cat, []]); c[1].push(it); }
  cats.sort((a,b)=>(b[1].some((x)=>x.pts)?1:0)-(a[1].some((x)=>x.pts)?1:0));   // 有給點數的分類排前面，探索地圖（沒點數）放最後
  for (const c of cats) if (!c[1].some((x)=>x.pts)) c[0] = c[0] + "（不給點數）";
  if (!legPlayer) {
    const rank = mains.map((m)=>({ m, st: stats.get(m._player) })).filter((x)=>x.st.has).sort((a,b)=>b.st.pts-a.st.pts);
    body = `<div class="fv-cat">🏅 公會傳承點數</div><div class="fv-box">${rank.map(({m,st},i)=>`<div class="ah-r" data-legp="${esc(m._player)}" style="cursor:pointer"><span class="nm">${i+1}. ${nameCell(m)}<div class="lg-bar"><i style="width:${total?Math.round(st.pts/total*100):0}%"></i></div></span><span class="pr">${st.pts}<small>點</small></span></div>`).join("") || '<div class="empty">成員資料讀取中…</div>'}</div>
      <p class="help">點名字看他還差哪些挑戰。</p>`
      + cats.map(([cat, list])=>{ const rows = list.map((it)=>{ const who = mains.filter((m)=>stats.get(m._player).done.has(it.key));
          return `<div class="ah-r"><span class="nm"><b>${esc(it.name)}</b>${it.pts?`<span class="lg-pt">+${it.pts}</span>`:""}<span class="sub">${esc(it.desc)}${it.kids.length>1&&it.kids.length<=12?`（${it.kids.map((k)=>esc(k[0])).join("、")}）`:""}</span>${who.length?`<span class="sub">✅ ${who.map((m)=>esc(m.name)).join("、")}</span>`:""}</span><span class="pr">${who.length}<small>人完成</small></span></div>`; }).join("");
          const n = list.filter((it)=>mains.some((m)=>stats.get(m._player).done.has(it.key))).length;
          return `<details class="rec"><summary>${esc(cat)} <span class="meta">${list.length} 個・公會完成 ${n} 個</span></summary><div class="fv-box">${rows}</div></details>`; }).join("");
  } else {
    const m = mains.find((x)=>x._player===legPlayer), st = stats.get(legPlayer);
    if (!m || !st || !st.has) body = '<div class="empty">這位成員的傳承資料讀取中…</div>';
    else body = `<div class="fv-box"><div class="ah-r"><span class="nm">${nameCell(m)}<span class="sub">完成 ${st.done.size} 個挑戰</span><div class="lg-bar"><i style="width:${total?Math.round(st.pts/total*100):0}%"></i></div></span><span class="pr">${st.pts}<small>/ ${total} 點</small></span></div></div>
      <div class="fv-cat">⏩ 最接近完成</div><div class="fv-box">${legNearHtml(st, 8) || '<div class="empty">還沒有進行中的挑戰</div>'}</div>`
      + cats.map(([cat, list])=>{ const n = list.filter((it)=>st.done.has(it.key)).length;
          const rows = list.map((it)=>{ const ok = st.done.has(it.key), p = st.prog.get(it.key);
            return `<div class="ah-r"><span class="nm"><b class="${ok?"lg-ok":""}">${ok?"✅ ":""}${esc(it.name)}</b>${it.pts?`<span class="lg-pt">+${it.pts}</span>`:""}<span class="sub">${esc(it.desc)}${!ok&&p&&p.left.length&&p.left.length<=8&&it.kids.length>1?`　還差：${p.left.map(esc).join("、")}`:""}</span>${!ok&&p?`<div class="lg-bar"><i style="width:${Math.round(p.frac*100)}%"></i></div>`:""}</span><span class="pr">${ok?`<small>${esc(fmtDate(st.done.get(it.key)).slice(0,10))}</small>`:p?esc(p.label):""}</span></div>`; }).join("");
          return `<details class="rec"${n<list.length&&list.some((it)=>it.pts&&st.prog.has(it.key))?" open":""}><summary>${esc(cat)} <span class="meta">${n} / ${list.length}</span></summary><div class="fv-box">${rows}</div></details>`; }).join("");
  }
  return sel + intro + body + `<p class="help" style="margin-top:10px">資料來源：Blizzard 官方 API（挑戰目錄每週更新；成員進度跟著成員資料更新，約 30 分鐘）。三棵傳承天賦樹的點法暴雪沒有提供。</p>`;
}
document.addEventListener("change", (e)=>{ if (e.target && e.target.id === "legSel") { legPlayer = e.target.value; renderFavor(); } });
document.addEventListener("click", (e)=>{ const lp = e.target.closest("[data-legp]"); if (!lp || e.target.closest("[data-open]")) return;
  legPlayer = lp.dataset.legp; favorView = "legacy"; const dlg = $("#dlgDetail"); if (dlg && dlg.open) dlg.close(); setTab("favor"); });
// ===== 營地藍圖（data/camping.json）＋公會誰會做（暴雪已學配方）=====
let camping = null;
function campWho(){
  const who = new Map();
  for (const m of members) for (const list of Object.values(m.recipes||{})) for (const k of list) { const r = recInfo(k); if (!r.zh) continue;
    const key = r.zh.replace(/組$/, ""); if (!who.has(key)) who.set(key, []); if (!who.get(key).includes(m)) who.get(key).push(m); }
  return who;
}
// 營地藍圖：一個專業一張卡（① 訓練師 → ② 140 點藍圖 → ③ 300 點藍圖），上方可篩選專業；有選「我的角色」就預設他的專業
let campProf = null;
const CAMP_PROFS = [["鍊金","⚗️"],["鍛造","⚒️"],["附魔","✨"],["工程","⚙️"],["急救","🩹"],["釣魚","🎣"],["草藥","🌿"],["製皮","👞"],["採礦","⛏️"],["剝皮","🔪"],["裁縫","🧵"],["烹飪","🍳"]];
function campDefaultProfs(){
  const m = cmpMember(); if (!m || !m.professions) return [];
  const names = (m.professions||[]).filter((p)=>!p.secondary).map((p)=>String(p.name||p[0]||""));   // 只看主專業（烹飪、釣魚、急救大家都有）
  return CAMP_PROFS.map(([p])=>p).filter((p)=>names.some((n)=>n.startsWith(p.slice(0,2))));
}
function campHtml(){
  const c = camping; if (!c) return '<div class="empty">營地資料讀取中…</div>';
  const who = campWho();
  const mine = campDefaultProfs();
  const sel = campProf === null ? (mine.length ? mine : []) : (campProf ? [campProf] : []);
  const showAll = !sel.length;
  const price = (n, tag)=>{ const p = ahPrice(n); return `<span class="pr">${p!=null?money(p):'<small>沒人賣</small>'}<small>${tag}</small></span>`; };
  const whoOf = (names)=>{ const set = new Map(); for (const n of names) for (const m of (who.get(n)||[])) set.set(m.key, m); const ws = [...set.values()];
    return ws.length ? `<div class="sub" style="margin-top:6px">🙋 公會會做：${ws.slice(0,8).map((m)=>`<span data-open="${esc(m.key)}" style="cursor:pointer;text-decoration:underline">${esc(m.name)}</span>`).join("、")}${ws.length>8?" 等":""}</div>` : `<div class="sub" style="margin-top:6px">🙋 公會還沒人會做</div>`; };
  const step = (no, name, fx, need, src, pr)=>`<div class="cp-s"><span class="cp-n">${no}</span><span class="nm"><span class="it-link"${itemAttr(no==="①"?name:"藍圖：" + name)}><b>${esc(name)}</b></span> <span class="meta">${esc(need)}</span><span class="sub">${esc(fx)}</span>${src?`<span class="sub">📍 ${esc(src)}</span>`:""}</span>${pr}</div>`;
  const chips = `<div class="fv-filter" style="flex-wrap:wrap">${`<button data-cprof="" class="${showAll?"on":""}">全部</button>`}${CAMP_PROFS.map(([p,i])=>`<button data-cprof="${p}" class="${sel.includes(p)?"on":""}">${i} ${p}</button>`).join("")}</div>
    ${campProf === null && mine.length ? `<p class="help" style="margin:0 0 6px">已依「${esc(cmpMember().name)}」的主專業篩選（在拍賣場或物品頁選的角色）；按「全部」看全部專業。</p>` : ""}`;
  const fires = `<div class="g-promo"><h4>🔥 營火（烹飪，所有營地的基礎）</h4>${c.fires.map((x, i)=>`<div class="cp-s"><span class="cp-n">${"①②③"[i]}</span><span class="nm"><b>${esc(x.name)}</b> <span class="meta">${esc(x.need)}・${esc(x.fx)}</span>${x.bp?`<span class="sub">📍 ${esc(x.src)}</span>`:`<span class="sub">${esc(x.src)}</span>`}</span>${x.bp?price(x.bp, "藍圖"):""}</div>`).join("")}${whoOf(c.fires.map((x)=>x.name))}</div>`;
  const cards = CAMP_PROFS.filter(([p])=>showAll || sel.includes(p)).map(([p, icon])=>{
    const t1 = c.t1.find((x)=>x[0]===p), t2 = c.t2.find((x)=>x[0]===p), t3 = c.t3.find((x)=>x[0]===p);
    const rows = [t1 ? step("①", t1[1], t1[2], "20 點・訓練師", "", ahPrice(t1[1])!=null ? price(t1[1], "成品") : "") : "",
      t2 ? step("②", t2[1], t2[3], "140 點・藍圖", t2[2], price("藍圖：" + t2[1], "藍圖")) : "",
      t3 ? step("③", t3[1], t3[3], "300 點・藍圖", t3[2], price("藍圖：" + t3[1], "藍圖")) : ""].join("");
    return `<div class="g-promo"><h4>${icon} ${esc(p)}</h4>${rows}${whoOf([t1,t2,t3].filter(Boolean).map((x)=>x[1]))}</div>`;
  }).join("");
  return `<p class="help" style="margin:0 0 6px">在野外放下營火就變成營地，各專業的營地物品擺在旁邊，提供一小時增益或工作台。① 訓練師學，②③ 靠副本掉的藍圖。<details style="display:inline"><summary style="display:inline;cursor:pointer;color:var(--gold)">詳細說明</summary><span class="help"> ${esc(c.intro)}</span></details></p>`
    + chips + fires + cards
    + `<p class="help" style="margin-top:10px">${c.notes.map(esc).join("<br>")}<br>「會做」來自暴雪的已學配方。點名稱看物品頁與價格走勢。</p>`
    + `<p class="help">資料來源：${c.sources.map((x)=>`<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`).join("・")}${ah?"・"+esc(ahNote()):""}</p>`;
}
document.addEventListener("click", (e)=>{ const b = e.target.closest("[data-cprof]"); if (!b) return; campProf = b.dataset.cprof; renderFavor(); });
async function renderFavor(){
  if (!favor) {
    try { favor = await fetch("data/favor.json", {cache:"no-cache"}).then((r)=>r.json()); }
    catch(e) { $("#favorBody").innerHTML = '<div class="empty">資料讀取失敗，請重新整理</div>'; return; }
  }
  if (!ahTried) { loadAh().then(()=>{ if (ah && currentTab === "favor") renderFavor(); }); }
  for (const b of document.querySelectorAll("[data-fv]")) b.classList.toggle("on", b.dataset.fv === favorView);
  const f = favor; let html = "";
  if (favorView === "crates") {
    const q = favorQ.trim();
    html = `<input class="fv-search" id="fvQ" placeholder="🔍 輸入你手上的材料，例如：銀礦石、絲綢卷" value="${esc(q)}">`;
    let n = 0;
    for (const [cat, list] of Object.entries(f.crates)) {
      const rows = list.filter((c)=>!q || c.name.includes(q) || c.fills.some((x)=>x.includes(q)));
      if (!rows.length) continue; n += rows.length;
      html += `<div class="fv-cat">${esc(cat)}</div>` + rows.map((c)=>{ const costs = c.fills.map((x)=>matsCost(x)); const ok = costs.filter((v)=>v!=null); const min = ok.length ? Math.min(...ok) : null;
        return `<div class="fv-crate"><span class="lv">需要 ${c.level} 級</span><b>遭攔截的木箱：${esc(c.name)}</b><div class="fv-fills">${c.fills.map((x,i)=>`<span${itemAttr(x.replace(/\s+\d+$/,""))} class="${q&&x.includes(q)?"hit":""}${min!=null&&costs[i]===min&&ok.length>1?" best":""}">${min!=null&&costs[i]===min&&ok.length>1?"💰 ":""}${esc(x)}${costs[i]!=null?`<small>≈ ${money(costs[i])}</small>`:""}</span>`).join("")}</div></div>`; }).join("");
    }
    if (!n) html += '<div class="empty">沒有木箱收這個材料</div>';
    html += `<p class="help" style="margin-top:10px">每個木箱只要從清單裡選<b>一組</b>裝滿就好。標好類型的木箱可以在拍賣場買，挑最便宜的裝。${ah?"<br>💰 是現在拍賣場最便宜的裝法。":""}</p>${ah?`<p class="help">${esc(ahNote())}</p>`:""}`;
  } else if (favorView === "camp") {
    if (!camping) { try { camping = await fetch("data/camping.json", {cache:"no-cache"}).then((r)=>r.json()); } catch(e) {} }
    if (!recTried) loadRec().then(()=>{ if (currentTab === "favor" && favorView === "camp") renderFavor(); });
    html = campHtml();
  } else if (favorView === "legacy") {
    if (!legacyTried) { await loadLegacy(); }
    html = legacyHtml();
  } else if (favorView === "turnin") {
    const kv = (rows)=>rows.map(([k,v])=>`<div class="fv-kv"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join("");
    html = favorRepRankHtml() + `<div class="fv-box"><h4>📍 交件地點</h4><div class="fv-loc"><b style="color:#e0584f">部落</b>${esc(f.turnin.horde)}</div><div class="fv-loc"><b style="color:#5b9bff">聯盟</b>${esc(f.turnin.alliance)}</div></div>
      <div class="fv-box"><h4>📦 流程</h4><ol class="fv-steps">${f.steps.map((x)=>`<li>${esc(x)}</li>`).join("")}</ol></div>
      <div class="fv-box"><h4>💰 每箱換多少貢獻點</h4>${kv(f.favor)}</div>
      <div class="fv-box"><h4>⭐ 聲望任務（一次性）</h4>${kv(f.rep)}</div>
      <div class="fv-box"><h4>🎁 其他獎勵（貢獻點）</h4>${kv(f.rewards)}</div>`;
  } else if (favorView === "writs") {
    if (!writs) { try { writs = await fetch("data/writs.json", {cache:"no-cache"}).then((r)=>r.json()); } catch(e) { writs = { writs: [] }; } }
    const all = writs.writs || [];
    const PROF_ORDER = ["鍛造","裁縫","製皮","鍊金術","工程學","附魔","烹飪","急救"];
    const profs = ["全部", ...PROF_ORDER.filter((p)=>all.some((w)=>w.prof===p)), ...(all.some((w)=>!w.prof)?["其他"]:[])];
    // 公會裡誰做得出來：同專業、技能 ≥ 成品需要的技能
    // 有暴雪官方「已學配方」就用它判斷；沒有才用技能點數推估
    // 暴雪的配方名稱是英文，轉成網址格式後跟成品的 MetaForge 代號比對
    const crafters = (w)=>{ if (!w.prof) return []; const out=[]; const seen=new Set();
      for (const m of members) { if (seen.has(m.key)) continue; const known = m.recipes && m.recipes[w.prof];
        if (known && w.itemSlug) { if (known.some((n)=>slugEn(recEn(n))===w.itemSlug)) { seen.add(m.key); out.push(m.name); } continue; }
        if (w.skill==null) continue;
        for (const pr of m.professions||[]) if (pr.name===w.prof && pr.skill>=Math.min(w.skill,300)) { seen.add(m.key); out.push(m.name); break; } }
      return out; };
    const q = favorQ.trim();
    const rows = all.filter((w)=>(writProf==="全部" || (writProf==="其他" ? !w.prof : w.prof===writProf)) && (!writRep || w.rep===writRep) && (!q || w.name.includes(q) || (w.item||"").includes(q) || (w.mats||"").includes(q)))
      .sort((a,b)=>{ if (writSort==="cost") { const ca = writCost(a).best, cb = writCost(b).best; const ra = ca==null?Infinity:ca/a.rep, rb = cb==null?Infinity:cb/b.rep; if (ra!==rb) return ra-rb; }
        return (PROF_ORDER.indexOf(a.prof)+1||99)-(PROF_ORDER.indexOf(b.prof)+1||99) || (a.skill??999)-(b.skill??999); });
    // 現在每點聲望最便宜的令狀
    let cheapest = null; if (ah) for (const w of all) { const c = writCost(w).best; if (c!=null && (!cheapest || c/w.rep < cheapest.r)) cheapest = { w, c, r: c/w.rep }; }
    html = `<div class="wr-best">🏆 <b>最快練到崇拜</b>：做完貧瘠之地的一次性任務後，一直交「工匠令狀：精製實心彈丸」（每次 200 個，+175），大約 229 次到崇拜。<br>練到崇拜總共要 42,000 聲望；尊敬是 9,000。${cheapest?`<br>💰 <b>現在最省錢</b>：「${esc(cheapest.w.name)}」，${cheapest.w.qty>1?`${cheapest.w.qty} 個`:"一次"}約 ${money(cheapest.c)}（${writCost(cheapest.w).way}），每 100 聲望約 ${money(cheapest.r*100)}。`:""}</div>
      <div class="fv-filter">${profs.map((p)=>`<button data-wprof="${esc(p)}" class="${p===writProf?"on":""}">${esc(p)}</button>`).join("")}</div>
      <div class="fv-filter">${[[0,"全部聲望"],[175,"+175"],[225,"+225"],[300,"+300"]].map(([v,l])=>`<button data-wrep="${v}" class="${v===writRep?"on":""}">${l}</button>`).join("")}</div>
      ${ah?`<div class="fv-filter">${[["prof","依專業排"],["cost","💰 依花費排（每點聲望）"]].map(([v,l])=>`<button data-wsort="${v}" class="${v===writSort?"on":""}">${l}</button>`).join("")}</div>`:""}
      <input class="fv-search" id="fvQ" placeholder="🔍 搜尋令狀、成品或材料" value="${esc(favorQ)}">
      <p class="help" style="margin:0 0 8px">共 ${rows.length} 張・技能是大約值（製作變黃的點數）・📍 是公會裡會做的人（依暴雪官方已學配方）${writs.enrichedAt?"":"・專業和材料資料整理中"}</p>
      <div class="fv-box">${rows.map((w)=>{ const who = crafters(w); const tip = w.mats||w.prof;
        return `<div class="wr-r${tip?" has-tip":""}" data-wtip="${esc(w.name)}"><span class="nm">${esc(w.name)}${tip?' <span class="ti">ⓘ</span>':""}<span class="sub">交 ${esc(writItem(w))} ×${w.qty||1}${w.prof?`・${esc(w.prof)}${w.skill?" 約 "+Math.min(w.skill,300):""}`:""}</span></span><span class="rp rp${w.rep}">+${w.rep}${(()=>{ const c = ah && writCost(w); return c && c.best!=null ? `<small class="wc">≈ ${money(c.best)}</small>` : ""; })()}</span>${who.length?`<div class="wr-who">${who.slice(0,6).map((n)=>`<span>📍 ${esc(n)}</span>`).join("")}${who.length>6?`<span>+${who.length-6}</span>`:""}</div>`:""}</div>`; }).join("") || '<div class="empty">沒有符合的令狀</div>'}</div>`;
    if (ah) html += `<p class="help" style="margin-top:8px">💰 花費是交一次令狀的拍賣場價（買成品和自己做取便宜的）。商人有賣的材料（例如線、染料）可能更便宜。<br>${esc(ahNote())}</p>`;
    if (writs.source) html += `<p class="help" style="margin-top:8px">${esc(writs.source)}</p>`;
  } else {
    const profs = Object.keys(f.vendors);
    const list = (f.recipes[favorProf] || []);
    const q = favorQ.trim().toLowerCase();
    const rows = list.filter((r)=>(favorRep==="全部"||r.rep===favorRep) && (!q || r.zh.toLowerCase().includes(q) || r.en.toLowerCase().includes(q)));
    const total = list.reduce((a,r)=>a+r.cost,0);
    html = `<div class="fv-filter">${profs.map((p)=>`<button data-fprof="${esc(p)}" class="${p===favorProf?"on":""}">${esc(p)}</button>`).join("")}</div>
      <p class="help" style="margin:0 0 8px">部落商人：${esc(f.vendors[favorProf]||"")}${list.length?`・共 ${list.length} 張，全買要 ${total.toLocaleString()} 貢獻點`:""}</p>`;
    if (!list.length) html += '<div class="empty">這個專業的配方清單整理中</div>';
    else {
      html += `<div class="fv-filter">${["全部","無","友善","尊敬"].map((r)=>`<button data-frep="${r}" class="${r===favorRep?"on":""}">${r==="無"?"不用聲望":r}</button>`).join("")}</div>
        <input class="fv-search" id="fvQ" placeholder="🔍 搜尋配方（中英文都可以）" value="${esc(favorQ)}">
        <div class="fv-box">${rows.map((r)=>`<div class="fv-r${r.effect||r.mats||r.lines?" has-tip":""}" data-tip="${esc(favorProf)}|${esc(r.en)}"><span class="sk">${r.skill}</span><span class="nm">${esc(r.zh)}${r.effect||r.mats||r.lines?' <span class="ti">ⓘ</span>':""}<span class="en">${esc(r.en)}${r.note?"・⚠️"+esc(r.note):""}</span></span><span class="ct">${r.cost}<small class="rep-${esc(r.rep)}">${r.rep==="無"?"不用聲望":esc(r.rep)}</small></span></div>`).join("") || '<div class="empty">沒有符合的配方</div>'}</div>`;
    }
  }
  html += `<p class="help" style="margin-top:10px">${esc(f.source)}・更新 ${esc(f.updated)}</p>`;
  $("#favorBody").innerHTML = html;
  bindSearch("#fvQ", (v)=>{ favorQ = v; }, renderFavor);
}


// ===== 找物品：拍賣場有掛的（即時）＋暴雪全物品搜尋（伺服器）=====
const itemSearchCache = new Map(); let itemSearchTimer = null;
function searchItems(q){
  clearTimeout(itemSearchTimer);
  if (!q || itemSearchCache.has(q)) return;
  itemSearchTimer = setTimeout(async ()=>{
    itemSearchCache.set(q, null);   // 搜尋中
    const qid = idFromQuery(q);
    if (qid) {   // 貼的是編號或連結：先問暴雪，沒有再問 wowf.io
      let r = null;
      try { const j = await fetch("/api/bitem?id=" + qid).then((x)=>x.ok?x.json():null); if (j && j.ok && j.item) r = { id: qid, name: j.item.name, q: j.item.q, level: j.item.level, req: j.item.req }; } catch(e) {}
      if (!r) { const w = await wowfItem(qid); if (w) r = { id: qid, name: w.name, q: w.q, level: w.level }; }
      itemSearchCache.set(q, r ? [r] : []);
      const el = $("#ahResults"); if (el && ahQ.trim() === q) el.innerHTML = ahResultsHtml(); return;
    }
    try {   // 暴雪資料庫＋Wowhead 搜尋建議（補暴雪缺的副本裝備）同時查
      const [b, w] = await Promise.all([fetch("/api/bitem?q=" + encodeURIComponent(q)).then((r)=>r.json()).catch(()=>null), fetch("/api/wsearch?q=" + encodeURIComponent(q)).then((r)=>r.json()).catch(()=>null)]);
      const out = (b && b.ok ? b.results : []).slice(), seen = new Set(out.map((x)=>+x.id));
      for (const x of (w && w.ok ? w.results : [])) if (!seen.has(+x.id)) { seen.add(+x.id); out.push({ id: x.id, name: x.name, q: x.q, level: null, wh: true }); }
      itemSearchCache.set(q, out); }
    catch(e) { itemSearchCache.set(q, []); }
    const r = $("#ahResults"); if (r && ahQ.trim() === q) r.innerHTML = ahResultsHtml();
  }, 300);
}
function ahResultsHtml(){
  const q = ahQ.trim();
  const all = Object.entries((ah && ah.p) || {});
  if (!q) {
    const rows = all.sort((a,b)=>b[1][2]-a[1][2]).slice(0, 60);
    return `<p class="help" style="margin:0 0 8px">還沒輸入：先列出拍賣場掛最多的 60 樣・點名稱看完整資料</p>
      <div class="fv-box">${rows.map(([n,v])=>itemRow(n, v[3], v, null)).join("")}</div>`;
  }
  const remote = itemSearchCache.get(q);
  const map = new Map();
  if (!idFromQuery(q)) for (const [n,v] of all) if (n.includes(q)) map.set(n, {n, id: v[3], v, r: null});
  for (const r of remote || []) { const e = map.get(r.name); if (e) { e.r = r; e.id = e.id || r.id; } else map.set(r.name, {n: r.name, id: r.id, v: null, r}); }
  const rows = [...map.values()].sort((a,b)=>(b.n===q)-(a.n===q) || (!!b.v)-(!!a.v) || ((b.v&&b.v[2])||0)-((a.v&&a.v[2])||0) || ((a.r&&a.r.level)||0)-((b.r&&b.r.level)||0)).slice(0, 50);
  return `<p class="help" style="margin:0 0 8px">找到 ${map.size} 樣${map.size>50?"，只列前 50 樣":""}${remote===undefined||remote===null?"・🔎 搜尋全部物品中…":""}・有價格的排前面</p>
    <div class="fv-box">${rows.map((e)=>itemRow(e.n, e.id, e.v, e.r)).join("") || (remote===undefined||remote===null ? '<div class="empty">搜尋中…</div>' : '<div class="empty">找不到這樣東西。副本裝備請把名字打完整一點（例如「紋章節杖」而不是「節杖」）；還是找不到的話，到 Wowhead 找到它，把網址（或物品編號）貼進搜尋框。</div>')}</div>`;
}
function itemRow(n, id, v, r){
  const q = r ? r.q : null;
  const info = r ? [r.level?`物品等級 ${r.level}`:"", r.req?`需要 ${r.req} 級`:"", r.wh?"名稱來自 Wowhead":""].filter(Boolean).join("・") : "";
  return `<div class="ah-r"${itemAttr(n, id)}><span class="nm"><span class="it-link${q!=null?" q"+q:""}">${esc(n)}</span><span class="sub">${v ? `最低 ${money(v[0])}・掛 ${v[2].toLocaleString()} 個${v[4]?`・商人收 ${money(v[4])}`:""}` : "拍賣場現在沒人賣"}${info?"・"+info:""}</span></span>${v?`<span class="pr">${money(v[1])}<small>市價</small></span>`:""}</div>`;
}

// ===== 物品查詢分頁（舊名拍賣場）：找物品、撿便宜、黑水灣套利 =====
let upBudget = 0;
let ahView = "search", ahQ = "", arbDir = "to", hotWin = "24", hotSort = "q", craftOnlySold = false;
const whLink = (id, name)=>`<a href="https://www.wowhead.com/forever/tw/item=${encodeURIComponent(id)}" data-wh-rename-link="false" target="_blank" rel="noopener">${esc(name)}</a>`;
async function renderAh(){
  for (const b of document.querySelectorAll("[data-ahv]")) b.classList.toggle("on", b.dataset.ahv === ahView);
  if (!ah) { await loadAh(); }
  if (!ah) { $("#ahBody").innerHTML = '<div class="empty">拍賣場資料暫時讀不到，請稍後再試</div>'; return; }
  let html = "";
  if (ahView === "search") {
    html = `<div class="ah-delay">⏱️ 價格<b>不是即時的</b>：暴雪約每小時更新一次，網站看到的可能是 10 分鐘到 1 個多小時前的價格。進遊戲買賣請以拍賣場實際價格為準，想看最新的請重新整理網頁。</div>
      <input class="fv-search" id="ahQ" placeholder="🔍 輸入物品名稱，或貼 Wowhead 網址／物品編號" value="${esc(ahQ)}">
      ${cmpSelectHtml()}
      <div id="ahResults">${ahResultsHtml()}</div>`;
  } else if (ahView === "hot") {
    const hh = ah.hotHours || { h24: 0, h7: 0 }, is24 = hotWin === "24";
    const cov = is24 ? hh.h24 : hh.h7, full = is24 ? 24 : 168;
    const qi = is24 ? 2 : 5, ai = is24 ? 3 : 6, vi = is24 ? 4 : 7;
    const minQ = hotSort === "a" || hotSort === "p" ? 3 : 1;   // 依價格排時，只賣出一兩個的不算，免得亂開價的擠到前面
    const key = { q: (x)=>x[qi], v: (x)=>x[vi], a: (x)=>x[ai], p: (x)=>x[9] }[hotSort] || ((x)=>x[qi]);
    const list = (ah.hot || []).filter((x)=>x[qi] >= minQ && (hotSort !== "p" || x[9] > 0)).sort((x,y)=> key(y)-key(x)).slice(0, 60);
    html = `<div class="fv-filter">${[["24","最近 24 小時"],["7","最近 7 天"]].map(([v,l])=>`<button data-hotw="${v}" class="${v===hotWin?"on":""}">${l}</button>`).join("")}<span style="width:10px"></span>${[["q","依賣出數量"],["v","依成交金額"],["a","依成交均價"],["p","依現在單價"]].map(([v,l])=>`<button data-hots="${v}" class="${v===hotSort?"on":""}">${l}</button>`).join("")}</div>
      ${cov < full ? `<div class="ah-delay">⏳ 資料還在累積：目前只有 ${cov} 小時（滿 ${is24?"24 小時":"7 天"}才完整），排名會越來越準。</div>` : ""}
      <p class="help" style="margin:0 0 8px">${{q:"依估計賣出的數量排。",v:"依<b>總成交額</b>（每筆數量×單價加總）排，看哪樣東西流動最多錢。",a:"依<b>成交均價</b>（賣掉的那些平均一個多少錢）排，只列賣出 3 個以上的。",p:"依<b>現在拍賣場的單價</b>（市價）排，只列最近賣出 3 個以上的，也就是「貴又賣得掉」。"}[hotSort]||""}</p>
      <p class="help" style="margin:0 0 8px">暴雪不提供成交紀錄，這是<b>估計值</b>：每小時比對掛單，還剩很久卻消失的算「賣掉」，過期的不算，看起來是取消重掛的也不算。適合看「什麼東西賣得動」，數字不是精確成交量。</p>
      <div class="fv-box">${list.map(([n,id,q24,a24,v24,q7,a7,v7,now,mkt],i)=>{ const q = is24?q24:q7, avg = is24?a24:a7, v = is24?v24:v7;
        return `<div class="ah-r"><span class="nm"><span class="it-link"${itemAttr(n, id)}>${i+1}. ${esc(n)}</span><span class="sub">賣出約 ${q.toLocaleString()} 個・均價 ${money(avg)}・現在掛 ${now.toLocaleString()} 個${mkt?`・市價 ${money(mkt)}`:""}</span></span><span class="pr">${hotSort==="q"?`${q.toLocaleString()}<small>個</small>`:hotSort==="a"?`${money(avg)}<small>均價</small>`:hotSort==="p"?`${money(mkt)}<small>現在單價</small>`:`${money(v)}<small>成交額</small>`}</span></div>`; }).join("") || '<div class="empty">熱銷資料從今天開始累積，過一兩個小時就會出現</div>'}</div>`;
  } else if (ahView === "craft") {
    const who = new Map();
    for (const m of members) for (const list of Object.values(m.recipes||{})) for (const k of list) { const id = recId(k); if (id==null) continue; if (!who.has(id)) who.set(id, []); if (!who.get(id).includes(m)) who.get(id).push(m); }
    const list = (ah.craft || []).filter((x)=> !craftOnlySold || x[10] > 0 || x[11] > 0).slice(0, 80);
    html = `<div class="fv-filter">${[[false,"全部"],[true,"只看最近有賣出的"]].map(([v,l])=>`<button data-crs="${v?1:0}" class="${v===craftOnlySold?"on":""}">${l}</button>`).join("")}</div>
      ${(()=>{ const hh = ah.hotHours || { h24: 0, h7: 0 }; return hh.h7 < 168 ? `<div class="ah-delay" style="border-color:var(--gold)">⏳ <b>「賣出」數字還在累積，先別當真</b>：12/16 才開始記錄，目前只有 ${hh.h24 < 24 ? `${hh.h24} 小時` : `${Math.floor(hh.h7/24)} 天`}的資料。${hh.h24 < 24 ? "「24 小時賣出」要到 12/17 下午才完整，" : ""}「7 天賣出」要到 12/23 才完整。<br>現在看到「賣出 0」<b>不代表賣不掉</b>，可能只是還沒累積到；利潤和成本是用現在的拍賣價算的，這部分是準的。</div>` : ""; })()}
      <div class="ah-delay">⏱️ 價格約每小時更新，不是即時的。動手前先在遊戲裡確認材料和成品價格。</div>
      <p class="help" style="margin:0 0 8px">公會成員<b>已經會的配方</b>裡，「成品市價扣掉 5% 手續費，再減材料成本」最划算的排前面。材料用拍賣場市價計算；標 🏪 的是拍賣場沒人賣、用商人價估的材料（多半是線、瓶子）。<br>利潤高但「最近賣出 0」的，可能有行無市，做之前先看熱銷榜。</p>
      <div class="fv-box">${list.map(([rid,n,iid,q,cost,mkt,cq,profit,uv,listed,s24,s7,mats])=>{ const ws = who.get(rid) || [];
        return `<div class="ah-r"><span class="nm"><span class="it-link q${q}"${itemAttr(n, iid)}>${esc(n)}${cq>1?` ×${cq}`:""}</span><span class="sub">材料 ${money(cost)}（${mats.map(([mn,mid,mq,,v])=>`${esc(mn)}${v?"🏪":""}×${mq}`).join("、")}）・成品市價 ${money(mkt)}・掛 ${listed.toLocaleString()} 個${listed<=2?"（⚠️ 只有一兩個在賣，市價可能是亂開的）":""}・最近 24 小時賣出約 ${s24}、7 天約 ${s7}</span>${ws.length?`<span class="sub">會做：${ws.slice(0,6).map((m)=>`<span data-open="${esc(m.key)}" style="cursor:pointer;text-decoration:underline">${esc(m.name)}</span>`).join("、")}${ws.length>6?" 等":""}</span>`:""}</span><span class="pr up">+${money(profit)}<small>每次</small></span></div>`; }).join("") || '<div class="empty">還沒有資料：配方材料表正在建立，下次整點更新後再來看</div>'}</div>`;
  } else if (ahView === "up") {
    html = `<p class="help" style="margin:0 0 8px">選一個角色，從拍賣場找出<b>他能穿、比身上那件好、在預算內</b>的裝備，每個部位列最划算的 3 件。<br>好壞用職業常用的屬性加權估算（例如盜賊看敏捷、法師看智力），只是參考；點物品名稱可以看完整比較。</p>
      ${cmpSelectHtml()} <label class="cmp-sel">💰 預算 <select id="upBudget">${[[0,"不限"],[1e4,"1 金以內"],[5e4,"5 金以內"],[20e4,"20 金以內"],[50e4,"50 金以內"],[100e4,"100 金以內"]].map(([v,l])=>`<option value="${v}"${v===upBudget?" selected":""}>${l}</option>`).join("")}</select></label>
      <div id="upBody"><div class="empty">${cmpMember()?"計算中…":"先選一個角色"}</div></div>`;
  } else if (ahView === "arb") {
    const list = (arbDir === "to" ? ah.arbToBW : ah.arbFromBW) || [];
    const fee = ah.arbFee || { faction: 0.05, blackwater: 0.15 };
    const [buyAt, sellAt, sellFee] = arbDir === "to" ? ["部落", "黑水灣", fee.blackwater] : ["黑水灣", "部落", fee.faction];
    html = `<div class="fv-filter">${[["to","部落買 → 黑水灣賣"],["from","黑水灣買 → 部落賣"]].map(([v,l])=>`<button data-arb="${v}" class="${v===arbDir?"on":""}">${l}</button>`).join("")}</div>
      <div class="ah-delay">⏱️ 價格不是即時的（約每小時更新），兩邊價格都可能已經變了。進遊戲請先確認實際價格再動手。</div>
      <p class="help" style="margin:0 0 8px">在<b>${buyAt}</b>拍賣場用最低價買進，到<b>${sellAt}</b>拍賣場用對面現在的最低價掛出，利潤已扣掉${sellAt}的 ${Math.round(sellFee*100)}% 成交手續費。<br>可做數量不超過對面現在掛的總數，避免一次灌爆行情；對面開價比這邊貴 4 倍以上的多半賣不掉，已排除。掛單保證金另計，賣不掉會損失一點保證金。</p>
      <div class="fv-box">${list.map(([n,id,buy,sell,units,profit,depth])=>`<div class="ah-r"><span class="nm"><span class="it-link"${itemAttr(n, id)}>${esc(n)}</span><span class="sub">${buyAt}買 ${money(buy)} → ${sellAt}賣 ${money(sell)}・可做 ${units.toLocaleString()} 個・對面掛 ${depth.toLocaleString()} 個${depth<5?"・⚠️ 對面量少，價格可能不準":""}</span></span><span class="pr up">+${money(profit)}<small>全做總賺</small></span></div>`).join("") || (ah.arbToBW ? '<div class="empty">現在沒有划算的價差，下個小時再來看看</div>' : '<div class="empty">套利資料下次整點更新後就會出現</div>')}</div>
      <p class="help" style="margin-top:8px">黑水灣是中立拍賣場，部落和聯盟都能用；手續費依經典版規則估算（陣營 5%、中立 15%），實際以遊戲內為準。</p>`;
  } else {
    const list = ah.flip || [];
    html = `<div class="ah-delay">⏱️ 價格不是即時的（約每小時更新），別人也看得到，可能已經被買走。進遊戲請以實際價格為準。</div>
      <p class="help" style="margin:0 0 8px">這些東西在拍賣場的一口價<b>比賣給商人還便宜</b>：在遊戲裡買下來，直接賣給任何商人就賺差價。</p>
      <div class="fv-box">${list.map(([n,id,low,sell,units,profit])=>`<div class="ah-r"><span class="nm"><span class="it-link"${itemAttr(n, id)}>${esc(n)}</span><span class="sub">最低 ${money(low)}・商人收 ${money(sell)}・可撿 ${units.toLocaleString()} 個</span></span><span class="pr up">+${money(profit)}<small>全買總賺</small></span></div>`).join("") || '<div class="empty">現在沒有低於商人收購價的東西，下個小時再來看看</div>'}</div>`;
  }
  html += `<p class="help" style="margin-top:10px">${esc(ahNote())}・拍賣場賣東西要付 5% 手續費，賣給商人不用</p>`;
  $("#ahBody").innerHTML = html;
  loadWowheadTooltips(); try { if (window.$WowheadPower) window.$WowheadPower.refreshLinks(); } catch(_) {}
  bindSearch("#ahQ", (v)=>{ ahQ = v; }, ()=>{ const r = $("#ahResults"); if (r) r.innerHTML = ahResultsHtml(); searchItems(ahQ.trim()); });
  if (ahView === "search" && ahQ.trim()) searchItems(ahQ.trim());
  if (ahView === "up" && cmpMember()) upgradeRender();
}

// ===== 裝備升級推薦：ah-data/equip.json（拍賣場上裝備的部位、需求等級、屬性）＋角色目前裝備 =====
const EQ_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/equip.json";
let equipDb = null, equipTried = false;
async function loadEquip(){ if (equipTried) return equipDb; equipTried = true;
  try { const r = await fetch(EQ_URL, {cache:"no-cache"}); if (r.ok) equipDb = await r.json(); } catch(e) {} return equipDb; }
// 各職業屬性權重（粗估，只用來排序）
const UP_W = { 1:{力量:2,敏捷:1,耐力:0.8,dps:6,armor:0.02}, 2:{力量:1.5,智力:1,耐力:0.8,精神:0.3,dps:4,armor:0.02}, 3:{敏捷:2,智力:0.4,耐力:0.8,力量:0.2,dps:4,armor:0.01},
  4:{敏捷:2,力量:1,耐力:0.8,dps:6,armor:0.01}, 5:{智力:1.5,精神:1.2,耐力:0.8,dps:2,armor:0.005}, 7:{智力:1.2,力量:1,敏捷:0.5,耐力:0.8,精神:0.5,dps:3,armor:0.01},
  8:{智力:2,精神:0.6,耐力:0.8,dps:2,armor:0.005}, 9:{智力:1.5,耐力:1,精神:0.6,dps:2,armor:0.005}, 11:{智力:1,敏捷:1,力量:1,耐力:0.8,精神:0.5,dps:2,armor:0.01} };
// 武器熟練（item_subclass）：0 單手斧 1 雙手斧 2 弓 3 槍 4 單手錘 5 雙手錘 6 長柄 7 單手劍 8 雙手劍 10 法杖 13 拳套 15 匕首 16 投擲 18 弩 19 魔杖
const UP_WEAP = { 1:[0,1,2,3,4,5,6,7,8,10,13,15,16,18], 2:[0,1,4,5,6,7,8], 3:[0,1,2,3,6,7,8,10,13,15,18], 4:[2,3,4,7,13,15,16,18], 5:[4,10,15,19], 7:[0,1,4,5,10,13,15], 8:[7,10,15,19], 9:[7,10,15,19], 11:[4,5,10,13,15] };
function upScore(m, st, armor, dps, slot){
  const w = UP_W[m.classId] || {耐力:1}; let v = 0;
  for (const [k,x] of Object.entries(st||{})) if (w[k]) v += w[k]*x;
  let dw = w.dps||0; if (m.classId===3) dw = slot==="RANGED" ? 4 : 1; if ([5,8,9].includes(m.classId) && slot!=="RANGED") dw = 0;
  return v + (armor||0)*(w.armor||0) + (dps||0)*dw;
}
const upCanUse = (m, e)=>{ const [inv, req, , ci, sc] = e;
  if ((req||0) > (m.level||1)) return false;
  if (ci === 4) { if (sc >= 1 && sc <= 4) return sc <= maxArmor(m); if (sc === 6) return [1,2,7].includes(m.classId); return true; }
  if (ci === 2) return (UP_WEAP[m.classId]||[]).includes(sc);
  return true; };
async function upgradeRender(){
  const m = cmpMember(), box = $("#upBody"); if (!m || !box) return;
  await loadEquip();
  if (!equipDb) { box.innerHTML = '<div class="empty">裝備資料下次整點更新後就會出現</div>'; return; }
  const price = new Map(); for (const [n, v] of Object.entries(ah.p||{})) price.set(v[3], [n, v[0], v[2]]);
  // 目前裝備的屬性（從暴雪說明框讀）
  const gear = (m.gear||[]).filter((g)=>g.id && SLOTS[g.slot] && g.slot!=="SHIRT" && g.slot!=="TABARD");
  const infos = await Promise.all(gear.map(async (g)=>(await fetchItemInfo(g.name, g.id)) || g.tip || null));
  if (cmpMember() !== m || ahView !== "up") return;
  const cur = {}; gear.forEach((g,i)=>{ const st = statsOf(infos[i]); const sv = {}; for (const k of ["力量","敏捷","耐力","智力","精神"]) if (st[k]) sv[k] = st[k];
    cur[g.slot] = { g, st, score: upScore(m, sv, st["護甲"], st["每秒傷害"], g.slot) }; });
  const bySlot = {};
  let known = 0;
  for (const [id, e] of Object.entries(equipDb)) {
    if (!Array.isArray(e) || !e[0]) continue; known++;
    const pr = price.get(+id); if (!pr) continue;
    if (upBudget && pr[1] > upBudget) continue;
    if (!upCanUse(m, e)) continue;
    const slots = (invSlots(e[0])||[]).filter((x)=>!(x==="OFF_HAND" && e[3]===2 && ![1,3,4].includes(m.classId))); if (!slots.length) continue;
    const sl = slots.reduce((a,b)=>((cur[b]?cur[b].score:0) < (cur[a]?cur[a].score:0) ? b : a), slots[0]);   // 戒指／飾品比較弱的那個
    let base = cur[sl] ? cur[sl].score : 0;
    if (String(e[0]).includes("2H") || e[0]==="TWOHWEAPON") base += cur.OFF_HAND ? cur.OFF_HAND.score : 0;
    const sc = upScore(m, e[5], e[6], e[7], sl), gain = sc - base;
    if (gain <= 0.5) continue;
    const key = SLOTS[sl]; (bySlot[key] = bySlot[key] || { sl, list: [] }).list.push({ id: +id, name: pr[0], low: pr[1], qty: pr[2], e, gain, perG: gain / Math.max(pr[1], 100) * 1e4 });
  }
  const order = Object.values(SLOTS).filter((v,i,a)=>a.indexOf(v)===i);
  const diff = (a, b)=>{ const ks = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k)=>["力量","敏捷","耐力","智力","精神","護甲","每秒傷害"].includes(k));
    return ks.map((k)=>{ const d = Math.round(((a[k]||0)-(b[k]||0))*10)/10; return d ? `<span class="${d>0?"up":"dn"}">${k} ${d>0?"+":""}${d}</span>` : ""; }).filter(Boolean).join(" "); };
  const html = order.filter((k)=>bySlot[k]).map((k)=>{ const { sl, list } = bySlot[k]; list.sort((a,b)=>b.gain-a.gain); const c = cur[sl];
    return `<div class="panel" style="padding:10px 12px;margin:0 0 8px"><h3 style="margin:0 0 4px">${esc(k)} <span class="meta">目前：${c ? esc(c.g.name) : "沒穿"}</span></h3>
      ${list.slice(0,3).map((x)=>{ const st = Object.assign({}, x.e[5]); if (x.e[6]) st["護甲"] = x.e[6]; if (x.e[7]) st["每秒傷害"] = x.e[7];
        return `<div class="ah-r"><span class="nm"><span class="it-link q${x.e[2]}"${itemAttr(x.name, x.id)}>${esc(x.name)}</span><span class="sub">${x.e[1]?`需要 ${x.e[1]} 級・`:""}掛 ${x.qty} 個　<span class="cmp-diff" style="display:inline">${diff(st, c ? c.st : {}) || ""}</span></span></span><span class="pr up">${money(x.low)}<small>最低價</small></span></div>`; }).join("")}</div>`; }).join("");
  box.innerHTML = (html || `<div class="empty">${upBudget?"這個預算內":"拍賣場上"}目前找不到比 ${esc(m.name)} 身上更好的裝備</div>`)
    + `<p class="help">裝備資料庫目前有 ${known.toLocaleString()} 件拍賣場裝備（每小時補齊新上架的）。只算基本屬性、護甲和武器 DPS，「擊中時」「裝備：」這類特效沒算進去。</p>`;
  loadWowheadTooltips();
}

// ===== 物品頁：點物品名稱，一次看拍賣場價格、走勢、公會裡誰會做、哪裡用得到 =====
const HIST_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/history.json";
let ahHist = null, histTried = false;
const HALL_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/histall.json";
let ahHistAll = null;
async function loadHist(){ if (histTried) return ahHist; histTried = true;
  await Promise.all([
    fetch(HIST_URL, {cache:"no-cache"}).then((r)=>r.ok?r.json():null).then((j)=>{ ahHist = j; }).catch(()=>{}),
    fetch(HALL_URL, {cache:"no-cache"}).then((r)=>r.ok?r.json():null).then((j)=>{ ahHistAll = j; }).catch(()=>{})]);
  return ahHist; }
// 某物品的每日市價：新的全物品走勢（用 ID）優先，沒有再用舊的（用名稱，從 12/13 起只記公會用得到的物品）
function itemHist(name, id){
  const byDay = new Map();
  if (ahHist) for (const [d, v] of Object.entries(ahHist)) if (v[name] != null) byDay.set(d, v[name]);
  if (ahHistAll && id && ahHistAll.m[id]) ahHistAll.dates.forEach((d, i)=>{ const v = ahHistAll.m[id][i]; if (v != null) byDay.set(d, v); });
  return [...byDay.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([d, p])=>({d, p}));
}
const itemAttr = (name, id)=>` data-item="${esc(name)}"${id?` data-iid2="${esc(id)}"`:""}`;
function itemUses(name){
  const out = [];
  const matsHas = (str)=>parseMats(str).some((m)=>m.name.replace(/\*$/,"")===name);
  for (const w of (writs && writs.writs) || []) {
    if (writItem(w) === name) out.push(`📋 交「工匠令狀：${esc(w.name)}」×${w.qty||1}，+${w.rep} 聲望`);
    else if (matsHas(w.mats)) out.push(`📋 做令狀成品「${esc(writItem(w))}」的材料`);
  }
  if (favor) {
    for (const list of Object.values(favor.crates||{})) for (const c of list) for (const fl of c.fills) if (matsHas(fl)) out.push(`📦 裝「遭攔截的木箱：${esc(c.name)}」（${esc(fl)}）`);
    for (const [prof, list] of Object.entries(favor.recipes||{})) for (const r of list) if (matsHas(r.mats)) out.push(`📜 ${esc(prof)}配方「${esc(r.zh)}」的材料`);
  }
  return out;
}
function priceChart(points){
  if (points.length < 2) return '<p class="help" style="margin:4px 0 0">走勢要累積兩天以上的價格才會出現。</p>';
  const big = Math.max(...points.map((x)=>x.p)) >= 10000, div = big ? 10000 : 100, unit = big ? "金" : "銀";
  const pts = points.map((x)=>({d: x.d, p: Math.round(x.p/div*100)/100, raw: x.p}));
  return lineChart(pts, "p", `近 30 天每日市價（${unit}）`, "#e8b84a", (p)=>money(p.raw));
}
// ===== 裝備比較：選一個公會角色，點開裝備時跟他身上同部位比 =====
let cmpKey = (()=>{ try { return localStorage.getItem("tb_cmp") || ""; } catch(e) { return ""; } })();
const INV_SLOTS = { HEAD:["HEAD"], NECK:["NECK"], SHOULDER:["SHOULDER"], BODY:["SHIRT"], CHEST:["CHEST"], ROBE:["CHEST"], WAIST:["WAIST"], LEGS:["LEGS"], FEET:["FEET"], WRIST:["WRIST"], HAND:["HANDS"],
  FINGER:["FINGER_1","FINGER_2"], TRINKET:["TRINKET_1","TRINKET_2"], CLOAK:["BACK"], WEAPON:["MAIN_HAND","OFF_HAND"], TWOHWEAPON:["MAIN_HAND"], WEAPONMAINHAND:["MAIN_HAND"],
  WEAPONOFFHAND:["OFF_HAND"], SHIELD:["OFF_HAND"], HOLDABLE:["OFF_HAND"], RANGED:["RANGED"], RANGEDRIGHT:["RANGED"], THROWN:["RANGED"], RELIC:["RANGED"], TABARD:["TABARD"] };
const invSlots = (inv)=>INV_SLOTS[String(inv||"").replace(/^2H/,"TWOH")] || null;
// 各職業最高能穿的護甲（40 級前後不同）
const ARMOR_RANK = { "布甲":1, "皮甲":2, "鎖甲":3, "鎧甲":4 };
function maxArmor(m){ const c = m.classId, lv = m.level||1;
  if (c===1||c===2) return lv>=40?4:3; if (c===3||c===7) return lv>=40?3:2; if (c===4||c===11) return 2; return 1; }
function cmpMember(){ return members.find((m)=>m.key===cmpKey) || null; }
function cmpSelectHtml(){
  const list = members.slice().sort((a,b)=>(b.level||0)-(a.level||0));
  return `<label class="cmp-sel">⚖️ 比較對象 <select id="cmpSel"><option value="">（不比較）</option>${list.map((m)=>`<option value="${esc(m.key)}"${m.key===cmpKey?" selected":""}>${esc(m.name)}・${m.level||"?"} 級 ${esc(cls(m)[0])}</option>`).join("")}</select></label>`;
}
// 從說明框文字抓出可比較的數值
function statsOf(it){
  const st = {};
  for (const l of (it && it.lines) || []) {
    const t = String(l.t).replace(/\s+/g,"");
    let m;
    if ((m = t.match(/^(\d+)點?護甲/))) st["護甲"] = (st["護甲"]||0) + +m[1];
    else if ((m = t.match(/每秒傷害([\d.]+)/))) st["每秒傷害"] = +m[1];
    else if ((m = t.match(/^([+-])(\d+)點?(力量|敏捷|耐力|智力|精神)/))) st[m[3]] = (st[m[3]]||0) + (m[1]==="-"?-1:1) * +m[2];
    else if ((m = t.match(/^([+-])(\d+)點?(.+抗性)$/))) st[m[3]] = (st[m[3]]||0) + (m[1]==="-"?-1:1) * +m[2];
  }
  return st;
}
const STAT_ORDER = ["每秒傷害","護甲","力量","敏捷","耐力","智力","精神"];
function diffHtml(a, b){
  const A = statsOf(a), B = statsOf(b);
  const keys = [...new Set([...Object.keys(A), ...Object.keys(B)])].sort((x,y)=>((STAT_ORDER.indexOf(x)+1)||99)-((STAT_ORDER.indexOf(y)+1)||99));
  const rows = keys.map((k)=>{ const d = Math.round(((A[k]||0)-(B[k]||0))*10)/10; if (!d) return ""; return `<span class="${d>0?"up":"dn"}">${esc(k)} ${d>0?"+":""}${d}</span>`; }).filter(Boolean);
  return rows.length ? `<div class="cmp-diff">${rows.join("")}</div>` : '<div class="cmp-diff"><span class="eq">基本屬性一樣</span></div>';
}
// 回傳 { tip: 取代上方說明框的左右對照（沒有比較時為 null）, html: 比較區塊 }
async function compareHtml(it){
  const m = cmpMember();
  if (!it || !it.inv || it.inv === "NON_EQUIP") return { tip: null, html: "" };
  const slots = invSlots(it.inv);
  const head = `<h3>跟目前裝備比較</h3>${cmpSelectHtml()}`;
  if (!slots) return { tip: null, html: head };
  if (!m) return { tip: null, html: head + '<p class="help">選一個角色，就能跟他身上同部位的裝備比較。</p>' };
  const notes = [];
  if (it.req && (m.level||0) < it.req) notes.push(`需要 ${it.req} 級，${esc(m.name)}目前 ${m.level} 級`);
  const ar = ARMOR_RANK[it.sub]; if (ar && ar > maxArmor(m) && it.cls === "護甲") notes.push(`${esc(cls(m)[0])}${(m.level||0)<40&&ar===maxArmor(m)+1&&[1,2,3,7].includes(m.classId)?"要到 40 級才能":"不能"}穿${esc(it.sub)}`);
  const worn = slots.map((sl)=>(m.gear||[]).find((g)=>g.slot===sl)).filter(Boolean);
  let tipCols = [], diffs = "";
  if (!worn.length) diffs = `<p class="help">${esc(m.name)}這個部位目前沒穿東西（或資料還沒同步）。</p>`;
  for (const g of worn) {
    if (String(g.id) === String(it.id)) { diffs += `<p class="help">${esc(m.name)}身上已經穿著這件了。</p>`; continue; }
    const w = (await fetchItemInfo(g.name, g.id)) || g.tip || null;
    const where = `${esc(m.name)}身上（${esc(SLOTS[g.slot]||g.slot)}）`;
    tipCols.push(`<div><div class="cmp-lab">${where}</div>${w ? tooltipHtml(w) : `<div class="it-tip"><div><div class="it-tn q${g.quality??1}">${esc(g.name)}</div><div class="it-tl">暴雪資料庫沒有這件的屬性</div></div></div>`}</div>`);
    if (w) diffs += `<div class="cmp-lab">換掉${worn.length>1?where:"身上那件"}之後</div>${diffHtml(it, w)}`;
  }
  const tip = tipCols.length ? `<div class="cmp-pair"><div><div class="cmp-lab">這件</div>${tooltipHtml(it)}</div>${tipCols.join("")}</div>` : null;
  return { tip, html: head + (notes.length ? `<div class="betanote">⚠ ${notes.join("；")}</div>` : "") + diffs
    + '<p class="help">只比基本屬性數字（護甲、五項屬性、抗性、武器每秒傷害），裝備特效請看說明框。身上裝備是角色上次登出時的狀態。</p>' };
}
document.addEventListener("change", (e)=>{
  if (e.target && e.target.id === "cmpSel") {
    cmpKey = e.target.value; try { localStorage.setItem("tb_cmp", cmpKey); } catch(_) {}
    const cur = $("#dlgItem").open && $("#itemBody").dataset.cur; if (cur) { const [n, i] = JSON.parse(cur); showItem(n, i); }
    if (ahView === "up") renderAh();
  }
  if (e.target && e.target.id === "upBudget") { upBudget = +e.target.value; renderAh(); }
});
const itemInfoCache = new Map();
async function fetchItemInfo(name, id){
  try {
    if (!id) { const j = await fetch("/api/bitem?q=" + encodeURIComponent(name)).then((r)=>r.json()); const hit = (j.results||[]).find((x)=>x.name===name); if (!hit) return null; id = hit.id; }
    if (itemInfoCache.has(id)) return itemInfoCache.get(id);
    const j = await fetch("/api/bitem?id=" + encodeURIComponent(id)).then((r)=>r.json());
    const it = j.ok ? j.item : null; itemInfoCache.set(id, it); return it;
  } catch(e) { return null; }
}
function tooltipHtml(it){
  if (!it) return "";
  const tone = {green:"g", bad:"r", gold:"y"};
  return `<div class="it-tip">${it.icon?`<img src="${esc(it.icon)}" alt="" width="40" height="40">`:""}<div>
    <div class="it-tn q${it.q}">${esc(it.name)}</div>
    ${it.level?`<div class="it-tl y">物品等級 ${esc(it.level)}</div>`:""}
    ${(it.lines||[]).map((l)=>`<div class="it-tl ${tone[l.tone]||""}">${esc(l.t)}</div>`).join("")}
    ${it.sell?`<div class="it-tl">賣給商人：${money(it.sell)}</div>`:""}
  </div></div>`;
}
// 暴雪物品資料庫沒有的物品（永恆版改過或新增的常見），改讀 wowf.io 的物品頁（api/item.js，CDN 快取 7 天）
const wowfCache = new Map();
async function wowfItem(id){
  if (wowfCache.has(id)) return wowfCache.get(id);
  let out = null;
  try { const j = await fetch("/api/item?id=" + encodeURIComponent(id)).then((r)=>r.ok?r.json():null);
    if (j && j.ok && (j.lines||[]).length) { const lines = j.lines.filter((l)=>!/^物品等級/.test(l));
      const lv = (j.lines.find((l)=>/^物品等級/.test(l))||"").replace(/\D+/g, "");
      out = { id: +id, name: j.name || ("物品 " + id), q: 2, level: lv ? +lv : null, lines: lines.map((t)=>({ t, tone: /^裝備：|^使用：|^擊中時/.test(t) ? "green" : null })).concat([{ t: "資料來源：wowf.io（暴雪資料庫沒有這樣東西）", tone: "gray" }]), fromWowf: true }; } } catch(e) {}
  wowfCache.set(id, out); return out;
}
// 搜尋框貼上物品編號或 Wowhead／wowf.io 連結：直接用編號查
const idFromQuery = (q)=>{ const m = String(q).match(/(?:item[=\/]|items\/)(\d{2,7})/) || String(q).match(/^\s*(\d{2,7})\s*$/); return m ? +m[1] : null; };
// ===== 怎麼做：全部配方目錄（ah-data/recipecat.json，暴雪官方，每週更新）＋需要技能（wowf.io）=====
const RCAT_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/recipecat.json";
let rcat = null, rcatTried = false;
async function loadRcat(){ if (rcatTried) return rcat; rcatTried = true;
  try { const r = await fetch(RCAT_URL, {cache:"no-cache"}); if (r.ok) rcat = await r.json(); } catch(e) {} return rcat; }
function craftHtml(id){
  const list = id && rcat && rcat.items && rcat.items[id]; if (!list || !list.length) return "";
  const sell = (()=>{ for (const v of Object.values((ah && ah.p) || {})) if (v[3] === +id) return v[1]; return null; })();
  setTimeout(()=>craftSkill(id), 0);
  return `<h3>怎麼做 <span class="meta">暴雪官方配方</span></h3>` + list.map(([prof, cat, rid, rname, mats, cq])=>{
    let total = 0, miss = 0;
    const rows = mats.map(([mid, mn, q])=>{ const p = (()=>{ for (const [n,v] of Object.entries((ah && ah.p) || {})) if (v[3] === mid) return v[1]; return ahPrice(mn); })();
      if (p == null) miss++; else total += p * q;
      return `<div class="tip-mat"><span class="it-link"${itemAttr(mn, mid)}>${esc(mn)} ×${q}</span><span class="pc">${p!=null?"≈ "+money(p*q):"—"}</span></div>`; }).join("");
    const per = cq > 1 ? total / cq : total;
    return `<div class="g-promo" style="margin:0 0 8px"><h4>${esc(prof)} <span class="meta" style="font-weight:400">${esc(cat)}${cq>1?`・一次做 ${cq} 個`:""}</span> <span class="craft-skill meta" data-rid="${rid}"></span></h4>${rows}
      ${total?`<div class="tip-mat tot"><span>材料合計${miss?"（有些沒價格，多半是商人賣的）":""}</span><span class="pc">≈ ${money(total)}${cq>1?`（每個 ${money(Math.round(per))}）`:""}</span></div>`:""}
      ${total && sell && !miss ? `<p class="help" style="margin:4px 0 0">${per < sell*0.95 ? `👍 自己做比較便宜：每個省約 ${money(Math.round(sell*0.95 - per))}（拍賣場市價扣 5% 手續費比較）` : `直接買比較划算：拍賣場市價 ${money(sell)}`}</p>` : ""}</div>`; }).join("");
}
async function craftSkill(id){
  const w = await fetch("/api/item?v=3&id=" + encodeURIComponent(id)).then((r)=>r.ok?r.json():null).catch(()=>null);
  if (!w || !w.craft) return;
  for (const el of document.querySelectorAll("#itemBody .craft-skill")) el.textContent = `・需要${w.craft.prof} ${w.craft.skill} 點`;
}
async function showItem(name, id){
  const dlg = $("#dlgItem"), box = $("#itemBody");
  const infoP = fetchItemInfo(name, id);
  await Promise.all([loadAh(), loadRec(), loadHist(), loadMats(), loadRcat(),
    favor ? null : fetch("data/favor.json").then((r)=>r.json()).then((j)=>{ favor = favor || j; }).catch(()=>{}),
    writs ? null : fetch("data/writs.json").then((r)=>r.json()).then((j)=>{ writs = writs || j; }).catch(()=>{})]);
  const p = ah && ah.p[name];
  id = id || (p && p[3]) || null;
  // 公會裡誰會做：配方對照表裡成品是這個物品（或配方名稱相同）的人
  const who = [];
  for (const m of members) for (const [prof, list] of Object.entries(m.recipes||{})) for (const k of list) {
    const r = recInfo(k);
    if ((id && r.item === +id) || r.zh === name) { if (!who.some((x)=>x.m.key===m.key)) who.push({m, prof}); break; }
  }
  const q = (()=>{ for (const v of Object.values(recMap||{})) if (v && (v[1] === +id || v[0] === name)) return v[2]; return 1; })();
  const hist = itemHist(name, id);
  const uses = itemUses(name);
  box.innerHTML = `<div class="dlg-head"><div><div class="name q${q}" style="font-size:18px">${esc(name)}</div>
      <div class="meta">${id?`物品 ID ${esc(id)}・<a href="https://www.wowhead.com/forever/tw/item=${encodeURIComponent(id)}" target="_blank" rel="noopener">在 Wowhead 看完整資料 ↗</a>`:"拍賣場上沒有掛單"}</div></div>
      <button class="x" data-close>✕</button></div>
    <div class="dlg-body">
      <div id="itTip"><p class="help">讀取物品說明…</p></div>
      <div id="itCmp"></div>
      ${(()=>{ const mi = matInfo(name); return mi ? `<h3>怎麼取得 <span class="meta">${esc(mi.group)}</span></h3><p style="margin:0 0 4px">${esc(mi.levels)}</p><p style="margin:0 0 4px">📍 ${esc(mi.where)}</p><p class="help" style="margin:0 0 8px">${esc(mi.how)}</p>` : ""; })()}
      <h3>拍賣場 <span class="meta">PvP 部落</span></h3>
      ${p ? `<div class="it-grid"><div><b>${money(p[1])}</b><span>市價</span></div><div><b>${money(p[0])}</b><span>最低價</span></div><div><b>${p[2].toLocaleString()}</b><span>掛單數量</span></div><div><b>${p[4]?money(p[4]):"—"}</b><span>商人收購</span></div></div>` : '<p class="help">現在拍賣場沒有人賣。</p>'}
      ${ah && p ? priceChart(hist) : ""}
      ${(()=>{ const wear = id ? members.filter((m)=>(m.gear||[]).some((g)=>String(g.id)===String(id))) : [];
        return wear.length ? `<h3>公會裡誰穿著</h3><div class="who-c">${wear.map((m)=>`<span data-open="${esc(m.key)}">${esc(m.name)}<small>（${m.level||"?"} 級 ${esc(cls(m)[0])}）</small></span>`).join("")}</div>` : ""; })()}
      ${craftHtml(id)}
      <h3>公會裡誰會做</h3>
      ${who.length ? `<div class="who-c">${who.map(({m,prof})=>`<span data-open="${esc(m.key)}">${esc(m.name)}<small>（${esc(prof)}）</small></span>`).join("")}</div>` : (!rcat ? '<p class="help">公會裡還沒有人學會，或這不是做得出來的東西。</p>' : id && rcat.items && rcat.items[id] ? '<p class="help">公會裡還沒有人學會這個配方。</p>' : '<p class="help">這不是做得出來的東西。</p>')}
      <h3>哪裡用得到</h3>
      ${uses.length ? `<ul class="it-uses">${uses.slice(0,12).map((u)=>`<li>${u}</li>`).join("")}</ul>${uses.length>12?`<p class="help">還有 ${uses.length-12} 處</p>`:""}` : '<p class="help">商人貢獻點的令狀、木箱、配方都用不到它。</p>'}
      <p class="help" style="margin-top:14px">${esc(ahNote())}</p>
    </div>`;
  if (!dlg.open) dlg.showModal();
  let it = await infoP; const tb = $("#itTip");
  if (!it && id) { for (const mm of members) { const g = (mm.gear||[]).find((x)=>String(x.id)===String(id) && x.tip); if (g) { it = g.tip; break; } } }   // 暴雪物品資料庫沒有的（永恆版新物品），用成員身上那件的資料
  if (!it && id) { const w = await wowfItem(id); if (w) { it = w; const hn = box.querySelector(".dlg-head .name"); if (hn && (!name || name === "?")) hn.textContent = w.name; } }   // 再查不到：用 wowf.io 的物品頁
  if (tb) tb.innerHTML = it ? tooltipHtml(it) : '<p class="help">暴雪資料庫還沒有這樣東西的詳細資料（永恆版新增的物品常見），可以點上方 Wowhead 連結查看。</p>';
  box.dataset.cur = JSON.stringify([name, (it && it.id) || id || null]);
  const cb = $("#itCmp"); if (cb && it) { const c = await compareHtml(it); cb.innerHTML = c.html; if (c.tip && tb) tb.innerHTML = c.tip; }
  if (it && !id) { const m = box.querySelector(".dlg-head .meta"); if (m) m.innerHTML = `物品 ID ${esc(it.id)}・<a href="https://www.wowhead.com/forever/tw/item=${encodeURIComponent(it.id)}" target="_blank" rel="noopener">在 Wowhead 看完整資料 ↗</a>`; }
  const hq = box.querySelector(".dlg-head .name"); if (it && hq) hq.className = "name q" + it.q;
}
document.addEventListener("click", (e)=>{
  const it = e.target.closest("[data-item]"); if (!it || e.target.closest("a[href]")) return;
  e.preventDefault(); showItem(it.dataset.item, it.dataset.iid2);
});

// ===== 配方說明框（電腦：滑鼠移上去；手機：點一下從下方滑出）=====
const canHover = (()=>{ try { return matchMedia("(hover: hover) and (pointer: fine)").matches; } catch(e) { return false; } })();
function writTipHtml(name){
  const w = writs && (writs.writs||[]).find((x)=>x.name===name); if (!w) return "";
  return `<div class="tip-t">工匠令狀：${esc(w.name)}</div><div class="tip-m">交 ${esc(writItem(w))} ×${w.qty||1}・+${w.rep} 聲望</div>
    ${w.prof?`<div class="tip-c q${w.quality??1}">${esc(writItem(w))}<span>${esc(w.prof)}${w.skill?" 技能約 "+Math.min(w.skill,300):""}</span></div>`:""}
    ${w.mats?`<div class="tip-h">材料（做${(w.qty||1)>1?" "+w.qty+" 個":"一次"}）</div><div class="tip-mats">${ah?matsHtml(w.mats, w.qty||1):esc(w.mats)}</div>`:'<div class="tip-h">材料整理中</div>'}
    ${ah?(()=>{ const c = writCost(w); return `<div class="tip-h">交一次的花費</div><div class="tip-mat"><span>直接買成品</span><span class="pc">${c.buy!=null?"≈ "+money(c.buy):"拍賣場沒有"}</span></div><div class="tip-mat"><span>自己做（買材料）</span><span class="pc">${c.make!=null?"≈ "+money(c.make):"材料價格不齊"}</span></div>`; })():""}
    ${ah?`<div class="tip-n">${esc(ahNote())}</div>`:""}
    ${w.quest?'<div class="tip-n">資料：MetaForge</div>':""}`;
}
function tipHtml(key){
  if (key && key.startsWith("writ:")) return writTipHtml(key.slice(5));
  if (!favor) return "";
  const [prof, en] = key.split("|");
  const r = (favor.recipes[prof]||[]).find((x)=>x.en===en); if (!r) return "";
  return `<div class="tip-t">${esc(r.zh)}</div><div class="tip-en">${esc(r.en)}</div>
    <div class="tip-m">需要${esc(prof)} ${r.skill}・${r.cost} 貢獻點・${r.rep==="無"?"不用聲望":esc(r.rep)}</div>
    ${r.creates?`<div class="tip-c q${r.creates.quality??1}">${esc(r.creates.name)}<span>${esc([r.creates.slot,r.creates.sub].filter(Boolean).join("・"))}</span></div>`:""}
    ${r.lines&&r.lines.length?`<div class="tip-lines">${r.lines.map((l)=>`<div class="${/^(裝備|使用|擊中時)/.test(l)||/^\+/.test(l)?"g":""}">${esc(l)}</div>`).join("")}</div>`:""}
    ${r.effect?`<div class="tip-e">${esc(r.effect)}</div>`:""}
    ${r.mats?`<div class="tip-h">材料</div><div class="tip-mats">${ah?matsHtml(r.mats):esc(r.mats)}</div>`:'<div class="tip-h">效果和材料整理中</div>'}
    ${ah&&r.creates&&ahPrice(r.creates.name)!=null?`<div class="tip-mat"><span>成品在拍賣場</span><span class="pc">≈ ${money(ahPrice(r.creates.name))}</span></div>`:""}
    ${(()=>{ const en = slugEn(r.en); const who = members.filter((m)=>m.recipes && (m.recipes[prof]||[]).some((n)=>slugEn(recEn(n))===en)).map((m)=>m.name); return who.length?`<div class="tip-h">公會裡已學會</div><div class="tip-who">${who.map((n)=>"📍 "+esc(n)).join("　")}</div>`:""; })()}
    ${r.note?`<div class="tip-n">⚠️ ${esc(r.note)}</div>`:""}
    ${r.mats&&/\*/.test(r.mats)?`<div class="tip-n">* Forever 新材料，中文名暫譯</div>`:""}
    ${r.slug?`<div class="tip-n">資料：MetaForge${ah?"・"+esc(ahNote()):""}</div>`:""}`;
}
function tipEl(){ let t = document.getElementById("tip"); if (!t) { t = document.createElement("div"); t.id = "tip"; t.setAttribute("role","tooltip"); document.body.appendChild(t); } return t; }
function hideTip(){ const t = document.getElementById("tip"); if (t) t.className = ""; }
document.addEventListener("mouseover", (e)=>{
  if (!canHover) return;
  const row = e.target.closest(".fv-r.has-tip, .wr-r.has-tip"); const t = tipEl();
  if (!row) { t.className = ""; return; }
  t.innerHTML = tipHtml(row.dataset.tip || ("writ:" + row.dataset.wtip)); t.className = "show float";
  const b = row.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
  // 優先放在列的右邊；右邊放不下就放在列的正下方（不蓋住價格）
  let x = b.right + 10, y = b.top;
  if (x + w > innerWidth - 8) { x = Math.min(b.left + 90, innerWidth - w - 8); y = b.bottom + 4; if (y + h > innerHeight - 8) y = b.top - h - 4; }
  if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8);
  if (y < 8) y = 8;
  t.style.left = x + "px"; t.style.top = y + "px";
});
document.addEventListener("click", (e)=>{
  if (canHover) return;
  const t = tipEl();
  const row = e.target.closest(".fv-r.has-tip, .wr-r.has-tip");
  if (row) { t.innerHTML = '<div class="tip-grab"></div>' + tipHtml(row.dataset.tip || ("writ:" + row.dataset.wtip)); t.style.left = ""; t.style.top = ""; t.className = "show sheet"; e.stopPropagation(); return; }
  if (!e.target.closest("#tip") || e.target.closest(".tip-grab")) hideTip();
}, true);

// ===== 分頁 =====
let history = { chars: {} }, currentTab = "members";
function setTab(t){
  currentTab = t;
  for (const b of document.querySelectorAll("[data-tab]")) b.classList.toggle("on", b.dataset.tab === t);
  for (const p of document.querySelectorAll("[data-pane]")) p.hidden = p.dataset.pane !== t;
  renderExtras();
}
function renderExtras(){
  if (currentTab === "profs") renderProfs();
  else if (currentTab === "feed") renderFeed();
  else if (currentTab === "ranks") renderRanks();
  else if (currentTab === "orders") loadOrders();
  else if (currentTab === "guides") renderGuides();
  else if (currentTab === "favor") renderFavor();
  else if (currentTab === "ah") renderAh();
}
const nameCell = (m)=>{ const [,color]=cls(m); return `<span class="link" data-open="${esc(m.key)}" style="color:${color}">${esc(m.name)}</span>${!m._isMain?` <span class="meta">（${esc(m.player || m._mainName)} 的小號）</span>`:""}`; };

// ===== 委託單（由 LINE 機器人建立） =====
const ST = { open: "待接單", doing: "製作中", done: "已完成", cancelled: "已取消" };
async function loadOrders(){
  const box = $("#ordersBody");
  if (!box.innerHTML) box.innerHTML = '<div class="empty">載入中…</div>';
  let j;
  try { const r = await fetch("/api/orders", {cache:"no-store"}); j = await r.json(); if (!j.ok) throw new Error(j.error || "讀取失敗"); }
  catch(e){ box.innerHTML = `<div class="empty">讀不到委託單：${esc(e.message)}</div>`; return; }
  if (!j.configured){ box.innerHTML = '<div class="panel"><h2>委託單尚未啟用</h2><p class="help">完成 LINE 機器人與資料庫設定後，大家在 LINE 群組打「!下單 附魔 胸甲耐力+4」就會出現在這裡。</p></div>'; return; }
  const row = (o)=>`<tr><td class="n" style="text-align:left;width:40px">#${o.id}</td><td><b>【${esc(o.prof)}】</b>${esc(o.item)}<div class="meta">下單 ${esc(o.requesterName||"")}${o.assigneeName?" · 接單 "+esc(o.assigneeName):""} · ${esc(ago(o.updatedAt))}</div></td><td class="n"><span class="st ${esc(o.status)}">${esc(ST[o.status]||o.status)}</span></td></tr>`;
  const group = (title, list, empty)=>`<div class="panel"><h2>${title} <span class="meta">· ${list.length}</span></h2>${list.length?`<table>${list.map(row).join("")}</table>`:`<p class="help">${empty}</p>`}</div>`;
  const os = j.orders || [];
  box.innerHTML = group("待接單", os.filter((o)=>o.status==="open"), "沒有待接的委託")
    + group("製作中", os.filter((o)=>o.status==="doing"), "沒有製作中的委託")
    + group("最近完成", os.filter((o)=>o.status==="done").slice(0,20), "還沒有完成的委託")
    + '<p class="help">在 LINE 群組打「!說明」查看所有指令。</p>';
}

// 專業長條：全部以同一把尺（最高上限 300）計算，淡色底條標出目前階段上限
const PROF_CAP = 300;
const profBar = (skill, max)=>{
  const cap = Math.max(PROF_CAP, max||0), pct = (v)=>Math.max(0, Math.min(100, (v||0)/cap*100));
  return `<div class="mini" title="${esc(skill)}/${esc(max)}（最高 ${cap}）"><div class="tier" style="width:${pct(max)}%"></div><div class="fill" style="width:${pct(skill)}%"></div></div>`;
};
// ===== 專業技能名冊 =====
const SECONDARY = new Set(["烹飪","急救","釣魚","Cooking","First Aid","Fishing"]);
// 成員詳細頁：會的配方（每個專業一列，點了才展開；依部位／類型分組）
function recipesHtml(m){
  if (!m.recipes || !Object.keys(m.recipes).length) return "";
  const profs = m.professions || [];
  const isSec = (n)=>{ const p = profs.find((x)=>x.name===n); return p ? p.secondary : SECONDARY.has(n); };
  const block = (title, names)=>{
    const list = names.flatMap((n)=>(m.recipes[n]||[]).map((k)=>Object.assign(recInfo(k), {prof:n})));
    if (!list.length) return "";
    const groups = {};
    for (const r of list) (groups[r.group] = groups[r.group] || []).push(r);
    const order = Object.keys(groups).sort((a,b)=>(a==="其他")-(b==="其他") || groups[b].length-groups[a].length);
    return `<details class="rec"><summary><span>${title}</span><span class="meta">${list.length} 個</span></summary>
      ${order.map((g)=>`<div class="rec-g">${esc(g)}</div><div class="rec-c">${groups[g].sort((a,b)=>(a.zh||a.en).localeCompare(b.zh||b.en,"zh-Hant")).map((r)=>`<span class="q${r.q}"${r.zh?itemAttr(r.zh, r.item):""}>${recLabel(r)}</span>`).join("")}</div>`).join("")}</details>`;
  };
  const prim = Object.keys(m.recipes).filter((n)=>!isSec(n));
  const sec = Object.keys(m.recipes).filter((n)=>isSec(n));
  const sk = (n)=>{ const p = profs.find((x)=>x.name===n); return p ? ` ${p.skill}/${p.max}` : ""; };
  return `<h3>會的配方 <span class="meta">點專業展開</span></h3>${prim.map((n)=>block(esc(n)+sk(n), [n])).join("")}${sec.length?block(sec.map(esc).join("・"), sec):""}`;
}

let whoQ = "";
function whoHtml(){
  const q = whoQ.trim().toLowerCase();
  let html = `<div class="panel"><h2>🔍 誰會做？</h2><input class="fv-search" id="whoQ" placeholder="輸入想做的東西，例如：火焰之油、長靴、繃帶" value="${esc(whoQ)}">`;
  if (!q) return html + `<p class="help" style="margin:0">依暴雪官方的已學配方。角色要登出遊戲後才會更新。</p></div>`;
  const idx = new Map();
  for (const m of members) for (const [prof, list] of Object.entries(m.recipes||{})) for (const k of list) {
    const r = recInfo(k); const key = r.id != null ? "i"+r.id : "e"+r.en;
    if (!idx.has(key)) idx.set(key, Object.assign(r, {prof, who: []}));
    const e = idx.get(key); if (!e.who.some((x)=>x.key===m.key)) e.who.push(m);
  }
  const hit = [...idx.values()].filter((r)=>(r.zh||"").toLowerCase().includes(q) || (r.en||"").toLowerCase().includes(q))
    .sort((a,b)=>((b.zh||b.en).toLowerCase()===q)-((a.zh||a.en).toLowerCase()===q) || b.who.length-a.who.length);
  html += `<p class="help" style="margin:0 0 6px">找到 ${hit.length} 樣${hit.length>40?"，只列前 40 樣":""}</p>`;
  html += hit.slice(0,40).map((r)=>`<div class="who-r"><div class="who-h"><span class="q${r.q} it-link"${r.zh?itemAttr(r.zh, r.item):""}>${recLabel(r)}</span><span class="meta">${esc(r.prof)}</span></div>
    <div class="who-c">${r.who.map((m)=>`<span data-open="${esc(m.key)}">${esc(m.name)}${!m._isMain?`<small>（${esc(m.player||m._mainName||"")} 的小號）</small>`:""}</span>`).join("")}</div></div>`).join("") || '<div class="empty">公會裡還沒有人會做，或是名稱打法不一樣（中英文都可以搜）</div>';
  return html + `</div>`;
}
// ===== 🎁 配方送給誰：倉庫收到配方時，找出公會裡最適合學的人 =====
let giftQ = "", giftRid = null, giftSkill = {};
const giftStrip = (s)=>String(s||"").trim().replace(/^(配方|圖樣|設計圖|公式|食譜|手冊|卷軸)\s*[:：]\s*/, "");
function giftFind(q){
  q = giftStrip(q).toLowerCase(); if (!q || !rcat || !rcat.items) return [];
  const out = [];
  for (const [iid, list] of Object.entries(rcat.items)) for (const [prof, cat, rid, rname] of list)
    if (String(rname).toLowerCase().includes(q)) out.push({ iid, prof, cat, rid, name: rname, exact: String(rname).toLowerCase() === q });
  return out.sort((a,b)=> (b.exact - a.exact) || a.name.length - b.name.length).slice(0, 8);
}
function giftHtml(){
  if (!rcatTried) { loadRcat().then(()=>{ if (currentTab === "profs") renderProfs(); }); }
  const hits = giftFind(giftQ);
  const pick = giftRid === -1 ? null : hits.find((h)=>h.rid === giftRid) || (hits.length === 1 || (hits[0] && hits[0].exact) ? hits[0] : null);
  let body = "";
  if (giftQ && !rcat) body = '<div class="empty">配方目錄讀取中…</div>';
  else if (giftQ && !hits.length) body = '<div class="empty">找不到這個配方，換個關鍵字試試（例如「無敵藥水」）。</div>';
  else if (!pick && hits.length) body = `<div class="fv-filter">${hits.map((h)=>`<button data-gift="${h.rid}">${esc(h.name)}<span class="meta">・${esc(h.prof)}</span></button>`).join("")}</div>`;
  if (pick) {
    const need = giftSkill[pick.iid];
    if (need === undefined) { giftSkill[pick.iid] = null; fetch("/api/item?v=3&id=" + pick.iid).then((r)=>r.ok?r.json():null).catch(()=>null).then((w)=>{ giftSkill[pick.iid] = (w && w.craft && w.craft.skill) || 0; if (currentTab === "profs") renderProfs(); }); }
    const rows = [];
    for (const m of members) for (const p of m.professions||[]) {
      if (p.name !== pick.prof) continue;
      const known = ((m.recipes||{})[pick.prof] || []).some((k)=>recId(k) === pick.rid);
      rows.push({ m, p, known });
    }
    const req = need || 0;
    const groups = [
      ["✅ 現在就能學", rows.filter((r)=>!r.known && req && r.p.skill >= req)],
      ["⏳ 快可以學（差 25 點內）", rows.filter((r)=>!r.known && req && r.p.skill < req && req - r.p.skill <= 25)],
      ["🌱 還要再衝一陣子", rows.filter((r)=>!r.known && (!req || req - r.p.skill > 25))],
      ["👌 已經會了", rows.filter((r)=>r.known)],
    ];
    const line = (r)=>`<tr><td class="pname">${nameCell(r.m)}</td><td>${profBar(r.p.skill, r.p.max)}</td><td class="n">${r.p.skill}/${r.p.max}${req && !r.known && r.p.skill < req ? `<span class="meta"> 差 ${req - r.p.skill}</span>` : ""}</td></tr>`;
    body = `<p style="margin:6px 0"><b>${esc(pick.name)}</b> <span class="meta">${esc(pick.prof)}・${esc(pick.cat)}・${need === null || need === undefined ? "查詢需要技能中…" : need ? `需要 ${need} 點` : "查不到需要的技能點數"}</span>${hits.length > 1 ? ` <span class="link" data-gift="0">換一個</span>` : ""}</p>
      ${rows.length ? groups.filter(([,g])=>g.length).map(([t,g])=>`<h4 style="margin:10px 0 4px">${t}</h4><table class="ptable"><colgroup><col class="c-name"><col><col class="c-num"></colgroup>${g.sort((a,b)=>b.p.skill-a.p.skill).map(line).join("")}</table>`).join("")
        : `<div class="empty">公會裡還沒有人學${esc(pick.prof)}。</div>`}
      <p class="help" style="margin-top:6px">專業點數和已學配方來自暴雪官方資料，角色登出遊戲後才會更新；小號也列出來，給誰由會長決定。</p>`;
  }
  return `<div class="panel"><h2>🎁 配方送給誰 <span class="meta">倉庫收到配方時用</span></h2>
    <input id="giftQ" class="search" placeholder="輸入配方名稱，例如：有限無敵藥水、配方：強效敏捷藥劑" value="${esc(giftQ)}">${body}</div>`;
}
document.addEventListener("click", (e)=>{ const b = e.target.closest("[data-gift]"); if (!b) return; giftRid = +b.dataset.gift || null; if (!giftRid) { giftRid = -1; } renderProfs(); });

function renderProfs(){
  tagPlayers();
  if (!recTried && members.some((m)=>m.recipes)) loadRec().then(()=>{ if (currentTab === "profs") renderProfs(); });
  const by = {};
  for (const m of members) for (const p of m.professions||[]) (by[p.name] = by[p.name] || {sec: p.secondary || SECONDARY.has(p.name), rows: []}).rows.push({m, p});
  const names = Object.keys(by).sort((a,b)=> (by[a].sec - by[b].sec) || (by[b].rows.length - by[a].rows.length));
  $("#profsBody").innerHTML = giftHtml() + (members.some((m)=>m.recipes) ? whoHtml() : "") + (names.length ? names.map((n)=>{
    const rows = by[n].rows.sort((a,b)=>(b.p.skill||0)-(a.p.skill||0));
    return `<div class="panel"><h2>${esc(n)}${by[n].sec?' <span class="meta">次要技能</span>':""} <span class="meta">· ${rows.length} 人</span></h2>
      <table class="ptable"><colgroup><col class="c-name"><col><col class="c-num"></colgroup>${rows.map(({m,p})=>`<tr><td class="pname">${nameCell(m)}</td><td>${profBar(p.skill, p.max)}</td><td class="n">${p.skill}/${p.max}</td></tr>`).join("")}</table></div>`;
  }).join("") : '<div class="empty">還沒有成員資料</div>');
  bindSearch("#whoQ", (v)=>{ whoQ = v; }, renderProfs);
  bindSearch("#giftQ", (v)=>{ giftQ = v; giftRid = null; }, renderProfs);
}

// ===== 📢 官方公告（魔獸世界台灣官網新聞，只列《永恆》相關；ah-data/news.json 每小時更新）=====
const NEWS_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/news.json";
let newsData = null, newsTried = false;
async function loadNews(){ if (newsTried) return newsData; newsTried = true;
  // 自動抓的官網公告＋會長手動貼的公告（data/news-manual.json，例如官網還沒翻譯的熱修正）
  const [auto, man] = await Promise.all([fetch(NEWS_URL, {cache:"no-cache"}).then((r)=>r.ok?r.json():null).catch(()=>null), fetch("data/news-manual.json", {cache:"no-cache"}).then((r)=>r.ok?r.json():null).catch(()=>null)]);
  const tid = (u)=>{ const m = String(u||"").match(/forums\.blizzard\.com\/.*\/t\/(?:[^/]+\/)?(\d+)/); return m ? m[1] : null; };
  const manIds = new Set(((man&&man.items)||[]).map((x)=>tid(x.url)).filter(Boolean));   // 會長整理過的藍帖，自動抓的英文版就不重複列
  const items = [...((auto&&auto.items)||[]).filter((x)=>!tid(x.url) || !manIds.has(tid(x.url))), ...((man&&man.items)||[])].sort((a,b)=>(b.updated||b.date||"").localeCompare(a.updated||a.date||""));
  newsData = items.length ? { items } : null; return newsData; }
const md = (d)=> d ? `${+d.slice(5,7)}/${+d.slice(8,10)}` : "—";
function newsHtml(){
  if (!newsTried) { loadNews().then(()=>{ if (newsData && currentTab === "feed") renderFeed(); }); return ""; }
  const list = (newsData && newsData.items || []).slice(0, 8); if (!list.length) return "";
  const fresh = (iso)=> iso && Date.now() - Date.parse(iso) < 48 * 3600e3;
  const row = (x)=>`<div class="nw-r"><span class="nw-t">${esc(ago(Date.parse(x.updated||x.date)))}</span><div class="nw-b">${x.url?`<a class="nw-a" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`:`<b class="nw-a">${esc(x.title)}</b>`}${fresh(x.updated||x.date)?` <span class="lg-pt" style="color:#e55;border-color:#e55">${x.updated?"更新":"新"}</span>`:""}${x.en?` <span class="lg-pt" style="color:var(--muted);border-color:var(--line)">英文藍帖</span>`:""}${x.desc?`<div class="nw-d"${x.body?' style="-webkit-line-clamp:3"':""}>${esc(x.desc)}</div>`:""}${x.body?`<details class="rec" style="margin-top:4px"><summary>看完整內容</summary><div class="nw-body">${esc(x.body)}</div>${x.src?`<p class="help" style="margin:4px 0 0">來源：${esc(x.src)}</p>`:""}</details>`:""}${x.enLatest && (!x.zhLatest || x.enLatest > x.zhLatest) ? `<div class="nw-d" style="color:var(--gold);-webkit-line-clamp:3">⚠️ 中文版只翻到 ${esc(md(x.zhLatest))}，最新的修正（${esc(md(x.enLatest))}）還沒翻譯：<a href="${esc(x.enUrl)}" target="_blank" rel="noopener" style="color:var(--gold);text-decoration:underline">看英文版 →</a></div>` : ""}</div></div>`;
  return `<div class="panel"><h2>📢 官方公告 <span class="meta">《魔獸世界：永恆》・暴雪台灣官網＋美服論壇藍帖</span></h2>${list.slice(0,3).map(row).join("")}
    ${list.length > 3 ? `<details class="rec"><summary>更早的公告（${list.length-3}）</summary>${list.slice(3).map(row).join("")}</details>` : ""}
    <p class="help" style="margin-top:6px">熱修正（Hotfixes）那篇暴雪會持續追加內容，標「更新」就是又有新的修正。點標題看原文。</p></div>`;
}
// ===== 最新成就動態 =====
// ===== 公會進出紀錄（ah-data 分支的 guildlog.json，每小時比對，保留 30 天）=====
const GLOG_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/guildlog.json";
let glog = null, glogTried = false;
async function loadGlog(){ if (glogTried) return glog; glogTried = true;
  try { const r = await fetch(GLOG_URL, {cache:"no-cache"}); if (r.ok) glog = await r.json(); } catch(e) {} return glog; }
const RANK_NAME = ["Black Parade（會長）", "Sugar daddy", "Avenger", "Guardian", "Power Ranger", "Rookie"];   // 遊戲裡的公會階級名稱（2026/12 會長設定）
const rankName = (n)=>RANK_NAME[n] || `階級 ${n}`;
// 會長規定：Rookie 加入滿 7 天可以升 Power Ranger（只是提醒，要會長／幹部在遊戲裡手動調整）
const ROOKIE = 5, PROMOTE_DAYS = 7;
const glogSlug = (m)=>String(m.key||"").split("/").pop().toLowerCase();
function rankInfo(m){
  if (!glog || !glog.roster) return null;
  const slug = glogSlug(m), r = glog.roster[slug];
  if (!r || r.rank == null) return null;
  const join = (glog.events||[]).filter((e)=>e.type==="join" && e.slug===slug).map((e)=>Date.parse(e.t)).sort((a,b)=>b-a)[0];
  // 進出紀錄只留 30 天、從 12/15 開始記；查不到加入時間就是更早加入的
  const days = join ? Math.floor((Date.now()-join)/86400e3) : null;
  return { rank: r.rank, name: rankName(r.rank), join, days, promote: r.rank === ROOKIE && (days == null || days >= PROMOTE_DAYS) };
}
function rankTag(m){
  const ri = rankInfo(m); if (!ri) return "";
  // 會長的 Black Parade：黑底白字（致敬 My Chemical Romance《The Black Parade》），滑鼠移上去才有彩蛋
  let t = ri.rank === 0
    ? ` <span class="tag bp egg" data-egg="Welcome to the Black Parade" tabindex="0">BLACK PARADE</span>`
    : ` <span class="tag rk" title="公會階級">${esc(RANK_NAME[ri.rank] ? RANK_NAME[ri.rank].replace("（會長）","") : ri.name)}</span>`;
  if (ri.rank === ROOKIE) t += ri.promote
    ? ` <span class="tag promote" title="加入已滿 ${PROMOTE_DAYS} 天，可以在遊戲裡升為 Power Ranger">⬆ 可升 Power Ranger</span>`
    : ` <span class="tag" title="加入滿 ${PROMOTE_DAYS} 天可升 Power Ranger">加入第 ${ri.days + 1} 天</span>`;
  return t;
}
function promoteHtml(){
  const list = members.filter((m)=>{ const ri = rankInfo(m); return ri && ri.promote; });
  if (!list.length) return "";
  return `<div class="panel" style="border-color:var(--gold)"><h2>⬆ 待升階提醒 <span class="meta">Rookie 加入滿 ${PROMOTE_DAYS} 天可升 Power Ranger</span></h2>
    <p style="margin:0">${list.map((m)=>{ const ri = rankInfo(m); return `<b>${esc(m.name)}</b>（${ri.days == null ? "加入超過 30 天" : "加入 " + ri.days + " 天"}）`; }).join("、")}</p>
    <p class="help" style="margin:6px 0 0">只是提醒，請會長或幹部在遊戲裡手動調整階級；調整後下一次比對（每小時）就會從這裡消失。</p></div>`;
}
function glogHtml(){
  if (!glog) return "";
  const ev = (glog.events||[]).slice().reverse();
  const fmt = (t)=>new Date(t).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
  const cn = (id)=>(CLASSES[id]||["",""])[0];
  const line = (e)=> e.type==="join" ? `<span class="gl-t join">加入</span><b>${esc(e.name)}</b> ${e.level||""} 級 ${esc(cn(e.cls))}`
    : e.type==="leave" ? `<span class="gl-t leave">離開</span><b>${esc(e.name)}</b> ${e.level||""} 級 ${esc(cn(e.cls))}`
    : `<span class="gl-t rank">階級</span><b>${esc(e.name)}</b> ${esc(rankName(e.from))} → ${esc(rankName(e.to))}`;
  return `<div class="panel"><h2>公會進出紀錄 <span class="meta">近 30 天・目前 ${glog.count||"?"} 人</span></h2>
    ${ev.length ? ev.slice(0,50).map((e)=>`<div class="gl-r"><span class="gl-d">${fmt(e.t)}</span>${line(e)}</div>`).join("") : '<p class="help" style="margin:0">從 12/15 開始記錄，還沒有人進出。</p>'}
    <p class="help" style="margin:8px 0 0">每小時比對一次暴雪官方的公會名單，時間是發現變動的時間（可能晚一小時內）。資料：Blizzard 官方 API，保留 30 天。</p></div>`;
}

function renderFeed(){
  tagPlayers();
  // 成就是帳號共用的：同一個玩家的大小號會拿到一樣的清單，所以同一玩家只算一次，
  // 再依成就名稱猜是哪個角色拿的（職業成就給該職業、專業成就給有該專業的角色，其他給大號）
  const PROF_WORD = { "鐵匠":"鍛造", "裁縫":"裁縫", "附魔":"附魔", "煉金":"鍊金術", "鍊金":"鍊金術", "製皮":"製皮", "工程":"工程學", "廚師":"烹飪", "烹飪":"烹飪", "急救":"急救", "釣魚":"釣魚", "採礦":"採礦", "草藥":"草藥學", "剝皮":"剝皮" };
  const groups = {};
  for (const m of members) (groups[m._player] = groups[m._player] || []).push(m);
  const seen = new Set(), items = [];
  for (const g of Object.values(groups)) {
    const main = g.find((m)=>m._isMain) || g[0];
    for (const m of g) for (const a of (m.achievements && m.achievements.recent) || []) {
      if (!a || !a.at) continue;
      const k = m._player + "|" + a.name + "|" + a.at; if (seen.has(k)) continue; seen.add(k);
      let who = null;
      if (g.length > 1) {
        who = g.find((x)=>a.name.includes(cls(x)[0]));
        if (!who) { const w = Object.keys(PROF_WORD).find((w)=>a.name.includes(w)); if (w) who = g.find((x)=>(x.professions||[]).some((p)=>p.name===PROF_WORD[w])); }
      }
      items.push({ m: who || (g.length > 1 ? main : m), a, shared: g.length > 1 && !who });
    }
  }
  items.sort((x,y)=>y.a.at - x.a.at);
  if (!glogTried) loadGlog().then(()=>{ if (currentTab === "feed") renderFeed(); });
  $("#feedBody").innerHTML = newsHtml() + promoteHtml() + glogHtml() + (items.length ? `<div class="panel"><h2>傳承挑戰動態</h2><table>${items.slice(0,40).map(({m,a})=>`<tr><td class="n" style="white-space:nowrap;text-align:left">${esc(ago(a.at))}</td><td>${nameCell(m)} 完成 <b style="color:var(--gold)">${esc(a.name)}</b></td></tr>`).join("")}</table>
    <p class="help">傳承挑戰（永恆版的成就）是<b>帳號共用</b>的，大小號會拿到同一份清單，所以同一個玩家只列一次：職業挑戰掛在該職業的角色、專業挑戰掛在有那個專業的角色，其他（例如探索）掛在大號。完整清單和進度看「永恆新系統」→「🏅 傳承挑戰」。資料：MetaForge，角色登出遊戲後才會更新。</p></div>` : '<div class="empty">還沒有傳承挑戰紀錄</div>');
}

// ===== 歷史：升級排行榜 =====
function taipeiDate(d){ return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).format(d); }
function seriesOf(m){
  // 歷史快照 + 目前即時資料（今天）
  const rows = ((history.chars||{})[m.key] || []).map((r)=>({d:r.d, lv:r.lv, il:r.il}));
  const today = taipeiDate(new Date());
  const live = {d: today, lv: m.level, il: m.itemLevel};
  const i = rows.findIndex((r)=>r.d === today); if (i >= 0) rows[i] = live; else rows.push(live);
  return rows.filter((r)=>r.lv != null).sort((a,b)=>a.d<b.d?-1:1);
}
function renderRanks(){
  tagPlayers();
  const days = +$("#rankDays").value || 7;
  const cutoff = taipeiDate(new Date(Date.now() - days*86400e3));
  const rows = [];
  let earliest = null;
  for (const m of members){
    const s = seriesOf(m); if (s.length < 2) continue;
    let base = null; for (const r of s) if (r.d <= cutoff) base = r;
    if (!base) base = s[0];
    const cur = s[s.length-1];
    if (base === cur) continue;
    if (!earliest || base.d < earliest) earliest = base.d;
    rows.push({m, base, cur, dLv: (cur.lv||0)-(base.lv||0), dIl: +(((cur.il||0)-(base.il||0)).toFixed(1))});
  }
  const board = (title, key, unit) => {
    const list = rows.filter((r)=>r[key] > 0).sort((a,b)=>b[key]-a[key] || (b.cur.lv||0)-(a.cur.lv||0)).slice(0,10);
    return `<div class="panel"><h2>${title}</h2>${list.length ? `<table>${list.map((r,i)=>`<tr><td class="n" style="width:28px;text-align:left;color:${i<3?"var(--gold)":"var(--muted)"}">${i+1}</td><td>${nameCell(r.m)}</td><td class="n">${key==="dLv"?`${r.base.lv} → ${r.cur.lv}`:`${r.base.il} → ${r.cur.il}`}</td><td class="n" style="color:var(--green);width:64px">+${r[key]} ${unit}</td></tr>`).join("")}</table>` : '<p class="help">這段期間還沒有人有進展。</p>'}</div>`;
  };
  const nHist = Object.keys(history.chars||{}).length;
  $("#ranksBody").innerHTML = mountHtml() + (nHist ? "" : '<p class="help">歷史資料從第一次每日快照開始累積（每天台灣時間清晨 4 點），之後就會出現排名。</p>')
    + board("升級排行","dLv","級") + board("裝等提升","dIl","")
    + (earliest && earliest > cutoff ? `<p class="help">歷史資料最早到 ${esc(earliest)}，排名以這天為起點計算。</p>` : "")
    + funBoardsHtml(days);
  if (!funTried) loadFun().then(()=>{ if (document.querySelector('[data-pane="ranks"]:not([hidden])')) renderRanks(); });
}

// ===== 趣味排行（暴雪官方統計，ah-data/funhist.json 每天一筆，保留 30 天）=====
const FUN_URL = "https://raw.githubusercontent.com/s941258/guild-dashboard/ah-data/funhist.json";
let funHist = null, funTried = false;
async function loadFun(){ if (funTried) return funHist; funTried = true;
  try { const r = await fetch(FUN_URL, {cache:"no-cache"}); if (r.ok) funHist = await r.json(); } catch(e) {} return funHist; }
const slugOf = (m)=>String(m.key||"").split("/").pop().toLowerCase();
const FUN_BOARDS = [["⚔️ 榮譽擊殺",0,"殺",(m)=>m.bpvp&&m.bpvp.hk],["💀 被聯盟殺死",1,"次",(m)=>m.fun&&m.fun.pvpDeaths],["🗡️ 殺怪數",2,"隻",(m)=>m.fun&&m.fun.kills],["🏰 進地城",3,"次",(m)=>m.fun&&m.fun.dungeons],["👑 首領擊殺",4,"隻",(m)=>m.fun&&m.fun.bossKills]];
function funBoardsHtml(days){
  const dates = funHist ? Object.keys(funHist).sort() : [];
  const last = dates[dates.length-1], cut = taipeiDate(new Date(Date.now() - days*86400e3));
  let base = null; for (const d of dates) if (d <= cut) base = d; if (!base) base = dates[0];
  const period = last && base && last !== base;
  const out = FUN_BOARDS.map(([title, i, unit, cum])=>{
    let list;
    if (period) list = members.map((m)=>{ const a = funHist[base][slugOf(m)], b = funHist[last][slugOf(m)]; return a && b ? {m, v: (b[i]||0)-(a[i]||0)} : null; }).filter((x)=>x && x.v > 0);
    else list = members.map((m)=>({m, v: cum(m)||0})).filter((x)=>x.v > 0);
    list.sort((a,b)=>b.v-a.v); list = list.slice(0,10);
    return `<div class="panel"><h2>${title}${period?"":' <span class="meta">累計</span>'}</h2>${list.length ? `<table>${list.map((r,i)=>`<tr><td class="n" style="width:28px;text-align:left;color:${i<3?"var(--gold)":"var(--muted)"}">${i+1}</td><td>${nameCell(r.m)}</td><td class="n" style="color:${i===0&&title.includes("被聯盟")?"var(--red,#e66)":"var(--green)"};width:90px">${period?"+":""}${r.v.toLocaleString()} ${unit}</td></tr>`).join("")}</table>` : '<p class="help">這段期間還沒有紀錄。</p>'}</div>`;
  }).join("");
  const legB = (()=>{ if (!legacyCat) return ""; const rows = playerMains().map((m)=>({m, v: playerLegacy(m._player).pts})).filter((x)=>x.v>0).sort((a,b)=>b.v-a.v).slice(0,10);
    return `<div class="panel"><h2>🏅 傳承點數 <span class="meta">帳號共用，以玩家計</span></h2>${rows.length?`<table>${rows.map((r,i)=>`<tr data-legp="${esc(r.m._player)}" style="cursor:pointer"><td class="n" style="width:28px;text-align:left;color:${i<3?"var(--gold)":"var(--muted)"}">${i+1}</td><td>${nameCell(r.m)}</td><td class="n" style="color:var(--green);width:90px">${r.v} 點</td></tr>`).join("")}</table>`:'<p class="help">讀取中…</p>'}</div>`; })();
  if (!legacyTried) loadLegacy().then(()=>{ if (document.querySelector('[data-pane="ranks"]:not([hidden])')) renderRanks(); });
  return legB + `<h2 style="margin:22px 0 6px">趣味排行 <span class="meta">暴雪官方統計</span></h2><p class="help" style="margin:0 0 10px">${period?`${esc(base)} 到 ${esc(last)} 之間的增加量（每天記一筆，最多保留 30 天）。`:"目前顯示的是<b>累計總數</b>；每日紀錄從今天開始累積，明天起就能看「這段期間」的排行。"}「被聯盟殺死」是死於敵對陣營玩家的次數。</p>` + out;
}

// ===== 買馬進度：40 級學騎術（100 金，附第一隻坐騎）=====
function mountHtml(){
  const list = members.filter((m)=>m.mounts).sort((a,b)=>(b.mounts.length?1:0)-(a.mounts.length?1:0) || (b.level||0)-(a.level||0));
  if (!list.length) return "";
  const L = (m)=>m.level||0; const has = list.filter((m)=>L(m)>=40 && m.mounts.length), ready = list.filter((m)=>L(m)>=40 && !m.mounts.length), soon = list.filter((m)=>L(m)<40);
  const chip = (m, extra)=>{ const [,color]=cls(m); return `<span data-open="${esc(m.key)}" style="cursor:pointer"><b style="color:${color};font-weight:600">${esc(m.name)}</b><small>（${m.level||"?"} 級${extra?"・"+extra:""}${!m._isMain?"・小號":""}）</small></span>`; };
  const grp = (t, arr, f)=> arr.length ? `<div style="margin:6px 0 2px"><b>${t}</b> <span class="meta">${arr.length} 人</span></div><div class="who-c">${arr.map(f).join("")}</div>` : "";
  return `<div class="panel"><h2>🐎 買馬進度</h2>
    <p class="help" style="margin:0 0 4px">40 級到種族的騎術訓練師學初級騎術（100 金），會附第一隻坐騎。坐騎收藏是帳號共用的，所以只看 40 級以上的角色。存錢方法看「拍賣場／物品查詢」的熱銷榜和做了賣最賺。</p>
    ${grp("🎉 可以學了！", ready, (m)=>chip(m))}${grp("✅ 已經有坐騎", has, (m)=>chip(m, esc(m.mounts[0])))}${grp("🏃 還沒 40 級", soon.sort((a,b)=>(b.level||0)-(a.level||0)), (m)=>chip(m, `差 ${40-(m.level||0)} 級`))}</div>`;
}

// ===== 角色詳情：天賦比較 =====
function decodeBuild(build, trees){
  return String(build).split("-").map((s,i)=>((trees[i]||{}).talents||[]).map((t,j)=>+(s[j]||0)));
}
function talentCompare(m, pick){
  const trees = m.talentTrees || [], pops = m.popular || [];
  if (!trees.length || !pops.length) return "";
  const spentBy = trees.map((t)=>t.talents.reduce((a,x)=>a+(x.rank||0),0));
  const spent = spentBy.reduce((a,b)=>a+b,0);
  const mainTree = trees[spentBy.indexOf(Math.max(...spentBy))].name;
  let idx = pick != null ? pick : pops.findIndex((p)=>p.name === mainTree); if (idx < 0) idx = 0;
  const pop = decodeBuild(pops[idx].build, trees);
  const avail = Math.max(0, (m.level||0) - 9);
  let match = 0; const next = [];
  const rowsHtml = trees.map((t,ti)=>{
    const lines = t.talents.map((x,j)=>({x, p: pop[ti][j]||0})).filter((r)=>r.x.rank || r.p);
    for (const r of lines){ match += Math.min(r.x.rank, r.p); if (r.x.rank < r.p) next.push({tree:t.name, ...r}); }
    if (!lines.length) return "";
    return `<tr><td colspan="3" class="meta" style="padding-top:10px">${esc(t.name)}（你 ${spentBy[ti]} 點／熱門 ${pop[ti].reduce((a,b)=>a+b,0)} 點）</td></tr>` + lines.map((r)=>{
      const st = r.x.rank === r.p ? ["相同","var(--green)"] : r.x.rank > r.p ? ["你多點","var(--gold)"] : r.x.rank ? ["還差","var(--muted)"] : ["沒點","var(--muted)"];
      return `<tr><td>${esc(r.x.name)}</td><td class="n">${r.x.rank}/${r.p}</td><td class="n" style="color:${st[1]};width:56px">${st[0]}</td></tr>`;
    }).join("");
  }).join("");
  // 先建議熱門配點主系的天賦，再依層數由淺到深
  next.sort((a,b)=>((a.tree===pops[idx].name)?0:1)-((b.tree===pops[idx].name)?0:1) || a.x.tier-b.x.tier);
  const sel = `<select id="popPick">${pops.map((p,i)=>`<option value="${i}" ${i===idx?"selected":""}>${esc(p.name)} 熱門配點</option>`).join("")}</select>`;
  return `<div class="row" style="margin:4px 0 8px">${sel}</div>
    <div class="grid2"><div><span>已用點數</span><span>${spent} / ${avail}</span></div><div><span>和熱門配點相同</span><span>${match} 點</span></div></div>
    ${next.length ? `<p style="margin:10px 0 4px">下一步可以考慮：${next.slice(0,3).map((r)=>`<span class="tag">${esc(r.x.name)}（${esc(r.tree)}）</span>`).join("")}</p>` : ""}
    <table>${rowsHtml}</table>
    <p class="help">熱門配點是 60 級的完整點法（51 點），等級還沒到時「還差」是正常的。</p>`;
}

// ===== 角色詳情：成長曲線（等級、裝等各一張，不用雙軸） =====
// 折線圖：滑鼠移到圖上（手機用點的）會跳出那一天的數值，加一條垂直參考線
function lineChart(points, key, label, color, fmt){
  const pts = points.filter((p)=>p[key] != null);
  if (pts.length < 2) return "";
  const W = Math.max(260, Math.min(680, (($("#dlgDetail")||{}).clientWidth || 360) - 40)), H = 120, L = 34, R = 10, T = 12, B = 22;
  const vals = pts.map((p)=>+p[key]); let lo = Math.min(...vals), hi = Math.max(...vals); if (hi === lo){ hi += 1; lo = Math.max(0, lo-1); }
  const t0 = Date.parse(pts[0].d), t1 = Date.parse(pts[pts.length-1].d), span = Math.max(1, t1 - t0);
  const x = (p)=> L + (Date.parse(p.d)-t0)/span*(W-L-R), y = (v)=> T + (1-(v-lo)/(hi-lo))*(H-T-B);
  const path = pts.map((p,i)=>`${i?"L":"M"}${x(p).toFixed(1)},${y(+p[key]).toFixed(1)}`).join("");
  const dots = pts.length <= 40 ? pts.map((p)=>`<circle cx="${x(p).toFixed(1)}" cy="${y(+p[key]).toFixed(1)}" r="4" fill="${color}" stroke="var(--panel)" stroke-width="2"/>`).join("") : "";
  const data = pts.map((p)=>[+x(p).toFixed(1), +y(+p[key]).toFixed(1), `${p.d.slice(5).replace("-","/")}　${fmt ? fmt(p) : p[key]}`]);
  return `<div class="meta" style="margin-top:8px">${label}</div>
  <div class="lc" data-pts="${esc(JSON.stringify(data))}" style="position:relative;width:${W}px;max-width:100%">
  <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}變化" style="display:block;touch-action:pan-y">
    <line x1="${L}" x2="${W-R}" y1="${y(lo)}" y2="${y(lo)}" stroke="#3d3324"/><line x1="${L}" x2="${W-R}" y1="${y(hi)}" y2="${y(hi)}" stroke="#2c2419" stroke-dasharray="3 3"/>
    <text x="${L-6}" y="${y(hi)+4}" text-anchor="end" fill="#a8997e" font-size="11">${esc(+hi.toFixed(1))}</text>
    <text x="${L-6}" y="${y(lo)+4}" text-anchor="end" fill="#a8997e" font-size="11">${esc(+lo.toFixed(1))}</text>
    <text x="${L}" y="${H-6}" fill="#a8997e" font-size="11">${esc(pts[0].d.slice(5))}</text>
    <text x="${W-R}" y="${H-6}" text-anchor="end" fill="#a8997e" font-size="11">${esc(pts[pts.length-1].d.slice(5))}</text>
    <line class="lc-x" x1="0" x2="0" y1="${T}" y2="${H-B}" stroke="#a8997e" stroke-dasharray="2 3" visibility="hidden"/>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}
    <circle class="lc-dot" r="6" fill="${color}" stroke="#fff" stroke-width="2" visibility="hidden"/>
  </svg><div class="lc-tip" hidden></div></div>`;
}
function lcMove(e){
  const box = e.target.closest && e.target.closest(".lc"); if (!box) return;
  const svg = box.querySelector("svg"), r = svg.getBoundingClientRect(), pts = JSON.parse(box.dataset.pts);
  const cx = ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) * (svg.viewBox.baseVal.width / r.width);
  let best = pts[0]; for (const p of pts) if (Math.abs(p[0]-cx) < Math.abs(best[0]-cx)) best = p;
  const ln = box.querySelector(".lc-x"), dot = box.querySelector(".lc-dot"), tip = box.querySelector(".lc-tip");
  ln.setAttribute("x1", best[0]); ln.setAttribute("x2", best[0]); ln.setAttribute("visibility", "visible");
  dot.setAttribute("cx", best[0]); dot.setAttribute("cy", best[1]); dot.setAttribute("visibility", "visible");
  tip.textContent = best[2]; tip.hidden = false;
  const k = r.width / svg.viewBox.baseVal.width, tw = tip.offsetWidth;
  tip.style.left = Math.max(0, Math.min(best[0]*k - tw/2, r.width - tw)) + "px"; tip.style.top = Math.max(0, best[1]*k - 34) + "px";
}
function lcHide(box){ if (!box) return; for (const c of box.querySelectorAll(".lc-x,.lc-dot")) c.setAttribute("visibility","hidden"); const t = box.querySelector(".lc-tip"); if (t) t.hidden = true; }
document.addEventListener("mousemove", lcMove);
document.addEventListener("touchstart", lcMove, { passive: true });
document.addEventListener("touchmove", lcMove, { passive: true });
document.addEventListener("mouseout", (e)=>{ const b = e.target.closest && e.target.closest(".lc"); if (b && !(e.relatedTarget && b.contains(e.relatedTarget))) lcHide(b); });
function growthHtml(m){
  const s = seriesOf(m);
  if (s.length < 2) return '<p class="help">每日快照累積兩天以上就會出現曲線。</p>';
  return lineChart(s, "lv", "等級", "#e8b84a", (p)=>`${p.lv} 級`) + lineChart(s, "il", "裝備等級", "#8788ee", (p)=>`裝等 ${p.il}`);
}

function readCache(){ try{ const v = JSON.parse(localStorage.getItem(CACHE_KEY)); if (v && Array.isArray(v.members)) return v; }catch(e){} return null; }
function writeCache(){ try{ localStorage.setItem(CACHE_KEY, JSON.stringify({members, at: Date.now()})); }catch(e){} }
function labelOf(url){ try{ return decodeURIComponent(new URL(url).pathname.split("/").pop()); }catch(e){ return url; } }

// 抓單一成員：失敗自動重試一次
async function fetchMember(entry){
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++){
    try{
      const r = await fetch("/api/member?u=" + encodeURIComponent(entry.url));
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || ("HTTP " + r.status));
      return Object.assign(j.member, { fetchedAt: j.fetchedAt });
    }catch(e){ lastErr = e; await new Promise((ok)=>setTimeout(ok, 800)); }
  }
  throw lastErr;
}
function slugKey(url){ try{ const parts = decodeURIComponent(new URL(url).pathname).split("/").filter(Boolean); return parts.slice(-2).join("/"); }catch(e){ return ""; } }

async function loadAll(){
  loading = true; $("#status").textContent = "正在從 MetaForge 讀取…"; $("#btnRefresh").disabled = true;
  let list;
  try{ const r = await fetch("/members.json", {cache:"no-store"}); list = await r.json(); }
  catch(e){ $("#status").textContent = "讀不到成員名單"; loading=false; $("#btnRefresh").disabled=false; render(); return; }
  try{ const h = await fetch("/data/history.json", {cache:"no-store"}); if (h.ok) history = await h.json(); }catch(e){}
  let roster = { chars: [] };
  try{ const r = await fetch("/data/roster.json", {cache:"no-store"}); if (r.ok) roster = await r.json(); }catch(e){}
  // 上次成功的資料（這次抓不到時先顯示）
  const prev = {};
  for (const m of members.concat((readCache() || {}).members || [])) if (m && m.pageUrl && !prev[m.pageUrl]) prev[m.pageUrl] = m;
  const results = [], errs = [];
  let i = 0, done = 0, stale = 0;
  const worker = async ()=>{
    while (i < list.length){
      const entry = list[i++];
      const extra = { note: entry.note || "", player: entry.player || "", main: entry.main === true, pageUrl: entry.url, title: entry.title || "", titleStyle: entry.titleStyle || "", pin: entry.pin === true };
      try{
        const got = await fetchMember(entry);
        // MetaForge 還沒同步到等級、職業時，用公會名單匯出的資料補上
        const fb = entry.fallback || {};
        if (got.level == null && fb.level) got.level = fb.level;
        if (!got.classId && fb.classId){ got.classId = fb.classId; got.className = fb.className; }
        results.push(Object.assign(got, extra));
      }catch(e){
        const old = prev[entry.url];
        const snap = (roster.chars || []).find((c)=>c.key === slugKey(entry.url));
        if (old){
          results.push(Object.assign({}, old, extra, { _stale: true })); stale++;
        } else if (snap){
          // 用每日快照的基本資料
          const EN = {Warrior:1,Paladin:2,Hunter:3,Rogue:4,Priest:5,Shaman:7,Mage:8,Warlock:9,Druid:11};
          results.push(Object.assign({ key: snap.key, name: snap.name, level: snap.level, className: snap.className, classId: snap.classId || EN[snap.className],
            itemLevel: snap.itemLevel, lastLogin: snap.lastLogin, raceId: snap.raceId, raceName: snap.raceName, realm: snap.realm,
            professions: (snap.profs||[]).map((p)=>({name:p.name, skill:p.skill, max:p.max, secondary:p.secondary})) }, extra, { _stale: true })); stale++;
        } else if (entry.fallback && entry.fallback.level){
          // 剛加入、等級很低（暴雪 10 級以下通常查不到、MetaForge 也還沒收錄）：先用公會名單的基本資料顯示
          const fb = entry.fallback, lab = labelOf(entry.url);
          results.push(Object.assign({ key: slugKey(entry.url), name: String(lab).split(/[-－ ]/)[0], level: fb.level, classId: fb.classId, className: fb.className, professions: [] }, extra, { _stale: true, _basic: true })); stale++;
        } else {
          errs.push({ url: entry.url, label: labelOf(entry.url), error: String(e.message || e) });
        }
      }
      done++; $("#status").textContent = `正在讀取 ${done}/${list.length}…`;
    }
  };
  await Promise.all(Array.from({length: Math.min(3, list.length)}, worker));
  members = results; failed = errs; loading = false; writeCache();
  renderExtras();
  $("#btnRefresh").disabled = false;
  $("#status").textContent = `${new Date().toLocaleTimeString("zh-TW",{hour12:false,hour:"2-digit",minute:"2-digit"})} 更新 · 共 ${list.length} 位`
    + (stale ? `，${stale} 位暫時讀不到、先顯示上次資料` : "") + (errs.length ? `，${errs.length} 位讀取失敗` : "");
  render();
}

document.addEventListener("click",(e)=>{
  const c = e.target.closest("[data-close]"); if (c) c.closest("dialog").close();
  const card = e.target.closest(".card[data-key]"); if (card) showDetail(card.dataset.key);
  const lk = e.target.closest("[data-open]"); if (lk) showDetail(lk.dataset.open);
  const tb = e.target.closest("[data-tab]"); if (tb) setTab(tb.dataset.tab);
  const gb = e.target.closest("[data-guide]"); if (gb) { guideKey = gb.dataset.guide; renderGuides(); }
  const fv = e.target.closest("[data-fv]"); if (fv) { favorView = fv.dataset.fv; favorQ = ""; renderFavor(); }
  const fp = e.target.closest("[data-fprof]"); if (fp) { favorProf = fp.dataset.fprof; favorQ = ""; favorRep = "全部"; renderFavor(); }
  const fr = e.target.closest("[data-frep]"); if (fr) { favorRep = fr.dataset.frep; renderFavor(); }
  const wp = e.target.closest("[data-wprof]"); if (wp) { writProf = wp.dataset.wprof; renderFavor(); }
  const wr = e.target.closest("[data-wrep]"); if (wr) { writRep = +wr.dataset.wrep; renderFavor(); }
  const av = e.target.closest("[data-ahv]"); if (av) { ahView = av.dataset.ahv; renderAh(); }
  const hw = e.target.closest("[data-hotw]"); if (hw) { hotWin = hw.dataset.hotw; renderAh(); }
  const hs = e.target.closest("[data-hots]"); if (hs) { hotSort = hs.dataset.hots; renderAh(); }
  const cr = e.target.closest("[data-crs]"); if (cr) { craftOnlySold = cr.dataset.crs === "1"; renderAh(); }
  const ad = e.target.closest("[data-arb]"); if (ad) { arbDir = ad.dataset.arb; renderAh(); }
  const ws = e.target.closest("[data-wsort]"); if (ws) { writSort = ws.dataset.wsort; renderFavor(); }
});
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click",(e)=>{ if(e.target===d) d.close(); });
$("#q").oninput = render; $("#fClass").onchange = render; $("#fMain").onchange = render; $("#sort").onchange = render;
$("#btnRefresh").onclick = loadAll;
$("#rankDays").onchange = renderRanks;
// 開著頁面時每 30 分鐘自動更新
setInterval(()=>{ if (!document.hidden) loadAll(); }, 30*60*1000);
const cached = readCache(); if (cached){ members = cached.members; loading = false; render(); $("#status").textContent = "顯示上次的資料，正在更新…"; }
render();
loadAll();
loadRec().then(()=>{ if (recMap && currentTab === "profs") renderProfs(); });
}

// ===== 伺服器狀態燈（暴雪官方，每 5 分鐘更新）=====
async function loadSrv(){
  const el = document.getElementById("srv"); if (!el) return;
  try { const r = await fetch("/api/status"); const j = await r.json(); const pvp = j.ok && (j.rulesets||[]).find((x)=>x.id===1);
    if (!pvp) { el.innerHTML = ""; return; }
    el.title = (j.rulesets||[]).map((x)=>`${x.name}：${x.status}`).join("、") + "（暴雪官方，約 2 分鐘更新）";
    el.innerHTML = `· <i style="background:${pvp.up?"var(--green)":"#e55"}"></i>PvP 伺服器${pvp.up?"正常":esc(pvp.status||"維護中")}`;
  } catch(e) {}
}
loadSrv(); setInterval(loadSrv, 300e3);


// 彩蛋提示：卡片有 overflow:hidden，所以提示框掛在 body 上；手機點一下標籤顯示 2.5 秒（不會打開成員詳情）
(function(){
  let tip = null, timer = null;
  const show = (el)=>{
    if (!tip){ tip = document.createElement("div"); tip.className = "egg-tip"; document.body.appendChild(tip); }
    tip.textContent = el.dataset.egg;
    const r = el.getBoundingClientRect();
    tip.style.left = (r.left + r.width/2 + window.scrollX) + "px";
    tip.style.top = (r.top + window.scrollY - 8) + "px";
    tip.classList.add("on");
  };
  const hide = ()=>{ if (tip) tip.classList.remove("on"); };
  document.addEventListener("mouseover",(e)=>{ const el = e.target.closest && e.target.closest("[data-egg]"); if (el) show(el); });
  document.addEventListener("mouseout",(e)=>{ const el = e.target.closest && e.target.closest("[data-egg]"); if (el) hide(); });
  document.addEventListener("focusin",(e)=>{ const el = e.target.closest && e.target.closest("[data-egg]"); if (el) show(el); });
  document.addEventListener("focusout",hide);
  document.addEventListener("click",(e)=>{ const el = e.target.closest && e.target.closest("[data-egg]"); if (!el) return; e.stopPropagation(); show(el); clearTimeout(timer); timer = setTimeout(hide, 2500); }, true);
})();
