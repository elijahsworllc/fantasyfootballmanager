/* =====================================================================
   Contend-to-rebuild spectrum (Dec 21, 2026), from Elijah:
   "29 teams show as Undecided. Most are clearly decided: they're winning teams or they've already sold
   capital for picks. Contending doesn't require buying vets and rebuilding doesn't require selling every
   vet. Make the visual at the top a scale, contending on one end and rebuilding on the other, the teams in
   the middle ranked accordingly, and let me tap a team there to manage it."

   Every team gets one lean score from -1 (all-in rebuild) to +1 (all-in contend), built from what the
   team has already done and where it stands. No single move is required for either side:
   - Regular-season finish (place in its league; a playoff spot counts extra). With season sims running
     (regular season), playoff odds are blended in.
   - Win-now rank (best lineup's value against the league).
   - Draft capital against the league: extra firsts and a pick stash above the league's middle lean rebuild;
     traded-away firsts lean contend.
   - Win-now rank against future rank (built for now, or built for later).
   - Value-weighted roster age against the league.
   Redraft leagues use finish and win-now only. A playoff team is always on the contend side.
   Lanes: contend >= +0.10, rebuild <= -0.10, Undecided only in between. A lane you set yourself wins.
   ===================================================================== */
const SPX = {sel: null, cache: new Map(), raw: null, rawAt: null};
const SPX_CUT = 0.10;
const spxCl = v => Math.max(-1, Math.min(1, v));
// regular season over and the playoffs on for this league
const spxPO = lg => (S.week || 0) >= (((lg && lg.settings) || {}).playoff_week_start || 15);

// regular-season standing from Sleeper's records (win %, then points for)
function spxStand(x){
  if(SPX.rawAt !== S.raw){ SPX.raw = new Map(); for(const z of S.raw || []) if(z && z.lg) SPX.raw.set(z.lg.league_id, z); SPX.rawAt = S.raw; }
  const z = SPX.raw.get(x.id), rs = z && Array.isArray(z.rosters) ? z.rosters : null; if(!rs || !x.r.roster) return null;
  const st = r => r.settings || {}, wp = r => { const s = st(r), g = (s.wins || 0) + (s.losses || 0) + (s.ties || 0); return g ? ((s.wins || 0) + (s.ties || 0)/2)/g : 0; };
  const pf = r => (st(r).fpts || 0) + (st(r).fpts_decimal || 0)/100;
  const o = rs.slice().sort((a, c) => wp(c) - wp(a) || pf(c) - pf(a));
  const k = o.findIndex(r => r.roster_id === x.r.roster.roster_id);
  if(k < 0) return null;
  const P = Math.min(((x.r.league.settings || {}).playoff_teams) || 6, rs.length);
  return {k: k + 1, N: rs.length, P, wp: wp(x.r.roster), inPO: k + 1 <= P};
}

function spxScore(x, me){
  const b = x.b, sd = spxStand(x), key = (S.loadedAt ? +S.loadedAt : 0) + ":" + (b ? 1 : 0) + ":" + (me ? me.odds.po.toFixed(3) : "-");
  const hit = SPX.cache.get(x.id); if(hit && hit.key === key) return hit.v;
  const N = sd ? sd.N : b ? b.N : 12, po = spxPO(x.r.league);
  let rec = sd ? 1 - 2*(sd.k - 1)/Math.max(1, sd.N - 1) : 0;
  if(sd && sd.inPO) rec = spxCl(rec + .35);
  if(me && !po) rec = .5*rec + .5*(2*me.odds.po - 1);
  const why = [];
  let s;
  if(!b){ s = rec; }
  else {
    const nr = b.me.nowRank, fr = b.me.futRank, bn = b.N;
    const now = 1 - 2*(nr - 1)/Math.max(1, bn - 1);
    const tilt = spxCl((fr - nr)/Math.max(1, bn - 1)*1.6);
    const pk = b.me.picks || [], seasons = new Set(pk.map(p => p.season)).size || 3, f1 = pk.filter(p => p.round === 1).length;
    const med = (a => { const q = a.slice().sort((u, v) => u - v); return q[q.length >> 1] || 0; });
    const pvMed = med(b.teams.map(t => t.pickVal || 0)), ageMed = med(b.teams.map(t => t.age || 26));
    const dyn = ((x.r.league.settings || {}).type === 2 || (x.r.league.settings || {}).type === 1) && pvMed > 0;
    if(dyn){
      const pick = spxCl(-(f1 - seasons)*.35 - ((b.me.pickVal || 0)/pvMed - 1)*.8);
      const age = spxCl(((b.me.age || ageMed) - ageMed)/2);
      s = .30*rec + .20*now + .22*pick + .18*tilt + .10*age;
      if(f1 > seasons) why.push(`+${f1 - seasons} 1st${f1 - seasons > 1 ? "s" : ""}`);
      else if(f1 < seasons) why.push(`−${seasons - f1} 1st${seasons - f1 > 1 ? "s" : ""}`);
      if(Math.abs(tilt) >= .3) why.push(tilt > 0 ? `win-now ${ord(nr)}, future ${ord(fr)}` : `future ${ord(fr)}, win-now ${ord(nr)}`);
      else why.push(`win-now ${ord(nr)}`);
      if(age <= -.5) why.push("young roster"); else if(age >= .5) why.push("older roster");
    } else { s = .55*rec + .45*now; why.push(`win-now ${ord(nr)}`); }
  }
  if(sd && sd.inPO && po) s = Math.max(s, SPX_CUT + .05);   // made the playoffs: on the contend side, whatever else is true
  const v = {s: spxCl(s), sd, why, po, short: why[0] && /^[+−]\d/.test(why[0]) ? why[0] : ""};
  SPX.cache.set(x.id, {key, v});
  return v;
}

// a lane you set yourself (Team page) wins; otherwise the score decides
const spxLane = (x, v) => x.userSet ? (x.dir === "contend" ? "contend" : x.dir === "rebuild" ? "rebuild" : "middle") : v.s >= SPX_CUT ? "contend" : v.s <= -SPX_CUT ? "rebuild" : "middle";
{ const _lo = laneOf; laneOf = function(x, me){
    const r = _lo(x, me);
    // still waiting on the season sims in the regular season: keep "Simulating" until they land
    if(r === "pending" && !spxPO(x.r.league)) return r;
    return spxLane(x, spxScore(x, me));
  }; }
{ const _rows = lgRows; lgRows = function(){ const rows = _rows.apply(this, arguments);
    for(const R of rows) if(R.lane !== "pending"){ R.sp = spxScore(R.x, R.me); } return rows; }; }

// "Record" sorts by regular-season finish (place in its league), then win %, so it keeps working once the playoffs start
{ const i = LG_SORTS.findIndex(z => z[0] === "rec"); if(i >= 0) LG_SORTS[i] = ["rec", "Regular season"]; }
LG_SORTS.splice(1, 0, ["spx", "Contend → rebuild"]);
LG_NOTE.rec = "Regular-season finish in each league, best first. Ties go to the better record.";
LG_NOTE.spx = "Same order as the scale: most contending first, most rebuilding last.";
{ const _s = lgSortRows; lgSortRows = function(rows, s){
    if(s === "rec"){ const f = R => { const d = spxStand(R.x); return d ? (d.k - 1)/Math.max(1, d.N - 1) : 2; };
      return rows.sort((a, c) => f(a) - f(c) || c.f.wp - a.f.wp || c.f.pf - a.f.pf); }
    if(s === "spx"){ const f = R => R.sp ? R.sp.s : -9; return rows.sort((a, c) => f(c) - f(a)); }
    return _s.apply(this, arguments); }; }

// the scale: every team as one tick, ranked from most contending (left) to most rebuilding (right).
// Tick height is how far the team leans. The lane names sit under their stretch of the scale and still filter.
function spxHTML(all, n){
  const rows = all.filter(R => R.sp).sort((a, c) => c.sp.s - a.sp.s);
  if(!rows.length) return "";
  SPX.rows = rows;
  if(SPX.sel && !rows.some(R => R.x.id === SPX.sel)) SPX.sel = null;
  const si = rows.findIndex(R => R.x.id === SPX.sel);
  const ticks = rows.map((R, i) => { const s = R.sp.s, h = 18 + 82*Math.abs(s);
    return `<i class="spt l-${R.lane}${spxNear(i, si)}${R.x.alert === "crit" ? " fix" : ""}" style="--h:${h.toFixed(0)}%;--lc:${LANE[R.lane].col}" data-i="${i}"></i>`; }).join("");
  const lab = {contend: "Contending", middle: "Undecided", rebuild: "Rebuilding"};
  const segs = ["contend", "middle", "rebuild"].filter(k => n[k]).map(k => `<button class="spl k-${k}${LGP.filt === k ? " on" : ""}" data-lgf="${LGP.filt === k ? "all" : k}" style="--lc:${LANE[k].col};flex:${n[k]}" aria-pressed="${LGP.filt === k}" title="${LGP.filt === k ? "Show all leagues" : `Show only ${lab[k].toLowerCase()}`}"><b>${n[k]}</b><span>${lab[k]}</span></button>`).join("");
  return `<div class="spx" role="group" aria-label="Your teams from contending to rebuilding">
    <div class="spends" aria-hidden="true"><span>Win now</span><span>Build for later</span></div>
    <div class="spbar${rows.length > 120 ? " dense" : ""}${si >= 0 ? " sel" : ""}" id="spbar" data-spx tabindex="0" style="${si >= 0 ? spxPos(si, rows) : ""}" aria-label="Scale of ${rows.length} teams. Use the arrow keys to move, Enter to open a team.">${ticks}<i class="spmk"></i></div>
    <div class="splanes">${segs}</div>
    <div class="spread" id="spread" aria-live="polite">${spxRead()}</div>
  </div>`;
}
const spxNear = (i, si) => si < 0 ? "" : i === si ? " on" : Math.abs(i - si) === 1 ? " n1" : Math.abs(i - si) === 2 ? " n2" : "";
const spxPos = (i, rows) => `--x:${((i + .5)/rows.length*100).toFixed(2)}%;--sc:${LANE[rows[i].lane].col}`;
function spxRead(){
  const rows = SPX.rows || [], i = rows.findIndex(R => R.x.id === SPX.sel);
  if(i < 0) return `<span class="sphint">${matchMedia("(hover:hover)").matches ? "Point at the scale to find a team · click to manage" : "Slide along the scale · tap a team to manage"}</span>`;
  const R = rows[i], v = R.sp, d = v.sd, lean = R.lane === "contend" ? "Contending" : R.lane === "rebuild" ? "Rebuilding" : "Undecided";
  // Dec 21: one line, no filler: record, finish, then the one thing that moved it most
  const finish = d ? `${ord(d.k)}/${d.N}${d.inPO && v.po ? " · playoffs" : ""}` : "";
  const line = [R.x.r.bestBall ? "" : R.x.rec, finish, v.short].filter(Boolean).join(" · ");
  return `<button class="spgo" data-team="${R.x.id}" style="--lc:${LANE[R.lane].col}"><span class="sprk"><b>${i + 1}</b><small>of ${rows.length}</small></span><span class="spt2"><b>${esc(R.x.name)}</b><small><em>${lean}</em> · ${esc(line)}</small></span><span class="spmg" aria-label="Manage"></span></button>`;
}
function spxPick(i, open){
  const rows = SPX.rows || []; if(!rows.length) return;
  i = Math.max(0, Math.min(rows.length - 1, i)); const id = rows[i].x.id;
  if(open){ SPX.sel = id; const b = document.createElement("button"); b.dataset.team = id; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); return; }
  if(SPX.sel === id) return;
  SPX.sel = id;
  const bar = $("spbar");
  if(bar){ for(const t of bar.querySelectorAll(".spt.on,.spt.n1,.spt.n2")) t.classList.remove("on", "n1", "n2");
    for(let k = i - 2; k <= i + 2; k++){ const t = bar.children[k]; if(t && t.classList.contains("spt")){ const c = spxNear(k, i).trim(); if(c) t.classList.add(c); } }
    bar.classList.add("sel"); bar.setAttribute("style", spxPos(i, rows)); }
  const rd = $("spread"); if(rd) rd.innerHTML = spxRead();
}
const spxIdx = (bar, cx) => { const r = bar.getBoundingClientRect(), n = bar.children.length - 1; return Math.floor((cx - r.left)/r.width*n); };
{ let drag = null;
  document.addEventListener("pointerdown", e => { const bar = e.target.closest("[data-spx]"); if(!bar) return;
    drag = {bar, x0: e.clientX, id: e.pointerId, was: SPX.sel, moved: false}; spxPick(spxIdx(bar, e.clientX)); });
  document.addEventListener("pointermove", e => {
    if(drag && e.pointerId === drag.id){ if(Math.abs(e.clientX - drag.x0) > 6) drag.moved = true; spxPick(spxIdx(drag.bar, e.clientX)); return; }
    if(e.pointerType === "mouse"){ const bar = e.target.closest("[data-spx]"); if(bar) spxPick(spxIdx(bar, e.clientX)); } }, {passive: true});
  document.addEventListener("pointerup", e => { if(!drag || e.pointerId !== drag.id) return; const d = drag; drag = null;
    // a mouse click opens the team; on a phone the first tap picks, a second tap on the same team opens it
    if(!d.moved && (e.pointerType === "mouse" || d.was === SPX.sel)) spxPick(spxIdx(d.bar, e.clientX), true); });
  document.addEventListener("pointercancel", () => { drag = null; });
  document.addEventListener("keydown", e => { const bar = e.target.closest && e.target.closest("[data-spx]"); if(!bar) return;
    const rows = SPX.rows || [], i = rows.findIndex(R => R.x.id === SPX.sel);
    if(e.key === "ArrowRight" || e.key === "ArrowLeft"){ e.preventDefault(); spxPick(i < 0 ? 0 : i + (e.key === "ArrowRight" ? 1 : -1)); }
    else if(e.key === "Enter" && i >= 0){ e.preventDefault(); spxPick(i, true); } });
}

/* Dec 21: sort is one button in the style of the menu button (lines icon + the current order) that opens a short list */
function lgSortBtn(s){
  const cur = (LG_SORTS.find(z => z[0] === s) || LG_SORTS[0])[1], open = !!LGP.menu;
  return `<span class="lgsortw"><button class="lgsortb${open ? " on" : ""}" data-lgmenu aria-haspopup="listbox" aria-expanded="${open}"><i class="lglines" aria-hidden="true"><b></b><b></b><b></b></i><span>${esc(cur)}</span></button>${open ? `<div class="lgmenu" role="listbox" aria-label="Sort leagues">${LG_SORTS.map(([k, l]) => `<button role="option" aria-selected="${k === s}" class="${k === s ? "on" : ""}" data-lgsort="${k}">${esc(l)}</button>`).join("")}</div>` : ""}</span>`;
}
document.addEventListener("click", e => {
  if(e.target.closest("[data-lgmenu]")){ LGP.menu = !LGP.menu; render(); return; }
  if(LGP.menu && (e.target.closest("[data-lgsort]") || !e.target.closest(".lgmenu"))){ LGP.menu = false; if(!e.target.closest("[data-lgsort]")) render(); }
}, true);
document.addEventListener("keydown", e => { if(e.key === "Escape" && LGP.menu){ LGP.menu = false; render(); } });
