/* =====================================================================
   Playoff Prep (Dec 7, 2026)
   One league at a time, for the teams that are in or close: where the race stands, what this week decides,
   and your roster against the playoff schedule.
   - The race: every team in one of four tiers, worked out the way Sleeper seeds (record, then points for,
     then points against; division winners first). "Clinched" and "Eliminated" are mathematical: every way the
     remaining regular-season games can go is played out (exact up to 18 games, about three weeks of a 12-team
     league). A tie in wins counts against the team, because points for can still move. Median leagues: each
     week's median wins go wherever hurts (or helps) the team most. Longer runs use safe bounds instead.
   - Scenarios for next week: "Clinches with a win", "Out with a loss and a Rebels win", from the same playout.
   - Odds: a season sim on the real remaining schedule (playoffs, bye, title, and what this week's game is worth).
   - Your roster, Sleeper-style, with each player's remaining and playoff-week opponents graded by how many
     points that defense allows to the position.
   ===================================================================== */

/* ---------- the math (pure: no DOM, no app state) ----------
   M = {N, P (playoff teams), B (byes), D (divisions, 0 = none), div (team -> division index), w (wins, ties as half),
        pf, pa, median (bool), weeks: [[[a, b], ...] | null, ...] (remaining regular-season pairings, team indexes)} */
function poByes(P){ if(P < 3) return 0; let p2 = 1; while(p2 < P) p2 *= 2; return p2 - P; }
// seed range for team x when final head-to-head wins are W; mw = median games left (flat leagues only). Written into out:
// [0] tl = ties lost (worst case), [1] tlx = worst case when only an outright pass counts ("out only on a tiebreak"),
// [2] tw = ties won (best case). With medians, the other teams' median wins go where they hurt x most (tl, tlx) or least (tw).
// Allocation-free: it runs for every team in every playout. bk is scratch space of length >= mw + 2.
function poRangeFlat(N, W, x, mw, out, bk){
  const half = N >> 1, wx = W[x];
  for(let strict = 0; strict < 2; strict++){
    let ahead = 1, budget = mw*half;
    for(let d = 0; d <= mw; d++) bk[d] = 0;
    for(let j = 0; j < N; j++){ if(j === x) continue; const d = strict ? Math.floor(wx - W[j]) + 1 : Math.ceil(wx - W[j]);
      if(d <= 0) ahead++; else if(d <= mw) bk[d]++; }
    for(let d = 1; d <= mw && budget >= d; d++){ const k = Math.min(bk[d], Math.floor(budget/d)); ahead += k; budget -= k*d; }
    out[strict] = ahead;
  }
  // best: x wins every median game; the rest go where they don't lift anyone past x, if they can
  const wb = wx + mw; let budget = mw*(half > 1 ? half - 1 : 0), ahead = 1, free = 0;
  for(let d = 0; d <= mw; d++) bk[d] = 0;
  for(let j = 0; j < N; j++){ if(j === x) continue;
    if(W[j] > wb){ ahead++; free += mw; continue; }
    const c = Math.min(mw, Math.floor(wb - W[j])); free += c; bk[mw - c]++; }
  if(budget > free){ let E = budget - free; for(let e = mw; e >= 1 && E > 0; e--){ const k = Math.min(bk[e], Math.ceil(E/e)); ahead += k; E -= k*e; } }
  out[2] = ahead;
  return out;
}
// divisions: winners are seeded first; wins are final (no medians)
function poRangeDiv(D, div, W, x, out){
  const N = W.length, dx = div[x], mx = new Array(D).fill(-Infinity), wx = W[x];
  for(let j = 0; j < N; j++) if(j !== x && W[j] > mx[div[j]]) mx[div[j]] = W[j];
  const seed = strict => {   // strict: a tie goes against x
    const ge = v => strict ? v >= wx : v > wx;
    if(strict ? wx > mx[dx] : wx >= mx[dx]){ let s = 1; for(let d = 0; d < D; d++) if(d !== dx && ge(mx[d])) s++; return s; }
    let A = 0, k = 0; for(let j = 0; j < N; j++) if(j !== x && ge(W[j])) A++; for(let d = 0; d < D; d++) if(ge(mx[d])) k++;
    return D + 1 + A - k; };
  out[0] = seed(true); out[1] = out[2] = seed(false);
  return out;
}
// every way the remaining games can go, in slices so a long playout never freezes the screen.
// poExactInit returns null when there are too many games (the bounds take over); poExactStep runs up to n playouts.
function poExactInit(M, cap){
  const N = M.N, games = [];
  for(let wi = 0; wi < M.weeks.length; wi++){ const pr = M.weeks[wi]; if(!pr) return null; for(const [a, b] of pr) games.push([a, b, wi]); }
  const G = games.length, mw = M.median ? M.weeks.length : 0;
  if(G > (cap || 18) || (M.D && mw)) return null;
  const g0 = []; for(let i = 0; i < G; i++) if(games[i][2] === 0) g0.push(i);
  const K = g0.length, gOf = new Int32Array(N).fill(-1);
  g0.forEach(gi => { gOf[games[gi][0]] = gi; gOf[games[gi][1]] = gi; });
  const W = new Float64Array(N); for(let i = 0; i < N; i++) W[i] = M.w[i];
  const ga = games.map(g => g[0]), gb = games.map(g => g[1]); for(let g = 0; g < G; g++) W[gb[g]]++;   // m = 0: every b side wins
  return {exact:true, M, N, G, mw, games, g0, K, gOf, ga, gb, W, m:0, end:2 ** G, out:new Int32Array(3), bk:new Int32Array(mw + 2),
    worst:new Int32Array(N), worstx:new Int32Array(N), best:new Int32Array(N).fill(99),
    cw:new Int32Array(N*2), cb:new Int32Array(N*2).fill(99),                  // [x][x's next result]: worst / best seed
    ccw:new Int32Array(N*2*K*2), ccb:new Int32Array(N*2*K*2).fill(99)};       // [x][x result][other next-week game k][its result]
}
function poExactStep(st, n){
  const {M, N, G, mw, g0, K, gOf, ga, gb, W, out, bk, worst, worstx, best, cw, cb, ccw, ccb} = st, stop = Math.min(st.end, st.m + n);
  for(let m = st.m; m < stop; m++){
    if(m){ const g = 31 - Math.clz32(m & -m);   // binary counting: bit g turns on (a wins), every lower bit turns off
      W[ga[g]]++; W[gb[g]]--; for(let h = 0; h < g; h++){ W[ga[h]]--; W[gb[h]]++; } }
    for(let x = 0; x < N; x++){
      if(M.D) poRangeDiv(M.D, M.div, W, x, out); else poRangeFlat(N, W, x, mw, out, bk);
      const tl = out[0], tlx = out[1], tw = out[2];
      if(tl > worst[x]) worst[x] = tl; if(tlx > worstx[x]) worstx[x] = tlx; if(tw < best[x]) best[x] = tw;
      const gi = gOf[x]; if(gi < 0) continue;
      const bit = (m >> gi) & 1, r = ga[gi] === x ? bit : 1 - bit, c = x*2 + r;
      if(tl > cw[c]) cw[c] = tl; if(tw < cb[c]) cb[c] = tw;
      for(let k = 0; k < K; k++){ const gk = g0[k]; if(gk === gi) continue; const q = (c*K + k)*2 + ((m >> gk) & 1);
        if(tl > ccw[q]) ccw[q] = tl; if(tw < ccb[q]) ccb[q] = tw; }
    }
  }
  st.m = stop; return st.m >= st.end;
}
function poExact(M, cap){ const st = poExactInit(M, cap); if(!st) return null; poExactStep(st, st.end); return st; }
// safe bounds when the playout is too big: each team's fewest and most possible wins, taken independently
function poBounds(M){
  const N = M.N, mw = M.median ? M.weeks.length : 0, gc = new Int32Array(N);
  for(const pr of M.weeks){ if(pr) for(const [a, b] of pr){ gc[a]++; gc[b]++; } else for(let i = 0; i < N; i++) gc[i]++; }
  const lo = M.w.slice(), hi = M.w.map((v, i) => v + gc[i] + mw);
  const worst = new Int32Array(N), worstx = new Int32Array(N), best = new Int32Array(N);
  for(let x = 0; x < N; x++){
    if(!M.D){ let a = 1, ax = 1, b = 1; for(let j = 0; j < N; j++){ if(j === x) continue; if(hi[j] >= lo[x]) a++; if(hi[j] > lo[x]) ax++; if(lo[j] > hi[x]) b++; }
      worst[x] = a; worstx[x] = ax; best[x] = b; continue; }
    const W1 = hi.slice(), W2 = lo.slice(); W1[x] = lo[x]; W2[x] = hi[x];
    const o = new Int32Array(3); poRangeDiv(M.D, M.div, W1, x, o); worst[x] = o[0]; worstx[x] = o[1]; poRangeDiv(M.D, M.div, W2, x, o); best[x] = o[1];
  }
  return {exact:false, worst, worstx, best};
}
// today's standings, Sleeper's order: record, points for, points against (higher first); division winners on top
function poStand(M){
  const ids = [...Array(M.N).keys()], cmp = (a, b) => M.w[b] - M.w[a] || M.pf[b] - M.pf[a] || (M.pa[b] || 0) - (M.pa[a] || 0) || a - b;
  const o = ids.sort(cmp); if(!M.D) return o;
  const won = new Set(); for(let d = 0; d < M.D; d++){ const t = o.find(i => M.div[i] === d); if(t != null) won.add(t); }
  return o.filter(i => won.has(i)).concat(o.filter(i => !won.has(i)));
}
// the tier each team is in: bye / in / alive / out
function poStatus(M, R){
  const fin = !M.weeks.length;
  return [...Array(M.N).keys()].map(x => {
    if(fin){ const s = M.stand.indexOf(x) + 1; return s <= M.B ? "bye" : s <= M.P ? "in" : "out"; }
    return M.B && R.worst[x] <= M.B ? "bye" : R.worst[x] <= M.P ? "in" : R.best[x] > M.P ? "out" : "alive";
  });
}
// Monte Carlo on the real remaining schedule: playoff, bye and title odds, seed spread, and what next week's game is worth
function poSim(M, n, seed){
  const r = rng(seed), N = M.N, P = M.P, B = M.B, half = N >> 1, ids = [...Array(N).keys()];
  const po = new Float64Array(N), bye = new Float64Array(N), title = new Float64Array(N), seeds = new Float64Array(N*N);
  const won = new Float64Array(N), poW = new Float64Array(N), poL = new Float64Array(N), byW = new Float64Array(N), byL = new Float64Array(N), tiW = new Float64Array(N), tiL = new Float64Array(N);
  const W = new Float64Array(N), PF = new Float64Array(N), sc = new Float64Array(N), seedOf = new Int32Array(N), res0 = new Int8Array(N);
  const sd = M.mean.map(m => 0.16*Math.max(m, 40) + 6);
  for(let s = 0; s < n; s++){
    for(let i = 0; i < N; i++){ W[i] = M.w[i]; PF[i] = M.pf[i]; res0[i] = -1; }
    M.weeks.forEach((pairs, wi) => {
      for(let i = 0; i < N; i++){ sc[i] = M.mean[i] + sd[i]*gauss(r); PF[i] += sc[i]; }
      let pr = pairs;
      if(!pr){ const sh = ids.slice(); for(let i = N - 1; i > 0; i--){ const j = Math.floor(r()*(i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; } pr = []; for(let i = 0; i + 1 < N; i += 2) pr.push([sh[i], sh[i + 1]]); }
      for(const [a, b] of pr){ const aw = sc[a] > sc[b]; W[aw ? a : b]++; if(wi === 0 && pairs){ res0[a] = aw ? 1 : 0; res0[b] = aw ? 0 : 1; } }
      if(M.median){ const so = Array.from(sc).sort((x, y) => y - x), cut = so[half - 1]; for(let i = 0; i < N; i++) if(sc[i] >= cut) W[i]++; }
    });
    let order = ids.slice().sort((a, b) => W[b] - W[a] || PF[b] - PF[a]);
    if(M.D){ const top = new Set(); for(let d = 0; d < M.D; d++){ const t = order.find(i => M.div[i] === d); if(t != null) top.add(t); } order = order.filter(i => top.has(i)).concat(order.filter(i => !top.has(i))); }
    order.forEach((i, k) => { seedOf[i] = k; seeds[i*N + k]++; if(k < P) po[i]++; if(k < B) bye[i]++; });
    for(let i = 0; i < N; i++) if(res0[i] >= 0){ const inP = seedOf[i] < P, inB = seedOf[i] < B;
      if(res0[i]){ won[i]++; if(inP) poW[i]++; if(inB) byW[i]++; } else { if(inP) poL[i]++; if(inB) byL[i]++; } }
    let alive = order.slice(0, P);
    while(alive.length > 1){
      let p2 = 1; while(p2 < alive.length) p2 *= 2;
      const nb = p2 - alive.length, next = alive.slice(0, nb), rest = alive.slice(nb);
      for(let k = 0; k < rest.length/2; k++){ const a = rest[k], b = rest[rest.length - 1 - k]; next.push(M.mean[a] + sd[a]*gauss(r) >= M.mean[b] + sd[b]*gauss(r) ? a : b); }
      alive = next.sort((a, b) => seedOf[a] - seedOf[b]);
    }
    if(alive.length){ const t = alive[0]; title[t]++; if(res0[t] === 1) tiW[t]++; else if(res0[t] === 0) tiL[t]++; }
  }
  return ids.map(i => { const w = won[i], l = n - won[i], hasNext = res0[i] >= 0 || w > 0;
    return {po:po[i]/n, bye:bye[i]/n, title:title[i]/n, seeds:Array.from(seeds.subarray(i*N, i*N + N), v => v/n),
      next: M.weeks.length && M.weeks[0] && hasNext ? {win:w/n, poW: w ? poW[i]/w : 0, poL: l ? poL[i]/l : 0, byW: w ? byW[i]/w : 0, byL: l ? byL[i]/l : 0, tiW: w ? tiW[i]/w : 0, tiL: l ? tiL[i]/l : 0} : null}; });
}
/* ---------- end of the math ---------- */

/* ---------- loading one league ---------- */
VIEWS.add("playoffs");
NI.trophy = `<path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.6a2.9 2.9 0 0 0 3.3 3.9M16.5 6h2.9a2.9 2.9 0 0 1-3.3 3.9"/><path d="M12 13v3.5M8.5 20.5h7l-.8-4h-5.4z"/>`;
NI.prev = `<path d="M14.5 6l-6 6 6 6"/>`; NI.next = `<path d="M9.5 6l6 6-6 6"/>`;
const PO = {lid: store.get("poLid", null), tab: store.get("poTab", "race"), L: {}, busy: {}, queued: false, showOut: false, nfl: null, nflP: null};
const PO_TIER = {bye: {t: "Clinched a bye", s: "Clinched bye", c: "bye"}, in: {t: "Clinched a playoff spot", s: "Clinched playoffs", c: "in"},
  alive: {t: "In the hunt", s: "In the hunt", c: "alive"}, out: {t: "Eliminated", s: "Eliminated", c: "out"}};
// leagues with a regular season or playoffs going on, in Sleeper's own order
function poLeagues(){ return (S.raw || []).filter(x => !x.error && x.mine && x.lg && x.lg.status === "in_season" && Array.isArray(x.rosters) && x.rosters.length >= 4 && ((x.lg.settings || {}).playoff_teams || 6) > 0); }
const poRec = r => { const s = (r && r.settings) || {}; return `${s.wins || 0}-${s.losses || 0}${s.ties ? "-" + s.ties : ""}`; };
const poPF = n => (Math.round(n*10)/10).toLocaleString(undefined, {minimumFractionDigits: 1, maximumFractionDigits: 1});
// odds are never shown as 100% or 0%: only the math can say clinched or eliminated
const poPct = p => p >= .995 ? ">99%" : p <= .005 ? "<1%" : pct(p);
async function poBuild(x){
  const lg = x.lg, set = lg.settings || {}, lid = lg.league_id;
  const rosters = x.rosters.slice().sort((a, b) => a.roster_id - b.roster_id), N = rosters.length;
  const median = set.league_average_match === 1, P = Math.min(set.playoff_teams || 6, N), ps = set.playoff_week_start || 15, start = set.start_week || 1;
  const st = r => r.settings || {};
  const games = rosters.map(r => (st(r).wins || 0) + (st(r).losses || 0) + (st(r).ties || 0)), wk = games.map(g => median ? g/2 : g);
  const played = Math.round(Math.max(0, ...wk));
  const weekNums = []; for(let w = start + played; w < ps && w <= 18; w++) weekNums.push(w);
  const idx = {}; rosters.forEach((r, i) => idx[r.roster_id] = i);
  const playoffsOn = !weekNums.length && (S.week || 0) >= ps;
  const [users, bracket, ...wks] = await Promise.all([
    getJSON(`/v1/league/${lid}/users`, {cache: "prefer"}).catch(() => []),
    playoffsOn ? getJSON(`/v1/league/${lid}/winners_bracket`, {cache: "network"}).catch(() => null) : Promise.resolve(null),
    ...weekNums.map(w => w === S.week && Array.isArray(x.matchups) ? Promise.resolve(x.matchups) : getJSON(`/v1/league/${lid}/matchups/${w}`, {cache: "prefer"}).catch(() => null))]);
  const weeks = wks.map(arr => { if(!Array.isArray(arr) || !arr.some(m => m.matchup_id != null)) return null;
    const by = {}; for(const m of arr) if(m.matchup_id != null && idx[m.roster_id] != null) (by[m.matchup_id] ||= []).push(idx[m.roster_id]);
    return Object.values(by).filter(p => p.length === 2); });
  // the week being played right now still counts as undecided until Sleeper writes it into the records
  const live = weekNums[0] === S.week && Array.isArray(x.matchups) && x.matchups.some(m => (m.points || 0) > 0);
  // divisions: only when every team has one
  const divs = rosters.map(r => st(r).division || 0), useD = (set.divisions || 0) > 1 && divs.every(d => d > 0);
  const dl = useD ? [...new Set(divs)].sort((a, b) => a - b) : [];
  // team strength for the sim: real points per game, blended with this week's best lineup by projection early on
  const cache = {};
  const mean = rosters.map((r, i) => { const ids = (r.players || []).filter(p => !(r.taxi || []).includes(p));
    let lu = 0; try{ lu = lineupPts(lg, ids, cache).pts; }catch(e){}
    const pf = (st(r).fpts || 0) + (st(r).fpts_decimal || 0)/100, n = wk[i], w = n/(n + 5);
    return n ? (lu > 20 ? w*(pf/n) + (1 - w)*lu : pf/n) : (lu || 100); });
  const umap = {}; for(const u of users || []) umap[u.user_id] = u;
  const teams = rosters.map(r => { const u = umap[r.owner_id] || {}, md = u.metadata || {};
    return {rid: r.roster_id, name: md.team_name || u.display_name || `Team ${r.roster_id}`, mgr: u.display_name || "", rec: poRec(r),
      av: md.avatar && /^https:/.test(md.avatar) ? md.avatar : u.avatar ? `https://sleepercdn.com/avatars/thumbs/${u.avatar}` : null}; });
  const M = {N, P, B: poByes(P), D: dl.length, div: useD ? divs.map(d => dl.indexOf(d)) : null, median,
    w: rosters.map(r => (st(r).wins || 0) + 0.5*(st(r).ties || 0)),
    pf: rosters.map(r => (st(r).fpts || 0) + (st(r).fpts_decimal || 0)/100),
    pa: rosters.map(r => (st(r).fpts_against || 0) + (st(r).fpts_against_decimal || 0)/100), weeks, mean};
  M.stand = poStand(M);
  // the exact playout, a slice at a time
  let R = poExactInit(M);
  if(R){ while(!poExactStep(R, 8192)) await new Promise(res => setTimeout(res, 0)); } else R = poBounds(M);
  const knocked = new Set(); if(Array.isArray(bracket)) for(const m of bracket) if(m.l != null) knocked.add(idx[m.l]);
  const D = {lid, lg, x, M, R, teams, weekNums, live, ps, playoffsOn, knocked: playoffsOn && Array.isArray(bracket) ? knocked : null, me: idx[x.mine.roster_id], at: Date.now()};
  D.status = poStatus(M, R);
  D.sim = poSim(M, weekNums.length ? 6000 : 3000, 17);
  return D;
}
function poLoad(x){
  const lid = x.lg.league_id;
  if(PO.L[lid]) return Promise.resolve(PO.L[lid]);
  return PO.busy[lid] ||= poBuild(x).catch(e => ({lid, err: String(e && e.message || e)})).then(D => {
    PO.L[lid] = D; delete PO.busy[lid];
    if(S.view === "playoffs") render(); return D; });
}
// the open league first, then every other league quietly (one at a time) so the switcher can show each one's status
function poEnsure(x, lgs){
  poLoad(x);
  if(!PO.nflP) PO.nflP = getJSON(`${API}/schedule/nfl/regular/${S.season}`).then(all => { const o = {};
    for(const g of all || []){ (o[g.home] ||= {})[g.week] = {opp: g.away, home: true}; (o[g.away] ||= {})[g.week] = {opp: g.home, home: false}; }
    PO.nfl = o; if(S.view === "playoffs") render(); }).catch(() => { PO.nfl = {}; });
  if(typeof loadDef === "function" && !CTX.def && !PO.defAsk){ PO.defAsk = true; loadDef().then(() => { if(S.view === "playoffs") render(); }); }
  if(PO.queued) return; PO.queued = true;
  (async () => { await new Promise(r => setTimeout(r, 400));
    for(const y of lgs){ if(PO.L[y.lg.league_id]) continue; await poLoad(y); await new Promise(r => setTimeout(r, 30)); } })();
}
// after a refresh from Sleeper, work everything out again
{ const base = loadAll; loadAll = async function(){ const r = await base.apply(this, arguments); if(!FAST && !S.error){ PO.L = {}; PO.busy = {}; PO.queued = false; if(S.view === "playoffs") render(); } return r; }; }

/* ---------- words ---------- */
function poGameOf(D, x){ const R = D.R; if(!R.exact) return null; const gi = R.gOf[x]; if(gi < 0) return null; const g = R.games[gi]; return {gi, opp: g[0] === x ? g[1] : g[0]}; }
const poOr = arr => arr.length <= 1 ? arr.join("") : arr.slice(0, -1).join(", ") + " or " + arr[arr.length - 1];
// next week's other games whose result, together with x's own result r, settles it. want(seed) says whether the target is met.
function poHelp(D, x, r, arr, want){
  const R = D.R, out = [];
  for(let k = 0; k < R.K; k++){ const gi = R.g0[k]; if(gi === R.gOf[x]) continue; const [a, b] = R.games[gi];
    for(let s = 0; s < 2; s++){ const v = arr[((x*2 + r)*R.K + k)*2 + s]; if(want(v)) out.push({win: s ? a : b, lose: s ? b : a}); } }
  return out;
}
// the scenario lines for one team, longest form (the hero) or one short phrase (the race board)
function poScen(D, x, short){
  const R = D.R, M = D.M, s = D.status[x], P = M.P, B = M.B, nm = j => D.teams[j].name, out = [];
  if(D.playoffsOn || !M.weeks.length) return short ? "" : out;
  const g = poGameOf(D, x);
  if(!R.exact){ if(short) return ""; out.push(`${M.weeks.length} weeks left: too many ways for the games to go to list every scenario yet. Clinches show here as soon as the math locks them.`); return out; }
  if(!g) return short ? "" : out;
  const lostX = v => v > P, inX = v => v <= P, byeX = v => v <= B;
  if(s === "alive"){
    const winIn = R.cw[x*2 + 1] <= P, loseOut = R.cb[x*2] > P, winHelp = winIn ? [] : poHelp(D, x, 1, R.ccw, inX), loseHelp = loseOut ? [] : poHelp(D, x, 0, R.ccb, lostX);
    const loseSafe = poHelp(D, x, 0, R.ccw, inX), winAlive = R.cb[x*2 + 1] <= P;
    if(short){
      const a = winIn ? "Clinches with a win" : winHelp.length ? "Win + help clinches" : winAlive ? "Needs wins and help" : "";
      const b = loseOut ? "out with a loss" : ""; return [a, b].filter(Boolean).join(" · ").replace(/^out/, "Out");
    }
    if(winIn) out.push(`<b>Clinches a playoff spot with a win</b> over ${esc(nm(g.opp))}.`);
    else if(winHelp.length) out.push(`<b>Clinches with a win</b> and a loss by ${esc(poOr([...new Set(winHelp.map(h => nm(h.lose)))]))}.`);
    else if(winAlive) out.push(`A win keeps you alive, but you can't clinch this week: you'll need help.`);
    if(loseSafe.length) out.push(`Even a loss clinches if ${esc(poOr([...new Set(loseSafe.map(h => nm(h.lose)))]))} also lose${loseSafe.length > 1 ? "s" : ""}.`);
    if(loseOut) out.push(`<b>Eliminated with a loss.</b>`);
    else if(loseHelp.length) out.push(`<b>Eliminated</b> with a loss and a win by ${esc(poOr([...new Set(loseHelp.map(h => nm(h.win)))]))}.`);
    if(R.worstx[x] <= P && R.worst[x] > P) out.push(poTieLine(D, x));
    return out;
  }
  if(s === "in" && B && R.best[x] <= B){
    const winBye = R.cw[x*2 + 1] <= B, help = winBye ? [] : poHelp(D, x, 1, R.ccw, byeX), loseNo = R.cb[x*2] > B;
    if(short) return winBye ? "Bye with a win" : help.length ? "Bye: win + help" : "Bye still possible";
    if(winBye) out.push(`<b>Clinches a first-round bye with a win</b> over ${esc(nm(g.opp))}.`);
    else if(help.length) out.push(`<b>Bye with a win</b> and a loss by ${esc(poOr([...new Set(help.map(h => nm(h.lose)))]))}.`);
    else out.push(`A bye is still possible, but not this week alone.`);
    if(loseNo) out.push(`A loss ends the bye race.`);
    return out;
  }
  if(short) return s === "bye" ? (B > 1 && R.worst[x] > 1 && R.best[x] === 1 ? "#1 seed open" : "") : "";
  return out;
}
function poTieLine(D, x){
  const M = D.M, gc = new Array(M.N).fill(0); for(const pr of M.weeks) if(pr) for(const [a, b] of pr){ gc[a]++; gc[b]++; }
  const mw = M.median ? M.weeks.length : 0, th = [];
  for(let j = 0; j < M.N; j++) if(j !== x && M.w[j] + gc[j] + mw >= M.w[x] && M.w[j] < M.w[x] + 0.01 + gc[x] + mw) th.push(j);
  const lead = th.length ? Math.min(...th.map(j => M.pf[x] - M.pf[j])) : null;
  return `Only a points-for tiebreak can keep you out${lead != null ? `: you ${lead >= 0 ? "lead" : "trail"} the closest team that can tie you by ${poPF(Math.abs(lead))} points` : ""}.`;
}

/* ---------- the screen ---------- */
function poCur(lgs){
  let x = lgs.find(y => y.lg.league_id === PO.lid);
  if(!x){ x = lgs.find(y => (y.lg.settings || {}).best_ball !== 1) || lgs[0]; PO.lid = x && x.lg.league_id; }
  return x;
}
function poAv(t, cls){ const ini = String(t.name || "?").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
  return `<span class="poav ${cls || ""}" data-i="${esc(ini)}" aria-hidden="true">${t.av ? `<img src="${esc(t.av)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`; }
// the switcher: every league in Sleeper's order; leagues you're out of go to the end, folded away
function poStrip(lgs, cur){
  const meSt = y => { const D = PO.L[y.lg.league_id]; return D && !D.err ? D.status[D.me] : null; };
  const live = lgs.filter(y => meSt(y) !== "out"), out = lgs.filter(y => meSt(y) === "out");
  const card = y => { const D = PO.L[y.lg.league_id], s = meSt(y), bb = (y.lg.settings || {}).best_ball === 1;
    const sim = D && !D.err ? D.sim[D.me] : null, on = y === cur;
    const line = !D ? "…" : D.err ? "Couldn't load" : D.knocked && D.status[D.me] !== "out" ? (D.knocked.has(D.me) ? "Knocked out" : "Alive in the bracket")
      : s === "alive" ? `${poPct(sim.po)} playoffs` : s === "in" && D.M.B && D.R.best[D.me] <= D.M.B && D.R.worst[D.me] > D.M.B ? `In · ${poPct(sim.bye)} bye` : PO_TIER[s].s;
    return `<button class="polg t-${s || "wait"}${on ? " on" : ""}" data-polg="${esc(y.lg.league_id)}"${on ? ' aria-current="true"' : ""}><b>${esc(y.lg.name)}</b><small><i class="dot"></i>${esc(poRec(y.mine))} · ${esc(line)}${bb ? " · best ball" : ""}</small></button>`; };
  const n = lgs.length, loaded = lgs.filter(y => PO.L[y.lg.league_id]).length;
  return `<div class="postrip" role="list" aria-label="Your leagues">${live.map(card).join("")}${out.length ? (PO.showOut || out.includes(cur) ? out.map(card).join("") : `<button class="polg more" data-poshowout="1"><b>${out.length} eliminated</b><small>Show them</small></button>`) : ""}</div>
    ${loaded < n ? `<div class="poprog"><span>Working out ${loaded} of ${n} leagues</span><i style="--p:${(loaded/n).toFixed(3)}"></i></div>` : ""}`;
}
function poHero(D, lgs){
  const M = D.M, x = D.me, t = D.teams[x], s = D.status[x], sim = D.sim[x], R = D.R, P = M.P, B = M.B, seedNow = M.stand.indexOf(x) + 1;
  const i = lgs.findIndex(y => y.lg.league_id === D.lid), prev = lgs[(i - 1 + lgs.length) % lgs.length], next = lgs[(i + 1) % lgs.length];
  const knock = D.knocked && D.knocked.has(x);
  const tier = D.knocked && s !== "out" ? (knock ? {t: "Knocked out of the playoffs", c: "out"} : {t: "Alive in the playoffs", c: s}) : PO_TIER[s];
  const wkTxt = D.playoffsOn ? `Playoffs, week ${S.week}` : !M.weeks.length ? "Regular season over" : M.weeks.length === 1 ? `Week ${D.weekNums[0]}: last week of the regular season` : `${M.weeks.length} regular-season weeks left (${D.weekNums[0]}–${D.weekNums[D.weekNums.length - 1]})`;
  // the four numbers that matter most for where this team is
  const likely = sim.seeds.reduce((b, v, k) => v > sim.seeds[b] ? k : b, 0) + 1;
  const range = R.exact || M.weeks.length === 0 ? (R.best[x] === Math.min(R.worst[x], M.N) ? `#${R.best[x]}` : `${R.best[x]}–${Math.min(R.worst[x], M.N)}`) : null;
  const stat = (v, l, k) => `<div class="pst${k ? " " + k : ""}"><b>${v}</b><small>${l}</small></div>`;
  const stats = [stat(`#${seedNow}`, "Seed now")];
  if(M.weeks.length){ if(s !== "in" && s !== "bye") stats.push(stat(poPct(sim.po), "Playoffs", s === "alive" ? "hot" : ""));
    if(B && s !== "out") stats.push(stat(s === "bye" ? "Locked" : poPct(sim.bye), "Bye", s === "in" ? "hot" : ""));
    stats.push(stat(range || `#${likely}`, range ? "Seeds possible" : "Likeliest seed")); }
  if(s !== "out" && !knock) stats.push(stat(poPct(sim.title), "Title odds"));
  // this week's game and what it's worth
  let wkLine = "";
  const g = poGameOf(D, x), n = sim.next;
  if(M.weeks.length && n && M.weeks[0]){ const pair = M.weeks[0].find(p => p.includes(x)), opp = pair ? (pair[0] === x ? pair[1] : pair[0]) : null;
    if(opp != null){ const k = s === "alive" || s === "out" ? ["poW", "poL", "playoff"] : B && s === "in" ? ["byW", "byL", "bye"] : ["tiW", "tiL", "title"];
      const sw = n[k[0]] - n[k[1]];
      wkLine = `<div class="ponext"><span class="lab">Week ${D.weekNums[0]}${D.live ? " · in progress" : ""}</span>
        <div class="pvs">${poAv(t, "sm")}<span class="t"><b>vs ${esc(D.teams[opp].name)}</b><small>${esc(D.teams[opp].rec)} · ${poPct(n.win)} to win${D.live ? " (from projections; live scores aren't counted yet)" : ""}</small></span>${poAv(D.teams[opp], "sm")}</div>
        ${s !== "out" && Math.abs(sw) >= .005 ? `<div class="pswing"><span>Win: <b>${poPct(n[k[0]])}</b> ${k[2]}</span><span>Loss: <b>${poPct(n[k[1]])}</b> ${k[2]}</span><span class="sw">This one game moves your ${k[2]} odds by <b>${Math.round(sw*100)}%</b></span></div>` : ""}</div>`; } }
  const scen = poScen(D, x, false);
  return `<section class="pohero glass t-${tier.c}">
    <div class="phtop"><button class="ghost sm icon" data-polg="${esc(prev.lg.league_id)}" aria-label="Previous league">${svgI("prev", 16)}</button>
      <span class="phlg"><b>${esc(D.lg.name)}</b><small>${esc(wkTxt)}</small></span>
      <button class="ghost sm icon" data-polg="${esc(next.lg.league_id)}" aria-label="Next league">${svgI("next", 16)}</button></div>
    <div class="phme">${poAv(t, "lg")}<span class="t"><b>${esc(t.name)}</b><small>${esc(t.rec)} · ${poPF(M.pf[x])} PF${M.median ? " · median league" : ""}${M.D ? " · divisions" : ""}</small></span><span class="ptier">${svgI("trophy", 15)} ${esc(tier.t)}</span></div>
    <div class="pstats" style="--n:${stats.length}">${stats.join("")}</div>
    ${scen.length ? `<ul class="poscen">${scen.map(l => `<li>${l}</li>`).join("")}</ul>` : ""}
    ${wkLine}
  </section>`;
}
// the race: four tiers, Sleeper's seeding inside each
function poRace(D){
  const M = D.M, R = D.R, order = M.stand, P = M.P, B = M.B, fin = !M.weeks.length;
  const tiers = [["bye", B ? "Clinched a bye" : null], ["in", "Clinched playoffs"], ["alive", "In the hunt"], ["out", "Eliminated"]].filter(t => t[1]);
  const lineW = M.w[order[P - 1]], nextW = order[P] != null ? M.w[order[P]] : null;
  const row = j => { const t = D.teams[j], s = D.status[j], sim = D.sim[j], seed = order.indexOf(j) + 1, me = j === D.me;
    const knock = D.knocked && D.knocked.has(j);
    const odds = s === "alive" ? [poPct(sim.po), "playoffs"] : s === "in" && B && R.best[j] <= B && !fin ? [poPct(sim.bye), "bye"] : s === "out" ? ["—", ""] : [knock ? "Out" : poPct(sim.title), knock ? "bracket" : "title"];
    let gb = "";
    if(!fin && (s === "alive" || s === "out")){ const inNow = seed <= P, d = inNow ? (nextW == null ? null : M.w[j] - nextW) : lineW - M.w[j];
      gb = d == null ? "" : inNow ? (d > 0 ? `up ${d} on #${P + 1}` : `tied with #${P + 1}, ahead on points`) : (d > 0 ? `${d} back of #${P}` : `tied with #${P}, behind on points`); }
    const sc = poScen(D, j, true), rng = R.exact && !fin && s !== "out" ? `seeds ${R.best[j]}${Math.min(R.worst[j], M.N) > R.best[j] ? "–" + Math.min(R.worst[j], M.N) : ""}` : "";
    const sub = [t.rec, poPF(M.pf[j]) + " PF", gb, rng].filter(Boolean).join(" · ");
    return `<div class="porow t-${s}${me ? " me" : ""}${knock ? " knock" : ""}"><span class="seed">${seed}</span>${poAv(t)}<span class="t"><b>${esc(t.name)}${me ? ` <em class="you">You</em>` : ""}</b><small>${esc(sub)}</small>${sc ? `<span class="sc">${esc(sc)}</span>` : ""}</span>
      <span class="odds"><b>${odds[0]}</b><small>${odds[1]}</small></span>${s === "alive" ? `<i class="pbar" style="--p:${sim.po.toFixed(3)}"></i>` : ""}</div>`; };
  let h = `<section class="porace glass"><div class="prh"><span class="lab">Playoff race</span><small>${P} make it${B ? `, top ${B} get a bye` : ""}${M.D ? ` · ${M.D} divisions` : ""}${M.median ? " · median wins count" : ""}</small></div>`;
  for(const [k, label] of tiers){ const list = order.filter(j => D.status[j] === k || (k === "in" && !B && D.status[j] === "bye"));
    if(!list.length && (k === "bye" || fin)) continue;
    h += `<div class="ptierh t-${k}"><span>${label}</span><small>${list.length}</small></div>${list.length ? list.map(row).join("") : `<p class="pnone">${k === "bye" || k === "in" ? "Nobody yet" : "Nobody"}</p>`}`; }
  h += `<p class="pnote">${fin ? "Final regular-season standings." : R.exact ? `Clinched and eliminated are certain: every way the ${R.G} remaining game${R.G === 1 ? "" : "s"} can go was played out${M.median ? ", with median wins placed in the worst (or best) way for each team" : ""}. A tie in wins counts against a team because points for can still change. Odds come from 6,000 simulated finishes.` : "With this many games left, clinched and eliminated use safe bounds (each team's fewest and most possible wins). Odds come from 6,000 simulated finishes."}${D.live ? ` Week ${D.weekNums[0]} is in progress and counts as undecided until Sleeper finalizes it.` : ""}</p></section>`;
  return h;
}

/* ---------- your roster, Sleeper-style, against the rest of the schedule ---------- */
const PO_SLOT = {QB: "QB", RB: "RB", WR: "WR", TE: "TE", K: "K", DEF: "DEF", FLEX: "FLEX", WRRB_FLEX: "FLEX", REC_FLEX: "FLEX", SUPER_FLEX: "SF", DL: "IDP", LB: "IDP", DB: "IDP", IDP_FLEX: "IDP"};
// remaining regular-season weeks after this one, then the playoff rounds (at most five columns)
function poCols(D){
  const rounds = Math.max(1, Math.ceil(Math.log2(Math.max(2, D.M.P)))), cur = S.week || 1, out = [];
  for(let w = cur + 1; w < D.ps && w <= 18; w++) out.push({w, po: false});
  for(let w = D.ps; w < D.ps + rounds && w <= 18; w++) if(w > cur) out.push({w, po: true, r: w - D.ps});
  const bye = D.status[D.me] === "bye"; out.forEach(c => { c.bye = bye && c.po && c.r === 0; });
  return out.slice(-5);
}
function poDef(opp, pos){ const d = typeof CTX !== "undefined" && CTX.def && CTX.def.rank; const r = d && d[opp] && d[opp][pos]; return r || null; }
const poTone = r => r == null ? "na" : r <= 8 ? "soft" : r >= 25 ? "tough" : "mid";
function poChip(f, c){
  if(!PO.nfl) return `<i class="pm na">…</i>`;
  if(c.bye) return `<i class="pm na" title="Your first-round bye">—</i>`;
  const g = f.team && PO.nfl[f.team] && PO.nfl[f.team][c.w];
  if(!g) return f.team ? `<i class="pm bye" title="NFL bye in week ${c.w}">BYE</i>` : `<i class="pm na">FA</i>`;
  const r = poDef(g.opp, f.pos);
  return `<i class="pm ${poTone(r)}" title="Week ${c.w}: ${g.home ? "vs" : "at"} ${esc(g.opp)}${r ? `, who give up the ${ord(r)}-most points to ${esc(f.pos)}s` : ""}">${g.home ? "" : "@"}${esc(g.opp)}</i>`;
}
function poPRow(D, pid, slot, cols){
  const sl = PO_SLOT[slot] || slot, lab = SLOT_LABEL[slot] || slot;
  if(!pid || pid === "0") return `<div class="prow empty"><span class="pslot s-${esc(sl)}">${esc(lab)}</span><span class="hs mini" data-i="+"></span><span class="pn"><b>Empty</b><small>Fill this spot before kickoff</small></span><span class="pwk" style="--c:${cols.length}">${cols.map(() => `<i class="pm na"></i>`).join("")}</span><span class="pproj">–</span></div>`;
  const f = pinfo(pid, D.lg); if(!f) return "";
  const tag = f.status ? (typeof INJ_TAG !== "undefined" && INJ_TAG[f.status]) || f.status : "", bad = f.status && f.status !== "Questionable";
  const wk = f.reason ? f.reason : oppText(f);
  return `<button class="prow" data-pcpick-open="${esc(pid)}"><span class="pslot s-${esc(sl)}">${esc(lab)}</span>${headshot(pid, "mini")}
    <span class="pn"><b>${esc(f.full)}${tag ? ` <em class="ptag ${bad ? "bad" : "q"}">${esc(tag)}</em>` : ""}</b><small>${esc(f.pos)}${f.team ? " · " + esc(f.team) : ""} · <span class="${f.reason ? "bad" : ""}">${esc(wk)}</span></small></span>
    <span class="pwk" style="--c:${cols.length}">${cols.map(c => poChip(f, c)).join("")}</span><span class="pproj">${f.eff > 0 ? fmt(f.eff) : "–"}</span></button>`;
}
function poRoster(D){
  const lg = D.lg, ro = D.x.mine, r = (S.results || []).find(z => z.league && z.league.league_id === D.lid) || {};
  const slots = r.slots || (lg.roster_positions || []).filter(p => p !== "BN"), starters = r.current || (ro.starters || []).slice(0, slots.length);
  const res = new Set(ro.reserve || []), tx = new Set(ro.taxi || []), st = new Set(starters);
  const posOrd = {QB: 0, RB: 1, WR: 2, TE: 3, K: 4, DEF: 5};
  const pos = pid => (pinfo(pid, lg) || {}).pos || "?";
  const bench = (ro.players || []).filter(p => !st.has(p) && !res.has(p) && !tx.has(p)).sort((a, b) => (posOrd[pos(a)] ?? 9) - (posOrd[pos(b)] ?? 9));
  const cols = poCols(D);
  const head = cols.length ? `<span class="pwk hd" style="--c:${cols.length}">${cols.map(c => `<i class="${c.po ? "po" : ""}${c.bye ? " byec" : ""}" title="${c.bye ? "Your first-round bye" : c.po ? `Playoff round ${c.r + 1}` : "Regular season"}">${c.w}${c.po ? `<s>${c.bye ? "bye" : "PO"}</s>` : ""}</i>`).join("")}</span>` : "";
  const sec = (title, ids, slotOf) => ids.length ? `<div class="psec"><span class="lab">${title}</span>${title === "Starters" ? head : ""}</div>${ids.map((p, k) => poPRow(D, p, slotOf(p, k), cols)).join("")}` : "";
  const total = starters.reduce((t, p) => { const f = p && p !== "0" ? pinfo(p, lg) : null; return t + (f ? f.eff : 0); }, 0);
  // the playoff schedule for each position you start, from what those defenses have allowed
  const poC = cols.filter(c => c.po && !c.bye), out = [];
  if(poC.length && PO.nfl && CTX.def && CTX.def.rank) for(const P of ["QB", "RB", "WR", "TE"]){
    const ranks = []; for(const p of starters){ const f = p && p !== "0" ? pinfo(p, lg) : null; if(!f || f.pos !== P || !f.team) continue;
      for(const c of poC){ const g = PO.nfl[f.team] && PO.nfl[f.team][c.w]; const k = g && poDef(g.opp, P); if(k) ranks.push(k); } }
    if(!ranks.length) continue; const avg = ranks.reduce((a, b) => a + b, 0)/ranks.length, tone = avg <= 12 ? "soft" : avg >= 21 ? "tough" : "mid";
    out.push(`<div class="pout ${tone}" title="Your ${P} starters face defenses that rank ${avg.toFixed(1)} on average (1 = gives up the most points to ${P}s)"><b>${P}</b><span>${tone === "soft" ? "Soft" : tone === "tough" ? "Tough" : "Neutral"}</span><small>avg ${ord(Math.round(avg))}</small></div>`); }
  return `<section class="poroster glass"><div class="prh"><span class="lab">Your roster</span><small>${esc(ro && D.teams[D.me].name)} · ${fmt(total)} projected this week</small></div>
    ${out.length ? `<div class="pouts"><span class="lab">Playoff schedule for your starters${poC.length ? `, weeks ${poC[0].w}–${poC[poC.length - 1].w}` : ""}</span><div class="pocells">${out.join("")}</div></div>` : ""}
    ${sec("Starters", starters, (p, k) => slots[k])}${sec("Bench", bench, () => "BN")}${sec("Injured reserve", [...res], () => "IR")}${sec("Taxi", [...tx], () => "TX")}
    <p class="pnote">Opponents after this week are colored by how many points that defense has given up to the position this season: <span class="pm soft">soft</span> top 8, <span class="pm tough">tough</span> bottom 8.${cols.some(c => c.bye) ? " You've clinched a bye, so the first playoff week is greyed out." : ""}</p></section>`;
}

/* ---------- the page ---------- */
function viewPlayoffs(){
  const lgs = poLeagues();
  let h = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Playoff Prep</h1><div class="sub">One league at a time: who has clinched, what this week decides, and your roster against the playoff schedule.</div></section>`;
  if(!lgs.length) return h + `<div class="glass ccempty">None of your leagues has a season in progress.</div>`;
  const x = poCur(lgs); poEnsure(x, lgs);
  h += poStrip(lgs, x);
  const D = PO.L[x.lg.league_id];
  if(!D) return h + `<div class="glass poload"><span class="pospin" aria-hidden="true"></span>Playing out every remaining game in ${esc(x.lg.name)}…</div>`;
  if(D.err) return h + `<div class="glass ccempty">Couldn't work out ${esc(x.lg.name)} (${esc(D.err)}). <button class="ghost sm" data-poretry="1">Try again</button></div>`;
  const tab = PO.tab === "roster" ? "roster" : "race";
  setTimeout(() => { const on = document.querySelector(".polg.on"); if(on && on.scrollIntoView) on.scrollIntoView({block: "nearest", inline: "nearest"}); }, 0);
  return h + `<div class="poshell"><div class="pomain">${poHero(D, lgs)}
    <div class="seg sm potabs" style="--n:2;--i:${tab === "race" ? 0 : 1}" role="tablist" aria-label="Show"><i></i><button role="tab" data-potab="race" aria-selected="${tab === "race"}">Playoff race</button><button role="tab" data-potab="roster" aria-selected="${tab === "roster"}">Your roster</button></div>
    <div class="popane${tab === "roster" ? " on" : ""}">${poRoster(D)}</div></div>
    <aside class="poside popane${tab === "race" ? " on" : ""}">${poRace(D)}</aside></div>`;
}
function poPick(lid){ if(!lid || lid === PO.lid) return; PO.lid = lid; store.set("poLid", lid); try{ haptic(); }catch(e){} render(); }
document.addEventListener("click", e => {
  const el = e.target.closest("[data-polg],[data-potab],[data-poshowout],[data-poretry]"); if(!el) return;
  if(el.dataset.polg){ poPick(el.dataset.polg); return; }
  if(el.dataset.potab){ PO.tab = el.dataset.potab; store.set("poTab", PO.tab); render(); return; }
  if(el.dataset.poshowout){ PO.showOut = true; render(); return; }
  if(el.dataset.poretry){ delete PO.L[PO.lid]; render(); }
});
// arrow keys step through your leagues
document.addEventListener("keydown", e => {
  if(S.view !== "playoffs" || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target.tagName || ""))) return;
  if(e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const lgs = poLeagues(), i = lgs.findIndex(y => y.lg.league_id === PO.lid); if(i < 0) return;
  poPick(lgs[(i + (e.key === "ArrowRight" ? 1 : -1) + lgs.length) % lgs.length].lg.league_id); e.preventDefault();
});

/* ---------- where it lives ---------- */
CC_TOOLS.splice(1, 0, ["Playoffs", [["playoffs", "Playoff Prep", "trophy", "#F2CF7E", {go: "playoffs"}, 1]]]);
{ const st = WSTAGES.find(s => s.id === "in"); if(st && !st.tools.includes("playoffs")) st.tools.unshift("playoffs"); }
WTOOL.playoffs = {d: "Clinch races, league by league", what: "For one league at a time: which teams have clinched a bye or a playoff spot, who is still in the hunt and who is out, what this week's game decides for you, and your roster against the playoff schedule.",
  when: "Every week from about a month before your playoffs.", steps: ["Pick a league at the top", "Read your tier and this week's scenarios", "Check your starters' playoff matchups"], min: 2};
JUMPS.unshift({k: "playoffs", icon: "trophy", label: "Playoff Prep", detail: "Who's clinched, what this week decides", words: "playoff playoffs clinch clinched clinching bye byes seed seeds seeding eliminated elimination magic number scenario scenarios hunt race standings postseason championship", run: () => go("playoffs")});
if(typeof RELATED !== "undefined") RELATED.playoffs = ["matchups", "waivers", "optimizer"];
if(typeof TOOL_ORDER !== "undefined" && !TOOL_ORDER.includes("playoffs")) TOOL_ORDER.splice(2, 0, "playoffs");
{ const base = toolStatus; toolStatus = function(id){ if(id !== "playoffs") return base(id);
    const Ds = Object.values(PO.L).filter(D => D && !D.err); if(!Ds.length) return {t: "Clinch races, scenarios, playoff schedule"};
    const c = Ds.filter(D => ["bye", "in"].includes(D.status[D.me])).length, a = Ds.filter(D => D.status[D.me] === "alive").length;
    return {t: `${c} clinched · ${a} in the hunt`, hot: a ? "info" : undefined}; }; }
// "have I clinched / what do I need / playoff picture": Playoff Prep first
{ const base = interpret;
  interpret = function(raw){ const I = base(raw), low = raw.toLowerCase();
    if(/\b(clinch\w*|eliminat\w*|magic number|playoff (picture|race|spot|scenarios?|prep)|bye week|first[- ]round bye|seed(ing)?|make the playoffs|in the hunt)\b/.test(low)){
      const j = JUMPS.find(z => z.k === "playoffs"); I.list = I.list.filter(z => z.label !== j.label); I.list.unshift({icon: j.icon, label: j.label, detail: j.detail, run: j.run, score: 999}); }
    return I; }; }
