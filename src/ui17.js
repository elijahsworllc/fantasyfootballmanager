/* =====================================================================
   Player check (Nov 29, 2026)
   "Tee Higgins was just ruled out. Which of my lineups is he in?" Type a name (in the ask bar, on
   Lineups or in the menu) and see every league where he's on your roster: starting (and at which
   slot), on the bench, IR or taxi. If he's out, or you mark him out because the news beat Sleeper's
   injury tag, every lineup he starts in gets its best bench swap, and one button fixes them all
   (Finish in Sleeper, or one-tap moves when this device has them).
   Marks are per week and per device, and clear themselves once the week moves on.
   ===================================================================== */
const PC = { pid:null, q:"", wk:null, set:null };
const pcKey = () => `markOut:${S.week}`;
function pcMarked(){ if(PC.wk !== S.week || !PC.set){ PC.wk = S.week; PC.set = new Set(store.get(pcKey(), [])); } return PC.set; }
function pcMark(pid, on){
  const s = pcMarked(); on ? s.add(pid) : s.delete(pid); store.set(pcKey(), [...s]);
  runAnalysis(); render(); pcRender();
}
// a player you marked out counts as Out everywhere until his game starts
{ const base = pinfo;
  pinfo = function(pid, league){ const f = base(pid, league);
    if(f && !f.locked && !f.reason && pcMarked().has(pid) && !OUT_STATUSES.has(f.status)){ f.status = "Out"; f.eff = 0; f.marked = true; }
    return f; }; }

// every league where this player is on your roster, starters first
function pcWhere(pid){
  const out = [];
  for(const r of S.results || []){
    if(!r.roster || !r.league) continue;
    const ro = r.roster; if(!(ro.players || []).includes(pid)) continue;
    const i = (r.current || []).indexOf(pid), info = r._c && r._c[pid] || pinfo(pid, r.league);
    const where = i >= 0 ? "start" : (ro.reserve || []).includes(pid) ? "ir" : (ro.taxi || []).includes(pid) ? "taxi" : r.sev === "off" ? "off" : "bench";
    const slot = i >= 0 && r.slots ? (SLOT_LABEL[r.slots[i]] || r.slots[i]) : null;
    let sub = null, plan = null;
    if(where === "start" && r.moves){ const k = r.moves.outs.findIndex(o => o && o.pid === pid); if(k >= 0 && r.moves.ins[k]) sub = r.moves.ins[k]; plan = lineupPlan(r); }
    out.push({r, lid:r.league.league_id, name:r.league.name, where, slot, locked: !!(info && info.locked), sub, plan, done: typeof isDone === "function" && isDone(r.league.league_id), best: !!r.bestBall});
  }
  const rank = {start:0, bench:1, ir:2, taxi:3, off:4};
  return out.sort((a, b) => rank[a.where] - rank[b.where] || slpIdx(a.lid) - slpIdx(b.lid));
}
// players on any of your rosters whose name matches what's typed
function pcMatches(q){
  const f = q.toLowerCase().replace(/[.']/g, "").trim(); if(f.length < 2) return [];
  const mine = new Set(); for(const r of S.results || []) for(const p of (r.roster && r.roster.players) || []) mine.add(p);
  return playerIdx().filter(p => mine.has(p.id) && (p.fullN.includes(f) || p.last.startsWith(f) || p.first.startsWith(f)))
    .sort((a, b) => (b.fullN.startsWith(f) - a.fullN.startsWith(f)) || b.pts - a.pts).slice(0, 6);
}
function openPcheck(pid){ PC.pid = pid || null; PC.q = ""; pcRender(); setTimeout(() => { const i = $("pcQ"); if(i && !PC.pid) i.focus(); }, 60); }
function closePcheck(){ const el = $("sheet"); if(!el || el.dataset.who !== "pc") return; el.classList.add("closing"); setTimeout(() => { el.hidden = true; el.classList.remove("closing"); el.innerHTML = ""; el.dataset.who = ""; }, 240); PC.pid = null; }

function pcRender(){
  const el = $("sheet"); if(!el) return;
  if(!el.hidden && el.dataset.who && el.dataset.who !== "pc") return;   // another sheet is open
  let h = `<div class="sheet-bg" data-pcx="1"></div><section class="sheet-card slpcard pccard" role="dialog" aria-modal="true" aria-labelledby="pcTitle"><button class="sheet-x" data-pcx="1" aria-label="Close">✕</button>`;
  if(!PC.pid){
    const m = pcMatches(PC.q);
    h += `<div class="slphead"><h2 id="pcTitle" class="h2" style="font-size:24px">Player check</h2><p class="sub">Type a player to see every lineup he's in. If he's out, FFU lines up the swap in each one.</p></div>
      <form id="pcForm" class="pcsearch" role="search"><input class="acin" id="pcQ" value="${esc(PC.q)}" placeholder="Tee Higgins, Puka, Bijan…" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search" aria-label="Player name"></form>
      <div class="pclist" id="pcList">${pcListHTML(m)}</div>`;
  } else {
    const pid = PC.pid, e = S.proj[pid] && S.proj[pid].player || {}, st = e.injury_status || null, marked = pcMarked().has(pid);
    const W = pcWhere(pid), starts = W.filter(x => x.where === "start"), open = starts.filter(x => !x.locked && !x.best), rest = W.filter(x => x.where !== "start");
    const out = marked || OUT_STATUSES.has(st) || st === "Doubtful";
    const fixable = open.filter(x => x.plan && !x.done && x.sub), noSub = open.filter(x => out && !x.sub);
    const chip = marked ? `<span class="pcst out">Marked out by you</span>` : st ? `<span class="pcst ${OUT_STATUSES.has(st) || st === "Doubtful" ? "out" : "q"}">${esc(st)}</span>` : `<span class="pcst ok">No injury tag</span>`;
    h += `<div class="slphead"><button class="linkbtn pcback" data-pcback="1">‹ Another player</button>
        <h2 id="pcTitle" class="h2" style="font-size:24px">${esc(pname(pid))}</h2>
        <p class="sub">${esc([e.position, e.team].filter(Boolean).join(" · "))} ${chip}</p>
        <p class="sub"><b style="color:var(--ink)">Starting in ${starts.length}</b> of the ${W.length} league${W.length === 1 ? "" : "s"} he's in${starts.length - open.length ? ` · ${starts.length - open.length} already locked` : ""}.</p></div>
      ${!OUT_STATUSES.has(st) ? (marked
        ? `<div class="pcmark on"><span>FFU treats him as <b>out</b> this week on this device.</span><button class="ghost sm" data-pcmark="0">Undo</button></div>`
        : open.length ? `<button class="cbtn wide pcout" data-pcmark="1">He's out: bench him everywhere</button><p class="sub pcnote">Use this when the news beats Sleeper's injury tag. Only affects FFU's suggestions; nothing changes in Sleeper until you make the moves.</p>` : "") : ""}
      ${open.length ? `<div class="lab">Starting</div><div class="slplist">${open.map(x => `<div class="slpitem pcrow${x.done ? " done" : ""}"><div class="t"><b>${esc(x.name)}</b><small>${esc(x.slot || "")}${out ? (x.sub ? ` · start <b>${esc(x.sub.full)}</b> instead` : " · no healthy bench sub: check waivers") : ""}${x.done ? " · ✓ set" : ""}</small></div>
          ${out && x.sub && x.plan && !x.done ? `<button class="ghost tint sm" data-pcfix="${esc(x.lid)}">Fix</button>` : out && !x.sub ? `<button class="ghost sm" data-pcwaiv="${esc(x.lid)}">Waivers</button>` : `<a class="ghost sm" href="${leagueLink(x.lid)}" target="_blank" rel="noopener">Open ${ICON.ext}</a>`}</div>`).join("")}</div>` : ""}
      ${out && fixable.length ? `<button class="cbtn wide" data-pcall="1">${fixable.length === 1 ? "Fix this lineup" : `Fix all ${fixable.length} lineups`}</button>` : ""}
      ${out && noSub.length ? `<p class="sub pcnote">${noSub.length} league${noSub.length > 1 ? "s have" : " has"} no healthy bench player for his slot. Waivers shows the best free agents there.</p>` : ""}
      ${starts.length - open.length ? `<div class="lab">Locked</div><div class="slplist">${starts.filter(x => x.locked || x.best).map(x => `<div class="slpitem pcrow dim"><div class="t"><b>${esc(x.name)}</b><small>${esc(x.slot || "")} · ${x.best ? "best ball, Sleeper sets it" : "his game has started"}</small></div></div>`).join("")}</div>` : ""}
      ${rest.length ? `<details class="slpalt"><summary>Not starting in ${rest.length} league${rest.length > 1 ? "s" : ""}</summary><div class="pcrest">${rest.map(x => `<span><b>${esc(x.name)}</b> · ${{bench:"bench", ir:"IR slot", taxi:"taxi squad", off:"league not active"}[x.where]}</span>`).join("")}</div></details>` : ""}
      ${!W.length ? `<div class="empty">He isn't on any of your rosters.</div>` : ""}`;
  }
  h += `</section>`;
  const keep = PC.pid ? null : { v: PC.q, focus: document.activeElement && document.activeElement.id === "pcQ" };
  el.dataset.who = "pc"; el.innerHTML = h; el.hidden = false;
  if(keep && keep.focus){ const i = $("pcQ"); if(i){ i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}
function pcListHTML(m){
  if(PC.q.trim().length < 2){
    // players already flagged this week, so the usual suspects are one tap away
    const flagged = []; const seen = new Set();
    for(const r of S.results || []) for(const pid of r.current || []){ if(seen.has(pid) || !pid || pid === "0") continue; const f = r._c && r._c[pid]; if(f && !f.locked && (OUT_STATUSES.has(f.status) || f.status === "Doubtful" || f.status === "Questionable" || f.marked)){ seen.add(pid); flagged.push(f); } }
    return flagged.length ? `<div class="lab">Your starters with an injury tag</div>${flagged.slice(0, 8).map(f => pcRow(f.pid, f.status)).join("")}` : `<div class="pchint">Search any player on your rosters.</div>`;
  }
  return m.length ? m.map(p => pcRow(p.id)).join("") : `<div class="pchint">No one by that name on your rosters.</div>`;
}
function pcRow(pid, st){
  const e = S.proj[pid] && S.proj[pid].player || {}, W = pcWhere(pid), n = W.filter(x => x.where === "start").length; st = st || e.injury_status;
  return `<button class="drow" data-pcpick="${esc(pid)}">${svgI("exposure", 18)}<span class="t"><b>${esc(pname(pid))}</b><small>${esc([e.position, e.team].filter(Boolean).join(" "))}${st ? ` · ${esc(st)}` : ""} · starting in ${n} of ${W.length}</small></span><span class="chev" aria-hidden="true">›</span></button>`;
}

document.addEventListener("input", e => { if(e.target.id !== "pcQ") return; PC.q = e.target.value; const l = $("pcList"); if(l) l.innerHTML = pcListHTML(pcMatches(PC.q)); });
document.addEventListener("submit", e => { if(e.target.id !== "pcForm") return; e.preventDefault(); const m = pcMatches(PC.q); if(m.length){ PC.pid = m[0].id; pcRender(); } });
document.addEventListener("click", e => {
  const el = e.target.closest("[data-pcx],[data-pcpick],[data-pcback],[data-pcmark],[data-pcfix],[data-pcall],[data-pcwaiv],[data-pcopen]"); if(!el) return;
  const d = el.dataset;
  if(d.pcopen){ openPcheck(); return; }
  if(d.pcx){ closePcheck(); return; }
  if(d.pcpick){ PC.pid = d.pcpick; pcRender(); return; }
  if(d.pcback){ PC.pid = null; pcRender(); setTimeout(() => { const i = $("pcQ"); if(i) i.focus(); }, 30); return; }
  if(d.pcmark){ haptic(); pcMark(PC.pid, d.pcmark === "1"); if(d.pcmark === "1") showToast(`${pname(PC.pid)} marked out: swaps lined up`); return; }
  if(d.pcwaiv){ closePcheck(); go("waivers"); return; }
  if(d.pcfix || d.pcall){
    const W = pcWhere(PC.pid), plans = W.filter(x => x.where === "start" && !x.locked && x.plan && x.sub && !x.done && (d.pcall || x.lid === d.pcfix)).map(x => x.plan);
    if(!plans.length) return;
    const el2 = $("sheet"); if(el2){ el2.dataset.who = ""; el2.hidden = true; }
    openSlp(slpOn() ? "plan" : "finish", plans);
  }
});

/* ---------- entry points ---------- */
// ask bar: a player's name offers "Where is he starting?" first when the words say out/injured/where
{ const base = interpret;
  interpret = function(raw){ const I = base(raw), P = I.players || [];
    if(P.length === 1 && ownedIn(P[0].id).length){
      const low = raw.toLowerCase(), urgent = /\b(out|injur\w*|hurt|ruled|inactive|where|starting|lineups?|which|scratch\w*|doubtful|questionable|bench|sit)\b/.test(low);
      const it = {icon:"lineups", label:`Where is ${P[0].name} starting?`, detail:"Every lineup he's in, with a swap if he's out", run:() => openPcheck(P[0].id), score: 999};
      if(urgent || raw.trim().split(/\s+/).length <= 3) I.list.unshift(it); else I.list.splice(1, 0, it);
    }
    return I; }; }
JUMPS.push({k:"pcheck", icon:"lineups", label:"Player check", detail:"Which lineups a player is in, and swaps if he's out", words:"player check where starting out injured ruled scratched find lineups which", run:() => openPcheck()});
// Lineups screen: a find-a-player row under the tabs
{ const base = viewFix;
  viewFix = function(){ return base().replace(`<div class="statusline" id="statusline"></div>`, `$&<button class="pcentry glass" data-pcopen="1">${svgI("exposure", 18)}<span class="t"><b>Player check</b><small>Someone just ruled out? See every lineup he's in.</small></span><span class="chev" aria-hidden="true">›</span></button>`); }; }
