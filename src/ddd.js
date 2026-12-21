/* =====================================================================
   FFU DDD: data-driven decisions. The top of the team page (v1 Dec 13; deep dive v2 Dec 16, 2026).
   Reads the team against its league at this point in the season, says which way the data points and how clearly,
   and lays out a few concrete paths to get there, easiest to pull off first.

   One currency throughout, the trade engine's own title equity:
     this season's title odds + 0.15 × playoff odds (where most leagues pay)
     + expected titles over the next three seasons from the team's share of future value
       (dynasty 2.18 seasons, keeper 0.85, redraft 0; futTitles in the engine).
   1. The read: where the team sits on the league map (strength now × future value) and the evidence, each fact
      ranked against the league and leaning one way or the other (playoff and title odds, record against points
      scored, weekly strength, future value, age and how much of the value is veterans, who's hurt and for how
      long, the remaining schedule, position ranks, timing).
   2. Paths: every trade from the two-sided, mutual-benefit search, alone and in combinations with different
      partners (no shared assets), each combination simulated jointly: both rosters changed for every partner,
      one season sim, future titles with every team's future value after. Each path carries the chance it all
      lands (product of the accept odds). Shown: the quickest (one trade, best expected gain), the biggest jump
      (best total that still has a fair chance) and the surest (most likely of those worth at least half the best).
      Once trading is closed (dynasty and keeper), paths are scored on future titles only: the offseason plan.
   3. The call: the direction whose best path is worth more, with the margin, and how many of the facts agree.
   4. The block (dynasty and keeper): veterans worth shopping, priced as converting him into young value at 95%
      of his price minus what he's worth to this season, × the chance someone buys (1 − 0.6^contenders he'd start for).
   5. This week: lineup and claims, priced by the change in win chance × what a win is worth (Playoff Prep's sim).
   ===================================================================== */
const DDD = {MIN: 0.0005, last: null};
const dddEq = o => (o.title || 0) + 0.15*(o.po || 0);
const dddPct = x => { const a = Math.abs(x*100); return (x < 0 ? "−" : "+") + (a < 0.1 ? "<0.1" : a < 10 ? a.toFixed(1) : Math.round(a)) + "%"; };
const dddWp = (x, opp) => 1/(1 + Math.exp(-1.7*(x - opp)/24));   // the lineup check's win curve (res.match.win)
const dddNames = arr => arr.map(a => a.name.replace(" (via trade)", "")).join(" + ");
const dddUid = a => a.pos === "PICK" ? "PK:" + String(a.k || "").slice(2) : a.id;
const dddClamp = x => Math.max(0, Math.min(1, x));

function dddLeague(lid){
  const st = S.sim[lid] || {}, L = st.L || (S.dir && S.dir.leagues && S.dir.leagues[lid]) || null;
  const D = st.detail || (L && L.detail && !L.detail.error ? L.detail : null);
  return {L, D, phase: st.phase, err: st.error};
}
function dddPerPoint(L){
  if(L._dddK != null) return L._dddK;
  const base = L.base800 ||= simulate(L, null, 800, 11), up = simulate(L, {[L.me.i]: 6}, 800, 11);
  return L._dddK = Math.max(0, (dddEq(up[L.me.i]) - dddEq(base[L.me.i]))/6);
}
function dddFut(L, y){
  const H = futHorizon(L.lg); if(!H) return 0;
  const pw = v => Math.pow(Math.max(v, 0), FUT_K), base = L.teams.reduce((s, t) => s + pw(t.bp.young), 0) - pw(L.me.bp.young) + pw(y);
  return base > 0 ? H*pw(y)/base : 0;
}
// what this week's game is worth: equity after a win minus after a loss, from Playoff Prep's exact sim
function dddWinValue(lid){
  const x = typeof poLeagues === "function" ? poLeagues().find(y => y.lg.league_id === lid) : null;
  if(!x) return {v: 0, src: "none"};
  const P = PO.L[lid];
  if(!P){ if(!PO.busy[lid]) poLoad(x).then(() => { if(currentView() === "team" && S.teamLid === lid) render(); }); return null; }
  if(P.err) return {v: 0, src: "none"};
  const me = P.sim && P.sim[P.me], n = me && me.next;
  if(n) return {v: Math.max(0, (n.tiW - n.tiL) + 0.15*(n.poW - n.poL)), src: "season", poW: n.poW, poL: n.poL, byW: n.byW, byL: n.byL, tiW: n.tiW, tiL: n.tiL};
  if(P.playoffsOn){
    if(P.knocked && P.knocked.has(P.me)) return {v: 0, src: "out"};
    const g = typeof poMyGame === "function" ? poMyGame(P) : null;
    if(!g || g.opp == null) return {v: 0, src: g && g.bye ? "bye" : "out"};
    let p2 = 1; while(p2 < P.M.P) p2 *= 2; const rounds = Math.round(Math.log2(p2));
    return {v: Math.pow(0.5, Math.max(0, rounds - g.round)), src: "playoffs", round: g.round, rounds};
  }
  return {v: 0, src: "none"};
}

/* ---------- 1. the read ---------- */
const dddOutFor = st => OUT_WEEKS[st] >= 99 ? "for the season" : OUT_WEEKS[st] >= 3 ? `about ${Math.round(OUT_WEEKS[st])} weeks` : "this week";
function dddRead(L, x, tw){
  const me = L.me, T = L.teams, N = T.length, lg = L.lg, dyn = futHorizon(lg) > 0, third = Math.ceil(N/3);
  const rank = (f, t = me) => 1 + T.filter(z => z !== t && f(z) > f(t)).length;
  const rs = (me.bp.roster && me.bp.roster.settings) || {}, games = (rs.wins || 0) + (rs.losses || 0) + (rs.ties || 0);
  const standing = 1 + T.filter(z => z !== me && (z.wins > me.wins || (z.wins === me.wins && z.pf > me.pf))).length;
  const pfR = rank(z => z.pf), projR = rank(z => z.proj), poR = rank(z => z.odds.po), tiR = rank(z => z.odds.title);
  // luck: wins against what the season's points would have won (all-play by points scored)
  const expW = games && N > 1 ? games*T.filter(z => z !== me && z.pf < me.pf).length/(N - 1) : 0, luck = me.wins - expW;
  const ages = T.map(t => t.bp.age).sort((a, c) => a - c), medAge = ages[Math.floor(N/2)] || me.bp.age;
  const totV = me.bp.pl.reduce((s, p) => s + (p.v || 0), 0) || 1, vetV = me.bp.pl.filter(isVet).reduce((s, p) => s + (p.v || 0), 0);
  const top3 = new Set(me.bp.pl.slice().sort((a, c) => c.v - a.v).slice(0, 3).map(p => p.id));
  const hurt = me.bp.pl.map(p => ({p, st: injOf(p.id)})).filter(z => z.st && OUT_WEEKS[z.st] >= 0.8).sort((a, c) => c.p.v - a.p.v);
  const hurtV = hurt.reduce((s, z) => s + (z.p.v || 0), 0), coreOut = hurt.filter(z => top3.has(z.p.id) && OUT_WEEKS[z.st] >= 3);
  // remaining schedule: average weekly strength of the opponents still to play (1st = easiest)
  const left = L.weeks.filter(Boolean), sosOf = t => { let s = 0, n = 0; for(const w of left){ const pr = w.find(p => p.includes(t.i)); if(pr){ s += T[pr[0] === t.i ? pr[1] : pr[0]].mean; n++; } } return n ? s/n : null; };
  const sos = sosOf(me), sosR = sos == null ? null : 1 + T.filter(t => t !== me && sosOf(t) != null && sosOf(t) < sos).length;
  const pr = me.bp.posRank || {}, posL = ["QB", "RB", "WR", "TE"].filter(p => pr[p]);
  const need = posL.slice().sort((a, c) => pr[c] - pr[a])[0], deep = posL.slice().sort((a, c) => pr[a] - pr[c])[0];
  const firsts = (me.bp.picks || []).filter(k => k.round === 1).length;
  const ps = (lg.settings || {}).playoff_week_start || 15, wk = S.week || 0, inPO = !L.weekNums.length && wk >= ps;
  const F = [], add = (k, label, value, sub, lean, w, why) => F.push({k, label, value, sub, lean, w, why});
  if(!inPO){ const po = me.odds.po;
    add("po", "Playoff odds", pct(po), `${ord(poR)} of ${N}`, po >= 0.6 ? "now" : po <= 0.25 ? "fut" : 0, 2,
      po >= 0.6 ? "In the field: protect it and push" : po <= 0.25 ? "Long odds to get in" : "On the bubble"); }
  const tShot = tiR <= Math.min(3, third) && me.odds.title >= 0.08;
  add("ti", inPO ? "Title odds, in the playoffs" : "Title odds", pct(me.odds.title), `${ord(tiR)} of ${N}`, tShot ? "now" : me.odds.title < 0.03 ? "fut" : 0, 1.5,
    tShot ? "A real title shot" : me.odds.title < 0.03 ? "Not a title team this year" : "Outside shot");
  if(games) add("luck", "Record vs points scored", `${rs.wins || 0}-${rs.losses || 0}${rs.ties ? "-" + rs.ties : ""}`, `${ord(standing)} in record · ${ord(pfR)} in points`,
    luck <= -1 && !inPO ? "now" : luck >= 1.5 ? "fut" : 0, 1,
    luck <= -1 ? `Unlucky by ${Math.abs(luck).toFixed(1)} wins: better than the record` : luck >= 1 ? `Lucky by ${luck.toFixed(1)} wins: the record flatters the team` : "Record matches the points");
  add("now", "Weekly strength", `${Math.round(me.proj)} pts`, `${ord(projR)} of ${N} projected`, projR <= third ? "now" : projR > N - third ? "fut" : 0, 1.5,
    projR <= third ? "A top lineup right now" : projR > N - third ? "A bottom lineup right now" : "Middle of the pack");
  if(dyn) add("fut", "Future value", `${ord(me.bp.futRank)} of ${N}`, `${Math.round(me.bp.young).toLocaleString()} in young players and picks${firsts ? ` · ${firsts} first${firsts === 1 ? "" : "s"}` : ""}`,
    me.bp.futRank <= third && projR > N/2 ? "fut" : me.bp.futRank > N - third && projR <= third ? "now" : 0, 1.25,
    me.bp.futRank <= third ? "Built for later" : me.bp.futRank > N - third ? "Thin future: the window is now" : "Average future");
  if(dyn){ const old = me.bp.age - medAge, vs = vetV/totV;
    add("age", "Age of the roster", `${me.bp.age.toFixed(1)} yrs`, `league ${medAge.toFixed(1)} · ${Math.round(vs*100)}% of value in vets`,
      old >= 0.8 && vs >= 0.45 ? (me.odds.po >= 0.5 ? "now" : "fut") : old <= -1 ? "fut" : 0, 1.25,
      old >= 0.8 && vs >= 0.45 ? (me.odds.po >= 0.5 ? "Old and good: the value fades, so win now" : "Old and not winning: sell before it fades") : old <= -1 ? "Young core: time is on your side" : "Normal age mix"); }
  add("hurt", "Injuries", hurt.length ? `${Math.round(hurtV/totV*100)}% of value out` : "Healthy", hurt.length ? hurt.slice(0, 2).map(z => `${z.p.name} (${z.st})`).join(" · ") : "No key player out",
    coreOut.length && me.odds.po < 0.5 ? "fut" : 0, 1, coreOut.length ? `${coreOut[0].p.name} is a cornerstone and out ${dddOutFor(coreOut[0].st)}` : hurt.length ? "Depth hit, not the core" : "Nothing to work around");
  if(sosR != null) add("sos", "Schedule left", `${ord(sosR)} easiest`, `${left.length} game${left.length === 1 ? "" : "s"} · opponents average ${Math.round(sos)} pts`,
    sosR <= third ? "now" : sosR > N - third ? "fut" : 0, 0.5, sosR <= third ? "Soft finish" : sosR > N - third ? "Tough finish" : "Average finish");
  add("pos", "Position ranks", posL.map(p => `${p} ${pr[p]}`).join(" · "), need && deep && need !== deep ? `Need ${need} (${ord(pr[need])}) · deep at ${deep} (${ord(pr[deep])})` : "Balanced", 0, 0,
    need && pr[need] > N - third ? `${need} is where the points are missing` : "No glaring hole");
  add("time", "Timing", tw.open ? (tw.left != null ? `Trades close in ${twLeft(tw.left)}` : "Trades open all season") : "Trading closed",
    inPO ? "Playoffs under way" : L.weekNums.length ? `${L.weekNums.length} regular-season week${L.weekNums.length === 1 ? "" : "s"} left · playoffs week ${ps}` : `Playoffs week ${ps}`, 0, 0,
    tw.open ? (tw.urg ? "Act this week" : "Time to shop around") : dyn ? "Plan the offseason" : "Lineups only");
  const nowW = F.filter(f => f.lean === "now").reduce((s, f) => s + f.w, 0), futW = F.filter(f => f.lean === "fut").reduce((s, f) => s + f.w, 0);
  return {F, nowW, futW, standing, projR, pfR, poR, tiR, luck, need, deep, inPO, dyn, N, ps};
}

/* ---------- 2. paths: trades simulated together ---------- */
function dddCombo(L, evs, closed){
  const me = L.me, T = L.teams, yv = arr => arr.reduce((s, a) => s + (a.fv != null ? a.fv : a.young ? a.v : 0), 0);
  let myIds = me.ids.slice(), myY = me.bp.young; const thIds = new Map(), thY = new Map();
  for(const ev of evs){
    const gIds = ev.give.filter(a => a.pos !== "PICK").map(a => a.id), rIds = ev.get.filter(a => a.pos !== "PICK").map(a => a.id), t = ev.them;
    myIds = myIds.filter(id => !gIds.includes(id)).concat(rIds);
    thIds.set(t, (thIds.get(t) || t.ids.slice()).filter(id => !rIds.includes(id)).concat(gIds));
    myY += yv(ev.get) - yv(ev.give); thY.set(t, (thY.has(t) ? thY.get(t) : t.bp.young) - yv(ev.get) + yv(ev.give));
  }
  const dMe = lineupPts(L.lg, myIds, L.cache).pts - me.proj, adj = {[me.i]: dMe};
  for(const [t, ids] of thIds) adj[t.i] = lineupPts(L.lg, ids, L.cache).pts - t.proj;
  const base = L.base800 ||= simulate(L, null, 800, 11), after = simulate(L, adj, 800, 11);
  const po1 = dddClamp(me.odds.po + after[me.i].po - base[me.i].po), t1 = dddClamp(me.odds.title + after[me.i].title - base[me.i].title);
  const H = futHorizon(L.lg), pw = v => Math.pow(Math.max(v, 0), FUT_K), yOf = t => t === me ? myY : thY.has(t) ? thY.get(t) : t.bp.young;
  const s0 = T.reduce((s, t) => s + pw(t.bp.young), 0) || 1, s1 = T.reduce((s, t) => s + pw(yOf(t)), 0) || 1;
  const fut = H ? H*pw(myY)/s1 - H*pw(me.bp.young)/s0 : 0, now = closed ? 0 : (t1 - me.odds.title) + 0.15*(po1 - me.odds.po);
  const projAfter = t => t.proj + (adj[t.i] || 0);
  return {evs, dMe, myY, po0: me.odds.po, po1, t0: me.odds.title, t1,
    f0: me.bp.futRank, f1: 1 + T.filter(t => t !== me && yOf(t) > myY).length,
    r0: 1 + T.filter(t => t !== me && t.proj > me.proj).length, r1: 1 + T.filter(t => t !== me && projAfter(t) > me.proj + dMe).length,
    eq: {now, fut, total: now + fut}, chance: evs.reduce((s, ev) => s*ev.acc, 1), steps: evs.length};
}
function dddPlans(L, list, closed){
  const top = list.slice(0, 6), combos = [];
  const disjoint = (a, b) => a.them !== b.them && !a.give.concat(a.get).some(x => b.give.concat(b.get).some(y => y.k === x.k));
  top.forEach(a => combos.push([a]));
  for(let i = 0; i < top.length; i++) for(let j = i + 1; j < top.length; j++) if(disjoint(top[i], top[j])) combos.push([top[i], top[j]]);
  const C = combos.map(c => dddCombo(L, c, closed)).filter(c => c.eq.total > 0.001);
  const pairs = C.filter(c => c.steps === 2).sort((a, c) => c.eq.total*c.chance - a.eq.total*a.chance);
  if(pairs[0]){ const third = top.find(z => pairs[0].evs.every(e => disjoint(e, z)));
    if(third){ const c3 = dddCombo(L, pairs[0].evs.concat(third), closed); if(c3.eq.total > pairs[0].eq.total) C.push(c3); } }
  for(const c of C) c.exp = c.eq.total*c.chance;
  const same = (a, b) => a && b && a.evs.length === b.evs.length && a.evs.every(e => b.evs.includes(e));
  const quick = C.filter(c => c.steps === 1).sort((a, c) => c.exp - a.exp)[0] || null;
  const maxTot = Math.max(0, ...C.map(c => c.eq.total));
  const big = C.filter(c => c.chance >= 0.2 && !same(c, quick)).sort((a, c) => c.eq.total - a.eq.total)[0] || null;
  const sure = C.filter(c => c.eq.total >= 0.5*maxTot && !same(c, quick) && !same(c, big)).sort((a, c) => c.chance - a.chance || c.eq.total - a.eq.total)[0] || null;
  const plans = [], tr = n => `${n} trade${n === 1 ? "" : "s"}`;
  if(quick) plans.push(Object.assign({}, quick, {name: "Quickest", note: "One trade"}));
  if(big && (!quick || big.eq.total >= 1.15*quick.eq.total)) plans.push(Object.assign({}, big, {name: "Biggest jump", note: tr(big.steps)}));
  if(sure && (!quick || sure.chance > quick.chance + 0.05)) plans.push(Object.assign({}, sure, {name: "Surest", note: tr(sure.steps)}));
  return {plans, best: C.slice().sort((a, c) => c.exp - a.exp)[0] || null, n: C.length};
}

/* ---------- 4. the block ---------- */
function dddBlock(L){
  if(!(futHorizon(L.lg) > 0)) return [];
  const me = L.me, k = dddPerPoint(L), out = [];
  const buyers = L.teams.filter(t => t !== me && (BUYERS.has(t.dir) || t.odds.po >= 0.35));
  for(const p of me.bp.pl){
    if(!isVet(p) || (p.v || 0) < 300) continue;
    const who = [];
    for(const t of buyers){ const g = lineupPts(L.lg, t.ids.concat(p.id), L.cache).pts - t.proj; if(g >= 1) who.push({name: t.bp.name, g}); }
    if(!who.length) continue;
    const lost = me.starters.has(p.id) ? lineupPts(L.lg, me.ids.filter(z => z !== p.id), L.cache).pts - me.proj : 0;
    const fut = dddFut(L, me.bp.young + 0.95*(p.v || 0) - futV(p)) - dddFut(L, me.bp.young);
    const gross = fut + k*lost, chance = Math.min(0.9, 1 - Math.pow(0.6, who.length));
    if(gross <= 0) continue;
    const sig = typeof mktSig === "function" ? mktSig(p, L.lg) : {dir: "steady"};
    out.push({p, who: who.sort((a, c) => c.g - a.g), lost, gross, e: gross*chance, sig, now: Math.round(((p.v || 0) - futV(p))/Math.max(p.v, 1)*100)});
  }
  return out.sort((a, c) => c.e - a.e).slice(0, 4);
}

/* ---------- 5. this week ---------- */
function dddWeek(x, wv){
  const id = x.id, r = x.r, m = r.match, out = [], done = typeof isDone === "function" && isDone(id);
  if(!S.wv && !S.wvLoading && !S.wvError && typeof buildWaivers === "function") setTimeout(buildWaivers, 0);
  if(!m || !wv || !(wv.v > 0)) return out;
  let meAfter = r.moves && r.gain > 0 && !done ? m.meOpt : m.me;
  if(r.moves && r.gain > 0 && !done){
    const p0 = dddWp(m.me, m.opp), p1 = dddWp(m.meOpt, m.opp), mv = typeof movesFor === "function" ? movesFor(r) : [];
    const first = mv.find(z => z.a) || mv[0], more = Math.max(0, mv.filter(z => z.a).length - 1);
    out.push({kind: "lineup", e: (p1 - p0)*wv.v, crit: r.sev === "crit",
      what: first && first.a ? `Start ${first.a.full}${first.b ? ` over ${first.b.full}` : ""}${more ? ` (+${more} more swap${more === 1 ? "" : "s"})` : ""}` : "Set your best lineup",
      fact: `Win chance ${pct(p0)} → ${pct(p1)}`, when: (() => { const k = resDeadline(r, "startsit"); return k ? untilText(k.ts) : ""; })(),
      act: `<button class="primary sm" data-slplineup="${esc(id)}">Set lineup</button>`});
  }
  const W = S.wv && S.wv.leagues ? S.wv.leagues.find(z => z.x && z.x.lg && z.x.lg.league_id === id) : null;
  if(W){ const drops = (W.drops || []).slice();
    for(const f of (W.fills || []).slice(0, 2)){
      const p0 = dddWp(meAfter, m.opp), p1 = dddWp(meAfter + f.gain, m.opp), drop = W.open > 0 ? null : drops.shift();
      out.push({kind: "claim", e: (p1 - p0)*wv.v, crit: f.hole, what: `Claim ${f.a.f.full}${drop ? `, drop ${drop.f.full}` : ""}`,
        fact: `${f.hole ? "Fills an empty spot" : `+${fmt(f.gain)} pts at ${SLOT_LABEL[f.slot] || f.slot}`} · win chance ${pct(p0)} → ${pct(p1)}`,
        when: f.bid != null && W.faab ? `Bid $${f.bid} of $${W.faab.remaining}` : "",
        act: typeof slpClaimBtn === "function" ? slpClaimBtn(id, f.a.id, drop ? drop.id : null, f.bid, !!W.faab).trim() : ""});
      meAfter += f.gain; } }
  return out.filter(mv => mv.e >= DDD.MIN || mv.crit).sort((a, c) => c.e - a.e);
}

/* ---------- putting it together ---------- */
function dddBuild(x){
  const id = x.id, lg = x.r.league, out = {lid: id, wait: []};
  const {L, D, phase, err} = dddLeague(id);
  const tw = typeof tradeWin === "function" ? tradeWin(lg) : {open: true};
  const wv = dddWinValue(id);
  Object.assign(out, {L, D, tw, wv, err});
  if(!L || !L.me || !L.me.odds){ out.wait.push(phase || "Simulating the rest of the season"); return out; }
  const dyn = futHorizon(L.lg) > 0, closed = !tw.open, tradable = tw.open || (dyn && !(lg.settings || {}).disable_trades);
  out.closed = closed; out.dyn = dyn; out.tradable = tradable;
  if(!D && tradable && !err) out.wait.push(phase || "Searching every team for trades that work for both sides");
  if(wv == null) out.wait.push("Playing out the rest of the season");
  out.read = dddRead(L, x, tw);
  out.week = dddWeek(x, wv);
  if(D && tradable){
    const score = ev => closed ? ev.eq.fut : ev.eq.total;
    const ok = ev => ev.eq && score(ev) > 0, val = ev => score(ev)*ev.acc;
    const buys = (D.buy || []).filter(ok).sort((a, c) => val(c) - val(a)), sells = (D.sell || []).filter(ok).sort((a, c) => val(c) - val(a));
    if(!L._dddP || L._dddP.D !== D || L._dddP.closed !== closed) L._dddP = {D, closed, buy: dddPlans(L, buys, closed), sell: dddPlans(L, sells, closed), block: dddBlock(L)};
    const P = L._dddP;
    out.block = P.block; out.nCombos = P.buy.n + P.sell.n;
    const eb = P.buy.best ? P.buy.best.exp : 0, es = Math.max(P.sell.best ? P.sell.best.exp : 0, P.block[0] ? P.block[0].e : 0);
    out.eb = eb; out.es = es;
    out.path = Math.max(eb, es) < 0.002 ? "hold" : es > eb ? "sell" : "buy";
    out.plans = out.path === "sell" ? P.sell.plans : out.path === "buy" ? P.buy.plans : [];
    const ob = P.buy.best, os = P.sell.best;
    out.other = out.path === "sell" ? ob : out.path === "buy" ? os : (ob && os ? (ob.exp > os.exp ? ob : os) : ob || os);
    out.otherDir = out.other && out.other === ob ? "buy" : "sell";
  }
  // trading closed and still alive: the call is this week. Offseason paths are priced on future value only, which can't
  // see next year's contention, so they're shown only to teams that aren't a title threat now.
  if(closed && (L.me.odds.title >= 0.05 || (wv && wv.v > 0))){
    out.callWeek = true;
    if(L.me.odds.title >= 0.05){ out.plans = []; out.other = null; out.block = []; }
  }
  return out;
}

// the call: which way, by how much, and how many of the facts agree
function dddCall(R){
  const me = R.L.me, rd = R.read;
  if(R.path && !R.callWeek){
    const hi = R.path === "sell" ? R.es : R.eb, lo = R.path === "sell" ? R.eb : R.es, ratio = lo > 0 ? hi/lo : null;
    const agreeW = R.path === "sell" ? rd.futW : R.path === "buy" ? rd.nowW : 0, otherW = R.path === "sell" ? rd.nowW : R.path === "buy" ? rd.futW : 0;
    const word = R.path === "hold" ? (R.closed ? "Hold your core" : "Hold")
      : R.path === "sell" ? (R.closed ? "Sell this offseason" : rd.dyn && me.odds.po < 0.2 ? "Rebuild" : "Sell")
      : R.closed ? "Buy this offseason" : me.odds.po >= 0.6 ? "Buy to win it" : "Buy";
    const rx = ratio == null ? null : ratio >= 10 ? Math.round(ratio) + "×" : ratio.toFixed(1) + "×";
    const line = R.path === "hold" ? `No trade path adds more than 0.2% title equity${R.closed ? " for next season" : ""}. Standing pat is the right move.`
      : R.path === "sell" ? (rx ? `Selling is worth ${rx} what buying is.` : "No buy raises your title equity. Selling does.")
      : rx ? `Buying is worth ${rx} what selling is.` : "Selling only costs you. Buying adds.";
    const strength = R.path === "hold" ? "Clear call" : ratio != null && ratio < 1.3 ? "Close call" : agreeW >= otherW ? "Clear call" : "Numbers over feel";
    const sub = strength === "Numbers over feel" ? "Some facts point the other way, but the trades actually available make this the better path."
      : strength === "Close call" ? "Both directions are close. This one is ahead on the numbers." : "";
    return {word, line, strength, sub};
  }
  const wv = R.wv;
  if(wv && wv.v > 0){
    let won;
    if(wv.src === "season"){
      const sw = [["playoff", wv.poW, wv.poL], ["bye", wv.byW, wv.byL], ["title", wv.tiW, wv.tiL]].filter(z => z[1] != null).sort((a, c) => Math.abs(c[1] - c[2]) - Math.abs(a[1] - a[2]))[0];
      won = sw && Math.abs(sw[1] - sw[2]) >= 0.01 ? `A win puts your ${sw[0]} odds at ${pct(sw[1])}, a loss at ${pct(sw[2])}.` : "This week's result barely moves your odds. Take the free points.";
    }else won = `Win and you're still alive: ${wv.rounds - wv.round} more round${wv.rounds - wv.round === 1 ? "" : "s"} to the title.`;
    return {word: "Win this week", line: won, strength: "", sub: R.tw.why || ""};
  }
  if(wv && wv.src === "bye") return {word: "Bye week", line: "You're through to the next round.", strength: "", sub: ""};
  if(R.callWeek && me.odds.title >= 0.05) return {word: "Ride it out", line: `Trading is closed and you're a title team (${pct(me.odds.title)} title odds, ${ord(rd.tiR)} in the league). Your lineup is the only lever left.`, strength: "", sub: ""};
  return {word: "Season's done", line: "Nothing left here moves your title odds.", strength: "", sub: R.tw.why || ""};
}

/* ---------- drawing ---------- */
// the league map: strength now across, future value up (redraft: playoff odds up); you, everyone else, and where each path lands
function dddMap(R){
  const L = R.L, me = L.me, T = L.teams, dyn = R.dyn;
  const yOf = t => dyn ? t.bp.young : t.odds.po;
  const pts = T.map(t => ({t, x: t.proj, y: yOf(t)}));
  const ends = (R.plans || []).map((c, i) => ({i, x: me.proj + c.dMe, y: dyn ? c.myY : c.po1}));
  const xs = pts.map(p => p.x).concat(ends.map(e => e.x)), ys = pts.map(p => p.y).concat(ends.map(e => e.y));
  const W = 340, H = 236, pad = {l: 24, r: 14, t: 14, b: 26};
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const dx = (x1 - x0) || 1, dy = (y1 - y0) || 1;
  const X = v => pad.l + (v - x0 + dx*0.06)/(dx*1.12)*(W - pad.l - pad.r), Y = v => H - pad.b - (v - y0 + dy*0.08)/(dy*1.16)*(H - pad.t - pad.b);
  const med = arr => { const s = arr.slice().sort((a, c) => a - c); return s[Math.floor(s.length/2)]; };
  const mx = X(med(T.map(t => t.proj))), my = Y(med(T.map(yOf))), f1 = v => v.toFixed(1);
  let s = `<svg class="dddmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="League map: strength now across, ${dyn ? "future value" : "playoff odds"} up">`;
  s += `<line x1="${f1(mx)}" y1="${pad.t}" x2="${f1(mx)}" y2="${H - pad.b}" class="dddax"/><line x1="${pad.l}" y1="${f1(my)}" x2="${W - pad.r}" y2="${f1(my)}" class="dddax"/>`;
  if(dyn){ s += `<text x="${pad.l + 4}" y="${pad.t + 10}" class="dddq">Building</text><text x="${W - pad.r - 4}" y="${pad.t + 10}" class="dddq" text-anchor="end">Powerhouse</text>`;
    s += `<text x="${pad.l + 4}" y="${H - pad.b - 6}" class="dddq">Stuck</text><text x="${W - pad.r - 4}" y="${H - pad.b - 6}" class="dddq" text-anchor="end">Win now</text>`; }
  s += `<text x="${W - pad.r}" y="${H - 8}" class="dddal" text-anchor="end">Strength now →</text><text x="12" y="${pad.t}" class="dddal" transform="rotate(-90 12 ${pad.t})" text-anchor="end">${dyn ? "Future value →" : "Playoff odds →"}</text>`;
  for(const p of pts) if(p.t !== me) s += `<circle cx="${f1(X(p.x))}" cy="${f1(Y(p.y))}" r="4.5" class="dddot"><title>${esc(p.t.bp.name)}: ${Math.round(p.t.proj)} pts a week, ${dyn ? `future ${ord(p.t.bp.futRank)}` : `playoffs ${pct(p.t.odds.po)}`}</title></circle>`;
  const mX = X(me.proj), mY = Y(yOf(me));
  for(const e of ends){ const ex = X(e.x), ey = Y(e.y);
    s += `<line x1="${f1(mX)}" y1="${f1(mY)}" x2="${f1(ex)}" y2="${f1(ey)}" class="dddarrow"/><circle cx="${f1(ex)}" cy="${f1(ey)}" r="9" class="dddend"/><text x="${f1(ex)}" y="${f1(ey + 3.5)}" class="dddendn" text-anchor="middle">${e.i + 1}</text>`; }
  s += `<circle cx="${f1(mX)}" cy="${f1(mY)}" r="8" class="dddme"/><text x="${f1(mX + (mX > W - 60 ? -12 : 12))}" y="${f1(mY + 4)}" class="dddmel" text-anchor="${mX > W - 60 ? "end" : "start"}">You</text>`;
  return s + `</svg>`;
}
const DDD_LEAN = {now: "contend", fut: "sell"};
function dddPlanHTML(R, c, i, x){
  const dyn = R.dyn, closed = R.closed, res = [];
  if(!closed && !R.read.inPO && Math.abs(c.po1 - c.po0) >= 0.01) res.push(["Playoffs", pct(c.po0), pct(c.po1)]);
  if(!closed && Math.abs(c.t1 - c.t0) >= 0.005) res.push(["Title", pct(c.t0), pct(c.t1)]);
  if(dyn && c.f1 !== c.f0) res.push(["Future", ord(c.f0), ord(c.f1)]);
  if(c.r1 !== c.r0) res.push(["Weekly", ord(c.r0), ord(c.r1)]);
  const maxE = Math.max(...R.plans.map(z => z.exp), 1e-9);
  const steps = c.evs.map((ev, k) => {
    const build = esc(JSON.stringify({lid: x.id, rid: ev.them.rid, give: ev.give.map(a => ({uid: dddUid(a), id: a.id})), get: ev.get.map(a => ({uid: dddUid(a), id: a.id}))}));
    const pf = ev.pf || {}, act = pf.n ? `${pf.n} trade${pf.n === 1 ? "" : "s"} this season${pf.days != null && pf.days < 21 ? ", active lately" : ""}` : "";
    const th0 = typeof themResult === "function" ? themResult(ev) : "", th = closed && /title|playoffs/.test(th0) ? "" : th0;
    return `<li class="dddstep"><span class="dddsn">${k + 1}</span><div class="dddsb">
      <div class="dddsh"><b>${esc(ev.them.bp.name)}</b><span class="dddsw">${esc(likely(ev.acc))} · ${pct(ev.acc)}</span></div>
      <div class="dddswap"><span><em>Send</em>${esc(dddNames(ev.give))}</span><span><em>Get</em>${esc(dddNames(ev.get))}</span></div>
      <small>${esc([ev.whyThem, th ? `For them: ${th}` : "", act].filter(Boolean).join(" · "))}</small>
      <div class="dddact"><button class="${i === 0 && k === 0 ? "primary" : "ghost tint"} sm" data-edbuild="${build}">Open in trade builder</button><button class="ghost sm" data-copy="${esc(pitchText(ev, ev.mode))}">Copy message</button></div>
    </div></li>`; }).join("");
  return `<article class="dddplan${i === 0 ? " dddlead" : ""}">
    <header><span class="dddpn">${i + 1}</span><div class="dddph"><b>${esc(c.name)}</b><small>${esc(c.note)} · ${c.steps === 1 ? "chance it lands" : "chance it all lands"} ${pct(c.chance)}</small></div>
      <div class="dddimp" title="Title equity this path adds × the chance it all lands"><b>${dddPct(c.exp)}</b><i style="--w:${Math.max(6, Math.round(c.exp/maxE*100))}%"></i></div></header>
    ${res.length ? `<div class="dddres">${res.map(r => `<span><em>${r[0]}</em>${r[1]} <i>→</i> <b>${r[2]}</b></span>`).join("")}</div>` : ""}
    <ol class="dddsteps">${steps}</ol></article>`;
}

function dddHTML(x){
  const R = dddBuild(x); DDD.last = R;
  const tw = R.tw, wk = S.week ? `Week ${S.week}` : "";
  let h = `<section class="ddd glass rise" id="ddd" aria-label="FFU DDD: data-driven decisions">
    <div class="dddtop"><span class="dddtag">FFU DDD · Deep dive</span><span class="dddwhen">${esc([wk, tw.open ? (tw.left != null && tw.urg ? `trades close in ${twLeft(tw.left)}` : "trades open") : "trading closed"].filter(Boolean).join(" · "))}</span></div>`;
  if(!R.read && R.err) return h + `<div class="dddverdict"><b class="dddword">No read yet</b><p class="dddline">${esc(R.err)}</p></div></section>`;   // never spin forever on an error
  if(!R.read) return h + `<div class="dddverdict"><b class="dddword">Reading your league…</b><p class="dddline">${esc(R.wait[0] || "")}</p></div><div class="skel" aria-hidden="true"><i style="height:180px"></i><i style="height:90px"></i></div></section>`;
  const call = dddCall(R), rd = R.read, waiting = R.wait.length && !R.err;
  const tot = rd.nowW + rd.futW, nN = rd.F.filter(f => f.lean === "now").length, nF = rd.F.filter(f => f.lean === "fut").length;
  h += `<div class="dddhero"><div class="dddverdict">
      ${call.strength ? `<em class="dddchip">${esc(call.strength)}</em>` : ""}
      <b class="dddword">${esc(call.word)}</b><p class="dddline">${esc(call.line)}</p>${call.sub ? `<p class="dddsub">${esc(call.sub)}</p>` : ""}
      ${(() => { const dir = R.callWeek ? null : R.path === "sell" ? "fut" : R.path === "buy" ? "now" : null, key = dir ? rd.F.filter(f => f.lean === dir).sort((a, c) => c.w - a.w).slice(0, 3) : [];
        return key.length ? `<p class="dddkey"><em>Driven by</em>${key.map(f => `<span>${esc(f.label)} <b>${esc(f.value)}</b></span>`).join("")}</p>` : ""; })()}
      ${tot > 0 ? `<div class="dddlean"><div class="dddbar" role="img" aria-label="${nN} facts lean contend, ${nF} lean sell"><i class="n" style="width:${Math.round(rd.nowW/tot*100)}%"></i><i class="f" style="width:${Math.round(rd.futW/tot*100)}%"></i></div>
        <small><span class="n">${nN} fact${nN === 1 ? "" : "s"} lean contend</span><span class="f">${nF} lean sell</span></small></div>` : ""}
    </div><figure class="dddmapwrap">${dddMap(R)}<figcaption>${R.plans && R.plans.length ? "Where each path takes you" : "Where you sit in the league"}</figcaption></figure></div>`;
  h += `<div class="dddsec"><h3>What the data says</h3><div class="dddtiles">${rd.F.map(f => `<div class="dddtile${f.lean ? " l-" + f.lean : ""}">
      <small>${esc(f.label)}</small><b>${esc(f.value)}</b><span>${esc(f.sub)}</span><p>${esc(f.why)}${f.lean ? ` <em>→ ${DDD_LEAN[f.lean]}</em>` : ""}</p></div>`).join("")}</div></div>`;
  if(R.plans && R.plans.length){
    const goal = R.path === "sell" ? "sell" : "buy";
    h += `<div class="dddsec"><h3>${R.closed ? "Offseason plan: paths" : "Paths"} to ${esc(goal)}, easiest first</h3>${R.closed ? `<p class="dddnote">${esc(tw.why || "Trading is closed.")} These are priced on future titles only, ready for when trading reopens.</p>` : ""}
      <div class="dddplans">${R.plans.map((c, i) => dddPlanHTML(R, c, i, x)).join("")}</div>`;
    if(R.other && R.other.exp > 0){ const o = R.other, best = Math.max(...R.plans.map(z => z.exp)), ratio = best/o.exp;
      h += `<p class="dddother"><b>The other way:</b> the best ${R.otherDir === "buy" ? "buy" : "sale"} (${esc(o.evs.map(ev => `${dddNames(ev.give)} to ${ev.them.bp.name}`).join("; "))}) adds ${dddPct(o.exp)}${ratio >= 1.05 ? `, ${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}× less than path 1` : ""}.</p>`; }
    h += `</div>`;
  }else if(R.path === "hold"){
    h += `<div class="dddsec"><h3>Paths</h3><p class="dddnote">${R.other && R.other.exp > 0 ? `The best trade available adds only ${dddPct(R.other.exp)} title equity. Not worth giving anything up for.` : "No trade found helps both sides enough to send."}</p></div>`;
  }else if(R.path && !R.plans.length && R.block && R.block.length){
    h += `<div class="dddsec"><h3>Paths to sell</h3><p class="dddnote">No ready-made trade yet. The fastest way in is to shop the players below to the teams that would start them.</p></div>`;
  }
  if(R.block && R.block.length && R.path !== "buy"){
    h += `<div class="dddsec"><h3>Your trade block</h3><div class="dddtable" role="table">
      <div class="dddrow dddhead" role="row"><span role="columnheader">Player</span><span role="columnheader">Value that's this season</span><span role="columnheader">Contenders who'd start him</span><span role="columnheader">Adds</span></div>
      ${R.block.map(z => `<div class="dddrow" role="row"><span role="cell"><b>${esc(z.p.name)}</b><small>${esc(z.p.pos)} · ${z.p.age ? Math.round(z.p.age) : "?"} yrs${z.sig && z.sig.short ? ` · ${esc(z.sig.short)}` : ""}</small></span>
        <span role="cell">${z.now}%</span><span role="cell">${z.who.length}<small>${esc(z.who.slice(0, 2).map(w => w.name).join(", "))}</small></span><span role="cell" class="dddadd">${dddPct(z.e)}</span></div>`).join("")}
    </div><div class="dddact"><button class="ghost tint sm" data-edbuild="${esc(JSON.stringify({lid: x.id, rid: null, give: R.block.slice(0, 3).map(z => ({uid: z.p.id, id: z.p.id})), get: []}))}">Shop them in the trade builder</button></div></div>`;
  }
  if(R.week && R.week.length){
    h += `<div class="dddsec"><h3>This week</h3><ol class="dddmoves">${R.week.map((mv, i) => `<li class="dddmv"><span class="dddn">${i + 1}</span>
      <div class="dddt"><b>${esc(mv.what)}</b><small class="dddfact">${esc(mv.fact)}</small>${mv.when ? `<small class="dddclock">${esc(mv.when)}</small>` : ""}</div>
      <div class="dddimp" title="Title equity: win chance gained × what a win is worth"><b>${dddPct(mv.e)}</b></div>${mv.act ? `<div class="dddact">${mv.act}</div>` : ""}</li>`).join("")}</ol></div>`;
  }
  if(waiting) h += `<div class="statusline"><span class="livedot" style="background:var(--violet)"></span>${esc(R.wait[0])}…</div>`;
  if(R.err) h += `<p class="dddnote">${esc(R.err)}</p>`;
  h += `<details class="dddhow"><summary>How DDD decides</summary><p>Everything is scored in one number, title equity: your chance to win the title this season, plus 15% of your playoff odds${R.dyn ? ", plus expected titles over the next three seasons from your share of the league's future value" : ""}. Paths come from a search of every team that keeps only deals that help both sides by their own plans. Each path's trades are simulated together (every roster involved changed, the rest of the season replayed) and scored by what they add × the chance they all get accepted${R.nCombos ? ` (${R.nCombos} combinations checked for this team)` : ""}. The call goes to the direction whose best path is worth more. The facts are ranked against your league, and the bar shows which way they lean.</p></details>`;
  return h + `</section>`;
}
