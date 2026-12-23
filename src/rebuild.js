/* =====================================================================
   Rebuilder (Dec 11, 2026): Playoff Prep's counterpart for teams playing for next year.
   Dynasty and keeper leagues only, one league at a time.
   - Your draft slot: the season sim from Playoff Prep (same exact playout and Monte Carlo on the real
     remaining schedule) turned around: the worst final seed picks first. Playoff teams follow by seed.
     Leagues that seed their draft another way (max points, a toilet bowl) will differ.
   - Sell list: your veterans whose price leaks the most by next season (FFU price now against the
     age-curve and trend-forward value the Trade Optimizer uses), and which contenders he'd start for.
   - Rebuild trades: your vets to contenders for next year's picks and players 24 and under. The contender
     judges at today's price and gets 93% to 106% of what they send; you're judged on future value and
     need a real gain (8%+). Selling a starter also lowers your weekly score, which helps your slot.
   - Draft order: next year's first round as it stands, with who owns each pick.
   ===================================================================== */
VIEWS.add("rebuild");
NI.sprout = `<path d="M12 21v-8.5"/><path d="M12 12.5C12 8 14.8 5 19.5 5c0 4.4-2.9 7.5-7.5 7.5z"/><path d="M12 15c0-3.3-2.3-5.8-6.5-5.8 0 3.3 2.4 5.8 6.5 5.8z"/>`;
const RBLD = {lid: store.get("rbLid", null), tab: store.get("rbTab", "sell"), res: {}, busy: {}, showC: false, queued: false, all: {}};
const RB_LO = .93, RB_HI = 1.06, RB_GAIN = .08;

// dynasty and keeper leagues with a season going on, or one that just ended (redraft has no next year to build for).
// Dec 23: Sleeper marks a league complete after its championship, which used to empty this whole page for the offseason
const rbDone = lg => !!lg && lg.status === "complete";
function rbLeagues(){ const live = poLeagues(), done = (S.raw || []).filter(x => !x.error && x.mine && rbDone(x.lg) && Array.isArray(x.rosters) && x.rosters.length >= 4 && (x.mine.players || []).length);
  return (done.length ? (S.raw || []).filter(x => live.includes(x) || done.includes(x)) : live).filter(x => ((x.lg.settings || {}).type || 0) > 0); }
const rbSlot = (rd, s) => `${rd}.${String(s).padStart(2, "0")}`;
// next year's draft slot odds for every team. Rookie drafts usually go by reverse max points for (Sleeper's
// "ppts": the best possible lineup each week) among teams that miss the playoffs, fewest first; playoff teams
// follow by seed. The rest of the regular season is played out on the real schedule: real points decide wins
// (so who makes the playoffs), and each team's max points grow by its scores plus the bench points it usually leaves.
function rbSim(D, n){
  const M = D.M, N = M.N, P = M.P, half = N >> 1, ids = [...Array(N).keys()], r = rng(29);
  const ros = D.x.rosters.slice().sort((a, b) => a.roster_id - b.roster_id), st = q => q.settings || {};
  const pp0 = ros.map(q => (st(q).ppts || 0) + (st(q).ppts_decimal || 0)/100);
  const games = ros.map(q => (st(q).wins || 0) + (st(q).losses || 0) + (st(q).ties || 0)), gp = games.map(g => M.median ? g/2 : g);
  const gap = pp0.map((v, i) => gp[i] ? Math.max(0, (v - M.pf[i])/gp[i]) : 8), hasPP = pp0.some(v => v > 0) && !(typeof PK !== "undefined" && PK.rule[D.lid] === "record");
  const sd = M.mean.map(m => 0.16*Math.max(m, 40) + 6), dist = ids.map(() => new Float64Array(N)), ppSum = new Float64Array(N);
  const W = new Float64Array(N), PF = new Float64Array(N), PP = new Float64Array(N), sc = new Float64Array(N);
  const runs = M.weeks.length ? n : 1;
  for(let s = 0; s < runs; s++){
    for(let i = 0; i < N; i++){ W[i] = M.w[i]; PF[i] = M.pf[i]; PP[i] = pp0[i]; }
    for(const pairs of M.weeks){
      for(let i = 0; i < N; i++){ sc[i] = M.mean[i] + sd[i]*gauss(r); PF[i] += sc[i]; PP[i] += sc[i] + gap[i]; }
      let pr = pairs;
      if(!pr){ const sh = ids.slice(); for(let i = N - 1; i > 0; i--){ const j = Math.floor(r()*(i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; } pr = []; for(let i = 0; i + 1 < N; i += 2) pr.push([sh[i], sh[i + 1]]); }
      for(const [a, b] of pr) W[sc[a] > sc[b] ? a : b]++;
      if(M.median){ const so = Array.from(sc).sort((x, y) => y - x), cut = so[half - 1]; for(let i = 0; i < N; i++) if(sc[i] >= cut) W[i]++; }
    }
    let order = ids.slice().sort((a, b) => W[b] - W[a] || PF[b] - PF[a] || a - b);
    if(M.D){ const top = new Set(); for(let d = 0; d < M.D; d++){ const t = order.find(i => M.div[i] === d); if(t != null) top.add(t); } order = order.filter(i => top.has(i)).concat(order.filter(i => !top.has(i))); }
    const out = order.slice(P).sort((a, b) => (hasPP ? PP[a] - PP[b] : W[a] - W[b] || PF[a] - PF[b]) || a - b), inn = order.slice(0, P).reverse();
    out.concat(inn).forEach((i, k) => { dist[i][k]++; });
    for(let i = 0; i < N; i++) ppSum[i] += PP[i];
  }
  return {dist: dist.map(d => Array.from(d, v => v/runs)), pp0, pp: Array.from(ppSum, v => v/runs), hasPP, gap, sd, locked: !M.weeks.length};
}
function rbOrder(D){ return (D.rbs ||= rbSim(D, 4000)).dist; }
const rbExp = d => d.reduce((s, v, k) => s + v*(k + 1), 0);
const rbTop = (d, n) => d.slice(0, n).reduce((s, v) => s + v, 0);
const rbLikely = d => d.reduce((b, v, k) => v > d[b] ? k : b, 0) + 1;
// the slots a team can realistically land in (1% or more of the runs)
function rbRange(D, j){ const d = rbOrder(D)[j]; let a = 0, b = d.length - 1; while(a < b && d[a] < .01) a++; while(b > a && d[b] < .01) b--; return [a + 1, b + 1]; }
// a tight race: your own slot isn't settled and another team that misses the playoffs is fighting you for it
function rbRace(D){
  const R = D.rbs || (rbOrder(D), D.rbs), me = D.me, d = R.dist[me], N = D.M.N; if(R.locked) return null;
  const k = rbLikely(d) - 1; if(k >= N - D.M.P || d[k] >= .85) return null;
  const rivals = [...Array(N).keys()].filter(j => j !== me && R.dist[j][k] >= .1).sort((a, b) => R.dist[b][k] - R.dist[a][k]);
  if(!rivals.length) return null;
  const j = rivals[0];
  return {slot: k + 1, p: d[k], rival: j, rp: R.dist[j][k], gap: R.pp0[me] - R.pp0[j], has: R.hasPP, n: rivals.length};
}
// the trade deadline, in words: how much time is left to act in this league
function rbDl(lg, short){ const w = tradeWin(lg);
  if(rbDone(lg)) return {t: short ? "season over" : "Season over", w};
  if(!w.open) return {t: short ? "trades closed" : "Trades closed", w};
  if(!w.dl) return {t: short ? "no deadline" : "No trade deadline", w};
  return {t: w.left != null ? `${short ? "trades close" : "Trades close"} in ${twLeft(w.left)}` : `${short ? "deadline" : "Deadline"} week ${w.dl}`, w, urg: w.urg}; }
const rbMax = (D, j) => { const R = D.rbs || (rbOrder(D), D.rbs); return R.hasPP ? R.pp0[j] : null; };
// the Blueprint for a league: every team's picks, who they came from
const rbBp = lid => (S.bp || []).find(b => b.lg && b.lg.league_id === lid) || null;
// next year's picks you own (rounds 1-2), each with the slot odds of the team it came from
function rbMyPicks(D, bp){
  if(!bp || !bp.me) return [];
  const next = +D.lg.season + 1, ord = D.ord ||= rbOrder(D);
  return bp.me.picks.filter(p => p.season === next && p.round <= 2).map(p => { const j = D.idx[p.orig];
    return {...p, j, d: j != null ? ord[j] : null, from: j != null ? D.teams[j].name : "", own: j === D.me}; })
    .sort((a, b) => a.round - b.round || (a.d && b.d ? rbExp(a.d) - rbExp(b.d) : 0));
}
// every pick you own in the drafts Sleeper tracks (rounds 1-2). Next year's lands where the sim puts its team;
// later years are read from the original team's future value: the weakest third of the league projects early.
function rbAllPicks(D, bp){
  if(!bp || !bp.me) return [];
  const nx = +D.lg.season + 1, N = D.M.N, myRid = D.teams[D.me].rid, ord = rbOrder(D);
  return bp.me.picks.filter(p => p.round <= 2).map(p => { const t = bp.teams.find(tt => tt.rid === p.orig), j = D.idx[p.orig], own = p.orig === myRid, from = t ? t.name : j != null ? D.teams[j].name : "";
    if(p.season === nx){ const d = j != null ? ord[j] : null; return {...p, j, d, own, from, slot: d ? rbLikely(d) : null}; }
    const fr = t ? t.futRank : null, tier = fr == null ? null : fr > 2*N/3 ? "Early" : fr <= N/3 ? "Late" : "Mid";
    return {...p, j, own, from, tier, fr}; })
    .sort((a, b) => a.season - b.season || a.round - b.round || (a.slot || 0) - (b.slot || 0) || (b.fr || 0) - (a.fr || 0));
}
// how much work a rebuild needs: little draft capital, aging productive veterans, an old roster and a pick that
// isn't headed early all add to it. A team with several firsts, a young core and an early pick is on track.
const RB_VET_AGE = {QB: 31, RB: 25.5, WR: 27, TE: 28};
function rbWork(D, bp, own1slot, ownTraded){
  if(!bp || !bp.me) return null;
  const me = bp.me, nx = +D.lg.season + 1, N = D.M.N, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const f2 = me.picks.filter(p => p.round === 1 && p.season <= nx + 1).length;
  const tot = me.pl.reduce((t, p) => t + p.v, 0) || 1, vets = me.pl.filter(p => p.age && p.age >= (RB_VET_AGE[p.pos] || 99) && p.v >= 1500);
  const vetShare = vets.reduce((t, p) => t + p.v, 0)/tot, age = me.age || 26;
  const cap = f2 >= 3 ? 0 : f2 === 2 ? .3 : f2 === 1 ? .65 : 1, old = cl((age - 24)/4, 0, 1), slot = ownTraded ? 1 : own1slot ? cl((own1slot - 1)/(N/2), 0, 1) : .5;
  const w = .3*cap + .3*cl(vetShare*1.6, 0, 1) + .2*old + .2*slot;
  return {w, f2, vets: vets.sort((a, b) => b.v - a.v), vetShare, age, k: w >= .55 ? "heavy" : w >= .35 ? "some" : "ok",
    t: w >= .55 ? "Heavy lift" : w >= .35 ? "Some work" : "On track"};
}
// teams closest to you in max points for, above and below: the ones a trade or a quiet week can swap you with
function rbNear(D){
  const R = D.rbs || (rbOrder(D), D.rbs); if(!R.hasPP) return null;
  const me = D.me, wl = D.M.weeks.length, reach = wl ? 24*Math.sqrt(wl) + 8 : 0, ord = R.dist;
  const all = R.pp0.map((v, j) => ({j, gap: v - R.pp0[me], po: D.status[j] === "in" || D.status[j] === "bye" ? 1 : D.status[j] === "out" ? 0 : D.sim[j].po})).filter(z => z.j !== me);
  const above = all.filter(z => z.gap >= 0).sort((a, b) => a.gap - b.gap).slice(0, 2), below = all.filter(z => z.gap < 0).sort((a, b) => b.gap - a.gap).slice(0, 2);
  return {rows: above.reverse().concat([{j: me, gap: 0, me: true}], below).map(z => ({...z, slot: rbLikely(ord[z.j]), reach: !z.me && Math.abs(z.gap) <= reach && z.po < .95})), reach, wl};
}
// where you stand: rebuilding, on the fence or contending (your own setting wins)
function rbMine(y){
  const D = PO.L[y.lg.league_id]; if(!D || D.err) return null;
  const s = D.status[D.me], po = s === "out" ? 0 : s === "bye" || s === "in" ? 1 : D.sim[D.me].po, set = optDirSet(y.lg.league_id);
  const g = set === "rebuild" ? "rb" : set === "contend" ? "ct" : po <= .2 ? "rb" : po < .6 ? "mid" : "ct";
  // your best first next year: your own, or one you traded for
  const bp = rbBp(y.lg.league_id), ones = bp ? rbMyPicks(D, bp).filter(p => p.round === 1 && p.d) : null;
  const best = ones ? ones.sort((a, b) => rbExp(a.d) - rbExp(b.d))[0] : null, d = best ? best.d : ones ? null : (D.ord ||= rbOrder(D))[D.me];
  const ownMine = !bp || !bp.me || bp.me.picks.some(p => p.season === +y.lg.season + 1 && p.round === 1 && p.orig === D.teams[D.me].rid);
  const race = g !== "ct" && ownMine ? rbRace(D) : null, dl = rbDl(y.lg, true);
  const own = ownMine ? rbLikely((D.ord ||= rbOrder(D))[D.me]) : null, work = rbWork(D, bp, own, !ownMine);
  const tm = dl.w.open ? (dl.urg === "now" ? 1.3 : dl.urg === "soon" ? 1.15 : 1) : .6, pri = work ? work.w*tm : 0;
  return {D, s, po, g, d, best, none: !d, exp: d ? rbExp(d) : 99, likely: d ? rbLikely(d) : null, top3: d ? rbTop(d, 3) : 0, race, dl, work, pri,
    focus: g !== "ct" && dl.w.open && ((race && race.slot <= 3) || dl.urg === "now" || (work && work.k === "heavy" && !!dl.urg))};
}

/* ---------- loading ---------- */
function rbEnsure(x, lgs){
  const kick = y => poLoad(y).then(() => { if(S.view === "rebuild") render(); });
  if(!poFresh(x.lg.league_id)) kick(x);
  if(!S.bp && !S.bpLoading && typeof loadBlueprints === "function") loadBlueprints();
  if(RBLD.queued) return; RBLD.queued = true;
  setTimeout(() => poQueue(lgs, () => { if(S.view === "rebuild") render(); }), 150);
}
{ const base = loadAll; loadAll = async function(){ const r = await base.apply(this, arguments); if(!FAST && !S.error){ RBLD.res = {}; RBLD.busy = {}; RBLD.queued = false; } return r; }; }

/* ---------- the work: sell list, targets and trades for one league ---------- */
// would he start for this team? (his weekly rate beats their weakest starter at his position)
function rbStarts(L, t, a){
  const pos = a.pos; if(a.pos === "PICK") return false;
  const theirs = optAssets(L, t).filter(b => b.pos === pos && t.starters.has(b.id)).map(b => b.ros || 0);
  // deep in the offseason there are no weekly projections to compare: his FFU value against their weakest starter's
  if(!(a.ros > 0) && !theirs.some(v => v > 0)){ const v = optAssets(L, t).filter(b => b.pos === pos && t.starters.has(b.id)).map(b => b.now); return v.length ? a.now > Math.min(...v)*1.1 : a.now >= 2000; }
  if(!theirs.length) return (a.ros || 0) > 6;
  return (a.ros || 0) > Math.min(...theirs) + .8;
}
// a veteran: already on the age curve, or at the age where it starts next year
const RB_VET = {QB: 31, RB: 25.5, WR: 27, TE: 28};
const rbVet = a => (a.dec || 0) > 0 || (a.age && a.age >= (RB_VET[a.pos] || 99));
function rbSearch(L, D){
  const rm = rbMine((S.raw || []).find(y => y.lg && y.lg.league_id === L.lg.league_id) || {lg: L.lg}), race = rm && rm.race;
  const win = tradeWin(L.lg), {T} = optTeams(L), lid = L.lg.league_id, cache = {};
  const tOf = t => { const j = D.idx[t.rid]; return j == null ? null : {s: D.status[j], po: D.status[j] === "out" ? 0 : ["in", "bye"].includes(D.status[j]) ? 1 : D.sim[j].po}; };
  const contender = t => { const o = tOf(t), P = T.get(t); return t !== L.me && ((o && o.po >= .45) || (P && P.dir === "Contender")); };
  const buyers = L.teams.filter(contender);
  const next = +L.lg.season + 1;
  // your vets: what they're worth now, what they'll be worth next season, who would start them
  const mine = optAssets(L, L.me).filter(a => a.pos !== "PICK" && a.now >= 900);
  const sell = mine.map(a => ({a, leak: a.now - a.fwd, pct: a.fwd/a.now - 1, buy: buyers.filter(t => rbStarts(L, t, a))}))
    .filter(x => rbVet(x.a) && (x.pct <= -.04 || (x.a.dec || 0) > 0 || (x.a.flags || []).includes("sellHigh")))
    .sort((x, y) => y.leak - x.leak).slice(0, 10);
  // young players to collect: 24 and under on contenders' rosters, that they don't start
  const young = [];
  for(const t of buyers) for(const a of optAssets(L, t)) if(a.pos !== "PICK" && a.age && a.age <= 24.5 && a.now >= 700 && !OPT_HURT.has(a.inj) && a.fwd >= a.now*.98)
    young.push({a, t, bench: !t.starters.has(a.id)});
  young.sort((x, y) => (y.bench - x.bench) || y.a.fwd - x.a.fwd);
  // trades: your vets for their picks and young players
  const act = teamActivity(lid), prof = optProfiles(lid), myIds = L.me.ids;
  const base = (() => { try{ return lineupPts(L.lg, myIds, cache).pts; }catch(e){ return 0; } })();
  const pool = sell.map(x => x.a).filter(a => !OPT_HURT.has(a.inj)).slice(0, 8), gives = [];
  for(let i = 0; i < pool.length; i++){ gives.push([pool[i]]); for(let j = i + 1; j < pool.length; j++) if(pool[j].now >= pool[i].now*.3) gives.push([pool[i], pool[j]]); }
  const cand = [];
  for(const t of buyers){
    const th = optAssets(L, t).filter(a => a.pos === "PICK" ? +String(a.id).split(":")[1].split("-")[0] <= next + 1 && a.round <= 2
      : a.age && a.age <= 24.5 && a.now >= 500 && !OPT_HURT.has(a.inj) && a.fwd >= a.now*.98).sort((a, b) => b.fwd - a.fwd).slice(0, 8);
    const gets = []; for(let i = 0; i < th.length; i++){ gets.push([th[i]]); for(let j = i + 1; j < th.length; j++) gets.push([th[i], th[j]]); }
    const pr = prof[t.rid] || null, a0 = act[t.rid] || {trades: 0, moves: 0, last: 0}, n = pr && pr.n != null ? pr.n : a0.trades, last = Math.max(a0.last || 0, pr && pr.last || 0);
    const actZ = (n >= 12 ? .15 : n === 0 ? -.4 : 0) + (last && Date.now() - last > 45*864e5 ? -.5 : 0), o = tOf(t);
    for(const give of gives){
      const fit = give.filter(a => rbStarts(L, t, a));
      const gNow = optPm(give), gF = optPmF(give);
      for(const get of gets){
        if(give.length + get.length > 4) continue;
        const r = gNow/optPm(get); if(r < RB_LO || r > RB_HI) continue;          // their side: today's prices
        const gain = optPmF(get)/gF - 1; if(gain < (race ? -.06 : RB_GAIN)) continue;            // your side: next season's value
        if(rosterRoom(L, t, get, give).over > 1) continue;
        const room = rosterRoom(L, L.me, give, get); if(room.over > 1) continue;
        const drop = room.over ? optDropFor(L, L.me, give) : null; if(room.over && !drop) continue;
        let z = -.3 + 7*Math.log(r) + actZ - .2*(give.length + get.length - 2) + (fit.length ? .35*Math.min(2, fit.length) : -.35) + (o && o.po >= .7 ? .2 : 0);
        if(pr && pr.buys && give.some(a => a.pos === pr.buys)) z += .25;
        if(get.every(a => a.pos === "PICK") && o && o.po >= .6) z += .15;                // contenders part with picks most easily
        const acc = 1/(1 + Math.exp(-z)); if(acc < .15) continue;
        const out = new Set(give.map(a => a.id).concat(drop ? [drop.id] : [])), inn = get.filter(a => a.pos !== "PICK").map(a => a.id);
        let after = base; try{ after = lineupPts(L.lg, myIds.filter(id => !out.has(id)).concat(inn), cache).pts; }catch(e){}
        const wk = after - base, lock = race && wk <= -3;                         // in a race for a pick, lower max points is worth something on its own
        if(gain < RB_GAIN && !lock) continue;
        if(race && wk > .5) continue;                                              // never raise your max points mid-race
        cand.push({t, give, get, drop, r, gain, fF: gF, gF: optPmF(get), acc, fit, o, prof: pr, wk, lock, score: (Math.min(gain, .35) + (lock ? Math.min(-wk, 12)/60 : 0) - (wk > 1 ? Math.min(wk, 10)/80 : 0))*(.2 + acc)*(r > 1.02 ? 1 - 1.5*(r - 1.02) : 1)});
      }
    }
  }
  cand.sort((a, b) => b.score - a.score);
  // a short board: different partners, each of your vets in at most two offers
  const board = [], usedMine = {}, usedTheirs = new Set(), byT = {};
  for(const strict of [true, false]) for(const c of cand){ if(board.length >= 6) break; if(board.includes(c)) continue;
    if(c.get.some(a => usedTheirs.has(a.k)) || c.give.some(a => (usedMine[a.k] || 0) >= 2) || (byT[c.t.rid] || 0) >= (strict ? 1 : 2)) continue;
    board.push(c); c.get.forEach(a => usedTheirs.add(a.k)); c.give.forEach(a => usedMine[a.k] = (usedMine[a.k] || 0) + 1); byT[c.t.rid] = (byT[c.t.rid] || 0) + 1; }
  return {race, win, sell, young: young.slice(0, 8), offers: board, tested: cand.length, buyers, base, T};
}
function rbRun(D){
  const lid = D.lid; if(RBLD.res[lid] || RBLD.busy[lid]) return;
  if(!S.bp){ if(!S.bpLoading && typeof loadBlueprints === "function") loadBlueprints(); return; }   // the season sim reads the Blueprints: never start it mid-load
  // once the regular season is over the season sims skip this league (Dec 23: the sell list and trades showed an error from the
  // playoffs on), so it's read on its own from the final standings
  const over = !D.M.weeks.length && rbBp(lid);
  if(!over && !S.dir){ if(!S.dirLoading && typeof loadDirection === "function") loadDirection(); return; }
  let L = S.dir && S.dir.leagues && S.dir.leagues[lid]; if(!L && !over){ RBLD.res[lid] = {err: "This league isn't in the season sim yet."}; return; }
  RBLD.busy[lid] = (L ? Promise.resolve() : seasonFor(over).then(z => { diagnoseLeague(z); L = z; })).then(ptPrep).then(() => new Promise(r => setTimeout(r, 0))).then(() => { const res = rbSearch(L, D); res.L = L; RBLD.res[lid] = res; })
    .catch(e => { RBLD.res[lid] = {err: String(e && e.message || e)}; }).finally(() => { delete RBLD.busy[lid]; if(S.view === "rebuild") render(); });
}

/* ---------- the board: every dynasty league, best draft slot first ---------- */
function rbBoard(lgs, cur){
  const all = lgs.map(y => ({y, m: rbMine(y)})), ready = all.filter(z => z.m), n = lgs.length;
  const grp = [["now", "Needs you now"], ["rb", "Rebuilding"], ["mid", "On the fence"], ["ct", "Contending"]];
  const gOf = z => z.m.focus ? "now" : z.m.g, left = z => z.m.dl.w.open ? (z.m.dl.w.left != null ? z.m.dl.w.left : z.m.dl.w.dl ? 9e9 : 1e10) : 1e11;
  const row = z => { const y = z.y, m = z.m, D = m.D, on = y === cur, bp = rbBp(y.lg.league_id), firsts = bp && bp.me ? bp.me.picks.filter(p => p.season === +y.lg.season + 1 && p.round === 1).length : null;
    const set = !D.M.weeks.length, mx = rbMax(D, D.me);
    const sub = [poRec(y.mine), mx != null ? `${onum(mx)} max PF` : "", m.dl.w.open && m.dl.urg ? "" : m.dl.t].filter(Boolean).join(" · ");
    const fl = []; if(m.work && m.g !== "ct") fl.push(`<i class="${m.work.k === "heavy" ? "crit" : m.work.k === "some" ? "warn" : "good"}">${m.work.t}</i>`); if(m.race) fl.push(`<i class="hot">Race for ${rbSlot(1, m.race.slot)}</i>`); if(m.dl.w.open && m.dl.urg) fl.push(`<i class="${m.dl.urg === "now" ? "crit" : "warn"}">${esc(m.dl.t[0].toUpperCase() + m.dl.t.slice(1))}</i>`);
    return `<button class="pbrow rbrow g-${m.g}${on ? " on" : ""}" data-rblg="${esc(y.lg.league_id)}"${on ? ' aria-current="true"' : ""}>
      <span class="pbn"><b>${esc(y.lg.name)}</b><small>${esc(sub)}</small>${fl.length ? `<span class="pbf">${fl.join("")}</span>` : ""}</span>
      <em class="pbp">${m.none ? "—" : rbSlot(1, m.likely)}<small>${m.none ? "no 1st" : set ? "locked" : `${poPct(m.top3)} top 3`}</small></em></button>`; };
  let body = "";
  for(const [g, label] of grp){ const list = ready.filter(z => gOf(z) === g).sort((a, b) => g === "now" ? (!!b.m.race - !!a.m.race) || left(a) - left(b) || b.m.pri - a.m.pri : g === "ct" ? a.m.exp - b.m.exp : b.m.pri - a.m.pri || a.m.exp - b.m.exp);
    if(!list.length) continue;
    const fold = g === "ct" && !RBLD.showC && !list.some(z => z.y === cur);
    const cap = RBLD.all[g] ? list.length : 5, ci = list.findIndex(z => z.y === cur), shown = list.filter((z, k) => k < cap || k === ci);
    body += `<div class="pbsec rbsec g-${g}"><div class="pbsh"><span>${label}</span><small>${list.length}</small>${fold ? `<button class="linkbtn" data-rbshowc="1">Show</button>` : ""}</div>${fold ? "" : `<div class="pbrows">${shown.map(row).join("")}</div>${list.length > shown.length ? `<button class="linkbtn rbmore" data-rball="${g}">Show all ${list.length}</button>` : ""}`}</div>`; }
  const top3 = ready.filter(z => z.m.g !== "ct" && z.m.likely <= 3).length;
  return `<section class="poboard rbboard glass"><div class="pbh"><span class="lab">Rebuild board</span><small class="rbsum">${ready.filter(z => z.m.g === "rb").length} rebuilding · ${top3} on track for a top-3 pick · ${ready.filter(z => z.m.g !== "ct" && z.m.work && z.m.work.k === "heavy").length} heavy lifts</small></div>
    ${body || `<p class="pnone">Working out your leagues…</p>`}
    ${ready.length < n ? `<div class="poprog"><span>Working out ${ready.length} of ${n} leagues</span><i style="--p:${(ready.length/n).toFixed(3)}"></i></div>` : ""}</section>`;
}

/* ---------- the league hero ---------- */
function rbPkRow(D, p, set){ const lk = p.d ? rbLikely(p.d) : null, r = p.j != null ? rbRange(D, p.j) : null;
  return `<div class="rbpk${p.own ? " own" : ""}"><b>${lk ? rbSlot(p.round, lk) : p.round + ".??"}</b><span class="t"><b>${p.own ? "Your own" : `From ${esc(p.from)}`}</b><small>${r && r[0] !== r[1] ? `Could land ${rbSlot(p.round, r[0])} to ${rbSlot(p.round, r[1])}` : r ? (set ? "Locked in" : "All but set") : "Range still wide"}${p.d && !set && !(r && r[0] === r[1]) ? ` · ${poPct(rbTop(p.d, 3))} top 3` : ""}</small></span><em>FFU ${onum(p.val)}</em></div>`; }
function rbHero(D, lgs, m){
  const M = D.M, x = D.me, t = D.teams[x], N = M.N, i = lgs.findIndex(y => y.lg.league_id === D.lid), prev = lgs[(i - 1 + lgs.length) % lgs.length], next = lgs[(i + 1) % lgs.length];
  const bp = rbBp(D.lid), picks = rbMyPicks(D, bp), own1 = picks.find(p => p.round === 1 && p.own), set = !M.weeks.length, rg = rbRange(D, x);
  const nx = +D.lg.season + 1, firsts = picks.filter(p => p.round === 1), seconds = picks.filter(p => p.round === 2);
  const res = RBLD.res[D.lid], L = res && res.L, T = res && res.T;
  let fut = null; if(T){ const rows = [...T.values()].sort((a, b) => b.core - a.core); fut = rows.findIndex(r => r.t === L.me) + 1; }
  const stat = (v, l, k) => `<div class="pst${k ? " " + k : ""}"><b>${v}</b><small>${l}</small></div>`;
  const stats = [stat(m.none ? "None" : rbSlot(1, m.likely), m.none ? `${nx} 1st` : m.best && !m.best.own ? "Best pick" : "Your pick", "hot"),
    stat(m.none ? "—" : set ? "Locked" : poPct(m.top3), set ? "Draft slot" : "Top 3 odds"),
    stat(`${firsts.length}<i class="rbsm"> + ${seconds.length}</i>`, `${nx} 1sts + 2nds`),
    stat(fut ? `#${fut}` : "…", `Future value of ${N}`)];
  const g = {rb: "Rebuilding", mid: "On the fence", ct: "Contending"}[m.g];
  const wkTxt = (set ? "Regular season over" : `${M.weeks.length} regular-season week${M.weeks.length > 1 ? "s" : ""} left`) + " · " + rbDl(D.lg).t, mx = rbMax(D, x);
  // where each of your picks is headed: next year by the sim, later years by the original team's future value
  const all = rbAllPicks(D, bp), rd = r => r === 1 ? "1st" : "2nd";
  let pl = "", yr = null;
  for(const p of all){
    if(p.season !== yr){ yr = p.season; const n1 = all.filter(q => q.season === yr && q.round === 1).length, n2 = all.filter(q => q.season === yr && q.round === 2).length;
      pl += `<div class="rbyr"><span>${yr}</span><small>${n1} ${n1 === 1 ? "1st" : "1sts"} · ${n2} ${n2 === 1 ? "2nd" : "2nds"}</small></div>`; }
    if(p.season === nx){ pl += rbPkRow(D, p, set); continue; }
    pl += `<div class="rbpk${p.own ? " own" : ""} t-${(p.tier || "na").toLowerCase()}"><b>${rd(p.round)}</b><span class="t"><b>${p.own ? "Your own" : `From ${esc(p.from)}`}</b><small>${p.tier ? `Projects ${p.tier.toLowerCase()}: ${p.own ? "you rank" : "they rank"} ${ord(p.fr)} of ${N} in future value` : "No read yet"}</small></span><em>FFU ${onum(p.val)}</em></div>`; }
  const near = rbNear(D);
  const nearH = near ? `<div class="rbnear"><span class="lab">Max points around you</span>${near.rows.map(z => { const tt = D.teams[z.j];
      return `<div class="rbnr${z.me ? " me" : ""}${z.reach ? " reach" : ""}"><span class="g">${z.me ? "You" : (z.gap > 0 ? "+" : "−") + poPF(Math.abs(z.gap))}</span>${poAv(tt, "sm")}<span class="t"><b>${esc(tt.name)}</b><small>${esc(tt.rec)} · ${z.me ? `${poPF(rbMax(D, z.j))} max PF` : z.po >= .95 ? (rbDone(D.lg) ? "made the playoffs" : "playoff bound") : rbDone(D.lg) ? "missed the playoffs" : `${pct(z.po)} playoffs`}</small></span><em>${rbSlot(1, z.slot)}</em></div>`; }).join("")}
    ${!own1 ? `<p class="pnote">Your own 1st belongs to someone else, so these races decide their pick, not yours.</p>` : ""}<p class="pnote">${near.wl ? `Highlighted: within ${Math.round(near.reach)} max points with ${near.wl > 1 ? near.wl + " weeks" : "a week"} left, close enough to pass or be passed. Playoff-bound teams don't pick early.` : "Final regular-season max points."}</p></div>` : "";
  const lines = [];
  if(m.work && m.g !== "ct"){ const w = m.work, v = w.vets.slice(0, 3).map(p => p.name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i, "").split(" ").slice(-1)[0]);
    lines.push(w.k === "ok" ? `<b>On track:</b> ${w.f2} ${w.f2 === 1 ? "first" : "firsts"} in ${nx}–${String(nx + 1).slice(2)}, a roster averaging ${w.age.toFixed(1)}${own1 ? ` and your own 1st headed to ${rbSlot(1, rbLikely(rbOrder(D)[x]))}` : ""}. Little left to do here.`
      : `<b>${w.t}:</b> ${w.f2 ? `only ${w.f2} ${w.f2 === 1 ? "first" : "firsts"}` : "no firsts"} in ${nx}–${String(nx + 1).slice(2)}, ${w.vets.length ? `${w.vets.length} aging ${w.vets.length === 1 ? "starter" : "starters"} (${esc(v.join(", "))}) holding ${Math.round(w.vetShare*100)}% of your value` : "few veterans left to sell"} and a roster averaging ${w.age.toFixed(1)}.${tradeWin(D.lg).open ? (tradeWin(D.lg).dl ? " Sell before the deadline." : " Sell while contenders are still buying.") : ""}`); }
  const rc = own1 && m.race, open = tradeWin(D.lg).open;
  if(rc){ const gap = rc.gap, wl = M.weeks.length;
    lines.push(`<b>Tight race for ${rbSlot(1, rc.slot)}</b> with ${esc(D.teams[rc.rival].name)}${rc.has && Math.abs(gap) < 150 ? `: you're ${poPF(Math.abs(gap))} max points ${gap <= 0 ? "under" : "over"} them with ${wl > 1 ? wl + " weeks" : "a week"} left` : ""}. You land it ${pct(rc.p)} of the time, they do ${pct(rc.rp)}.`);
    lines.push(`Max points counts your best possible lineup, so benching players won't lower it. Trading a starter away will${open ? ": a small or even losing deal can lock this pick in" : ""}.${open ? ` <button class="linkbtn" data-rbtab="trades">See those trades</button>` : ""}`); }
  else if(!set && own1 && rg) lines.push(rg[0] === rg[1] ? `Your own 1st is all but set at <b>${rbSlot(1, rg[0])}</b>.` : `Your own 1st can still land anywhere from <b>${rbSlot(1, rg[0])}</b> to <b>${rbSlot(1, rg[1])}</b>.`);
  if(!own1){ const tp = bp && bp.teams.find(tt => tt.picks.some(p => p.season === nx && p.round === 1 && p.orig === t.rid)); if(tp) lines.push(`Your ${nx} 1st belongs to <b>${esc(tp.name)}</b>: ${rbDone(D.lg) ? "it's their pick at the rookie draft" : "losing won't help you this year"}.`); }
  if(m.g === "mid" && !rbDone(D.lg)) lines.push(`You're on the fence here (${pct(m.po)} playoff odds). Selling a veteran now locks in a better pick.`);
  return `<section class="pohero rbhero glass g-${m.g}">
    <div class="phtop"><button class="ghost sm icon" data-rblg="${esc(prev.lg.league_id)}" aria-label="Previous league">${svgI("prev", 16)}</button>
      <span class="phlg"><b>${esc(D.lg.name)}</b><small>${esc(wkTxt)}</small></span>
      <button class="ghost sm icon" data-rblg="${esc(next.lg.league_id)}" aria-label="Next league">${svgI("next", 16)}</button></div>
    <div class="phme">${poAv(t, "lg")}<span class="t"><b>${esc(t.name)}</b><small>${esc(t.rec)} · ${mx != null ? `${poPF(mx)} max PF` : `${poPF(M.pf[x])} PF`} · #${M.stand.indexOf(x) + 1} seed</small></span><span class="ptier">${svgI("sprout", 15)} ${g}</span></div>
    <div class="pstats n4" style="--n:4">${stats.join("")}</div>
    ${lines.length ? `<ul class="poscen">${lines.map(l => `<li>${l}</li>`).join("")}</ul>` : ""}
    ${nearH}
    ${pl ? `<div class="rbpks"><span class="lab">Your future picks</span>${pl}</div>` : `<p class="pnote">You don't own a 1st or 2nd in the next three drafts here.</p>`}
  </section>`;
}

/* ---------- panes ---------- */
const rbPct = p => `${p > 0 ? "+" : "−"}${Math.abs(Math.round(p*100))}%`;
function rbAsset(a, extra){
  if(a.pos === "PICK") return `<div class="ptas rbas"><span class="hs mini rbpkic" aria-hidden="true">${esc(String(a.round || ""))}</span><span class="t"><b>${esc(optName(a))}</b><small>Pick · FFU ${onum(a.now)}</small></span></div>`;
  return `<div class="ptas rbas">${headshot(a.id, "mini")}<span class="t"><b>${esc(optName(a))}</b><small>${esc(a.pos)}${a.age ? " · " + Math.floor(a.age) : ""}${a.team ? " · " + esc(a.team) : ""} · FFU ${onum(a.now)}${a.inj ? " · " + esc(a.inj) : ""}</small></span>${extra || ""}</div>`;
}
// who counts as a contender: playoff odds in season, a team that made the playoffs once it's over
const rbCont = res => rbDone(res.L.lg) ? "teams that made the playoffs or are built to win now" : "teams with 45%+ playoff odds";
function rbSellPane(res){
  if(!res.sell.length) return `<section class="glass ccempty">No veterans here are losing much value by next season. Your roster is already young.</section>`;
  const rows = res.sell.map(x => { const a = x.a, b = x.buy;
    return `<div class="rbsell">${headshot(a.id, "mini")}<span class="t"><b>${esc(optName(a))}</b><small>${esc(a.pos)}${a.age ? " · " + Math.floor(a.age) : ""}${a.team ? " · " + esc(a.team) : ""}${a.ros ? ` · ${a.ros} a week` : ""}</small>
      <small class="rbby">${b.length ? `Would start for ${esc(b.slice(0, 2).map(t => t.bp.name).join(" and "))}${b.length > 2 ? ` and ${b.length - 2} more` : ""}` : "No contender would start him"}</small></span>
      <span class="rbv"><b>${onum(a.now)}</b><small>→ ${onum(a.fwd)}</small></span><span class="rbd ${x.pct <= -.2 ? "dn" : ""}">${rbPct(x.pct)}</span></div>`; }).join("");
  return `<section class="glass rbpane"><div class="prh"><span class="lab">Sell list</span><small>FFU price now → next season</small></div>${rows}
    <p class="pnote">Veterans sorted by the value they lose by next season: age curve, the market's 30-day trend and injuries. Contenders listed are ${rbCont(res)} and would start him.</p></section>`;
}
function rbWhy(res, o){
  const out = [], b = o.t.bp, over = rbDone(res.L.lg);
  out.push(`Future value <b>${onum(o.fF)} → ${onum(o.gF)}</b> (${rbPct(o.gain)}), by next season's prices.`);
  if(over) out.push(`${esc(b.name)} ${o.o && o.o.po >= .45 ? "made the playoffs this season" : "is built to win now"}${o.fit.length ? ` and ${esc(o.fit.map(optName).join(" and "))} would start for them` : ""}.`);
  else out.push(`${esc(b.name)} ${o.o && o.o.po >= .995 ? "has clinched" : `has ${o.o ? poPct(o.o.po) : "strong"} playoff odds`}${o.fit.length ? ` and ${esc(o.fit.map(optName).join(" and "))} would start for them` : ": depth for the title run"}.`);
  out.push(`Fair to them at today's prices: they get ${Math.round(o.r*100)}% of what they send.`);
  // once the season is over max points are final, so a trade can't move this year's pick
  if(o.lock && !over) out.unshift(`<b>Locks in your pick:</b> your best lineup drops ${ptN(-o.wk)} a week, and so does your max points in the race for ${rbSlot(1, res.race.slot)}.`);
  else if(o.wk < -.5 && !over) out.push(o.lock ? `<b>Locks in your pick:</b> your best lineup drops ${ptN(-o.wk)} a week, and so does your max points in the race for ${rbSlot(1, res.race.slot)}.` : `Your best lineup drops ${ptN(-o.wk)} a week, which lowers your max points and helps your draft slot.`);
  else if(o.wk > 1 && !over) out.push(`Your best lineup gains ${ptN(o.wk)} a week, which raises your max points: send it after the regular season if your own pick is still in play.`);
  if(o.prof && o.prof.buys && o.give.some(a => a.pos === o.prof.buys)) out.push(`Matches what they buy most: ${esc(o.prof.buys)}.`);
  if(o.drop) out.push(`Your roster is full, so ${esc(optName(o.drop))} is dropped.`);
  return out;
}
function rbOffer(res, o, i){
  const L = res.L, b = o.t.bp, accC = o.acc >= .55 ? "hi" : o.acc >= .35 ? "md" : "lo", uid = a => a.pos === "PICK" ? "PK:" + a.k.slice(2) : a.id;
  const build = esc(JSON.stringify({lid: L.lg.league_id, rid: o.t.rid, give: o.give.map(a => ({uid: uid(a), id: a.id})), get: o.get.map(a => ({uid: uid(a), id: a.id}))}));
  const over = rbDone(L.lg), msg = `Hey ${b.name}, ${over ? "your team is built to win" : "you're in a great spot this year"}. Would ${optList(o.give)} help ${over ? "you next season" : "your run"}? I'd do it for ${optList(o.get)}. Open to a counter.`;
  const offer = esc(JSON.stringify({lid: L.lg.league_id, league: L.lg.name, partner: b.name, give: o.give.map(optName), get: o.get.map(optName), mode: "sell"}));
  return `<article class="glass ptoff rboff rise" style="animation-delay:${Math.min(i, 6)*.05}s">
    <div class="pthd"><div class="ptgain rbgain"><b>${rbPct(o.gain)}</b><small>future value</small></div><div class="ptwho"><b>${esc(b.name)}</b><small>${esc(b.rec || "")}${over ? (o.o && o.o.po >= .45 ? " · made the playoffs" : "") : o.o ? ` · ${o.o.po >= .995 ? "clinched" : poPct(o.o.po) + " playoffs"}` : ""}</small></div><span class="acc ${accC}" title="Chance they accept">${pct(o.acc)} accept</span></div>
    <div class="ptsides"><div class="ptside"><span class="lab">You get</span>${o.get.map(a => rbAsset(a)).join("")}</div><div class="ptside"><span class="lab">You send</span>${o.give.map(a => rbAsset(a)).join("")}${o.drop ? `<div class="sub ptdrop">+ drop ${esc(optName(o.drop))}</div>` : ""}</div></div>
    <ul class="ptwhy">${rbWhy(res, o).map(x => `<li>${x}</li>`).join("")}</ul>
    <div class="optact"><button class="ghost tint" data-edbuild="${build}">Open in trade builder</button><button class="ghost" data-copy="${esc(msg)}" data-offer="${offer}">Copy message</button></div></article>`;
}
function rbTradePane(res){
  const w = res.win;
  let h = `<section class="glass pthead"><div class="prh"><span class="lab">Rebuild trades</span><small>${w.open ? (w.dl ? (w.closes ? `Trades close in ${twLeft(w.closes - Date.now())}` : `Deadline week ${w.dl}`) : "No trade deadline") : rbDone(res.L.lg) ? "Season over" : "Closed until the offseason"}</small></div>
    <p>${w.open ? "" : rbDone(res.L.lg) ? `<b>The season is over here.</b> These are the deals to start your offseason with. ` : `<b>Trading is closed here for now.</b> These are the deals to send first when it reopens. `}${w.open && res.race ? `<b>You're in a race for ${rbSlot(1, res.race.slot)}</b>, so deals that lower your max points come first. ` : ""}Your veterans to contenders for <b>next year's picks</b> and <b>players 24 and under</b>. They pay today's price (93% to 106% of what they send) and you gain 8%+ in future value.</p></section>`;
  h += res.offers.length ? res.offers.map((o, i) => rbOffer(res, o, i)).join("") : `<section class="glass ccempty">No contender has the picks or young players to make a fair deal for your veterans right now.</section>`;
  if(res.young.length) h += `<section class="glass pttg"><div class="prh"><span class="lab">Young players to target</span><small>24 and under on contenders' rosters</small></div><div class="pttgl">${res.young.map(x => rbAsset(x.a, `<span class="rbon"><small>${esc(x.t.bp.name)}</small><em>${x.bench ? "Bench" : "Starter"}</em></span>`)).join("")}</div>
    <p class="pnote">Benched young players first: a contender gives those up most easily.</p></section>`;
  return h + `<p class="pnote ptnote">${res.tested.toLocaleString()} fair trades checked. Contenders: ${rbCont(res)}. Prices: the FFU Index from real trades blended with market consensus, with injuries and recent production for today's price, and the age curve and trend for next season's.</p>`;
}
function rbDraft(D){
  const ord = D.ord ||= rbOrder(D), bp = rbBp(D.lid), nx = +D.lg.season + 1, N = D.M.N;
  const owner = {}; if(bp) for(const t of bp.teams) for(const p of t.picks) if(p.season === nx && p.round === 1) owner[p.orig] = t;
  const myRid = D.teams[D.me].rid, set = !D.M.weeks.length;
  const rows = D.teams.map((t, j) => ({t, j, e: rbExp(ord[j]), lk: rbLikely(ord[j]), p: ord[j][rbLikely(ord[j]) - 1]})).sort((a, b) => a.e - b.e);
  const seen = new Set();
  const html = rows.map((r, k) => { const slot = k + 1, own = owner[r.t.rid], mine = own && own.rid === myRid, me = r.j === D.me;
    const mx = rbMax(D, r.j), sub = [r.t.rec, mx != null ? `${onum(mx)} max PF` : "", own && own.rid !== r.t.rid ? `owned by ${mine ? "you" : own.name}` : ""].filter(Boolean).join(" · ");
    return `<div class="porow rbdr${mine ? " mine" : ""}${me ? " me" : ""}"><span class="seed">${rbSlot(1, slot)}</span>${poAv(r.t)}<span class="t"><b>${esc(r.t.name)}${me ? ` <em class="you">You</em>` : ""}</b><small>${esc(sub)}</small></span>
      <span class="odds"><b>${set ? "" : poPct(ord[r.j][slot - 1])}</b><small>${set ? "" : "this slot"}</small></span></div>`; }).join("");
  return `<section class="porace glass rbdraft"><div class="prh"><span class="lab">${nx} draft order</span><small>${set ? "set by the final standings" : "projected"}</small></div>${html}
    <p class="pnote">Teams that miss the playoffs pick first, fewest max points (best possible lineup each week) first. Playoff teams follow by seed. Leagues that order the draft by record or a toilet bowl will differ.${set ? "" : " Odds come from 4,000 runs of the remaining schedule."}</p></section>`;
}

/* ---------- the page ---------- */
function viewRebuild(){
  const lgs = rbLeagues();
  let h = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Rebuilder</h1><div class="sub">${lgs.length && lgs.every(x => rbDone(x.lg)) ? "Turn your veterans into picks and young players before the rookie draft." : "Lock in an early pick and turn your veterans into picks and young players while contenders still pay for them."}</div></section>`;
  if(!lgs.length) return h + `<div class="glass ccempty">None of your dynasty or keeper leagues has a season in progress.</div>`;
  let x = lgs.find(y => y.lg.league_id === RBLD.lid) || lgs.find(y => y.lg.league_id === RBLD.auto);
  if(!x){ const ready = lgs.map(y => ({y, m: rbMine(y)})).filter(z => z.m && z.m.g === "rb").sort((a, b) => a.m.exp - b.m.exp); x = ready.length ? ready[0].y : lgs[0]; if(ready.length) RBLD.auto = x.lg.league_id; }
  rbEnsure(x, lgs);
  // the switcher order: the board's order
  const order = lgs.map(y => ({y, m: rbMine(y)})).sort((a, b) => (a.m ? {rb: 0, mid: 1, ct: 2}[a.m.g] : 3) - (b.m ? {rb: 0, mid: 1, ct: 2}[b.m.g] : 3) || (a.m && b.m ? a.m.exp - b.m.exp : 0)).map(z => z.y);
  h += rbBoard(lgs, x);
  const D = PO.L[x.lg.league_id], m = rbMine(x);
  if(!D) return h + `<div class="glass poload"><span class="pospin" aria-hidden="true"></span>Playing out the rest of ${esc(x.lg.name)}…</div>`;
  if(D.err) return h + `<div class="glass ccempty">Couldn't work out ${esc(x.lg.name)} (${esc(D.err)}).</div>`;
  rbRun(D);
  const res = RBLD.res[D.lid], tab = ["sell", "trades", "draft"].includes(RBLD.tab) ? RBLD.tab : "sell", ti = {sell: 0, trades: 1, draft: 2}[tab];
  const wait = `<section class="glass poload"><span class="pospin" aria-hidden="true"></span>${S.dirLoading ? "Simulating every league's season first…" : "Pricing your roster and finding buyers…"}</section>`;
  const body = !res ? wait : res.err ? `<section class="glass ccempty">Couldn't build this (${esc(res.err)}).</section>` : tab === "trades" ? rbTradePane(res) : rbSellPane(res);
  if(RBLD.jump){ RBLD.jump = false; setTimeout(() => { const e = document.querySelector(".rbhero"); if(e && e.scrollIntoView) e.scrollIntoView({block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"}); }, 30); }
  return h + `<div class="poshell rbshell"><div class="pomain">${rbHero(D, order, m)}
    <div class="seg sm potabs rbtabs${tab === "draft" ? " onrace" : ""}" style="--n:3;--i:${ti}" role="tablist" aria-label="Show"><i></i><button role="tab" data-rbtab="sell" aria-selected="${tab === "sell"}">Sell list</button><button role="tab" data-rbtab="trades" aria-selected="${tab === "trades"}">Rebuild trades</button><button role="tab" data-rbtab="draft" aria-selected="${tab === "draft"}">Draft order</button></div>
    <div class="popane pomp on${tab !== "draft" ? " mob" : ""}">${body}</div></div>
    <aside class="poside popane${tab === "draft" ? " on" : ""}">${rbDraft(D)}</aside></div>`;
}
function rbPick(lid){ if(!lid || lid === RBLD.lid) return; RBLD.lid = lid; store.set("rbLid", lid); try{ haptic(); }catch(e){} render(); }
document.addEventListener("click", e => {
  const el = e.target.closest("[data-rblg],[data-rbtab],[data-rbshowc],[data-rball]"); if(!el) return;
  if(el.dataset.rball){ RBLD.all[el.dataset.rball] = true; render(); return; }
  if(el.dataset.rblg){ if(el.closest(".rbboard")) RBLD.jump = true; rbPick(el.dataset.rblg); return; }
  if(el.dataset.rbtab){ RBLD.tab = el.dataset.rbtab; store.set("rbTab", RBLD.tab); render(); return; }
  if(el.dataset.rbshowc){ RBLD.showC = true; render(); }
});

/* ---------- where it lives ---------- */
{ const g = CC_TOOLS.find(c => c[0] === "Playoffs"); if(g) g[1].push(["rebuild", "Rebuilder", "sprout", "#7EE2A8", {go: "rebuild"}, 1]); else CC_TOOLS.splice(1, 0, ["Rebuild", [["rebuild", "Rebuilder", "sprout", "#7EE2A8", {go: "rebuild"}, 1]]]); }
{ const st = WSTAGES.find(s => s.id === "in"); if(st && !st.tools.includes("rebuild")) st.tools.splice(st.tools.indexOf("playoffs") + 1, 0, "rebuild"); }
WTOOL.rebuild = {d: "Lock in a pick, sell vets for youth", what: "For each dynasty league you're building for: where next year's pick is headed, which veterans lose the most value by next season, and trades that turn them into picks and young players from contenders.",
  when: "Once a season is slipping away, and all offseason.", steps: ["Pick a league on the board", "Check your projected pick", "Send the rebuild trades"], min: 2};
JUMPS.unshift({k: "rebuild", icon: "sprout", label: "Rebuilder", detail: "Lock in a pick, sell vets for youth", words: "rebuild rebuilding rebuilder tank tanking draft pick picks rookie rookies future youth young sell veterans vets draft order lottery next year", run: () => go("rebuild")});
if(typeof RELATED !== "undefined"){ RELATED.rebuild = ["playoffs", "optimizer", "trades"]; if(RELATED.playoffs && !RELATED.playoffs.includes("rebuild")) RELATED.playoffs.push("rebuild"); }
if(typeof TOOL_ORDER !== "undefined" && !TOOL_ORDER.includes("rebuild")){ const k = TOOL_ORDER.indexOf("playoffs"); TOOL_ORDER.splice(k < 0 ? 3 : k + 1, 0, "rebuild"); }
{ const base = toolStatus; toolStatus = function(id){ if(id !== "rebuild") return base(id);
    const ms = rbLeagues().map(rbMine).filter(Boolean); if(!ms.length) return {t: "Draft slots, sell list, rebuild trades"};
    const r = ms.filter(m => m.g === "rb"), t3 = r.filter(m => m.likely <= 3).length;
    return {t: `${r.length} rebuilding · ${t3} top-3 picks`}; }; }
{ const base = interpret;
  interpret = function(raw){ const I = base(raw), low = raw.toLowerCase();
    if(/\b(rebuild\w*|tank\w*|draft (pick|slot|order)|lottery|sell (my )?(vets|veterans)|future value|next year'?s pick)\b/.test(low)){
      const j = JUMPS.find(z => z.k === "rebuild"); I.list = I.list.filter(z => z.label !== j.label); I.list.unshift({icon: j.icon, label: j.label, detail: j.detail, run: j.run, score: 999}); }
    return I; }; }
