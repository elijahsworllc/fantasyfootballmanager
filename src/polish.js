/* =====================================================================
   Polish pass (Dec 2, 2026, from the circled screenshot)
   - Ask bar: one calm glass field with an "Ask" label, a rotating example, a / hint and the send
     button (no animated rainbow border, scanlines or sheen).
   - Crystal ball: the hint under the ball is a three-step guide that follows what you've done
     (tool, players, then tap or flick the ball). A plain tap on the ball now asks too, once ready.
   - Right column (desktop, 1380px and up), every module answers "so what":
     Next lock with a countdown and how many of those lineups are ready, Fix button;
     First moves for teams stuck in the middle (off Home; Home has the leagues panel);
     Value movers explained (FFU dynasty value change over 30 days, value now, leagues you have him in,
     tap for where he's rostered);
     Trade deadlines closing, soonest first.
   ===================================================================== */

/* ---------- ask bar ---------- */
function plAskBar(){
  const f = $("askform"), q = $("askq"); if(!f || !q || f.dataset.pl) return;
  f.dataset.pl = "1";
  const lab = document.createElement("span"); lab.className = "asklab"; lab.textContent = "Ask"; lab.setAttribute("aria-hidden", "true");
  q.before(lab);
  const k = document.createElement("kbd"); k.className = "askkbd"; k.textContent = "/"; k.title = "Press / to ask from anywhere"; k.setAttribute("aria-hidden", "true");
  const go = f.querySelector(".go"); if(go) go.before(k);
}
plAskBar(); document.addEventListener("DOMContentLoaded", plAskBar);

/* ---------- crystal ball: steps instead of one long sentence ---------- */
function plSteps(){
  const mode = TOOL.mode, trade = mode === "trade";
  const tname = (TOOLS.find(t => t[0] === mode) || [, "Tool"])[1];
  const have = trade ? (TR.give.length ? 1 : 0) + (TR.get.length ? 1 : 0) : Math.min(2, CB.a.length), ready = !!cbReady();
  const st = [
    {n:1, t:tname, s:"Tool", done:true},
    {n:2, t:trade ? "Fill both sides" : "Add two players", s:`${have} of 2`, done:have >= 2, on:have < 2},
    {n:3, t:"Tap or flick the ball", s:ready ? "Ready" : "", done:false, on:ready}
  ];
  return `<ol class="cbsteps" aria-label="How to ask">${st.map(x => `<li class="${x.done ? "done" : ""}${x.on ? " on" : ""}"><i>${x.done ? "✓" : x.n}</i><span><b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ""}</span></li>`).join("")}</ol>`;
}
function plStepsSync(){ const l = $("orbline"); if(!l || S.thinking) return; if(l.querySelector(".cbsteps") || l.dataset.pl === "1"){ const h = plSteps(); if(l.innerHTML !== h){ l.innerHTML = h; l.dataset.pl = "1"; } } }
{ const base = viewAsk; viewAsk = function(){ const h = base(); return S.thinking ? h : h.replace('id="orbline">Pick a tool, then flick the ball to spin it and ask.</div>', `id="orbline" data-pl="1">${plSteps()}</div>`); }; }
if(typeof renderCB === "function"){ const base = renderCB; renderCB = function(){ const r = base.apply(this, arguments); try{ plStepsSync(); }catch(e){} return r; }; }
document.addEventListener("click", () => setTimeout(() => { try{ if(currentView() === "ask") plStepsSync(); }catch(e){} }, 0));
// a plain tap on the ball asks once the tool is filled in (flicking still works)
{ let down = null;
  document.addEventListener("pointerdown", e => { down = e.target.closest && e.target.closest("#orb") ? {x:e.clientX, y:e.clientY} : null; }, {passive:true});
  document.addEventListener("pointerup", e => { if(!down) return; const moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y); down = null;
    if(moved < 6 && currentView() === "ask" && cbReady() && !S.thinking) askNow("tap"); }, {passive:true}); }

/* ---------- right column ---------- */
function plLockHTML(){
  const nl = nextLock(); if(!nl) return "";
  const ms = nl.k.ts - Date.now(), ready = Math.max(0, nl.n - nl.fix);
  const cd = ms > 0 ? `in ${twLeft(ms)}` : "Locked";
  return `<section class="glass ccs plcard pllock${nl.fix && ms < 864e5 ? " hot" : ""}"><div class="plh"><h2>Next lock</h2><span class="plcd">${esc(cd)}</span></div>
    <b class="pltime">${esc(kickLabel(nl.k))}</b>
    <div class="plbar" role="img" aria-label="${ready} of ${nl.n} lineups ready"><i class="ok" style="flex:${ready || 0.0001}"></i>${nl.fix ? `<i class="crit" style="flex:${nl.fix}"></i>` : ""}</div>
    <div class="plrow"><span><b>${ready}</b> of ${nl.n} ${esc(kickLabel(nl.k).split(" ")[0])} lineup${nl.n === 1 ? "" : "s"} ready</span>${nl.fix ? `<button class="plbtn crit" data-go="fix" data-tab="fix">Fix ${nl.fix} →</button>` : `<span class="plok">All set</span>`}</div>
    ${nl.total > nl.n ? `<small class="plsub">${nl.total - nl.n} more league${nl.total - nl.n === 1 ? "" : "s"} lock later this week</small>` : ""}</section>`;
}
// Dec 23 (user: Value movers loads in late): it needs every league's values, which arrive after the entrance. A return shows the last
// result right away and updates it in place; the very first time, the card holds its space so nothing below it jumps.
const MOVERS = {bp: null, M: null, snap: undefined,
  saved(){ if(this.snap === undefined) this.snap = store.get("moversSnap2", null); const z = this.snap; return z && z.u === S.username && Date.now() - z.at < 7*864e5 ? z.M : null; }};
function plMovers(){
  if(!S.bp) return [];
  if(MOVERS.bp === S.bp) return MOVERS.M;   // once per build, not on every screen update
  const by = new Map();
  for(const b of S.bp) for(const p of b.me.pl || []){
    const v = p.mv || p.v; if(!p.trend || v < 1200) continue;
    const m = by.get(p.id); if(m){ m.n++; continue; }
    const t = trendMove(v, p.trend);
    by.set(p.id, {id:p.id, name:pname(p.id), pos:p.pos, v, d:p.trend, p:t.p, from:t.small ? t.from : null, n:1});
  }
  const all = [...by.values()];
  MOVERS.bp = S.bp; MOVERS.M = {up:all.filter(x => x.p > .02).sort((a, c) => c.p - a.p || c.d - a.d).slice(0, 3), dn:all.filter(x => x.p < -.02).sort((a, c) => a.p - c.p).slice(0, 3)};
  store.set("moversSnap2", {u: S.username, at: Date.now(), M: MOVERS.M});
  return MOVERS.M;
}
function plMoversHTML(){
  const wait = !S.bp && !S.bpError, M = wait ? MOVERS.saved() : plMovers();
  if(!M && wait) return `<section class="glass ccs plcard" aria-busy="true"><div class="plh"><h2>Value movers</h2><span class="plcd">30 days</span></div>
    <p class="plsub" style="margin:-4px 0 8px">Your players whose FFU dynasty value moved most. Sell into a rise, buy the dip.</p>
    ${["Rising", "Falling"].map(g => `<div class="plgrp">${g}</div>` + `<div class="plmv plwait"><span class="plmt"><b><i></i></b><small><i></i></small></span><span class="plmc"><b>&nbsp;</b><small>&nbsp;</small></span></div>`.repeat(3)).join("")}</section>`;
  if(!M.up || (!M.up.length && !M.dn.length)) return "";
  const nf = n => Math.round(n).toLocaleString();
  const row = m => `<button class="plmv ${m.p > 0 ? "up" : "dn"}" data-plpc="${esc(m.id)}" title="See every lineup ${esc(m.name)} is in">
      <span class="plmt"><b>${esc(m.name)}</b><small>${esc(m.pos)} · value ${nf(m.v)} · in ${m.n} league${m.n === 1 ? "" : "s"}</small></span>
      <span class="plmc">${m.from != null ? `<b>▲ +${nf(m.d)}</b><small>from ${nf(m.from)}</small>` : `<b>${m.p > 0 ? "▲" : "▼"} ${Math.abs(Math.round(m.p * 100))}%</b><small>${m.d > 0 ? "+" : "−"}${nf(Math.abs(m.d))}</small>`}</span></button>`;
  return `<section class="glass ccs plcard"><div class="plh"><h2>Value movers</h2><span class="plcd">30 days</span></div>
    <p class="plsub" style="margin:-4px 0 8px">Your players whose FFU dynasty value moved most. Sell into a rise, buy the dip.</p>
    ${M.up.length ? `<div class="plgrp">Rising</div>${M.up.map(row).join("")}` : ""}
    ${M.dn.length ? `<div class="plgrp">Falling</div>${M.dn.map(row).join("")}` : ""}</section>`;
}
function plFirstMovesHTML(){
  if(typeof lgRows !== "function" || !S.dir) return "";
  const rows = lgRows().filter(R => R.lane === "middle" && R.tw.open).sort((a, c) => c.lev - a.lev);
  if(!rows.length) return "";
  const items = [];
  for(const R of rows){ const cat = lgCatalyst(R.L), ev = cat && cat.ev; if(!ev) continue;
    const t = lgEvText(ev, cat.mode, R.L) || {};
    items.push(`<button class="plfm" data-team="${R.x.id}"><span class="plmt"><b>${esc(R.x.name)}</b><small>${esc(cat.mode === "buy" ? `Buy ${lgNames(ev.get)}` : `Sell ${lgNames(ev.give)}`)}${t.you ? ` · <span class="plg">${esc(t.you)}</span>` : ""}</small></span>${t.likely ? `<span class="pllk">${esc(t.likely)}</span>` : ""}</button>`);
    if(items.length >= 3) break; }
  const busy = Object.values(S.dir.leagues).some(L => L.detailBusy) || rows.some(R => R.L && !R.L.detail);
  if(!items.length && !busy) return "";
  setTimeout(lgWork, 0);
  return `<section class="glass ccs plcard"><div class="plh"><h2>First moves</h2><span class="plcd">${rows.length} open to trades</span></div>
    ${items.join("") || `<p class="plsub"><i class="lgspin" aria-hidden="true"></i>Testing trades for your middle teams…</p>`}
    <button class="pllink" data-nvleagues="1">All leagues →</button></section>`;
}
function plDeadlinesHTML(){
  if(typeof twSoon !== "function") return "";
  const soon = twSoon(); if(!soon.length) return "";
  return `<section class="glass ccs plcard"><div class="plh"><h2>Trade deadlines</h2><span class="plcd">${soon.length} closing</span></div>
    ${soon.slice(0, 4).map(x => `<button class="pldl ${x.w.urg === "now" ? "now" : "soon"}" data-team="${x.id}"><span>${esc(x.name)}</span><b>${x.w.left != null ? esc(twLeft(x.w.left)) : "This week"}</b></button>`).join("")}
    ${soon.length > 4 ? `<button class="pllink" data-go="optimizer">+${soon.length - 4} more · Trade optimizer →</button>` : `<button class="pllink" data-go="optimizer">Trade optimizer →</button>`}</section>`;
}
// the players your season leans on most: where they're rostered, and whether they can play
function plExposureHTML(){
  const ex = exposure().filter(e => e.leagues.length >= 2).sort((a, c) => c.leagues.length - a.leagues.length || c.start - a.start || (c.f.raw || 0) - (a.f.raw || 0)).slice(0, 5);
  if(!ex.length) return "";
  const tot = S.results.filter(r => r.roster && r.sev !== "off").length;
  const flag = f => f.status && f.status !== "Active" ? `<em class="plst ${OUT_STATUSES.has(f.status) || f.marked ? "out" : "q"}">${esc(f.status === "Questionable" ? "Q" : f.status === "Doubtful" ? "D" : f.status)}</em>` : f.reason ? `<em class="plst q">${esc(f.reason)}</em>` : "";
  return `<section class="glass ccs plcard"><div class="plh"><h2>Biggest exposures</h2><span class="plcd">${tot} leagues</span></div>
    ${ex.map(e => `<button class="plmv plex" data-plpc="${esc(e.f.pid)}" title="See every lineup ${esc(e.f.full)} is in">
      <span class="plmt"><b>${esc(e.f.full)} ${flag(e.f)}</b><small>${esc([e.f.pos, e.f.team].filter(Boolean).join(" · "))} · starting in ${e.start}${e.wrong ? ` · <span class="plwarn">${e.wrong} lineup${e.wrong === 1 ? "" : "s"} to check</span>` : ""}</small></span>
      <span class="plexn"><b>${e.leagues.length}</b><i style="width:${Math.round(e.leagues.length / Math.max(1, tot) * 100)}%"></i></span></button>`).join("")}
    <button class="pllink" data-nav="players:exposure">Player exposure →</button></section>`;
}
{ const base = ccSideHTML;
  ccSideHTML = function(){
    if(HOME_V.get() === "classic") return base();
    const home = currentView() === "home";
    let h = typeof liveSideHTML === "function" ? liveSideHTML() : "";
    const safe = f => { try{ return f(); }catch(e){ console.warn("side", f.name, e); return ""; } };
    if(!home) h += safe(plLockHTML) + safe(plFirstMovesHTML);
    h += safe(plMoversHTML) + safe(plDeadlinesHTML) + safe(plExposureHTML);
    return h;
  }; }
setInterval(() => { try{ if(document.body.classList.contains("cc-ready")) ccSync(); }catch(e){} }, 60e3);
document.addEventListener("click", e => { const m = e.target.closest("[data-plpc]"); if(m && typeof openPcheck === "function"){ openPcheck(m.dataset.plpc); } });
