// My values (Trade Database): a dozen "which side would you take?" trades set a manager's own price for every player and pick.
// The Market | My values switch then reprices the whole database, with the market price always beside it.
// The math lives in calib.js. This file is the questions, the results, the FFU pulse and the switch. Shares the page's globals (T, vTr, esc, $...).
"use strict";
const MV = {set: 12, q: null, board: null, bkey: "", view: null, busy: false, goal: 12, pv: {}};
const mvLoad = () => { const c = store.get("cal", null); return c && Array.isArray(c.a) ? {a: c.a, n: c.n || {}} : {a: [], n: {}}; };
let mvS = mvLoad();
const mvSave = () => store.set("cal", mvS);
const mvAnswers = () => mvS.a.filter(x => x.r !== "skip").length;
const mvReady = () => mvAnswers() >= 6;
const mvOn = () => T.px === "mine" && mvReady();

/* ---------- my price ---------- */
function mvBoard(){   // rebuilt from the saved answers whenever the format, the market or the answers change
  if(!T.vals || !T.meta) return null;
  const key = JSON.stringify(T.vf) + T.vals.built + "|" + mvS.a.length; if(MV.board && MV.bkey === key) return MV.board;
  if(MV.board && MV.bkey === MV.pre + "|" + (mvS.a.length - 1)){ /* one more answer on the same board */ const x = mvS.a[mvS.a.length - 1]; FFUCal.answer(MV.board, x.a, x.b, x.s ? x.r.toUpperCase() : x.r, x.p); MV.bkey = key; return MV.board; }
  const A = T.vals[vshape()].map(r => ({k: r[0], pos: catOf(r[0]), age: (T.meta.names[r[0]] || [])[3], v: vTr(r[0])})).filter(a => ["QB", "RB", "WR", "TE", "PK"].includes(a.pos) && a.v).sort((a, b) => b.v - a.v).slice(0, 220);
  const B = FFUCal.board(A); for(const x of mvS.a) if(x.a.concat(x.b).every(k => B.ix.has(k))) FFUCal.answer(B, x.a, x.b, x.s ? x.r.toUpperCase() : x.r, x.p); else B.asked.push({a: x.a, b: x.b, ans: "skip"});
  MV.pre = JSON.stringify(T.vf) + T.vals.built; MV.bkey = key; return MV.board = B;
}
function mvLean(k){ k = baseKey(k); if(mvS.n[k] != null) return mvS.n[k]; const B = mvReady() ? mvBoard() : null; return B ? FFUCal.lean(B, k) : 0; }
const mvOf = k => { const v = vTr(k); return v ? Math.round(v * Math.exp(mvLean(k))) : v; };
const mvPct = x => { const p = Math.round(x * 100); return p ? `${p > 0 ? "+" : "−"}${Math.abs(p)}%` : "even"; };
const mvSide = (L, f) => { let s = 0; for(const k of L){ const v = f(k); if(v) s += Math.pow(v, P_POW); } return s ? Math.pow(s, 1 / P_POW) : 0; };
const mvGap = (a, b) => (a - b) / Math.max(a, b);

/* ---------- the questions ---------- */
function mvNext(){ const B = mvBoard(); if(!B) return null; return MV.q = FFUCal.next(B); }
function mvLaunch(){   // one line on what this is, one button
  const n = mvAnswers(), ok = T.vals && T.meta;
  return `<section class="card mvlaunch"><canvas id="mvring" aria-hidden="true"></canvas><div class="mvlt"><h2>${n ? "Your shape is forming" : "See where you stand against the market"}</h2><p class="mvlede">${n ? "Pick up where you left off." : "The ring is the market. Twelve quick matchups bend it into your shape. Then you'll know which trades to chase."}</p><button type="button" class="go big" data-mxopen="1"${ok ? "" : " disabled"}>${!ok ? "Loading players" : n ? `Continue at matchup ${Math.min(MV.set, n + 1)}` : "Start the first matchup"}</button></div></section>`;
}
const mvCalls = () => { const c = mvS.a.filter(x => x.r === "a" || x.r === "b"), s = (L, x) => mvSide(L, k => x.p[k]); return {n: c.length, agree: c.filter(x => (s(x.a, x) >= s(x.b, x)) === (x.r === "a")).length}; };
const mvTop = () => { const el = $("pane-mine"); if(el) window.scrollTo({top: Math.max(0, el.getBoundingClientRect().top + scrollY - 14), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"}); };

/* ---------- the results ---------- */
const MV_TRAITS = [["QB", "Quarterbacks"], ["RB", "Running backs"], ["WR", "Receivers"], ["TE", "Tight ends"], ["PK", "Draft picks"], ["young", "Young players"], ["vet", "Veterans"]];
function mvTakeaway(t){
  const up = {QB: "pay up for quarterbacks", RB: "pay up for running backs", WR: "pay up for receivers", TE: "pay up for tight ends", PK: "love draft picks", young: "pay up for youth", vet: "trust proven veterans"},
    dn = {QB: "sell quarterbacks", RB: "fade running backs", WR: "fade receivers", TE: "fade tight ends", PK: "would rather have players than picks", young: "don't chase youth", vet: "fade veterans"};
  const r = Object.entries(t).filter(([k, v]) => up[k] && Math.abs(v) >= .025).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); if(!r.length) return "You price players a lot like the market";
  const a = r[0], b = r.slice(1).find(([k]) => !(["young", "vet"].includes(a[0]) && ["young", "vet"].includes(k))), say = ([k, v]) => (v > 0 ? up : dn)[k];
  const x = say(a), v = ["pay up for ", "fade "].find(v => x.startsWith(v)), y = b && say(b); return `You ${x}${y ? ` and ${v && y.startsWith(v) ? y.slice(v.length) : y}` : ""}`;
}
function mvRows(){ const B = mvBoard(); return B ? B.A.slice(0, 110).map(a => ({k: a.k, l: mvLean(a.k), v: a.v})) : []; }
function mvDeals(){   // even at market, a win at yours: you send what you're low on and get what you're high on
  const R = mvRows().filter(x => x.v > 1200), buy = R.filter(x => x.l >= .03).sort((a, b) => b.l * b.v - a.l * a.v).slice(0, 16), sell = R.filter(x => x.l <= -.02).sort((a, b) => a.l * a.v - b.l * b.v).slice(0, 18), out = [];
  const tryIt = (give, g) => { const m = mvSide(give, vTr) / vTr(g.k); if(m < .97 || m > 1.06) return; const e = mvGap(mvOf(g.k), mvSide(give, mvOf)); if(e > .04) out.push({give, get: [g.k], e, m, s: Math.min(e, .3) * Math.log(vTr(g.k) / 500) * (give.length > 1 ? .9 : 1)}); };
  for(const g of buy){ for(let i = 0; i < sell.length; i++){ tryIt([sell[i].k], g); for(let j = i + 1; j < sell.length; j++) if(!(sell[i].k[0] === "K" && sell[j].k[0] === "K")) tryIt([sell[i].k, sell[j].k], g); } }
  out.sort((a, b) => b.s - a.s); const used = new Set(), pick = []; for(const d of out){ const ks = d.give.concat(d.get); if(ks.some(k => used.has(k))) continue; ks.forEach(k => used.add(k)); pick.push(d); if(pick.length === 4) break; } return pick;
}
function mvList(title, sub, rows){
  return `<section class="card list mvl"><div class="lh"><h2>${title}</h2><span class="set">${sub}</span></div>${rows.length ? rows.map(x => `<button type="button" class="row mvr" data-mvsee="${esc(x.k)}"><span class="nm">${esc(nameOf(x.k))} ${tag(x.k)}<small>Market ${x.v.toLocaleString()}</small></span><span class="mvv"><b>${mvOf(x.k).toLocaleString()}</b><small class="${x.l > 0 ? "up" : "dn"}">${mvPct(Math.exp(x.l) - 1)}</small></span></button>`).join("") : `<div class="empty">Nobody stands out yet.</div>`}</section>`;
}
function mvResults(){
  const B = mvBoard(); if(!B) return mvLaunch();
  const t = FFUCal.traits(B), R = mvRows().filter(x => x.v > 1500), hi = R.filter(x => x.l >= .02).sort((a, b) => b.l - a.l).slice(0, 5), lo = R.filter(x => x.l <= -.02).sort((a, b) => a.l - b.l).slice(0, 5);
  const c = mvCalls(), [best, ...deals] = mvDeals(), names = L => L.map(nameOf).map(esc).join(" + "), chk = d => `data-check="${esc(d.give.join(","))}|${esc(d.get.join(","))}"`;
  return `<section class="card mvhero"><canvas id="mvring" role="img" aria-label="${esc(MV_TRAITS.map(([k, l]) => `${l} ${mvPct(Math.exp(t[k]) - 1)}`).join(", "))}"></canvas>
      <div class="mvlt"><small class="mxk">Your style</small><h2 class="mxname">${esc(mxType(t))}</h2><p class="mvlede">${mvTakeaway(t)}. You went with the market on ${c.agree} of ${c.n} matchups.</p>
      ${best ? `<div class="mvmove"><small class="mxk">Your next move</small><div class="mvds"><span><small>Send</small>${names(best.give)}</span><span><small>Get</small>${names(best.get)}</span></div><p>Even at market. <b class="fvup">${Math.round(best.e * 100)}% better</b> by your values.</p><button type="button" class="go big" ${chk(best)}>Check this trade</button></div>` : `<div class="mvmove"><p>Your prices sit close to the market. Sharpen them to find your edges.</p><button type="button" class="go big" data-mvgo="more">Play ${MV.set} more</button></div>`}
      <div class="mvgo"><button type="button" class="mvre" data-mvgo="values">See all my values</button>${best ? `<button type="button" class="mvre" data-mvgo="more">Play ${MV.set} more</button>` : ""}<button type="button" class="mvre" data-mvgo="reset">Start over</button></div></div></section>
    ${deals.length ? `<section class="card list"><div class="lh"><h2>More trades made for you</h2><span class="set">Even at market. A win by your values.</span></div>${deals.map(d => `<div class="mvd"><div class="mvds"><span><small>You give</small>${names(d.give)}</span><span><small>You get</small>${names(d.get)}</span></div><div class="mvde"><b class="up">+${Math.round(d.e * 100)}%</b><small>to you</small></div><button type="button" class="tb" ${chk(d)}>Check</button></div>`).join("")}</section>` : ""}
    <div class="mvtwo">${mvList("Buy at market price", "You value them more", hi)}${mvList("Sell at market price", "You value them less", lo)}</div>`;
}

/* ---------- the FFU pulse: what managers here say, beside what trades pay. SAMPLE crowd until answers are collected ---------- */
const mvHash = s => { let h = 2166136261; for(const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
function mvPulse(){
  const B = mvBoard(); if(!B) return "";
  const crowd = ffuCrowd, P = B.A.slice(0, 60);
  const rows = P.map(a => ({k: a.k, c: crowd(a.k)})).sort((a, b) => b.c - a.c), show = rows.slice(0, 4).concat(rows.slice(-4)), X = v => (50 + Math.max(-.3, Math.min(.3, v)) / .3 * 46).toFixed(1);
  if(!MV.pairs){ const S = P.filter(a => a.pos !== "PK"), out = [], used = new Set(); for(let i = 0; i < S.length - 1 && out.length < 3; i++) for(let j = i + 1; j < Math.min(i + 5, S.length); j++){ if(S[i].pos === S[j].pos || used.has(S[i].k) || used.has(S[j].k) || mvHash("p" + S[i].k + S[j].k) < .6) continue; out.push([S[i].k, S[j].k]); used.add(S[i].k); used.add(S[j].k); i += 3; break; } MV.pairs = out; }
  const split = ([a, b]) => { const id = a + "|" + b, got = MV.pv[id], p = Math.round(50 + (mvHash(id) - .5) * 34), n = 180 + Math.round(mvHash("n" + id) * 400);
    return `<div class="mvs">${[[a, p], [b, 100 - p]].map(([k, x]) => `<button type="button" data-mvvote="${esc(id)}:${esc(k)}" class="${got ? "open" : ""}${got === k ? " mine" : ""}"${got ? " disabled" : ""}><i style="width:${got ? x : 0}%"></i><span>${esc(nameOf(k))} ${tag(k)}</span>${got ? `<b>${x}%</b>` : ""}</button>`).join("")}${got ? `<small>${n} managers${got ? `. You're with the ${(got === a ? p : 100 - p) >= 50 ? "majority" : "minority"}.` : ""}</small>` : ""}</div>`; };
  return `<section class="card list mvpulse"><div class="lh"><h2>FFU pulse</h2><span class="mvsample">Sample crowd</span></div>
    <p class="mvlede">What managers here would take, next to what trades really pay. A share of it moves FFU values. These crowd numbers are placeholders until real answers come in.</p>
    <div class="mvsplit"><h3>Too close to call</h3><p class="mvnote">Tap a side to see how FFU split.</p>${MV.pairs.map(split).join("")}</div>
    <div class="mvdots"><h3>Where FFU disagrees with the market</h3><div class="mvkey"><span><i class="m"></i>Market</span><span><i class="c"></i>FFU</span>${mvReady() ? `<span><i class="y"></i>You</span>` : ""}</div>
    ${show.map((r, i) => `${i === 4 ? `<div class="mvgapr" aria-hidden="true"></div>` : ""}<div class="mvdr"><span class="nm">${esc(nameOf(r.k))} ${tag(r.k)}</span><span class="tr2" role="img" aria-label="FFU ${mvPct(r.c)} against market${mvReady() ? `, you ${mvPct(mvLean(r.k))}` : ""}"><i class="m"></i><i class="bar2" style="left:${Math.min(50, X(r.c))}%;width:${Math.abs(X(r.c) - 50)}%"></i><i class="c" style="left:${X(r.c)}%"></i>${mvReady() ? `<i class="y" style="left:${X(mvLean(r.k))}%"></i>` : ""}</span><b class="${r.c > 0 ? "up" : "dn"}">${mvPct(r.c)}</b></div>`).join("")}</div></section>`;
}
function renderMine(){
  if(T.tab !== "mine") return; if(!MV.view) MV.view = mvReady() ? "out" : "ask";
  $("mineMain").innerHTML = MV.view === "out" && mvReady() ? mvResults() : mvLaunch(); $("minePulse").innerHTML = MV.view === "out" && mvReady() ? mvPulse() : "";
  mxPage();
}

/* ---------- the switch, and what it adds to Trades, Values and Trade check ---------- */
function renderPx(){
  const el = $("pxbar"); if(!el) return; el.hidden = T.tab === "mine"; const on = mvOn();
  el.innerHTML = `<span class="fl">Prices</span><div class="seg" role="group" aria-label="Prices shown"><button type="button" data-px="market" aria-pressed="${!on}">FFU values</button><button type="button" data-px="mine" aria-pressed="${on}">My values</button></div>${mvReady() ? "" : `<span class="set">12 quick trades set yours</span>`}`;
}
function mvTradeGap({r, flip}){ const A = flip ? r[8] : r[7], B = flip ? r[7] : r[8], f = k => { const v = vAt(k, r); return v ? v * Math.exp(mvLean(k)) : 0; }, a = A.filter(k => k[0] !== "F"), b = B.filter(k => k[0] !== "F"); return r[1] && a.length && b.length && a.concat(b).every(f) ? mvGap(mvSide(a, f), mvSide(b, f)) : -9; }
function mvGapShare(g){   // how often finished trades were at least this lopsided
  const R = (T.meta && T.meta.recent || []).filter(r => r[1] && r[9] && r[10]); return R.length < 50 ? null : R.filter(r => Math.abs(mvGap(r[9], r[10])) >= g).length / R.length;
}
function mvCheck(){   // Trade check: every price at once, then how the offer reads to the other side (always at what trades pay)
  const gm = mvSide(T.CA, vTr), tm = mvSide(T.CB, vTr); if(!gm || !tm) return "";
  const m = mvGap(tm, gm), at = f => mvGap(mvSide(T.CB, f), mvSide(T.CA, f)), say = g => { const p = Math.round(Math.abs(g) * 100); return p < 4 ? "Even" : g > 0 ? `You win by ${p}%` : `You lose by ${p}%`; };
  const row = (l, g, c) => `<div class="mvc ${c}"><span>${l}</span><span class="mvtb" aria-hidden="true"><i class="${g >= 0 ? "hi" : "lo"}" style="${g >= 0 ? "left:50%" : "right:50%"};width:${Math.min(50, Math.abs(g) * 100).toFixed(1)}%"></i></span><b class="${Math.abs(g) < .035 ? "ev" : g > 0 ? "up" : "dn"}">${say(g)}</b></div>`;
  const sh = mvGapShare(Math.abs(m)), often = sh == null ? "" : ` ${Math.round(sh * 100)}% of recent trades closed with a gap this wide.`;
  // half of all finished trades are 15% or more apart, and only a fifth are past 30%
  const read = m > .3 ? ["Reads as a lowball", `At market they give up ${Math.round(m * 100)}%.${often} Offers like this can cost you the next conversation too.`] : m > .16 ? ["A tough ask", `At market they give up ${Math.round(m * 100)}%.${often}`] : m > .05 ? ["Leans your way", `Close enough to send.${often}`] : m >= -.05 ? ["A fair offer", "The market calls it even so it should get a real look."] : ["They should like this", `You pay ${Math.round(-m * 100)}% over market. ${at(mvReady() ? mvOf : vMk) > .03 ? `You still come out ahead by ${mvReady() ? "your" : "FFU"} values.` : "You have room to ask for more."}`];
  return `<div class="mvcheck">${mvReady() ? row("My values", at(mvOf), "y") : ""}${row("FFU values", at(vMk), "")}${row("Market", m, "")}<div class="mvread"><b>${read[0]}</b><span>${read[1]}</span></div>${mvReady() ? "" : `<button type="button" class="tb" data-go-tab="mine">See it by your values</button>`}</div>`;
}
const mvNudge = (k, d) => { const now = mvLean(k); mvS.n[baseKey(k)] = Math.max(-.7, Math.min(.7, Math.round((now + d) * 1000) / 1000)); mvSave(); };

document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("button"); if(!b) return; const d = b.dataset;
  if(d.px){ if(d.px === "mine" && !mvReady()){ setTab("mine"); return; } T.px = d.px; store.set("px", d.px); render(); renderValues(); renderCheck(); renderPx(); return; }
  if(d.mvgo === "more"){ MV.goal = mvAnswers() + MV.set; MV.q = null; return mxOpen(); }
  if(d.mvgo === "values"){ T.px = "mine"; store.set("px", "mine"); return setTab("values"); }
  if(d.mvgo === "reset"){ if(!d.sure){ d.sure = 1; b.textContent = "Tap again to clear"; return; } mvS = {a: [], n: {}}; mvSave(); MV.board = null; MV.q = null; MV.view = "ask"; MV.goal = MV.set; T.px = "market"; store.set("px", "market"); renderMine(); return mvTop(); }
  if(d.mvsee){ T.P = [d.mvsee]; T.F = []; T.shown = 25; T.sort = "mine"; loadAsset(d.mvsee); return setTab("trades"); }
  if(d.mvvote){ const i = d.mvvote.lastIndexOf(":"); MV.pv[d.mvvote.slice(0, i)] = d.mvvote.slice(i + 1); $("minePulse").innerHTML = mvPulse(); return; }
  if(d.nudge){ mvNudge(d.k, +d.nudge); return renderValues(); }
});
