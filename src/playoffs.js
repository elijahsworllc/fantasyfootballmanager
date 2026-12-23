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
  const po = new Float64Array(N), bye = new Float64Array(N), title = new Float64Array(N), second = new Float64Array(N), third = new Float64Array(N), seeds = new Float64Array(N*N);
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
    let alive = order.slice(0, P), semi = null;   // semi: the two semifinal losers, who play for 3rd
    while(alive.length > 1){
      const was = alive;
      let p2 = 1; while(p2 < alive.length) p2 *= 2;
      const nb = p2 - alive.length, next = alive.slice(0, nb), rest = alive.slice(nb);
      for(let k = 0; k < rest.length/2; k++){ const a = rest[k], b = rest[rest.length - 1 - k]; next.push(M.mean[a] + sd[a]*gauss(r) >= M.mean[b] + sd[b]*gauss(r) ? a : b); }
      alive = next.sort((a, b) => seedOf[a] - seedOf[b]);
      if(alive.length === 1) second[was[0] === alive[0] ? was[1] : was[0]]++;
      else if(alive.length === 2) semi = was.filter(i => !alive.includes(i));
    }
    if(semi && semi.length === 2){ const [a, b] = semi, q = Phi((M.mean[a] - M.mean[b])/Math.sqrt(sd[a]*sd[a] + sd[b]*sd[b])); third[a] += q; third[b] += 1 - q; }
    else if(semi && semi.length === 1) third[semi[0]]++;
    if(alive.length){ const t = alive[0]; title[t]++; if(res0[t] === 1) tiW[t]++; else if(res0[t] === 0) tiL[t]++; }
  }
  return ids.map(i => { const w = won[i], l = n - won[i], hasNext = res0[i] >= 0 || w > 0;
    return {po:po[i]/n, bye:bye[i]/n, title:title[i]/n, second:second[i]/n, third:third[i]/n, seeds:Array.from(seeds.subarray(i*N, i*N + N), v => v/n),
      next: M.weeks.length && M.weeks[0] && hasNext ? {win:w/n, poW: w ? poW[i]/w : 0, poL: l ? poL[i]/l : 0, byW: w ? byW[i]/w : 0, byL: l ? byL[i]/l : 0, tiW: w ? tiW[i]/w : 0, tiL: l ? tiL[i]/l : 0} : null}; });
}
/* ---------- end of the math ---------- */

/* ---------- loading one league ---------- */
VIEWS.add("playoffs");
NI.trophy = `<path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.6a2.9 2.9 0 0 0 3.3 3.9M16.5 6h2.9a2.9 2.9 0 0 1-3.3 3.9"/><path d="M12 13v3.5M8.5 20.5h7l-.8-4h-5.4z"/>`;
NI.prev = `<path d="M14.5 6l-6 6 6 6"/>`; NI.next = `<path d="M9.5 6l6 6-6 6"/>`;
const PO = {bf: store.get("poBf", "all"), boardMin: store.get("poBoardMin", false), mu: {}, muBusy: {}, lid: store.get("poLid", null), tab: store.get("poTab", "roster"), L: {}, busy: {}, gen: 0, queued: false, showOut: false, nfl: null, nflP: null};
const PO_TIER = {title: {t: "Alive for the title", s: "Alive for the title", c: "title"}, knocked: {t: "Knocked out", s: "Knocked out", c: "out"}, bye: {t: "Clinched a bye", s: "Clinched bye", c: "bye"}, in: {t: "Clinched a playoff spot", s: "Clinched playoffs", c: "in"},
  alive: {t: "In the hunt", s: "In the hunt", c: "alive"}, out: {t: "Eliminated", s: "Eliminated", c: "out"}};
// leagues with a regular season or playoffs going on, in Sleeper's own order
function poLeagues(){ return (S.raw || []).filter(x => !x.error && x.mine && x.lg && lgLive(x.lg) && Array.isArray(x.rosters) && x.rosters.length >= 4 && ((x.lg.settings || {}).playoff_teams || 6) > 0); }
const poRec = r => { const s = (r && r.settings) || {}; return `${s.wins || 0}-${s.losses || 0}${s.ties ? "-" + s.ties : ""}`; };
// one shared formatter: toLocaleString builds a new one per call, which shows up on a 70-league board
const PO_NF = new Intl.NumberFormat(undefined, {minimumFractionDigits: 1, maximumFractionDigits: 1}), poPF = n => PO_NF.format(Math.round(n*10)/10);
// odds are never shown as 100% or 0%: only the math can say clinched or eliminated
// "week 17" or "weeks 16–17"
const poWks = (a, b) => a === b ? `week ${a}` : `weeks ${a}–${b}`;
const poPct = p => p >= .995 ? ">99%" : p <= .005 ? "<1%" : pct(p);
/* ---------- the playoffs: Sleeper's winners bracket, played forward ----------
   Decided games keep their winners; the rest are simulated round by round (each team's strength leans on this week's
   projected lineup: 45% points per game, 55% lineup). Gives title odds, the chance of reaching each round (which
   weeks still count for waivers), and the final. Placement games (3rd, 5th) are left out. */
// obs(W, L, fin), if given, sees every run: the winner and loser of each game by number (Money reads 2nd and 3rd place from it)
function poBracketSim(D, n, obs){
  const br = D.bracket || [], main = br.filter(m => !m.p || m.p === 1); if(!main.length) return null;
  const N = D.M.N, idx = D.idx, str = D.M.mean.map((m, i) => D.lu && D.lu[i] > 20 ? .45*m + .55*D.lu[i] : m), sd = str.map(m => .16*Math.max(m, 40) + 6);
  const rounds = [...new Set(main.map(m => m.r))].sort((a, b) => a - b), last = rounds[rounds.length - 1];
  const fin = main.filter(m => m.r === last).sort((a, b) => (b.p === 1) - (a.p === 1))[0];
  const title = new Float64Array(N), reach = rounds.map(() => new Float64Array(N)), r = rng(31);
  const seedM = new Map(), seedOf = rid => { let v = seedM.get(rid); if(v === undefined){ v = rid != null && idx[rid] != null ? D.M.stand.indexOf(idx[rid]) : 99; seedM.set(rid, v); } return v; };
  // Dec 20 speed pass: everything that doesn't change from one run to the next is worked out once (each round's games, and the
  // re-seed slots, which only exist where a game has no team and no "winner of game X" link). Same draws in the same order, same odds.
  const plan = rounds.map((rd, k) => { const ms = main.filter(m => m.r === rd);
    return {ms, prev: k > 0 ? main.filter(m => m.r === rounds[k - 1]) : null,
      reseed: k > 0 && ms.some(m => (m.t1 == null && !m.t1_from) || (m.t2 == null && !m.t2_from))}; });
  // each game's winner and loser, by game number, for this run
  const side = (W, L, t, f) => t != null ? t : f && f.w != null ? W[f.w] : f && f.l != null ? L[f.l] : null;
  for(let s = 0; s < n; s++){ const W = {}, L = {};
    for(let k = 0; k < plan.length; k++){ const {ms, prev, reseed} = plan[k], rk = reach[k];
      const sides = ms.map(m => [side(W, L, m.t1, m.t1_from), side(W, L, m.t2, m.t2_from)]);
      // re-seeding leagues: a slot with no team and no "winner of game X" link is filled after the round before ends,
      // the best seed waiting against the lowest seed still alive (Sleeper's re-seed). Without this the top seed walked through.
      if(reseed){ const placed = new Set(sides.flat().filter(v => v != null));
        const pool = prev.map(m => W[m.m]).filter(v => v != null && !placed.has(v)).sort((a, b) => seedOf(b) - seedOf(a));
        const open = ms.map((m, i) => i).filter(i => (sides[i][0] == null && !ms[i].t1_from) || (sides[i][1] == null && !ms[i].t2_from))
          .sort((i, j) => seedOf(sides[i][0] != null ? sides[i][0] : sides[i][1]) - seedOf(sides[j][0] != null ? sides[j][0] : sides[j][1]));
        for(const i of open) for(const q of [0, 1]) if(sides[i][q] == null && !ms[i][q ? "t2_from" : "t1_from"] && pool.length) sides[i][q] = pool.shift(); }
      for(let i = 0; i < ms.length; i++){ const m = ms[i], a = sides[i][0], b = sides[i][1];
        const ia = a != null ? idx[a] : null, ib = b != null ? idx[b] : null;
        if(ia != null) rk[ia]++; if(ib != null) rk[ib]++;
        if(m.w != null){ W[m.m] = m.w; L[m.m] = m.l; continue; }
        if(a == null || b == null){ W[m.m] = a != null ? a : b; L[m.m] = null; continue; }
        if(ia == null || ib == null){ W[m.m] = a; L[m.m] = b; continue; }
        if(str[ia] + sd[ia]*gauss(r) >= str[ib] + sd[ib]*gauss(r)){ W[m.m] = a; L[m.m] = b; } else { W[m.m] = b; L[m.m] = a; } } }
    const c = W[fin.m]; if(c != null && idx[c] != null) title[idx[c]]++;
    if(obs) obs(W, L, fin);
  }
  return {title: Array.from(title, v => v/n), reach: reach.map(a => Array.from(a, v => v/n)), rounds, last, fin, wk: rounds.map(x => D.ps + x - 1), str, sd};
}
// Sleeper can take hours after Monday night to post a round's winners. A finished week's games are settled from the final
// scores until it does, so a team that already lost isn't still shown alive. One-week rounds only.
async function poSettle(lid, bracket, ps, set){
  if(!Array.isArray(bracket) || (set.playoff_round_type || 0) !== 0) return bracket;
  const br = bracket.map(m => ({...m})), from = f => { const g = f && br.find(m => m.m === (f.w != null ? f.w : f.l)); return g ? (f.w != null ? g.w : g.l) : null; };
  for(const rd of [...new Set(br.map(m => m.r))].sort((a, b) => a - b)){
    const wk = ps + rd - 1; if(!(wk < (S.nflWeek || 0))) break;
    const open = br.filter(m => m.r === rd && m.w == null); if(!open.length) continue;
    const mu = await getJSON(`/v1/league/${lid}/matchups/${wk}`, {cache: "network"}).catch(() => null); if(!Array.isArray(mu)) break;
    const pts = {}; for(const z of mu) pts[z.roster_id] = z.custom_points != null ? z.custom_points : z.points;
    for(const m of open){ if(m.t1 == null) m.t1 = from(m.t1_from); if(m.t2 == null) m.t2 = from(m.t2_from);
      const a = pts[m.t1], b = pts[m.t2]; if(!(a > 0) || !(b > 0) || a === b) continue;
      m.w = a > b ? m.t1 : m.t2; m.l = a > b ? m.t2 : m.t1; } }
  for(const m of br) if(m.w == null){ if(m.t1 == null) m.t1 = from(m.t1_from); if(m.t2 == null) m.t2 = from(m.t2_from); }
  return br;
}
// re-seeding leagues leave the next round's slots empty until Sleeper fills them: once a round is settled, place its winners the
// way the bracket sim does (the best seed waiting meets the lowest seed left)
function poPlace(br, M, idx){
  const main = br.filter(m => !m.p || m.p === 1), rounds = [...new Set(main.map(m => m.r))].sort((a, b) => a - b), seed = rid => rid != null && idx[rid] != null ? M.stand.indexOf(idx[rid]) : 99;
  for(let k = 1; k < rounds.length; k++){ const prev = main.filter(m => m.r === rounds[k - 1]), ms = main.filter(m => m.r === rounds[k]); if(prev.some(m => m.w == null)) break;
    const placed = new Set(ms.flatMap(m => [m.t1, m.t2])), pool = prev.map(m => m.w).filter(v => !placed.has(v)).sort((a, b) => seed(b) - seed(a));
    const top = m => seed(m.t1 != null ? m.t1 : m.t2);
    for(const m of ms.filter(m => (m.t1 == null && !m.t1_from) || (m.t2 == null && !m.t2_from)).sort((a, b) => top(a) - top(b)))
      for(const q of ["t1", "t2"]) if(m[q] == null && !m[q + "_from"] && pool.length) m[q] = pool.shift(); }
}
// "Championship", "Semifinal", "Quarterfinal", else "Round N"
function poRoundName(D, rd){ const last = D.pb ? D.pb.last : Math.max(1, Math.ceil(Math.log2(Math.max(2, D.M.P)))), k = last - rd;
  return k === 0 ? "Championship" : k === 1 ? "Semifinal" : k === 2 ? "Quarterfinal" : `Round ${rd}`; }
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
  const [users, bracket0, ...wks] = await Promise.all([
    getJSON(`/v1/league/${lid}/users`, {cache: "prefer"}).catch(() => []),
    playoffsOn ? getJSON(`/v1/league/${lid}/winners_bracket`, {cache: "network"}).catch(() => null) : Promise.resolve(null),
    ...weekNums.map(w => w === S.week && Array.isArray(x.matchups) ? Promise.resolve(x.matchups) : getJSON(`/v1/league/${lid}/matchups/${w}`, {cache: "prefer"}).catch(() => null))]);
  const bracket = playoffsOn ? await poSettle(lid, bracket0, ps, set) : null;
  const weeks = wks.map(arr => { if(!Array.isArray(arr) || !arr.some(m => m.matchup_id != null)) return null;
    const by = {}; for(const m of arr) if(m.matchup_id != null && idx[m.roster_id] != null) (by[m.matchup_id] ||= []).push(idx[m.roster_id]);
    return Object.values(by).filter(p => p.length === 2); });
  // the week being played right now still counts as undecided until Sleeper writes it into the records
  const live = weekNums[0] === S.week && Array.isArray(x.matchups) && x.matchups.some(m => (m.points || 0) > 0);
  // divisions: only when every team has one
  const divs = rosters.map(r => st(r).division || 0), useD = (set.divisions || 0) > 1 && divs.every(d => d > 0);
  const dl = useD ? [...new Set(divs)].sort((a, b) => a - b) : [];
  // team strength for the sim: real points per game, blended with this week's best lineup by projection early on
  const cache = {}, lus = [];
  const mean = rosters.map((r, i) => { const ids = (r.players || []).filter(p => !(r.taxi || []).includes(p));
    let lu = 0; try{ lu = lineupPts(lg, ids, cache).pts; }catch(e){} lus[i] = lu;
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
  if(Array.isArray(bracket) && bracket !== bracket0) poPlace(bracket, M, idx);
  // the exact playout, a slice at a time
  let R = poExactInit(M);
  if(R){ while(!poExactStep(R, 4096)) await uiIdle(); } else R = poBounds(M);
  await uiIdle();   // the math and the sim in separate slices
  const knocked = new Set(); if(Array.isArray(bracket)) for(const m of bracket) if(m.l != null) knocked.add(idx[m.l]);
  const D = {lid, lg, x, M, R, teams, weekNums, live, ps, playoffsOn, bracket: Array.isArray(bracket) ? bracket : null, idx, knocked: playoffsOn && Array.isArray(bracket) ? knocked : null, me: idx[x.mine.roster_id], at: Date.now(),
    commish: (users || []).some(u => u.is_owner && u.user_id === S.userId)};
  D.status = poStatus(M, R);
  // 4,000 finishes keep every odd within about a point; once the regular season is over the seeds are set and
  // title odds come from the bracket, so a small run is enough there
  D.sim = poSim(M, weekNums.length ? 4000 : playoffsOn ? 300 : 1500, 17);
  D.lu = lus;
  // the playoffs: title odds from the bracket itself (games played count as played, the rest simulated)
  if(playoffsOn && D.bracket){ await uiIdle(); D.pb = poBracketSim(D, 6000); if(D.pb) D.sim.forEach((z, i) => { z.title = D.pb.title[i]; }); }
  // the Rebuilder's draft-order sim reads this league too (in the rail on every redraw): run it now, in its own idle slot,
  // so no redraw has to pay for it
  if(typeof rbOrder === "function" && (set.type || 0) > 0 && weekNums.length){ await uiIdle(); try{ rbOrder(D); }catch(e){} }
  return D;
}
// redraws for leagues worked out in the background are batched (at most about two a second);
// the league you're looking at redraws at once
function poRenderSoon(){ if(PO.rs) return; PO.rs = setTimeout(() => { PO.rs = null; if(S.view === "playoffs") render(); }, 1000); }
// Dec 18 (speed on a real 80-league account): a refresh from Sleeper no longer throws every league away. The last result stays
// on screen (PO.L) and is worked out again in the background; poFresh says whether it's from the current data.
function poFresh(lid){ const D = PO.L[lid]; return !!D && D.gen === PO.gen; }
// what a league's result depends on from the sign-in load: records, points, rosters, this week's scores
function poSig(x){ try{ return JSON.stringify([x.lg.status, x.lg.settings && x.lg.settings.last_scored_leg, S.week, (x.rosters || []).map(r => [r.roster_id, r.settings, (r.players || []).length, r.starters]),
  (x.matchups || []).map(m => [m.roster_id, m.matchup_id, m.points, m.starters])]); }catch(e){ return Math.random() + ""; } }
function poLoad(x){
  const lid = x.lg.league_id, gen = PO.gen, old = PO.L[lid];
  if(poFresh(lid)) return Promise.resolve(old);
  // a refresh that changed nothing for this league (and a result under 10 minutes old): keep it, on the new data
  if(old && !old.err && old.sig && old.sig === poSig(x) && Date.now() - old.at < 6e5){ old.gen = gen; old.x = x; return Promise.resolve(old); }
  return PO.busy[lid] ||= poBuild(x).catch(e => ({lid, err: String(e && e.message || e)})).then(D => {
    D.gen = gen; D.sig = poSig(x); if(gen === PO.gen){ PO.L[lid] = D; delete PO.busy[lid]; } else if(!PO.L[lid]) PO.L[lid] = D;
    if(S.view === "playoffs"){ if(lid === PO.lid || !PO.L[PO.lid]) render(); else poRenderSoon(); } return D; });
}
// every other league in the background, a few at a time: each one is mostly waiting on Sleeper (users, bracket, past weeks),
// so one at a time took ~25 s on 80 leagues. The math inside each build already yields between slices.
function poQueue(lgs, after){
  const left = lgs.filter(y => !poFresh(y.lg.league_id)), gen = PO.gen; let i = 0;
  const worker = async () => { while(i < left.length && gen === PO.gen){ const y = left[i++]; if(poFresh(y.lg.league_id)) continue;
    const D = await poLoad(y); if(after) after(D); } };
  return Promise.all(Array.from({length: Math.min(PO_CONC, left.length)}, worker));
}
const PO_CONC = 6;
// the open league first, then every other league quietly (one at a time) so the switcher can show each one's status
function poEnsure(x, lgs){
  const first = poLoad(x);
  if(!PO.nflP) PO.nflP = getJSON(`${API}/schedule/nfl/regular/${S.season}`).then(all => { const o = {};
    for(const g of all || []){ (o[g.home] ||= {})[g.week] = {opp: g.away, home: true}; (o[g.away] ||= {})[g.week] = {opp: g.home, home: false}; }
    PO.nfl = o; if(S.view === "playoffs") render(); }).catch(() => { PO.nfl = {}; });
  if(typeof loadDef === "function" && !CTX.def && !PO.defAsk){ PO.defAsk = true; loadDef().then(() => { if(S.view === "playoffs") render(); }); }
  if(PO.queued) return; PO.queued = true;
  first.finally(() => poQueue(lgs));   // the open league first, on its own, so its numbers come in soonest
}
// after a refresh from Sleeper, work everything out again (what's on screen stays until each league's new result is in)
{ const base = loadAll; loadAll = async function(){ const r = await base.apply(this, arguments); if(!FAST && !S.error){ PO.gen++; PO.busy = {}; PO.queued = false; if(S.view === "playoffs") render(); } return r; }; }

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
// the playoffs, in a sentence or two: what this week's game is for, and what it does to your title odds
function poPoScen(D, g, knock){
  const out = [], me = D.me, sim = D.sim[me], pb = D.pb;
  if(D.status[me] === "out") return ["You missed the playoffs here. Nothing to set unless your league plays a consolation bracket."];
  if(knock) return ["You're out of the title race here. Lineups only matter for placement or consolation games."];
  if(!g) return out;
  if(g.opp == null){ if(g.bye) out.push("<b>Bye this round.</b> You're through to the next round: use the week to line up waivers and check injuries."); return out; }
  const nm = poRoundName(D, g.round), o = D.teams[g.opp].name;
  if(g.g.w != null) return [g.win ? `<b>You won your ${nm.toLowerCase()}.</b>` : `You lost your ${nm.toLowerCase()} to ${esc(o)}.`];
  if(g.final) out.push(`<b>This is the championship.</b> Beat ${esc(o)} and you win the league.`);
  else { const tw = g.win ? sim.title/g.win : 0;
    out.push(`<b>Win the ${nm.toLowerCase()}</b> against ${esc(o)} and you're in the ${poRoundName(D, g.round + 1).toLowerCase()} in week ${S.week + 1}: your title odds go from ${poPct(sim.title)} to ${poPct(Math.min(1, tw))}.`); }
  const how = g.live ? "live" : "by projection";
  if(g.win != null) out.push(g.win < .45 ? `You're the underdog (${poPct(g.win)} ${how}): ${g.live ? "every player still to play counts" : "look at the waiver targets and your matchup chips below for an edge"}.` : g.win > .6 ? `You're favored (${poPct(g.win)} ${how}).${g.live ? "" : " Check injuries before kickoff so it stays that way."}` : `It's close (${poPct(g.win)} ${how}): every start/sit call counts.`);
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
// your playoff odds in a league (1 once clinched, 0 once out); during the playoffs, still alive in the bracket or not
function poMine(y){ const D = PO.L[y.lg.league_id]; if(!D || D.err) return null;
  const s = D.status[D.me], knock = !!(D.knocked && D.knocked.has(D.me)), ti = D.sim[D.me].title;
  if(D.playoffsOn){ const t = s === "out" ? "out" : knock ? "knocked" : "title"; return {D, s: t, po: t === "title" ? 1 : 0, ti, knock}; }
  return {D, s, po: s === "out" ? 0 : s === "bye" || s === "in" ? 1 : D.sim[D.me].po, ti, knock}; }
// leagues ordered by your playoff odds: clinched byes, clinched spots, then the hunt by odds; eliminated at the end.
// Leagues still being worked out keep Sleeper's order behind the rest. Ties keep Sleeper's order.
function poOrdered(){
  const lgs = poLeagues(), tier = {title: 0, bye: 1, in: 2, alive: 3, knocked: 4, out: 5};
  const k = y => { const m = poMine(y), st = (y.mine && y.mine.settings) || {}, g = (st.wins || 0) + (st.losses || 0) + (st.ties || 0);
    // still alive for a title: best title odds first; otherwise playoff odds
    return {t: m ? tier[m.s] : 3.5, po: m ? (m.s === "title" ? m.ti : m.po) : -1, wp: g ? ((st.wins || 0) + .5*(st.ties || 0))/g : 0, pf: (st.fpts || 0) + (st.fpts_decimal || 0)/100}; };
  return lgs.map((y, i) => ({y, i, k: k(y)})).sort((a, b) => a.k.t - b.k.t || b.k.po - a.k.po || b.k.wp - a.k.wp || b.k.pf - a.k.pf || a.i - b.i).map(z => z.y);
}
// what in a league needs you now: lineup problems, a pivotal week, the bubble, a bye race, an open trade window, fading starters
function poAttn(y){
  const m = poMine(y); if(!m) return {flags: [], act: false};
  const D = m.D, s = m.s, sim = D.sim[D.me], n = sim.next, flags = [], lid = y.lg.league_id;
  const r = (S.results || []).find(z => z.league && z.league.league_id === lid);
  if(s === "out" || s === "knocked") return {flags: [], act: false};
  if(s === "title"){   // the playoffs: your lineup, this round's game and how close it is, the final
    // "Need you" in the playoffs = something you can do: fix or improve the lineup, or it's the championship.
    // (Checked on the user's 32 live playoff leagues, Dec 18: counting close games flagged 24 of 32; lineups catch what's actionable.)
    let act = false;
    const g = poMyGame(D), noGame = !(g && g.opp != null) && (g && g.bye || (r && r.noGame));
    if(r && r.bestBall && !noGame) flags.push({k: "dim", t: "Best ball: Sleeper sets it"});
    else if(r && ["crit", "warn", "up"].includes(r.sev) && r.issues.length){ const lvl = r.sev, i = r.issues.filter(q => q.sev === lvl);
      flags.push({k: lvl === "up" ? "warn" : lvl, t: lvl === "up" ? `Lineup: ${i[0].text.replace(/^Better lineup available: /, "better by ")}` : i.length > 1 ? `Lineup: ${i.length} to fix` : `Lineup: ${i[0].text.split(" · ")[0]}`}); act = true; }
    if(g && g.opp != null){ const nm = poRoundName(D, g.round); flags.push({k: g.final ? "hot" : "info", t: `${nm} vs ${D.teams[g.opp].name}`}); if(g.final) act = true;
      if(g.win != null && g.g.w == null){ const w = g.win; flags.push({k: w > .6 ? "good" : "info", t: w < .45 ? `Underdog: ${pct(w)} to win` : w > .6 ? `Favored: ${pct(w)} to win` : `Close game: ${pct(w)} to win`}); } }
    else if(noGame) flags.push({k: "info", t: "Bye this round"});
    if(sim.title >= .2) flags.push({k: "good", t: `Title odds ${poPct(sim.title)}`});
    return {flags, act};
  }
  if(r && r.sev === "crit" && r.issues.length){ const i = r.issues.filter(q => q.sev === "crit"); flags.push({k: "crit", t: i.length > 1 ? `Lineup: ${i.length} problems` : `Lineup: ${i[0].text}`}); }
  if(n && !D.playoffsOn){ const key = s === "alive" ? ["poW", "poL"] : s === "in" && D.M.B && D.R.best[D.me] <= D.M.B ? ["byW", "byL"] : null;
    const sw = key ? n[key[0]] - n[key[1]] : 0; if(sw >= .25) flags.push({k: "hot", t: `Pivotal week: ${Math.round(sw*100)}% ${key[0] === "poW" ? "playoff" : "bye"} swing`}); }
  if(s === "alive" && m.po >= .15 && m.po <= .85) flags.push({k: "warn", t: "On the bubble"});
  if(s === "alive" && m.po < .15) flags.push({k: "dim", t: "Long shot"});
  if(s === "in" && D.M.B && D.R.best[D.me] <= D.M.B && sim.bye >= .1 && sim.bye <= .9) flags.push({k: "warn", t: `Bye race: ${poPct(sim.bye)}`});
  const tw = typeof tradeWin === "function" ? tradeWin(y.lg) : null;
  if(tw && tw.open && !D.playoffsOn) flags.push({k: tw.urg ? "hot" : "info", t: tw.left != null && tw.urg ? `Trades close in ${twLeft(tw.left)}` : tw.dl ? `Trades open to week ${tw.dl}` : "Trades open, no deadline"});
  if(PO.mom && r && Array.isArray(r.current)){ const cool = r.current.filter(p => p && p !== "0").map(p => poMom(p, D)).filter(z => z && z.tone === "dn").length;
    if(cool >= 2) flags.push({k: cool >= 3 ? "warn" : "info", t: `${cool} starters cooling off`}); }
  if(sim.title >= .2 && !(D.knocked && D.knocked.has(D.me))) flags.push({k: "good", t: `Title odds ${poPct(sim.title)}`});
  return {flags, act: flags.some(f => ["crit", "hot", "warn"].includes(f.k))};
}
// the board across your leagues: how many have clinched, have a bye, are in the hunt or out, and which ones need you.
// Each tier lists its leagues by playoff odds, then record, then points for. Tap one to open it below.
function poBoard(lgs, cur){
  const all = lgs.map(y => ({y, m: poMine(y)})), ready = all.filter(z => z.m), n = lgs.length;
  const cnt = {title: 0, bye: 0, in: 0, alive: 0, knocked: 0, out: 0}; for(const z of ready) cnt[z.m.s]++;
  const po = ready.some(z => z.m.D.playoffsOn);
  const attn = new Map(ready.map(z => [z.y, poAttn(z.y)])), nAct = [...attn.values()].filter(a => a.act).length;
  const f = PO.bf || "all", pcT = k => ready.length ? Math.round(cnt[k]/ready.length*100) + "%" : "";
  const tile = (k, label, v, sub) => `<button class="pbt t-${k}${f === k ? " on" : ""}" data-pobf="${k}" aria-pressed="${f === k}"><b>${v}</b><span>${label}</span><small>${sub}</small></button>`;
  // the playoffs: alive / knocked out / missed; before them: bye / clinched / hunt / out. Mixed seasons show what's in play.
  const tt = [["title", "Alive for title"], ["bye", "Clinched bye"], ["in", "Clinched"], ["alive", "In the hunt"], ["knocked", "Knocked out"], ["out", po ? "Missed / out" : "Out"]]
    .filter(([k]) => cnt[k] || (po ? ["title", "knocked", "out"] : ["bye", "in", "alive", "out"]).includes(k));
  const tiles = `<div class="pbtiles" style="--tn:${tt.length + 2}">${tile("all", "Leagues", n, ready.length < n ? `${ready.length} worked out` : "all worked out")}${tile("attn", "Need you", nAct, po ? "lineup fixes, finals" : "act this week")}${tt.map(([k, l]) => tile(k, l, cnt[k], pcT(k))).join("")}</div>`;
  if(PO.boardMin) return `<section class="poboard glass min"><div class="pbh"><span class="lab">Playoff board</span><button class="linkbtn" data-pobmin="0">Show all leagues</button></div>${tiles}</section>` + poStrip(lgs, cur);
  const row = z => { const y = z.y, m = z.m, D = m && m.D, a = attn.get(y) || {flags: []}, st = (y.mine && y.mine.settings) || {}, on = y === cur;
    const seed = D ? D.M.stand.indexOf(D.me) + 1 : null, bb = (y.lg.settings || {}).best_ball === 1;
    const num = !m ? "…" : m.s === "title" ? poPct(m.ti) : D.playoffsOn ? (m.s === "knocked" ? "Out" : "—") : m.po === 1 ? "100%" : m.po === 0 ? "0%" : poPct(m.po);
    const sub = !m ? "Working it out…" : [poRec(y.mine), poPF((st.fpts || 0) + (st.fpts_decimal || 0)/100) + " PF", seed ? `#${seed} seed` : "", m.s === "in" && D.M.B && D.R.best[D.me] <= D.M.B && !D.playoffsOn ? `${poPct(D.sim[D.me].bye)} bye` : "", bb ? "best ball" : ""].filter(Boolean).join(" · ");
    return `<button class="pbrow t-${m ? m.s : "wait"}${on ? " on" : ""}${a.act ? " act" : ""}" data-polg="${esc(y.lg.league_id)}"${on ? ' aria-current="true"' : ""}>
      <span class="pbn"><b>${esc(y.lg.name)}</b><small>${esc(sub)}</small>${a.flags.length ? `<span class="pbf">${a.flags.map(x => `<i class="${x.k}">${esc(x.t)}</i>`).join("")}</span>` : ""}</span>
      <em class="pbp">${num}<small>${!m ? "" : m.s === "title" ? "title" : D.playoffsOn ? "" : "playoffs"}</small></em></button>`; };
  const tiers = [["title", "Alive for the title"], ["bye", "Clinched a bye"], ["in", "Clinched a playoff spot"], ["alive", "In the hunt"], ["knocked", "Knocked out"], ["out", po ? "Missed the playoffs / eliminated" : "Eliminated"]];
  const want = z => f === "all" || (f === "attn" ? (attn.get(z.y) || {}).act : z.m && z.m.s === f);
  let body = "";
  for(const [k, label] of tiers){ const list = lgs.filter(y => { const z = all.find(q => q.y === y); return z.m && z.m.s === k && want(z); }).map(y => all.find(q => q.y === y));
    if(!list.length) continue;
    const fold = (k === "out" || k === "knocked") && f === "all" && !PO.showOut && !list.some(z => z.y === cur);
    body += `<div class="pbsec t-${k}"><div class="pbsh"><span>${label}</span><small>${list.length}${ready.length ? ` · ${Math.round(list.length/ready.length*100)}%` : ""}</small>${fold ? `<button class="linkbtn" data-poshowout="1">Show</button>` : ""}</div>${fold ? "" : `<div class="pbrows">${list.map(row).join("")}</div>`}</div>`; }
  const wait = all.filter(z => !z.m);
  if(wait.length && f === "all") body += `<div class="pbsec t-wait"><div class="pbsh"><span>Working out</span><small>${wait.length}</small></div><div class="pbrows">${wait.map(row).join("")}</div></div>`;
  if(!body) body = `<p class="pnone">${f === "attn" ? "Nothing needs you right now in any league." : "No leagues here."}</p>`;
  return `<section class="poboard glass"><div class="pbh"><span class="lab">Playoff board</span><button class="linkbtn" data-pobmin="1">Collapse</button></div>
    ${tiles}${body}<p class="pnote">${po ? "Leagues still alive for a title first, by title odds (from the bracket: games played stay played, the rest are simulated), then record and points for. \"Need you\" means your lineup can be fixed or improved, or it's a championship game." : "Leagues sorted by your playoff odds, then record, then points for. \"Need you\" means a lineup problem, a pivotal week (25%+ swing), the bubble, a bye race, a trade window closing soon, or 3+ starters cooling off."} Tap a tile to filter, a league to open it.</p>${ready.length < n ? `<div class="poprog"><span>Working out ${ready.length} of ${n} leagues</span><i style="--p:${(ready.length/n).toFixed(3)}"></i></div>` : ""}</section>`;
}
// the switcher: one card per league with your playoff %, best odds first; leagues you're out of fold away at the end
function poStrip(lgs, cur){
  const live = lgs.filter(y => (poMine(y) || {}).s !== "out"), out = lgs.filter(y => (poMine(y) || {}).s === "out");
  const card = y => { const m = poMine(y), D = m && m.D, s = m ? m.s : null, bb = (y.lg.settings || {}).best_ball === 1, on = y === cur;
    const line = !PO.L[y.lg.league_id] ? "Working it out…" : !m ? "Couldn't load" : D.playoffsOn ? (m.knock ? "Knocked out" : s === "out" ? "Missed the playoffs" : "Alive in the bracket")
      : s === "in" && D.M.B && D.R.best[D.me] <= D.M.B ? `Clinched · ${poPct(D.sim[D.me].bye)} bye` : PO_TIER[s].s;
    const num = !m || D.playoffsOn ? "" : m.po === 1 ? "100%" : m.po === 0 ? "0%" : poPct(m.po);
    return `<button class="polg t-${s || "wait"}${on ? " on" : ""}" data-polg="${esc(y.lg.league_id)}"${on ? ' aria-current="true"' : ""}><span class="pl"><b>${esc(y.lg.name)}</b><small><i class="dot"></i>${esc(poRec(y.mine))} · ${esc(line)}${bb ? " · best ball" : ""}</small></span>${num ? `<em class="pp">${num}<small>${D.playoffsOn ? "alive" : "playoffs"}</small></em>` : ""}</button>`; };
  const n = lgs.length, loaded = lgs.filter(y => PO.L[y.lg.league_id]).length;
  return `<div class="postrip" role="list" aria-label="Your leagues, best playoff odds first">${live.map(card).join("")}${out.length ? (PO.showOut || out.includes(cur) ? out.map(card).join("") : `<button class="polg more" data-poshowout="1"><span class="pl"><b>${out.length} eliminated</b><small>Show them</small></span></button>`) : ""}</div>
    ${loaded < n ? `<div class="poprog"><span>Working out ${loaded} of ${n} leagues</span><i style="--p:${(loaded/n).toFixed(3)}"></i></div>` : ""}`;
}
function poHero(D, lgs){
  const M = D.M, x = D.me, t = D.teams[x], s = D.status[x], sim = D.sim[x], R = D.R, P = M.P, B = M.B, seedNow = M.stand.indexOf(x) + 1;
  const i = lgs.findIndex(y => y.lg.league_id === D.lid), prev = lgs[(i - 1 + lgs.length) % lgs.length], next = lgs[(i + 1) % lgs.length];
  const knock = D.knocked && D.knocked.has(x);
  const tier = D.playoffsOn ? (s === "out" ? {t: "Missed the playoffs", c: "out"} : knock ? {t: "Knocked out of the playoffs", c: "out"} : {t: "Alive for the title", c: "title"}) : PO_TIER[s];
  const wkTxt = D.playoffsOn ? `Playoffs, week ${S.week}` : !M.weeks.length ? "Regular season over" : M.weeks.length === 1 ? `Week ${D.weekNums[0]}: last week of the regular season` : `${M.weeks.length} regular-season weeks left (${D.weekNums[0]}–${D.weekNums[D.weekNums.length - 1]})`;
  // the four numbers that matter most for where this team is
  const likely = sim.seeds.reduce((b, v, k) => v > sim.seeds[b] ? k : b, 0) + 1;
  const range = R.exact || M.weeks.length === 0 ? (R.best[x] === Math.min(R.worst[x], M.N) ? `#${R.best[x]}` : `${R.best[x]}–${Math.min(R.worst[x], M.N)}`) : null;
  const stat = (v, l, k) => `<div class="pst${k ? " " + k : ""}"><b>${v}</b><small>${l}</small></div>`;
  const pgx = D.playoffsOn ? poMyGame(D) : null;
  const stats = [stat(`#${seedNow}`, D.playoffsOn ? "Seed" : "Seed now")];
  if(D.playoffsOn && !knock && s !== "out"){
    stats.push(stat(pgx && pgx.opp != null ? poRoundName(D, pgx.round).replace("Championship", "Final") : pgx && pgx.bye ? "Bye" : "—", "This round"));
    const lvw = poLiveRow(D);
    if(pgx && pgx.win != null){ const live = lvw && lvw.win != null && lvw.left && pgx.g.w == null; if(live) pgx.win = lvw.win, pgx.live = true;
      stats.push(stat(pgx.g.w != null ? (pgx.win ? "Won" : "Lost") : poPct(pgx.win), live ? "To win (live)" : "To win this week", "hot")); }
    stats.push(stat(poPct(sim.title), "Title odds", "hot")); }
  if(M.weeks.length){ if(s !== "in" && s !== "bye") stats.push(stat(poPct(sim.po), "Playoffs", s === "alive" ? "hot" : ""));
    if(B && s !== "out") stats.push(stat(s === "bye" ? "Locked" : poPct(sim.bye), "Bye", s === "in" ? "hot" : ""));
    stats.push(stat(range || `#${likely}`, range ? "Seeds possible" : "Likeliest seed")); }
  if(!D.playoffsOn && s !== "out") stats.push(stat(poPct(sim.title), "Title odds"));
  // this week's game: live once it has started (from Live), otherwise the preview, and what it's worth
  let wkLine = "";
  const n = sim.next, lv = poLiveRow(D), pg = D.playoffsOn ? poMyGame(D) : null;
  let swing = "", head = "", body = "";
  if(M.weeks.length && n && M.weeks[0]){ const pair = M.weeks[0].find(p => p.includes(x)), opp = pair ? (pair[0] === x ? pair[1] : pair[0]) : null;
    if(opp != null){ const k = s === "alive" || s === "out" ? ["poW", "poL", "playoff"] : B && s === "in" ? ["byW", "byL", "bye"] : ["tiW", "tiL", "title"];
      const sw = n[k[0]] - n[k[1]];
      head = `Week ${D.weekNums[0]}`;
      body = `<div class="pvs">${poAv(t, "sm")}<span class="t"><b>vs ${esc(D.teams[opp].name)}</b><small>${esc(D.teams[opp].rec)} · ${poPct(n.win)} to win by projection</small></span>${poAv(D.teams[opp], "sm")}</div>`;
      if(s !== "out" && Math.abs(sw) >= .005) swing = `<div class="pswing"><span>Win: <b>${poPct(n[k[0]])}</b> ${k[2]}</span><span>Loss: <b>${poPct(n[k[1]])}</b> ${k[2]}</span><span class="sw">This one game moves your ${k[2]} odds by <b>${Math.round(sw*100)}%</b></span></div>`; } }
  else if(pg){ head = `${poRoundName(D, pg.round)} · week ${S.week}`; body = pg.opp != null ? `<div class="pvs">${poAv(t, "sm")}<span class="t"><b>vs ${esc(D.teams[pg.opp].name)}</b><small>#${pg.oppSeed} seed · ${esc(D.teams[pg.opp].rec)}${pg.win != null && pg.g.w == null ? ` · ${poPct(pg.win)} to win by projection` : ""}</small></span>${poAv(D.teams[pg.opp], "sm")}</div>` : `<div class="pvs"><span class="t"><b>${pg.bye ? "First-round bye" : "Waiting on the bracket"}</b></span></div>`; }
  if(lv && !(pg && pg.opp == null)){ head = (head || `Week ${S.week}`) + ` · <span class="lvtag${LIVE.anyLive ? " on" : ""}">${LIVE.anyLive ? "<i></i>Live" : lv.left ? "In progress" : "Final"}</span>`; body = poLiveHTML(lv); }
  if(head) wkLine = `<div class="ponext"><span class="lab">${head}</span>${body}${swing}</div>`;
  const scen = D.playoffsOn ? poPoScen(D, pgx, knock) : poScen(D, x, false);
  return `<section class="pohero glass t-${tier.c}">
    <div class="phtop"><button class="ghost sm icon" data-polg="${esc(prev.lg.league_id)}" aria-label="Previous league">${svgI("prev", 16)}</button>
      <span class="phlg"><b>${esc(D.lg.name)}</b><small>${esc(wkTxt)}</small></span>
      <button class="ghost sm icon" data-polg="${esc(next.lg.league_id)}" aria-label="Next league">${svgI("next", 16)}</button></div>
    <div class="phme">${poAv(t, "lg")}<span class="t"><b>${esc(t.name)}</b><small>${esc(t.rec)} · ${poPF(M.pf[x])} PF${M.median ? " · median league" : ""}${M.D ? " · divisions" : ""}</small></span><span class="ptier">${svgI("trophy", 15)} ${esc(tier.t)}</span></div>
    <div class="pstats n${stats.length}" style="--n:${stats.length}">${stats.join("")}</div>
    ${scen.length ? `<ul class="poscen">${scen.map(l => `<li>${l}</li>`).join("")}</ul>` : ""}
    ${wkLine}
  </section>`;
}
/* ---------- live ---------- */
// your matchup in this league from Live (scores from Sleeper, game clocks from ESPN), once the week has started
function poLiveRow(D){ const d = typeof LIVE !== "undefined" && LIVE.data; if(!d || d.week !== S.week) return null;
  const r = d.rows.find(z => z.lid === D.lid); return r && (r.me.pts > 0 || r.me.live > 0 || (r.opp && (r.opp.pts > 0 || r.opp.live > 0))) ? r : null; }
function poLiveHTML(r){
  const A = r.me, B = r.opp, p = r.win, pc = p == null ? null : Math.round(p*100);
  const side = (nm, X, cls) => `<div class="plv ${cls}"><small>${esc(nm)}</small><b>${X.pts.toFixed(1)}</b><span>${r.left ? "proj " + X.fin.toFixed(1) : "final"}</span></div>`;
  return `<div class="plvs">${side("You", A, "me")}${B ? side(B.name, B, "op") : `<div class="plv op"><small>No opponent</small></div>`}</div>
    ${pc != null ? `<div class="lvbar" role="img" aria-label="${pc}% chance to win"><i style="width:${pc}%"></i></div>` : ""}
    <div class="plvf"><span>${pc != null ? (r.left ? `<b>${pc}%</b> to win` : p >= .5 ? "<b>Won</b>" : "<b>Lost</b>") : ""}${A.live ? ` · ${A.live} playing` : ""}${A.yet ? ` · ${A.yet} to play` : ""}</span><button class="ghost sm" data-go="live">Open Live</button></div>`;
}
// this week's scores for every team in the open league (refreshed each minute while games are on)
function poMu(D){
  const lid = D.lid, c = PO.mu[lid], stale = !c || (LIVE.anyLive && Date.now() - c.at > 55e3);
  if(stale && !PO.muBusy[lid]){ PO.muBusy[lid] = true;
    getJSON(`/v1/league/${lid}/matchups/${S.week}`, {cache: "network"}).then(arr => { const pts = {}, mid = {};
      for(const m of arr || []){ pts[m.roster_id] = m.points || 0; mid[m.roster_id] = m.matchup_id; }
      PO.mu[lid] = {at: Date.now(), pts, mid, any: Object.values(pts).some(v => v > 0)}; }).catch(() => { PO.mu[lid] = {at: Date.now(), pts: {}, mid: {}, any: false}; })
      .finally(() => { PO.muBusy[lid] = false; if(S.view === "playoffs" && PO.lid === lid) render(); }); }
  return c && c.any ? c : null;
}
function poLiveTxt(D, j, mu){ if(!mu) return ""; const rid = D.teams[j].rid, mid = mu.mid[rid]; if(mid == null) return "";
  const o = Object.keys(mu.mid).find(k => mu.mid[k] === mid && +k !== rid); if(o == null) return "";
  const a = mu.pts[rid] || 0, b = mu.pts[o] || 0, oi = D.idx[o];
  return `<span class="plt ${a > b ? "up" : a < b ? "dn" : ""}">${LIVE.anyLive ? "<i></i>" : ""}${a.toFixed(1)}–${b.toFixed(1)} vs ${esc(oi != null ? D.teams[oi].name : "")}</span>`; }
// once the playoffs start: your game in the bracket
function poRound(D){ return Math.max(1, (S.week || D.ps) - D.ps + 1); }
function poMyGame(D){ const br = D.bracket; if(!br) return null; const rr = poRound(D), rid = D.teams[D.me].rid;
  const g = br.find(m => m.r === rr && (m.t1 === rid || m.t2 === rid) && (!m.p || m.p === 1));
  const seedOf = r => D.M.stand.indexOf(D.idx[r]) + 1;
  if(!g){ const later = br.some(m => m.r > rr && (m.t1 === rid || m.t2 === rid)), inR1 = br.some(m => m.r === 1 && (m.t1 === rid || m.t2 === rid));
    return {round: rr, opp: null, bye: rr === 1 && !inR1 && D.M.stand.indexOf(D.me) < D.M.B || later}; }
  const o = g.t1 === rid ? g.t2 : g.t1, oi = o != null ? D.idx[o] : null, pb = D.pb;
  const win = pb && oi != null ? (g.w != null ? (g.w === rid ? 1 : 0) : Phi((pb.str[D.me] - pb.str[oi])/Math.sqrt(pb.sd[D.me]**2 + pb.sd[oi]**2))) : null;
  return {round: rr, opp: oi, oppSeed: o != null ? seedOf(o) : null, g, win, final: !!(pb && g.m === pb.fin.m)}; }
// the live playoff race once the playoffs start: this round's games with live scores, then who's alive and who's out
function poBracket(D){
  const br = D.bracket || [], rr = poRound(D), mu = poMu(D), M = D.M, seed = i => M.stand.indexOf(i) + 1;
  const games = br.filter(m => m.r === rr && (!m.p || m.p === 1) && m.t1 != null && m.t2 != null);
  const pb = D.pb, wp = (g, rid) => { if(!pb || g.w != null) return null; const a = D.idx[rid], o = D.idx[g.t1 === rid ? g.t2 : g.t1]; if(a == null || o == null) return null;
    return Phi((pb.str[a] - pb.str[o])/Math.sqrt(pb.sd[a]**2 + pb.sd[o]**2)); };
  const side = (rid, g) => { const i = D.idx[rid]; if(i == null) return ""; const t = D.teams[i], pts = mu ? mu.pts[rid] : null, won = g.w === rid, lost = g.l === rid, w = wp(g, rid);
    return `<div class="pbs${i === D.me ? " me" : ""}${won ? " won" : lost ? " lost" : ""}"><span class="seed">${seed(i)}</span>${poAv(t, "sm")}<b>${esc(t.name)}${i === D.me ? ` <em class="you">You</em>` : ""}<small>${w != null ? `${poPct(w)} to win · ` : ""}${poPct(D.sim[i].title)} title</small></b><span class="pts">${pts != null && (mu.any) ? pts.toFixed(1) : ""}</span></div>`; };
  const alive = M.stand.filter(i => i < M.N && M.stand.indexOf(i) < M.P && !(D.knocked && D.knocked.has(i))), out = M.stand.filter(i => M.stand.indexOf(i) < M.P && D.knocked && D.knocked.has(i));
  const rows = list => list.sort((a, b) => D.sim[b].title - D.sim[a].title || seed(a) - seed(b)).map(i => { const ko = D.knocked.has(i);
    return `<div class="porow t-${ko ? "out" : "in"}${i === D.me ? " me" : ""}"><span class="seed">${seed(i)}</span>${poAv(D.teams[i])}<span class="t"><b>${esc(D.teams[i].name)}${i === D.me ? ` <em class="you">You</em>` : ""}</b><small>${esc(D.teams[i].rec)} · ${poPF(M.pf[i])} PF</small></span><span class="odds">${ko ? "" : `<b>${poPct(D.sim[i].title)}</b><small>title</small>`}</span></div>`; }).join("");
  return `<section class="porace glass"><div class="prh"><span class="lab">Live playoff race</span><small>${poRoundName(D, rr)} · week ${S.week}${mu && LIVE.anyLive ? ` · <span class="lvtag on"><i></i>Live</span>` : ""}</small></div>
    ${games.length ? `<div class="pbg">${games.map(g => `<div class="pbgame${g.t1 === D.teams[D.me].rid || g.t2 === D.teams[D.me].rid ? " mine" : ""}">${side(g.t1, g)}${side(g.t2, g)}</div>`).join("")}</div>` : `<p class="pnone">This round's games aren't set yet.</p>`}
    <div class="ptierh t-in"><span>Still alive</span><small>${alive.length}</small></div>${rows(alive)}
    ${out.length ? `<div class="ptierh t-out"><span>Knocked out</span><small>${out.length}</small></div>${rows(out)}` : ""}
    <p class="pnote">Scores from Sleeper${LIVE.anyLive ? ", refreshed every minute while games are on" : ""}. Win and title odds play the bracket forward 6,000 times (games played stay played; each team's strength leans on this week's projected lineup). Seeds are the final regular-season standings.</p></section>`;
}
// the race: four tiers, Sleeper's seeding inside each
function poRace(D){
  if(D.playoffsOn && D.bracket) return poBracket(D);
  const mu = D.weekNums[0] === S.week ? poMu(D) : null;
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
    const sub = [t.rec, poPF(M.pf[j]) + " PF", gb, rng].filter(Boolean).join(" · "), lt = poLiveTxt(D, j, mu);
    return `<div class="porow t-${s}${me ? " me" : ""}${knock ? " knock" : ""}"><span class="seed">${seed}</span>${poAv(t)}<span class="t"><b>${esc(t.name)}${me ? ` <em class="you">You</em>` : ""}</b><small>${esc(sub)}</small>${lt}${sc ? `<span class="sc">${esc(sc)}</span>` : ""}</span>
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
  if(!pid || pid === "0") return `<div class="pprow empty"><span class="pslot s-${esc(sl)}">${esc(lab)}</span><span class="hs mini" data-i="+"></span><span class="pn"><b>Empty</b><small>Fill this spot before kickoff</small></span><span class="pwk" style="--c:${cols.length}">${cols.map(() => `<i class="pm na"></i>`).join("")}</span><span class="pproj">–</span></div>`;
  const f = pinfo(pid, D.lg); if(!f) return "";
  const tag = f.status ? (typeof INJ_TAG !== "undefined" && INJ_TAG[f.status]) || f.status : "", bad = f.status && f.status !== "Questionable";
  const wk = f.reason ? f.reason : oppText(f);
  return `<button class="pprow" data-pcpick-open="${esc(pid)}"><span class="pslot s-${esc(sl)}">${esc(lab)}</span>${headshot(pid, "mini")}
    <span class="pn"><b>${esc(f.full)}${tag ? ` <em class="ptag ${bad ? "bad" : "q"}">${esc(tag)}</em>` : ""}${PO.mom ? poArrow(poMom(pid, D)) : ""}</b><small>${esc(f.pos)}${f.team ? " · " + esc(f.team) : ""} · <span class="${f.reason ? "bad" : ""}">${esc(wk)}</span></small></span>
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
  return poMomCard(D, starters, bench) + (typeof powTargets === "function" ? powTargets(D) : "") + (typeof powSection === "function" ? powSection(D) : "") + `<section class="poroster glass"><div class="prh"><span class="lab">Your roster</span><small>${esc(ro && D.teams[D.me].name)} · ${fmt(total)} projected this week</small></div>
    ${out.length ? `<div class="pouts"><span class="lab">Playoff schedule for your starters${poC.length ? `, ${poWks(poC[0].w, poC[poC.length - 1].w)}` : ""}</span><div class="pocells">${out.join("")}</div></div>` : ""}
    ${sec("Starters", starters, (p, k) => slots[k])}${sec("Bench", bench, () => "BN")}${sec("Injured reserve", [...res], () => "IR")}${sec("Taxi", [...tx], () => "TX")}
    <p class="pnote">Opponents after this week are colored by how many points that defense has given up to the position this season: <span class="pm soft">soft</span> top 8, <span class="pm tough">tough</span> bottom 8.${cols.some(c => c.bye) ? " You've clinched a bye, so the first playoff week is greyed out." : ""}</p></section>` + (typeof powSchedule === "function" ? powSchedule(D) : "");
}


/* ---------- momentum: who on your team is heating up or cooling off ----------
   Last three team games against the rest of the season, scored with this league's settings: points per game,
   playing time (snap share), opportunity (targets + carries) and target share, plus injuries, missed games
   and the playoff schedule (how many points those defenses give up to his position). QB, RB, WR, TE. */
function poMomLoad(){
  if(PO.momP) return PO.momP;
  return PO.momP = (typeof weekStats === "function" ? weekStats() : Promise.resolve([])).then(weeks => { const by = {}, tt = {};
    const tm = r => r.team || (r.player && r.player.team);
    weeks.forEach((rows, wi) => { if(!Array.isArray(rows)) return; const w = wi + 1;
      for(const r of rows){ const s = r.stats || {}, t = tm(r); if(t && s.rec_tgt) tt[t + "|" + w] = (tt[t + "|" + w] || 0) + s.rec_tgt; }
      for(const r of rows){ const s = r.stats || {}; if(!(s.gp > 0) && !s.off_snp) continue; const t = tm(r);
        (by[r.player_id] ||= {})[w] = {s, tt: t ? tt[t + "|" + w] || 0 : 0}; } });
    PO.mom = {by, last: weeks.length}; for(const D of Object.values(PO.L)) if(D) D.momC = null;
    if(S.view === "playoffs") render();
  }).catch(() => { PO.mom = {by: {}, last: 0}; });
}
function poMom(pid, D){ const c = D.momC ||= {}; if(!(pid in c)) c[pid] = PO.mom ? poMomCalc(pid, D) : null; return c[pid]; }
function poMomCalc(pid, D){
  const f = pinfo(pid, D.lg); if(!f || !["QB", "RB", "WR", "TE"].includes(f.pos)) return null;
  const e = PO.mom.by[pid], last = PO.mom.last, sc = D.lg.scoring_settings || {}; if(last < 4) return null;
  // his team's games so far: a bye never counts against anyone
  const nfl = PO.nfl || {}, tw = [];
  for(let w = 1; w <= last; w++) if((f.team && nfl[f.team] && nfl[f.team][w]) || (e && e[w])) tw.push(w);
  const game = w => e && e[w] && (e[w].s.gp > 0 || e[w].s.off_snp > 0) ? e[w] : null;
  const avg = a => a.length ? a.reduce((p, q) => p + q, 0)/a.length : null;
  const agg = ws => { const g = ws.map(game).filter(Boolean);
    return {n: g.length, ppg: avg(g.map(x => leagueScore(x.s, sc, f.pos))), opp: avg(g.map(x => (x.s.rec_tgt || 0) + (x.s.rush_att || 0))),
      snap: avg(g.filter(x => x.s.tm_off_snp).map(x => x.s.off_snp/x.s.tm_off_snp)), ts: avg(g.filter(x => x.tt).map(x => (x.s.rec_tgt || 0)/x.tt))}; };
  const recent = tw.slice(-3), A = agg(recent), B = agg(tw.slice(0, -3));
  if(!A.n && !B.n) return null;
  const weekly = tw.slice(-6).map(w => { const x = game(w); return {w, pts: x ? leagueScore(x.s, sc, f.pos) : null}; });
  const missed = recent.filter(w => !game(w)).length;
  const poW = (D.cols ||= poCols(D)).filter(c => c.po && !c.bye).map(c => c.w), ranks = [];
  for(const w of poW){ const g = f.team && nfl[f.team] && nfl[f.team][w], r = g && poDef(g.opp, f.pos); if(r) ranks.push(r); }
  const sch = avg(ranks), inj = f.status && !/^Questionable$/i.test(f.status) ? f.status : null;
  const cl = v => Math.max(-1, Math.min(1, v)), parts = [], why = [], sg = v => (v > 0 ? "+" : "−") + Math.abs(v);
  if(A.n && B.n >= 2){
    parts.push([.4, cl((A.ppg - B.ppg)/Math.max(B.ppg, 6))]); why.push({k: "pts", t: `${A.ppg.toFixed(1)} pts/g last ${A.n} (was ${B.ppg.toFixed(1)})`, v: A.ppg - B.ppg});
    if(f.pos !== "QB" && B.opp != null){ parts.push([.25, cl((A.opp - B.opp)/Math.max(B.opp, 4))]); const d = Math.round((A.opp - B.opp)*10)/10;
      if(Math.abs(d) >= 1.5) why.push({k: "opp", t: `${A.opp.toFixed(1)} targets + carries/g (${sg(d)})`, v: d}); }
    if(A.snap != null && B.snap != null){ parts.push([.2, cl((A.snap - B.snap)/.2)]); const d = Math.round((A.snap - B.snap)*100);
      if(Math.abs(d) >= 5) why.push({k: "snap", t: `snaps ${Math.round(A.snap*100)}% (${sg(d)})`, v: d}); }
    if((f.pos === "WR" || f.pos === "TE") && A.ts != null && B.ts != null){ const d = Math.round((A.ts - B.ts)*100); if(Math.abs(d) >= 4) why.push({k: "ts", t: `target share ${Math.round(A.ts*100)}% (${sg(d)})`, v: d}); }
  } else if(A.n && !B.n) why.push({k: "new", t: `new role: ${A.ppg.toFixed(1)} pts/g in ${A.n} game${A.n > 1 ? "s" : ""}`, v: 1});
  if(sch != null){ parts.push([.15, cl((16.5 - sch)/12)]); if(sch <= 12 || sch >= 21) why.push({k: "sch", t: `playoff matchups ${sch <= 12 ? "soft" : "tough"} (avg ${ord(Math.round(sch))} vs ${f.pos}s)`, v: 16.5 - sch}); }
  let m = parts.length ? parts.reduce((t, [w, v]) => t + w*v, 0)/parts.reduce((t, [w]) => t + w, 0) : 0;
  if(missed >= 2){ m -= .25; why.unshift({k: "miss", t: `missed ${missed} of his last 3 games`, v: -1}); }
  if(inj){ m = Math.min(m, -.5); why.unshift({k: "inj", t: `${inj}${f.injury ? " (" + f.injury + ")" : ""}`, v: -1}); }
  m = Math.max(-1, Math.min(1, m));
  return {pid, f, m, tone: m >= .15 ? "up" : m <= -.15 ? "dn" : "flat", A, B, weekly, sch, missed, inj, why};
}
function poSpark(mo){
  const ws = mo.weekly, max = Math.max(10, ...ws.map(x => x.pts || 0));
  return `<span class="pspark" role="img" aria-label="Points in his last ${ws.length} games: ${ws.map(x => x.pts == null ? "did not play" : x.pts.toFixed(1)).join(", ")}">${ws.map((x, i) =>
    x.pts == null ? `<i class="dnp" title="Week ${x.w}: did not play"></i>` : `<i class="${i >= ws.length - 3 ? "rc" : ""}" style="--h:${Math.max(.06, x.pts/max).toFixed(3)}" title="Week ${x.w}: ${x.pts.toFixed(1)}"></i>`).join("")}</span>`;
}
const poArrow = mo => !mo || mo.tone === "flat" ? "" : `<i class="pmo ${mo.tone}" title="${mo.tone === "up" ? "Heating up" : "Cooling off"}: ${esc(mo.why.slice(0, 2).map(w => w.t).join("; "))}">${mo.tone === "up" ? "▲" : "▼"}</i>`;
function poMomCard(D, starters, bench){
  if(!PO.mom){ poMomLoad(); return `<section class="pomom glass"><div class="prh"><span class="lab">Momentum</span></div><p class="pnone"><span class="pospin sm" aria-hidden="true"></span> Reading every game so far…</p></section>`; }
  if(PO.mom.last < 4) return "";
  const st = new Set(starters), all = starters.concat(bench).filter(p => p && p !== "0").map(p => poMom(p, D)).filter(Boolean);
  const up = all.filter(x => x.tone === "up").sort((a, b) => b.m - a.m).slice(0, 4), dn = all.filter(x => x.tone === "dn").sort((a, b) => a.m - b.m).slice(0, 4);
  const row = x => `<button class="pmrow ${x.tone}" data-pcpick-open="${esc(x.pid)}">${headshot(x.pid, "mini")}<span class="pmn"><b>${esc(x.f.full)} <em class="pmrole">${st.has(x.pid) ? "Starter" : "Bench"}</em></b>
      <small>${esc(x.f.pos)}${x.f.team ? " · " + esc(x.f.team) : ""}</small><span class="pmwhy">${x.why.slice(0, 3).map(w => `<span class="${w.v > 0 ? "g" : w.v < 0 ? "r" : ""}">${esc(w.t)}</span>`).join("")}</span></span>
      <span class="pmr">${poSpark(x)}<em class="pmsc">${x.m > 0 ? "+" : "−"}${Math.round(Math.abs(x.m)*100)}</em></span></button>`;
  // a fading starter with a hotter bench player at the same position: worth a look for this week's lineup
  const hints = [];
  for(const d of dn){ if(!st.has(d.pid)) continue;
    const alt = all.filter(u => !st.has(u.pid) && u.f.pos === d.f.pos && u.tone === "up" && !u.inj && u.A.ppg != null && d.A.ppg != null && u.A.ppg > d.A.ppg).sort((a, b) => b.A.ppg - a.A.ppg)[0];
    if(alt) hints.push(`<b>${esc(alt.f.full)}</b> (${alt.A.ppg.toFixed(1)} pts/g lately) is outscoring your starter <b>${esc(d.f.full)}</b> (${d.A.ppg.toFixed(1)}). Worth a look before kickoff.`); }
  if(!up.length && !dn.length) return `<section class="pomom glass"><div class="prh"><span class="lab">Momentum</span><small>last 3 games vs the rest of the season</small></div><p class="pnone">Nobody on your roster is trending hard either way.</p></section>`;
  return `<section class="pomom glass"><div class="prh"><span class="lab">Momentum</span><small>last 3 games vs the rest of the season, in this league's scoring</small></div>
    ${hints.length ? `<ul class="poscen pmhint">${hints.slice(0, 2).map(h => `<li>${h}</li>`).join("")}</ul>` : ""}
    <div class="pmcols"><div class="pmcol"><h4 class="up">▲ Heating up <small>${up.length}</small></h4>${up.length ? up.map(row).join("") : `<p class="pnone">Nobody yet</p>`}</div>
    <div class="pmcol"><h4 class="dn">▼ Cooling off <small>${dn.length}</small></h4>${dn.length ? dn.map(row).join("") : `<p class="pnone">Nobody</p>`}</div></div>
    <p class="pnote">Score: points per game (40%), targets + carries (25%), snap share (20%) and the playoff schedule (15%), last 3 team games against the rest of the season. Injuries and missed games pull a player down. Bars: his last 6 games, the last 3 highlighted.</p></section>`;
}

/* ---------- the page ---------- */
function viewPlayoffs(){
  const lgs = poOrdered();
  let h = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Playoff Prep</h1><div class="sub">Every league's playoff picture, then one league at a time: who has clinched, what this week decides, and the moves that give you an edge.</div></section>`;
  if(!lgs.length) return h + `<div class="glass ccempty">None of your leagues has a season in progress.</div>`;
  const x = poCur(lgs); poEnsure(x, lgs);
  if(typeof liveRefresh === "function" && !LIVE.busy && Date.now() - (PO.liveAsk || 0) > 5*60e3 && (!LIVE.data || Date.now() - LIVE.at > 5*60e3)){ PO.liveAsk = Date.now(); setTimeout(() => liveRefresh(), 0); }
  h += (typeof poRunEntry === "function" ? poRunEntry() : "") + poBoard(lgs, x);
  const D = PO.L[x.lg.league_id];
  if(!D) return h + `<div class="glass poload"><span class="pospin" aria-hidden="true"></span>Playing out every remaining game in ${esc(x.lg.name)}…</div>`;
  if(D.err) return h + `<div class="glass ccempty">Couldn't work out ${esc(x.lg.name)} (${esc(D.err)}). <button class="ghost sm" data-poretry="1">Try again</button></div>`;
  // the playoffs: trading is closed in every league, so the Playoff trades tab steps aside (two tabs: your team, live race)
  const tabs = D.playoffsOn ? ["roster", "race"] : ["roster", "trades", "race"];
  const tab = tabs.includes(PO.tab) ? PO.tab : "roster", ti = tabs.indexOf(tab);
  if(PO.jump){ PO.jump = false; setTimeout(() => { const h = document.querySelector(".pohero"); if(h && h.scrollIntoView) h.scrollIntoView({block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"}); }, 30); }
  setTimeout(() => { const on = document.querySelector(".polg.on"); if(on && on.scrollIntoView) on.scrollIntoView({block: "nearest", inline: "nearest"}); }, 0);
  return h + `<div class="poshell"><div class="pomain">${poHero(D, lgs)}
    <div class="seg sm potabs${tab === "race" ? " onrace" : ""}" style="--n:${tabs.length};--i:${ti}" role="tablist" aria-label="Show"><i></i><button role="tab" data-potab="roster" aria-selected="${tab === "roster"}">Your team</button>${tabs.includes("trades") ? `<button role="tab" data-potab="trades" aria-selected="${tab === "trades"}">Playoff trades</button>` : ""}<button role="tab" data-potab="race" aria-selected="${tab === "race"}">${D.playoffsOn ? "Live race" : "Playoff race"}</button></div>
    <div class="popane pomp${tab === "roster" || tab === "race" ? " on" : ""}${tab === "roster" ? " mob" : ""}">${poRoster(D)}</div>
    <div class="popane pomp ptpane${tab === "trades" ? " on mob" : ""}">${tab === "trades" ? ptPane(D) : ""}</div></div>
    <aside class="poside popane${tab === "race" ? " on" : ""}">${poRace(D)}</aside></div>`;
}
function poPick(lid){ if(!lid || lid === PO.lid) return; PO.lid = lid; store.set("poLid", lid); try{ haptic(); }catch(e){} render(); }
document.addEventListener("click", e => {
  const el = e.target.closest("[data-polg],[data-potab],[data-poshowout],[data-poretry],[data-pobf],[data-pobmin]"); if(!el) return;
  if(el.dataset.pobf){ PO.bf = PO.bf === el.dataset.pobf && el.dataset.pobf !== "all" ? "all" : el.dataset.pobf; store.set("poBf", PO.bf); render(); return; }
  if(el.dataset.pobmin){ PO.boardMin = el.dataset.pobmin === "1"; store.set("poBoardMin", PO.boardMin); render(); return; }
  if(el.dataset.polg){ if(el.closest(".poboard")) PO.jump = true; poPick(el.dataset.polg); return; }
  if(el.dataset.potab){ PO.tab = el.dataset.potab; store.set("poTab", PO.tab); render(); return; }
  if(el.dataset.poshowout){ PO.showOut = true; render(); return; }
  if(el.dataset.poretry){ delete PO.L[PO.lid]; render(); }
});
// arrow keys step through your leagues
document.addEventListener("keydown", e => {
  if(S.view !== "playoffs" || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target.tagName || ""))) return;
  if(e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const lgs = poOrdered(), i = lgs.findIndex(y => y.lg.league_id === PO.lid); if(i < 0) return;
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
