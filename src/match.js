/* =====================================================================
   Trade matchmaking (Dec 2, 2026)
   First move and Other path come from one two-sided search, not a one-sided one:
   1. Every team's wants and offers: what in their roster helps you (weekly points or future value, by what you're
      playing for), and what in yours helps them (by what they're playing for), net of what each side loses.
   2. Partners ranked before any trade is built: your surplus fills their need and theirs fills yours, plans that
      complement (a contender with a rebuilder), and how the manager actually trades across the FFU database
      (how often, which positions they buy and sell, whether they tend to pay up).
   3. Trades built from both sides in several shapes: a swap, a 2-for-1, a 1-for-2, each balanced within ~10% of
      fair value with one pick or bench piece from whichever side is short.
   4. The sweet spot: the most gain for you while the partner clearly gains by their own plan. A cheap screen
      (lineup points and future value) picks the best few per partner; the season sim and mutualCheck decide.
   Each trade carries "why them" in a few words, and the factors go to the engine log for grading.
   ===================================================================== */
const MGP = {p:null, users:null, done:false, t0:0};
function loadPartners(){
  if(MGP.p) return MGP.p;
  const ids = new Set(); for(const b of S.bp || []) for(const t of b.teams) if(t !== b.me && t.owner) ids.add(String(t.owner));
  MGP.t0 = Date.now();
  return MGP.p = (typeof loadMgdb === "function" && ids.size ? loadMgdb([...ids]) : Promise.resolve(null))
    .then(db => { MGP.users = db && db.users || {}; MGP.done = true; if(currentView() === "home") render(); return db; })
    .catch(() => { MGP.users = {}; MGP.done = true; });
}
// profile rows: [trades this season, lastDay, leagues, partners, pricing ×1000, pricedN, buy shares[5], sell shares[5], buyPricing]
const CAT_I = {QB:0, RB:1, WR:2, TE:3, PICK:4}, CAT_N = ["QBs", "RBs", "WRs", "TEs", "picks"];
const profOf = t => { const o = t.bp && t.bp.owner; return o && MGP.users ? MGP.users[o] || null : null; };
function catShares(assets){ const s = [0, 0, 0, 0, 0]; let tot = 0; for(const a of assets){ const i = CAT_I[a.pos]; if(i == null) continue; s[i] += a.v || 0; tot += a.v || 0; } return tot ? s.map(x => 100*x/tot) : s; }
const overlapPct = (a, b) => a.reduce((s, x, i) => s + Math.min(x, b[i] || 0), 0)/100;
// how likely this manager is to engage, and with this kind of offer (recv = what they'd receive, sent = what they'd send)
function partnerFit(t, recv, sent){
  const p = profOf(t); if(!p) return {z:0, n:null};
  const [n, lastDay, , , pricing, pricedN, buy, sell] = p, days = lastDay ? Date.now()/864e5 - lastDay : 999;
  let z = Math.min(0.5, 0.04*(n || 0)) + (days < 21 ? 0.25 : days > 90 ? -0.3 : 0), likes = null, sheds = null;
  if(recv && buy && buy.some(v => v > 0)){ likes = overlapPct(catShares(recv), buy); z += 1.2*(likes - 0.35); }
  if(sent && sell && sell.some(v => v > 0)){ sheds = overlapPct(catShares(sent), sell); z += 0.6*(sheds - 0.35); }
  if(pricedN >= 3 && pricing != null) z += Math.max(-0.4, Math.min(0.4, 4*pricing/1000));   // managers who usually pay up say yes more
  const mx = buy ? Math.max(...buy) : 0;
  return {z, n:n || 0, days, likes, sheds, pricing:pricing != null ? pricing/1000 : null, topBuy:mx >= 35 ? CAT_N[buy.indexOf(mx)] : null};
}
const thinAt = (t, pos, N) => t.bp.posRank && t.bp.posRank[pos] >= Math.ceil(N*2/3);
const deepAt = (t, pos, N) => t.bp.posRank && t.bp.posRank[pos] <= Math.ceil(N/3);
// "why them", in a few words: their need, their surplus, their plan, how they trade
function whyThem(L, ev){
  const t = ev.them, N = L.N, out = [];
  const main = arr => arr.filter(a => a.pos !== "PICK").sort((a, c) => (c.v || 0) - (a.v || 0))[0];
  const recv = main(ev.give), sent = main(ev.get);
  if(recv && thinAt(t, recv.pos, N)) out.push(`Thin at ${recv.pos}`);
  if(sent && deepAt(t, sent.pos, N)) out.push(`deep at ${sent.pos}`);
  else if(sent && !t.starters.has(sent.id)) out.push(`${sent.name.replace(" (via trade)", "").split(" ").slice(-1)[0]} is on their bench`);
  if(out.length < 2) out.push(isContending(t) ? "Playing for this year" : (t.dir === "rebuild" || t.dir === "teardown") ? "Rebuilding" : "On the bubble");
  const pf = ev.pf;
  if(pf && pf.n >= 8) out.push("trades often");
  else if(pf && pf.topBuy && recv && pf.topBuy === CAT_N[CAT_I[recv.pos]]) out.push(`buys ${pf.topBuy} most`);
  const s = out.slice(0, 3).join(" · ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function matchTrades(L){
  const me = L.me, lg = L.lg, cache = L.cache, wMe = goalW(me), cMe = isContending(me);
  const mine = assetsOf(L, me), top2 = arr => new Set(arr.slice().sort((a, c) => c.v - a.v).slice(0, 2).map(a => a.k));
  const myTop2 = top2(mine.players), CORE4 = ["QB", "RB", "WR", "TE"];
  const pts = ids => lineupPts(lg, ids, cache).pts;
  const myLoss = new Map(); for(const a of mine.players) myLoss.set(a.k, a.starter ? Math.max(0, me.proj - pts(me.ids.filter(id => id !== a.id))) : 0);
  const U = (w, dPts, dFut) => w.now*dPts/4 + w.fut*dFut/2000;   // screen units: 4 pts/wk ≈ 2,000 future value ≈ 1
  // 1-2. wants, offers and partner ranking
  const partners = [];
  for(const t of L.teams){ if(t === me) continue;
    const A = assetsOf(L, t), wTh = goalW(t), cTh = isContending(t), thTop2 = top2(A.players);
    const want = [], offer = [];
    for(const p of A.players){ if(!CORE4.includes(p.pos) || (cTh && thTop2.has(p.k))) continue;   // contenders keep their top two
      const gMe = Math.max(0, pts(me.ids.concat(p.id)) - me.proj);
      const lTh = p.starter ? Math.max(0, t.proj - pts(t.ids.filter(id => id !== p.id))) : 0;
      const s = U(wMe, gMe, p.fv || 0) - U(wTh, lTh, p.fv || 0);
      if(gMe >= 1 || (wMe.fut > 1 && (p.fv || 0) >= 700)) want.push({a:p, s}); }
    if(wMe.fut >= 1) for(const k of A.picks) want.push({a:k, s:U(wMe, 0, k.v) - U(wTh, 0, k.v)});
    for(const q of mine.players){ if(myTop2.has(q.k) || q.v < 150) continue;
      const gTh = Math.max(0, pts(t.ids.concat(q.id)) - t.proj), lMe = myLoss.get(q.k) || 0;
      const s = U(wTh, gTh, q.fv || 0) - U(wMe, lMe, q.fv || 0);
      if(gTh >= 1 || (wTh.fut > 1 && (q.fv || 0) >= 500)) offer.push({a:q, s}); }
    if(wTh.fut >= 1) for(const k of mine.picks) offer.push({a:k, s:U(wTh, 0, k.v) - U(wMe, 0, k.v)});
    want.sort((a, c) => c.s - a.s); offer.sort((a, c) => c.s - a.s);
    const W = want.slice(0, 4), O = offer.slice(0, 5);
    if(!W.length || !O.length) continue;
    const fill = (pl, pk, keep) => pk.concat(pl.filter(p => !p.starter && !keep.has(p.k) && p.v >= 150)).sort((a, c) => a.v - c.v);
    const comp = W[0].s + O[0].s + (cTh !== cMe ? 0.5 : 0), pf = partnerFit(t, null, null);
    partners.push({t, W, O, wTh, cTh, fillMe:fill(mine.players, mine.picks, myTop2), fillTh:fill(A.players, A.picks, thTop2), score:comp + 0.5*pf.z});
  }
  partners.sort((a, c) => c.score - a.score);
  // 3-4. trades from both sides, balanced, screened, then simulated
  const deals = []; let rejected = 0, sims = 0;
  for(const P of partners.slice(0, 6)){
    const t = P.t, raw = [];
    for(const w of P.W) for(const o of P.O) raw.push({give:[o.a], get:[w.a], shape:"swap"});
    for(const w of P.W) for(let i = 0; i < P.O.length; i++) for(let j = i + 1; j < P.O.length; j++) raw.push({give:[P.O[i].a, P.O[j].a], get:[w.a], shape:"2-for-1"});
    for(let i = 0; i < P.W.length; i++) for(let j = i + 1; j < P.W.length; j++) for(const o of P.O) raw.push({give:[o.a], get:[P.W[i].a, P.W[j].a], shape:"1-for-2"});
    const screened = [];
    for(const c of raw){
      let give = c.give, get = c.get;
      // balance within ~10%: one filler from whichever side is short (smallest piece that lands it)
      let r = pmOf(get)/Math.max(pmOf(give), 1);
      if(r > 1.12){ const f = P.fillMe.find(x => !give.includes(x) && pmOf(get)/pmOf(give.concat(x)) <= 1.12 && pmOf(get)/pmOf(give.concat(x)) >= 0.9); if(!f) continue; give = give.concat(f); }
      else if(r < 0.9){ const f = P.fillTh.find(x => !get.includes(x) && pmOf(get.concat(x))/pmOf(give) >= 0.9 && pmOf(get.concat(x))/pmOf(give) <= 1.12); if(!f) continue; get = get.concat(f); }
      r = pmOf(get)/Math.max(pmOf(give), 1); if(r < 0.88 || r > 1.14 || give.length + get.length > 4) continue;   // at most four pieces: deals people actually send
      const gIds = give.filter(a => a.pos !== "PICK").map(a => a.id), rIds = get.filter(a => a.pos !== "PICK").map(a => a.id);
      const dMe = pts(me.ids.filter(id => !gIds.includes(id)).concat(rIds)) - me.proj, dTh = pts(t.ids.filter(id => !rIds.includes(id)).concat(gIds)) - t.proj;
      if(P.cTh && dTh < -1.5) continue;
      const fv = arr => arr.reduce((s, a) => s + (a.fv || 0), 0), dF = fv(get) - fv(give);
      const uMe = U(wMe, dMe, dF), uTh = U(P.wTh, dTh, -dF);
      if(uMe <= 0 || uTh < -0.05) continue;
      screened.push({give, get, shape:c.shape, uMe, uTh, pre:uMe + 0.6*Math.min(uTh, uMe), main:(get.slice().sort((a, b) => b.v - a.v)[0] || {}).k});
    }
    screened.sort((a, c) => c.pre - a.pre);
    const used = new Set(); let n = 0;
    for(const c of screened){ if(n >= 3) break; if(used.has(c.main)) continue; used.add(c.main); n++;
      const ev = evalTrade(L, me, t, c.give, c.get); sims++;
      ev.shape = c.shape; ev.why = mutualCheck(ev); if(ev.why){ rejected++; continue; }
      ev.pf = partnerFit(t, ev.give, ev.get);
      ev.mode = ev.eq.now >= ev.eq.fut ? "buy" : "sell";   // helps this season more than the future: a buy
      ev.acc = acceptance(ev, ev.mode, teamActivity(lg.league_id)); ev.gainMe = ev.eq.total;
      ev.whyThem = whyThem(L, ev);
      if(ev.gainMe > 0.002) deals.push(ev);
    }
  }
  return {buy:deals.filter(e => e.mode === "buy"), sell:deals.filter(e => e.mode === "sell"), rejected, partners:partners.length, sims};
}

/* ---------- plain language for the cards: only what decides it ---------- */
const likely = acc => acc >= 0.65 ? "Likely yes" : acc >= 0.4 ? "Worth a try" : "Long shot";
// the one result that matters for this side of the trade: title odds for a contender, playoff odds on the bubble,
// future rank for a team building for later
function keyResult(o, contending, fut){
  if(fut && o.f1 !== o.f0) return `future rank ${ord(o.f0)} → ${ord(o.f1)}`;
  if(fut && o.y0 > 0 && Math.abs(o.y1/o.y0 - 1) >= 0.02) return `future value ${o.y1 >= o.y0 ? "+" : "−"}${Math.round(Math.abs(o.y1/o.y0 - 1)*100)}%`;
  if(contending && Math.abs(o.t1 - o.t0) >= 0.01) return `title odds ${pct(o.t0)} → ${pct(o.t1)}`;
  if(Math.abs(o.po1 - o.po0) >= 0.01) return `playoffs ${pct(o.po0)} → ${pct(o.po1)}`;
  return o.f1 !== o.f0 ? `future rank ${ord(o.f0)} → ${ord(o.f1)}` : "";
}
const youResult = (L, ev) => keyResult(ev.me, isContending(L.me), ev.mode === "sell");
const themResult = ev => keyResult(ev.th, isContending(ev.them), !isContending(ev.them));
