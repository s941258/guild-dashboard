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

function render(){
  const players = tagPlayers(), now = Date.now();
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
  $("#cards").innerHTML = list.length ? list.map((m)=>{
    const [cn,color]=cls(m), online = m.lastLogin && now-m.lastLogin<86400e3;
    return `<div class="card${m._isMain?"":" is-alt"}" style="--cc:${color}" data-key="${esc(m.key)}">
      <div class="avatar" style="background:${color}22;border-color:${color};color:${color}">${esc(cn.slice(0,1))}</div>
      <div><div class="name" style="color:${color}">${esc(m.name)}${m.note?` <span class="tag">${esc(m.note)}</span>`:""}${!m._isMain?` <span class="tag alt">${esc(m.player || m._mainName)} 的小號</span>`:(m._alts?` <span class="tag">大號${m.player?" · "+esc(m.player):""}</span>`:"")}</div>
      <div class="meta">${esc(RACES[m.raceId]||m.raceName||"")} ${esc(cn)} · ${esc(m.realm||"")}</div>
      <div class="meta"><span class="dot" style="background:${online?"var(--green)":"#555"}"></span>${ago(m.lastLogin)} · 裝等 ${m.itemLevel ?? "—"}</div></div>
      <div class="lv">${m.level ?? "?"}<div class="meta" style="text-align:right">級</div></div></div>`;
  }).join("") : `<div class="empty">${n ? "沒有符合條件的成員" : (loading ? "載入中…" : "members.json 裡還沒有成員")}</div>`;
  $("#errors").innerHTML = failed.map((f)=>`<div class="card err"><div class="avatar">!</div><div><div class="name">${esc(f.label)}</div><div class="meta">${esc(f.error)}</div></div><a class="btn" href="${esc(f.url)}" target="_blank" rel="noopener">開啟</a></div>`).join("");
}


function showDetail(k){
  const m = members.find((x)=>x.key===k); if(!m) return;
  const [cn,color]=cls(m), st=m.stats||{}, t=m.totals||{};
  const gear = (m.gear||[]).map((g)=>`<tr><td style="color:var(--muted);white-space:nowrap">${esc(SLOTS[g.slot]||g.slot)}</td><td style="color:var(--q${g.quality??1})">${esc(g.name)}${g.enchants&&g.enchants.length?`<div class="meta" style="color:var(--q2)">${g.enchants.map(esc).join("、")}</div>`:""}</td><td class="n">${g.itemLevel??""}</td></tr>`).join("");
  const trees = Object.entries(m.trees||{}).map(([k,v])=>`${esc(k)} ${v}`).join(" / ");
  const tal = (m.talents||[]).map((x)=>`<span class="tag">${esc(x.name)} ${x.rank}</span>`).join("");
  const kv = (pairs)=>`<div class="grid2">${pairs.filter(p=>p[1]!==undefined&&p[1]!==null).map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join("")}</div>`;
  const prof = (m.professions||[]).map((p)=>`<tr><td>${esc(p.name)}${p.secondary?' <span class="meta">（次要）</span>':""}</td><td><div class="track" style="background:#0f0c09;height:8px;border-radius:4px;margin-top:7px"><div style="width:${p.max?p.skill/p.max*100:0}%;height:100%;background:var(--gold);border-radius:4px"></div></div></td><td class="n">${p.skill}/${p.max}</td></tr>`).join("");
  const rep = (m.reputations||[]).map((r)=>`<tr><td>${esc(r.name)}</td><td>${esc(STANDING[r.standing]||r.standing)}</td><td class="n">${r.value}/${r.max}</td></tr>`).join("");
  const pvp = m.pvp ? kv([["榮譽擊殺",m.pvp.honorableKills],["軍階",m.pvp.rank]]) + (m.pvp.maps||[]).map((x)=>`<div class="meta">${esc(x.name)}：${x.played} 場，勝 ${x.won}、敗 ${x.lost}</div>`).join("") : "";
  const ach = m.achievements ? (m.achievements.recent||[]).map((a)=>`<tr><td>${esc(a.name)}</td><td class="n">${a.at?new Date(a.at).toLocaleDateString("zh-TW"):""}</td></tr>`).join("") : "";
  $("#detail").innerHTML = `
  <div class="dlg-head"><div class="avatar" style="background:${color}22;border-color:${color};color:${color}">${esc(cn.slice(0,1))}</div>
    <div><div class="name" style="color:${color};font-size:18px">${esc(m.name)}</div>
    <div class="meta">${m.level} 級 ${esc(RACES[m.raceId]||m.raceName||"")} ${esc(cn)} · ${esc(m.realm||"")} · ${m.faction==="horde"?"部落":m.faction==="alliance"?"聯盟":esc(m.faction||"")} · ${esc(m.ruleset||"")}</div></div>
    <button class="x" data-close>✕</button></div>
  <div class="dlg-body">
    ${kv([["最後上線",fmtDate(m.lastLogin)],["資料更新",fmtDate(m.updatedAt)],["公會",m.guild||"—"],["裝備等級",m.itemLevel],["擊殺總數",t.kills],["死亡",t.deaths],["完成任務",t.quests],["成就數",m.achievements&&m.achievements.total]])}
    <h3>裝備</h3><table>${gear||'<tr><td class="help">無資料</td></tr>'}</table>
    <h3>天賦 ${trees?`<span class="meta">（${trees}）</span>`:""}</h3><div>${tal||'<span class="help">無資料</span>'}</div>
    <h3>屬性</h3>${kv([["生命",st.health],[m.powerType==="Mana"?"法力":"能量",st.power],["力量",st.strength],["敏捷",st.agility],["耐力",st.stamina],["智力",st.intellect],["精神",st.spirit],["護甲",st.armor],["法術能量",st.spellPower],["法術爆擊 %",st.spellCrit],["近戰爆擊 %",st.meleeCrit],["攻擊強度",st.attackPower]])}
    <h3>專業技能</h3><table>${prof||'<tr><td class="help">無資料</td></tr>'}</table>
    <h3>聲望</h3><table>${rep||'<tr><td class="help">無資料</td></tr>'}</table>
    <h3>PvP</h3>${pvp||'<span class="help">無資料</span>'}
    <h3>近期成就</h3><table>${ach||'<tr><td class="help">無資料</td></tr>'}</table>
    <div class="row" style="margin-top:18px"><a class="btn" href="${esc(m.pageUrl||"")}" target="_blank" rel="noopener">在 MetaForge 開啟</a></div>
  </div>`;
  $("#dlgDetail").showModal();
}


function readCache(){ try{ const v = JSON.parse(localStorage.getItem(CACHE_KEY)); if (v && Array.isArray(v.members)) return v; }catch(e){} return null; }
function writeCache(){ try{ localStorage.setItem(CACHE_KEY, JSON.stringify({members, at: Date.now()})); }catch(e){} }
function labelOf(url){ try{ return decodeURIComponent(new URL(url).pathname.split("/").pop()); }catch(e){ return url; } }

async function loadAll(){
  loading = true; $("#status").textContent = "正在從 MetaForge 讀取…"; $("#btnRefresh").disabled = true;
  let list;
  try{ const r = await fetch("/members.json", {cache:"no-store"}); list = await r.json(); }
  catch(e){ $("#status").textContent = "讀不到 members.json"; loading=false; $("#btnRefresh").disabled=false; render(); return; }
  const results = [], errs = [];
  let i = 0, done = 0;
  const worker = async ()=>{
    while (i < list.length){
      const entry = list[i++];
      try{
        const r = await fetch("/api/member?u=" + encodeURIComponent(entry.url));
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || ("HTTP " + r.status));
        results.push(Object.assign(j.member, { note: entry.note || "", player: entry.player || "", main: entry.main === true, pageUrl: entry.url, fetchedAt: j.fetchedAt }));
      }catch(e){ errs.push({ url: entry.url, label: labelOf(entry.url), error: String(e.message || e) }); }
      done++; $("#status").textContent = `正在讀取 ${done}/${list.length}…`;
    }
  };
  await Promise.all(Array.from({length: Math.min(4, list.length)}, worker));
  members = results; failed = errs; loading = false; writeCache();
  $("#btnRefresh").disabled = false;
  $("#status").textContent = `${new Date().toLocaleTimeString("zh-TW",{hour12:false,hour:"2-digit",minute:"2-digit"})} 更新 · 共 ${list.length} 位` + (errs.length ? `，${errs.length} 位讀取失敗` : "");
  render();
}

document.addEventListener("click",(e)=>{
  const c = e.target.closest("[data-close]"); if (c) c.closest("dialog").close();
  const card = e.target.closest(".card[data-key]"); if (card) showDetail(card.dataset.key);
});
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click",(e)=>{ if(e.target===d) d.close(); });
$("#q").oninput = render; $("#fClass").onchange = render; $("#fMain").onchange = render; $("#sort").onchange = render;
$("#btnRefresh").onclick = loadAll;
const cached = readCache(); if (cached){ members = cached.members; loading = false; render(); $("#status").textContent = "顯示上次的資料，正在更新…"; }
render();
loadAll();
}
