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

/* =====================================================================
   FFU team score (Dec 23), from Elijah: bar height should mean something, be one algorithmic value used
   across our rankings, and break back down into the values of the team that produced it.
   0-100 within each league. Each part is the team's value against the best team in its league at that part,
   times the part's weight, so the parts add up to the score:
     Dynasty/keeper: Starters 40 (best lineup's projected points) · Future 35 (players' value over the next
       seasons on the FFU age curve) · Depth 10 (top 6 bench players' FFU value) · Picks 15 (draft picks' FFU value)
     Redraft: Starters 80 · Depth 20
   ===================================================================== */
const FFU_W = {dyn: [["st", "Starters", 40], ["fu", "Future", 35], ["dp", "Depth", 10], ["pk", "Picks", 15]],
               red: [["st", "Starters", 80], ["dp", "Depth", 20]]};
const FFU_C = new WeakMap();
function ffuScores(b, lg){
  if(!b || !b.teams) return null;
  const hit = FFU_C.get(b); if(hit) return hit;
  const W = (((lg && lg.settings) || {}).type | 0) === 0 ? FFU_W.red : FFU_W.dyn;
  const raw = b.teams.map(t => { const st = t.nowStarters instanceof Set ? t.nowStarters : new Set(t.nowStarters || []);
    const bench = (t.pl || []).filter(p => !st.has(p.id)).sort((a, c) => (c.v || 0) - (a.v || 0)).slice(0, 6);
    return {rid: t.rid, st: t.now || 0, fu: Math.max(0, (t.young || 0) - (t.pickVal || 0)), dp: bench.reduce((s, p) => s + (p.v || 0), 0), pk: t.pickVal || 0}; });
  const mx = {}; for(const [k] of W) mx[k] = Math.max(1e-9, ...raw.map(r => r[k]));
  const out = new Map();
  for(const r of raw){ const parts = W.map(([k, lab, w]) => ({k, lab, w, pts: w*r[k]/mx[k]}));
    const score = parts.reduce((s, p) => s + p.pts, 0), sc = Math.round(score);
    // whole-number parts that add up exactly to the whole-number score (largest remainder)
    parts.forEach(p => p.n = Math.floor(p.pts)); let left = sc - parts.reduce((s, p) => s + p.n, 0);
    parts.slice().sort((a, c) => (c.pts - c.n) - (a.pts - a.n)).forEach(p => { if(left > 0){ p.n++; left--; } });
    out.set(r.rid, {score, sc, parts, N: raw.length}); }
  const all = [...out.values()];
  all.slice().sort((a, c) => c.score - a.score).forEach((v, i) => v.rank = i + 1);
  W.forEach(([k], j) => all.slice().sort((a, c) => c.parts[j].pts - a.parts[j].pts).forEach((v, i) => v.parts[j].rank = i + 1));
  FFU_C.set(b, out);
  return out;
}
const ffuOf = x => { const m = x && x.b && ffuScores(x.b, x.r.league); return m ? m.get(x.b.me.rid) || null : null; };
const ffuTitle = fs => `FFU team score ${fs.sc}, ${ord(fs.rank)} of ${fs.N} in the league: ` + fs.parts.map(p => `${p.lab} ${p.n}/${p.w}`).join(" + ");
// the parts as a stacked gradient for small meters (bottom/left = Starters)
const ffuGrad = (fs, dir) => { let a = 0; const op = [1, .72, .5, .32];
  return `linear-gradient(${dir},` + fs.parts.map((p, i) => { const b0 = a/fs.score*100; a += p.pts; return `color-mix(in srgb,var(--lc) ${op[i]*100}%,transparent) ${b0.toFixed(1)}% ${(a/fs.score*100).toFixed(1)}%`; }).join(",") + ")"; };

/* Dec 23, from Elijah: order the scale by value. Contenders by production (starters + depth), most at the far left;
   rebuilders by future value (future + picks), most at the far right; Undecided in the middle by lean. Each bar is stacked
   so the value its lane is ranked by sits at the base, which draws a clean valley from production down and back up to future. */
// share of the lane's parts earned against each league's best (redraft has no future parts, so its rebuilders fall back to the lean)
const ffuFrac = (fs, ks) => { if(!fs) return null; const p = fs.parts.filter(q => ks.includes(q.k)), w = p.reduce((s, q) => s + q.w, 0); return w ? p.reduce((s, q) => s + q.pts, 0)/w : null; };
const ffuProd = fs => ffuFrac(fs, ["st", "dp"]), ffuFut = fs => ffuFrac(fs, ["fu", "pk"]);
const SPX_BASE = {contend: ["st", "dp", "fu", "pk"], rebuild: ["fu", "pk", "st", "dp"], middle: ["st", "fu", "dp", "pk"]};
function spxOrder(rows){
  const g = k => rows.filter(R => R.lane === k);
  const v = (R, f) => { const x = f(R.fs); return x == null ? (R.sp ? (R.sp.s + 1)/2 : 0) : x; };
  return g("contend").sort((a, c) => v(c, ffuProd) - v(a, ffuProd) || c.sp.s - a.sp.s)
    .concat(g("middle").sort((a, c) => c.sp.s - a.sp.s))
    .concat(g("rebuild").sort((a, c) => v(a, ffuFut) - v(c, ffuFut) || c.sp.s - a.sp.s))
    .concat(rows.filter(R => !SPX_BASE[R.lane]));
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
    for(const R of rows){ R.fs = ffuOf(R.x); if(spxStale(R)) spxFromSnap(R); if(R.snap) continue; if(R.lane !== "pending"){ R.sp = spxScore(R.x, R.me); } } return rows; }; }

// "Record" sorts by regular-season finish (place in its league), then win %, so it keeps working once the playoffs start
{ const i = LG_SORTS.findIndex(z => z[0] === "rec"); if(i >= 0) LG_SORTS[i] = ["rec", "Regular season"]; }
LG_SORTS.splice(1, 0, ["spx", "Contend → rebuild"], ["ffu", "FFU team score"]);
LG_NOTE.ffu = "FFU team score, best first: starters, future, depth and picks against the best team in each league.";
LG_NOTE.rec = "Regular-season finish in each league, best first. Ties go to the better record.";
LG_NOTE.spx = "Same order as the scale: most contending first, most rebuilding last.";
{ const _s = lgSortRows; lgSortRows = function(rows, s){
    if(s === "rec"){ const f = R => { const d = spxStand(R.x); return d ? (d.k - 1)/Math.max(1, d.N - 1) : 2; };
      return rows.sort((a, c) => f(a) - f(c) || c.f.wp - a.f.wp || c.f.pf - a.f.pf); }
    if(s === "spx"){ const on = spxOrder(rows.filter(R => R.sp)); return on.concat(rows.filter(R => !R.sp)); }
    if(s === "ffu"){ const f = R => R.fs ? R.fs.score : -1; return rows.sort((a, c) => f(c) - f(a)); }
    return _s.apply(this, arguments); }; }

// the scale: every team as one tick, ranked from most contending (left) to most rebuilding (right).
// Bar height is the team's FFU team score (Dec 23), stacked from its parts: starters at the bottom, then future, depth, picks. The lane names sit under their stretch of the scale and still filter.
/* Dec 23, from Elijah (phone recording): "the league columns preload out of order then clip into the right order; this should load in
   without the columns showing, and then rise from the bottom bar". The scale keeps one fixed shape from the first frame: while the
   leagues are still being read it is only the base line (with the status on it), and the columns rise once, after the arrival,
   when every team has its FFU score and the fresh data is in, so they come up already in their final order. Nothing above or
   below it moves when they do. */
function spxReady(rows, wait){
  if(wait || !rows.length || S.refreshWait || S.bpLoading || !S.bp) return false;
  // the teams are read but a league has no score (no roster values): it must not hold the others back
  return true;
}
/* the leagues as they last stood (lane, lean, FFU score, ranks), kept on this device. Until a league has been read again its row and its
   column use these, so on a reopen the graphic and the list are both there, in their real order, from the first frame (Jan 1, from
   Elijah: "is there a way we can shorten or remove this loading"). When the fresh read changes something, only that part moves. */
const SPXS = {v: null, by: null,
  get(id){ if(!this.by){ const v = store.get("spxSnap", null); this.by = new Map((Array.isArray(v) ? v : []).map(e => [e.id, e])); } return this.by.get(id); },
  save(rows){
    const v = rows.map(R => ({id: R.x.id, lane: R.lane, sp: {s: +R.sp.s.toFixed(4), sd: R.sp.sd, short: R.sp.short, po: R.sp.po}, now: R.f.now, fut: R.f.fut, age: R.f.age, lev: +(R.lev || 0).toFixed(4), tav: R.x.b && R.x.b.me.tav || null,
      fs: R.fs ? {score: +R.fs.score.toFixed(2), sc: R.fs.sc, rank: R.fs.rank, N: R.fs.N, parts: R.fs.parts.map(p => ({k: p.k, lab: p.lab, w: p.w, pts: +p.pts.toFixed(2), n: p.n, rank: p.rank}))} : null}));
    const j = JSON.stringify(v); if(j === this.v) return; this.v = j; this.by = new Map(v.map(e => [e.id, e])); store.set("spxSnap", v); }
};
// not read again yet: no team read, or (in the regular season, where the season sims count) no sims
const spxStale = R => !S.bp || S.bpLoading || (!R.me && !S.dir && !S.dirError && !spxPO(R.x.r.league));
function spxFromSnap(R){
  const e = SPXS.get(R.x.id); if(!e || !e.fs || !e.sp || !LANE[e.lane]) return;
  // the record and place come from this open's rosters; only what needs the slower team read is taken from the saved copy
  const sd = spxStand(R.x) || e.sp.sd;
  R.snap = true; R.fs = e.fs; R.sp = {...e.sp, sd, why: []}; R.lane = R.x.userSet ? spxLane(R.x, R.sp) : e.lane; R.lev = e.lev || 0; R.tav = e.tav || null;
  for(const k of ["now", "fut", "age"]) if(R.f[k] == null && e[k] != null) R.f[k] = e[k];
}
function spxHTML(all, n, status, wait){
  if(!all.length) return "";
  const rows = spxOrder(all.filter(R => R.sp)), snap = rows.some(R => R.snap);
  // enough leagues known from the saved copy: show them now (a league joined since then takes its place when it has been read)
  const ready = rows.length && (SPX.up || rows.filter(R => R.fs).length >= all.length*(snap ? .8 : 1) || spxReady(rows, wait));
  if(ready) SPX.up = true;
  if(ready && !snap && !S.refreshWait && !rows.some(spxStale)) SPXS.save(rows);
  if(!ready){
    const st = status || `<span class="lgstatus"><i class="lgspin" aria-hidden="true"></i>Reading your leagues</span>`;
    return `<div class="spx wait" role="group" aria-label="Your teams from contending to rebuilding" aria-busy="true">
    <div class="spends" aria-hidden="true"><span>Win now <i>· production</i></span><em>Height · FFU team score</em><span><i>future value ·</i> Build for later</span></div>
    <div class="spbar pre" id="spbar"><span class="spwait">${st}</span></div>
    <div class="splanes" aria-hidden="true"><span class="spl"><b>0</b><span>Contending</span></span></div>
    <div class="spread" id="spread"><span class="sphint">&nbsp;</span></div>
  </div>`; }
  SPX.rows = rows;
  if(SPX.sel && !rows.some(R => R.x.id === SPX.sel)) SPX.sel = null;
  const si = rows.findIndex(R => R.x.id === SPX.sel);
  const ticks = rows.map((R, i) => { const fs = R.fs, h = fs ? fs.score : 18 + 82*Math.abs(R.sp.s);
    const base = SPX_BASE[R.lane] || SPX_BASE.middle, lead = R.lane === "middle" ? 4 : 2;
    const st = fs ? base.map((k, j) => fs.parts.find(p => p.k === k)).filter(Boolean).map((p, j) => `<b class="pp-${p.k} ${j < lead ? "sk1" : "sk2"}${j ? "" : " b0"}" style="flex:${Math.max(.01, p.pts).toFixed(2)}"></b>`).join("") : `<b class="pp-st sk1 b0" style="flex:1"></b>`;
    return `<i class="spt l-${R.lane}${spxNear(i, si)}${R.x.alert === "crit" ? " fix" : ""}${spxMove(R.x.id, i, h)}" style="--h:${h.toFixed(0)}%;--lc:${LANE[R.lane].col};--d:${spxDelay(i, rows.length)}ms${SPX.mvS}" data-i="${i}"><span class="sps">${st}</span></i>`; }).join("");
  const lab = {contend: "Contending", middle: "Undecided", rebuild: "Rebuilding"};
  const segs = ["contend", "middle", "rebuild"].filter(k => n[k]).map(k => `<button class="spl k-${k}${LGP.filt === k ? " on" : ""}" data-lgf="${LGP.filt === k ? "all" : k}" style="--lc:${LANE[k].col};flex:${n[k]}" aria-pressed="${LGP.filt === k}" title="${LGP.filt === k ? "Show all leagues" : `Show only ${lab[k].toLowerCase()}`}"><b>${n[k]}</b><span>${lab[k]}</span></button>`).join("");
  return `<div class="spx" role="group" aria-label="Your teams from contending to rebuilding">
    <div class="spends" aria-hidden="true"><span>Win now <i>· production</i></span><em>Height · FFU team score</em><span><i>future value ·</i> Build for later</span></div>
    <div class="spbar${rows.length > 120 ? " dense" : ""}${si >= 0 ? " sel" : ""}${spxRiseCls()}" id="spbar" data-spx tabindex="0" style="${si >= 0 ? spxPos(si, rows) : ""}" aria-label="Scale of ${rows.length} teams. Use the arrow keys to move, Enter to open a team.">${ticks}<i class="spmk"></i></div>
    <div class="splanes">${segs}</div>
    <div class="spread" id="spread" aria-live="polite">${SPX.sel || !status ? spxRead() : `<span class="sphint spst">${status}</span>`}</div>
  </div>`;
}
/* Dec 23, from Elijah: the bars rise from the base line, super smooth and zero stutter, instead of popping in late.
   They wait (flat on the line) until the scale is on screen, then grow left to right, transform only (on the compositor).
   The start time is kept, so a re-render mid-rise picks each bar up where it was (negative delay) instead of restarting it. */
const SPX_RISE = {t0: null, done: false, dur: 900, spread: 650};
const spxRiseOK = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
function spxRiseCls(){
  if(SPX_RISE.done || !spxRiseOK()) return "";
  if(SPX_RISE.t0 == null){ requestAnimationFrame(spxRiseWatch); return " pre"; }
  if(performance.now() - SPX_RISE.t0 > SPX_RISE.dur + SPX_RISE.spread + 100){ SPX_RISE.done = true; return ""; }
  return " rise";
}
function spxRiseWait(){
  const c = document.body.classList; if(!INTRO.busy()) return 0;
  if(INTRO.pending || c.contains("ffuhyper") || c.contains("ffupre") || !(c.contains("ffuquick") || c.contains("ffuintro"))) return 60;
  // the quick docking has the panel in place after .6 s, the sign-in one after about 2.4 s
  const left = INTRO.until - performance.now(), at = c.contains("ffuquick") ? INTRO.QLEN - 600 : 2000; return left > at ? Math.max(30, left - at) : 0;
}
const spxDelay = (i, n) => SPX_RISE.t0 == null || SPX_RISE.done ? 0 : Math.round(i/Math.max(1, n - 1)*SPX_RISE.spread - (performance.now() - SPX_RISE.t0));
let SPX_IO = null;
function spxRiseWatch(){
  const bar = $("spbar"); if(!bar || SPX_RISE.t0 != null) return;
  // Jan 1: already drawn (flat) behind the stars, they rise as the page docks. Nothing is rebuilt for it, only transforms run
  const w = spxRiseWait(); if(w){ clearTimeout(SPX_RISE.tm); SPX_RISE.tm = setTimeout(spxRiseWatch, w); return; }
  if(SPX_IO) SPX_IO.disconnect();
  SPX_IO = new IntersectionObserver(es => { if(!es.some(e => e.isIntersecting) || SPX_RISE.t0 != null) return;
    SPX_IO.disconnect(); SPX_IO = null;
    const b = $("spbar"); if(!b) return;
    // two frames: the flat state is painted before the rise starts, so the first frame never jumps
    requestAnimationFrame(() => requestAnimationFrame(() => { SPX_RISE.t0 = performance.now(); const c = $("spbar"); if(!c) return;
      const ts = c.querySelectorAll(".spt"); ts.forEach((t, i) => t.style.setProperty("--d", spxDelay(i, ts.length) + "ms"));
      c.classList.remove("pre"); c.classList.add("rise");
      setTimeout(() => { SPX_RISE.done = true; const d = $("spbar"); if(d) d.classList.remove("rise"); }, SPX_RISE.dur + SPX_RISE.spread + 120); })); }, {threshold: .35});
  SPX_IO.observe(bar);
}
/* after the columns are up, a column whose place or height changes glides there (transform only) instead of jumping;
   a re-render mid-glide carries on from where it was */
SPX.pos = new Map(); SPX.mv = new Map(); SPX.mvS = "";
function spxMove(id, i, h){
  SPX.mvS = "";
  if(!SPX_RISE.done){ SPX.pos.set(id, {i, h}); return ""; }
  const p = SPX.pos.get(id), now = performance.now(); SPX.pos.set(id, {i, h});
  if(p && (p.i !== i || Math.abs(p.h - h) > .6)){ const m = SPX.mv.get(id), was = m && now - m.t < 700 ? m : null;
    SPX.mv.set(id, {dx: (p.i - i) + (was ? was.dx*(1 - (now - was.t)/700) : 0), hs: Math.max(.05, p.h/Math.max(1, h)), t: now}); }
  const m = SPX.mv.get(id); if(!m) return "";
  const el = now - m.t; if(el >= 700){ SPX.mv.delete(id); return ""; }
  SPX.mvS = `;--dx:${m.dx.toFixed(2)};--hs:${m.hs.toFixed(3)};--md:${-Math.round(el)}ms`;
  return " mv";
}
const spxNear = (i, si) => si < 0 ? "" : i === si ? " on" : Math.abs(i - si) === 1 ? " n1" : Math.abs(i - si) === 2 ? " n2" : "";
const spxPos = (i, rows) => `--x:${((i + .5)/rows.length*100).toFixed(2)}%;--sc:${LANE[rows[i].lane].col}`;
function spxRead(){
  const rows = SPX.rows || [], i = rows.findIndex(R => R.x.id === SPX.sel);
  if(i < 0) return `<span class="sphint">${matchMedia("(hover:hover)").matches ? "Point at the scale to find a team · click to manage" : "Slide along the scale · tap a team to manage"}<span class="spkey"><b>Height = FFU score</b><span><i class="kb"></i>Ranked value</span><span><i class="ko"></i>Rest of score</span></span></span>`;
  const R = rows[i], v = R.sp, d = v.sd, lean = R.lane === "contend" ? "Contending" : R.lane === "rebuild" ? "Rebuilding" : "Undecided";
  // Dec 21: one line, no filler: record, finish, then the one thing that moved it most
  const finish = d ? `${ord(d.k)}/${d.N}${d.inPO && v.po ? " · playoffs" : ""}` : "";
  const line = [R.x.r.bestBall ? "" : R.x.rec, finish, v.short].filter(Boolean).join(" · ");
  // Dec 23: the big number is the FFU team score, and the parts under it add up to it
  const fs = R.fs, rk = fs ? `<span class="sprk ffu" title="${esc(ffuTitle(fs))}"><b>${fs.sc}</b><small>FFU</small></span>` : `<span class="sprk"><b>${i + 1}</b><small>of ${rows.length}</small></span>`;
  const base = SPX_BASE[R.lane] || SPX_BASE.middle, lead = R.lane === "middle" ? 4 : 2;
  const parts = fs ? `<span class="spff">${base.map(k => fs.parts.find(p => p.k === k)).filter(Boolean).map((p, j) => `<span><i class="${j < lead ? "sk1" : "sk2"}${j ? "" : " b0"} pp-${p.k}"></i>${p.lab} <b>${p.n}</b><u>/${p.w}</u></span>`).join("")}<span class="spfr">${ord(fs.rank)} of ${fs.N}</span></span>` : "";
  return `<button class="spgo" data-team="${R.x.id}" style="--lc:${LANE[R.lane].col}">${rk}<span class="spt2"><b>${esc(R.x.name)}</b><small><em>${lean}</em> · ${esc(line)}</small>${parts}</span><span class="spmg" aria-label="Manage"></span></button>`;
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

/* =====================================================================
   FFU team score on the Team page (Dec 23): the score and its parts, then the league ranked by it.
   Same numbers as the Home scale (ffuScores), so a team reads the same everywhere.
   ===================================================================== */
function ffuTeamHTML(x){
  const b = x && x.b, m = b && ffuScores(b, x.r.league); if(!m) return "";
  const me = m.get(b.me.rid); if(!me) return "";
  const lc = LANE[x.dir === "contend" ? "contend" : x.dir === "rebuild" ? "rebuild" : "middle"].col;
  const tone = ["b0", "sk1", "sk2", "sk3"];
  const bar = (fs, cls) => `<span class="ffbar ${cls || ""}" style="--w:${fs.sc}%">${fs.parts.map((p, j) => `<b class="${tone[j]}" style="flex:${Math.max(.01, p.pts).toFixed(2)}"></b>`).join("")}</span>`;
  const parts = me.parts.map((p, j) => `<span class="ffp"><i class="${tone[j]}"></i><span>${p.lab}</span><b>${p.n}<u>/${p.w}</u></b><small>${ord(p.rank)}</small></span>`).join("");
  const rows = b.teams.map(t => ({t, fs: m.get(t.rid)})).filter(z => z.fs).sort((a, c) => c.fs.score - a.fs.score);
  const open = !!FFUT.open[x.id], show = open ? rows : rows.slice(0, 5);
  if(!open && !show.some(z => z.t.rid === b.me.rid)){ show.pop(); show.push(rows.find(z => z.t.rid === b.me.rid)); }
  const row = z => { const mine = z.t.rid === b.me.rid;
    return `<li class="${mine ? "me" : ""}"><span class="fr">${z.fs.rank}</span><img src="${esc(z.t.av || SLP_DEF_AV)}" alt="" loading="lazy" onerror="this.onerror=null;this.src=SLP_DEF_AV"><span class="fn">${esc(z.t.name)}${z.t.rec ? `<small>${esc(z.t.rec)}</small>` : ""}</span>${bar(z.fs)}<b class="fs">${z.fs.sc}</b></li>`; };
  return `<section class="ffteam glass rise" style="--lc:${lc}" aria-label="FFU team score">
    <div class="fftop"><div class="ffbig" title="${esc(ffuTitle(me))}"><b>${me.sc}</b><small>FFU team score</small><em>${ord(me.rank)} of ${me.N} in the league</em></div>
      <div class="ffparts">${bar(me, "big")}<div class="ffpl">${parts}</div></div></div>
    <div class="fflab"><span>League by FFU team score</span><small>Each part: your value ÷ the league's best × its weight</small></div>
    <ol class="fflist">${show.map(row).join("")}</ol>
    ${rows.length > 5 ? `<button class="ffmore" data-ffopen="${x.id}">${open ? "Show less" : `Show all ${rows.length} teams`}</button>` : ""}
  </section>`;
}
const FFUT = {open: {}};
document.addEventListener("click", e => { const o = e.target.closest("[data-ffopen]"); if(!o) return; const id = o.dataset.ffopen; FFUT.open[id] = !FFUT.open[id]; render(); });

/* Jan 1: on a first sign-in the teams are read while the stars still cover the page, and the reading pauses for the docking itself, so nothing
   competes with it. This starts loadBlueprints as defined so far: the copy in intro.js waits for the whole arrival. */
const spxLanding = () => { const c = document.body.classList; return INTRO.busy() && !c.contains("ffuhyper") && !INTRO.pending; };
let bpAt = 0;   // several teams in a row, up to 8 ms, then the screen gets its turn
bpTurn = async () => { if(performance.now() - bpAt < 8 && !uiBusy() && !spxLanding()) return;
  await uiIdle(); while(spxLanding()) await new Promise(r => setTimeout(r, Math.max(40, Math.min(400, INTRO.until - performance.now() + 60))));
  if(performance.now() - bpAt > 8) bpAt = performance.now(); };
{ const _bp = loadBlueprints, _la = loadAll; loadAll = async function(week, opts){ const r = await _la.apply(this, arguments);
    if(INTRO.busy() && !(opts && (opts.fast || opts.quiet)) && S.results.length && !S.refreshWait && !S.bp && !S.bpLoading) _bp();
    return r; }; }
