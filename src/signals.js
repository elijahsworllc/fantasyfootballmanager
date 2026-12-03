/* =====================================================================
   Market signals and self-checks (Dec 2, 2026)
   The engine checks its own calls against the market before a manager sees them.
   - Market signal per player: the market's 30-day value change (FantasyCalc), the FFU Index's 30-day trend
     (fitted only on real trades) and recent comparable trades in the FFU database (what managers actually paid,
     relative to our value). "Sell high" and "Buy low" are only shown when this evidence backs them.
   - Self-checks on every first move: direction changed by trades, selling into a dip, buying after a run,
     offers priced off recent trades, injured players priced at zero by the sim, our value far from the market.
   - Back end only (managers never see it): failed checks, the first moves shown and the labels earned are logged
     to /api/app/flags (league id and player ids, no names). backend/engine-outcomes.mjs grades them against what
     happened next (trades made, values 30/60/90 days later) and backend/audit.mjs reports it weekly to the owner.
   Data: /api/app/signals, built nightly by backend/market-signals.mjs.
   ===================================================================== */
const SIG = {data:null, p:null, sent:null};
const SIG_UP = 0.08, SIG_COMPS = 0.10, SIG_MIN_N = 4;   // thresholds; the weekly audit reviews how often each fires
function loadSignals(){
  return SIG.p ||= fetch(FFU_API + "/api/app/signals").then(r => r.ok ? r.json() : null).catch(() => null)
    .then(x => { SIG.data = x; if(x && currentView() === "home") render(); return x; });
}
const sigShape = lg => (lg.roster_positions || []).filter(p => p === "QB" || p === "SUPER_FLEX").length >= 2 ? "sf" : "oneqb";
// rows: [indexValue, indexTrend30, trades30, compsRatio, compsN, vsMarket]
function sigRow(id, lg){ const d = SIG.data; return d && d[sigShape(lg)] && d[sigShape(lg)][id] || null; }
function mktSig(p, lg){
  const out = {dir:"steady", ev:[], short:"", mk:null, ix:null, comps:null, vsMkt:null};
  if(!p || p.pos === "PICK") return out;
  const base = (p.mv || p.v || 0) - (p.trend || 0);
  if(p.trend && base > 0) out.mk = p.trend/base;
  const r = sigRow(p.id, lg);
  if(r){ out.ix = r[1]; if(r[4] >= SIG_MIN_N) out.comps = {ratio:r[3], n:r[4]}; out.vsMkt = r[5]; }
  let up = 0, dn = 0; const votes = [], sg = x => `${x > 0 ? "+" : "−"}${Math.round(Math.abs(x)*100)}%`;
  const vote = (x, t, lab, short) => { if(x == null || Math.abs(x) < t) return; x > 0 ? up++ : dn++; out.ev.push(`${lab} ${sg(x)}`); votes.push({x, short:short(x)}); };
  vote(out.mk, SIG_UP, "Market 30d", x => `${sg(x)} 30d`);
  vote(out.ix, SIG_UP, "FFU Index 30d", x => `${sg(x)} 30d`);
  if(out.comps) vote(out.comps.ratio - 1, SIG_COMPS, `Recent trades vs our value (${out.comps.n})`, x => `trades ${sg(x)}`);
  out.dir = up && dn ? "mixed" : up ? "up" : dn ? "down" : "steady";
  // the chip shows the number that earned the label (the biggest signal), or the market's own move when nothing fired
  const m = out.mk != null ? out.mk : out.ix;
  out.short = votes.length ? votes.sort((a, c) => Math.abs(c.x) - Math.abs(a.x))[0].short : m != null && Math.abs(m) >= 0.03 ? `${sg(m)} 30d` : "";
  return out;
}
// the label a sellable veteran earns from the market (never "Sell high" without evidence)
function sigLabel(sig){
  return !sig ? "Aging starter" : sig.dir === "up" ? "Sell high" : sig.dir === "down" ? "Dipped · hold" : sig.dir === "mixed" ? "Aging starter · mixed market" : "Aging starter";
}

/* ---------- self-checks on the first moves ---------- */
const mainOf = (ev, mode) => (mode === "sell" ? ev.give : ev.get).slice().sort((a, c) => (c.v || 0) - (a.v || 0))[0];
function selfCheck(L, D){
  const flags = [], lg = L.lg, me = L.me, d = me.dv2;
  if(d && d.changed) flags.push({k:"direction", msg:`Odds alone said ${DIR[d.from].label}; the best real trades say ${DIR[d.to].label} (buy ${eqTxt(d.eb)} vs sell ${eqTxt(d.es)} title equity).`, x:{from:d.from, to:d.to, eb:+d.eb.toFixed(4), es:+d.es.toFixed(4)}});
  else if(d && (d.eb || d.es) && d.margin < 0.002) flags.push({k:"close", msg:`The best buy and the best sale are within ${eqTxt(d.margin).slice(1)} title equity: a judgment call.`, x:{eb:+d.eb.toFixed(4), es:+d.es.toFixed(4)}});
  for(const [ev, mode] of [[d && d.bb, "buy"], [d && d.bs, "sell"]]){
    if(!ev) continue;
    const a = mainOf(ev, mode); if(!a) continue;
    const pl = (me.bp.pl.concat(ev.them.bp.pl)).find(p => p.id === a.id) || a, sig = mktSig(pl, lg), nm = a.name.replace(" (via trade)", "");
    if(mode === "sell" && sig.dir === "down") flags.push({k:"dip", pid:a.id, msg:`Selling ${nm} after a drop (${sig.ev.join(", ")}). His price may recover; consider holding.`});
    if(mode === "buy" && sig.dir === "up" && Math.max(sig.mk || 0, sig.ix || 0) >= 0.15) flags.push({k:"run", pid:a.id, msg:`Buying ${nm} after a run (${sig.ev.join(", ")}). You may be paying the peak.`});
    if(sig.comps && a.v > 0){
      const paid = mode === "sell" ? ev.getV/a.v : ev.giveV/a.v, r = sig.comps.ratio;
      if(mode === "sell" && paid < 0.85*r) flags.push({k:"cheap", pid:a.id, msg:`This offer returns ${Math.round(paid*100)}% of ${nm}'s value; his last ${sig.comps.n} trades went for about ${Math.round(r*100)}%. Ask for more.`, x:{paid:+paid.toFixed(3), comps:r}});
      if(mode === "buy" && paid > 1.15*r) flags.push({k:"rich", pid:a.id, msg:`You'd pay ${Math.round(paid*100)}% of ${nm}'s value; his last ${sig.comps.n} trades went for about ${Math.round(r*100)}%.`, x:{paid:+paid.toFixed(3), comps:r}});
    }
    if(sig.vsMkt != null && Math.abs(sig.vsMkt) >= 0.35) flags.push({k:"value", pid:a.id, msg:`The FFU Index has ${nm} ${Math.round(Math.abs(sig.vsMkt)*100)}% ${sig.vsMkt > 0 ? "above" : "below"} the market price. Check the price before sending.`, x:{vsMkt:sig.vsMkt}});
    for(const g of ev.give) if(g.inj && (g.v || 0) >= 1500) flags.push({k:"injured", pid:g.id, msg:`${g.name} is ${g.inj}, so the season sim counts few or none of his points. Giving him away looks cheaper than it is if he returns soon.`});
  }
  const seen = new Set(), out = flags.filter(f => { const k = f.k + (f.pid || ""); if(seen.has(k)) return false; seen.add(k); return true; });
  flagLog(L, out, D);   // logs the first moves too, even when no check fired
  return out;
}

/* ---------- the engine log (back end only): flags, first moves and labels, batched per league, once a day each ---------- */
const ELOG = {q:new Map(), t:null};
function engineLog(lg, items, team){
  const day = new Date().toISOString().slice(0, 10), lid = lg.league_id;
  const sent = SIG.sent ||= store.get("flagSent", {});
  const fresh = items.filter(f => { const key = `${lid}|${f.k}|${f.pid || ""}`; if(sent[key] === day) return false; sent[key] = day; return true; });
  if(!fresh.length) return;
  const e = ELOG.q.get(lid) || {lg, items:[], team:null}; e.items.push(...fresh); if(team) e.team = team; ELOG.q.set(lid, e);
  clearTimeout(ELOG.t); ELOG.t = setTimeout(engineFlush, 2500);
}
function engineFlush(){
  const sent = SIG.sent || {}; for(const k in sent) if(Date.parse(sent[k]) < Date.now() - 8*864e5) delete sent[k];
  store.set("flagSent", sent);
  // every league's batches go in as few requests as possible (was one request per league: ~80 on a first visit
  // with 80 leagues). Each request stays under ~48 KB, inside the browser's 64 KB cap for keepalive requests.
  const batches = [];
  for(const [lid, e] of ELOG.q){ const lg = e.lg;
    for(let i = 0; i < e.items.length; i += 12)
      batches.push({v:"dir2", lid, season:+lg.season, week:S.week || null, shape:sigShape(lg), type:(lg.settings || {}).type, team:e.team,
        flags:e.items.slice(i, i + 12).map(f => ({k:f.k, pid:f.pid || null, x:f.x || null}))}); }
  ELOG.q.clear();
  const post = list => { try{ fetch(FFU_API + "/api/app/flags", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({batches:list}), keepalive:true}).catch(() => {}); }catch(_){} };
  let cur = [], size = 0;
  for(const b of batches){ const n = JSON.stringify(b).length;
    if(cur.length && (size + n > 48000 || cur.length >= 40)){ post(cur); cur = []; size = 0; }
    cur.push(b); size += n; }
  if(cur.length) post(cur);
}
const teamCtx = L => { const me = L.me; return {po:+me.odds.po.toFixed(3), title:+me.odds.title.toFixed(3), fut:me.bp.futRank, n:L.N, dir:me.dir, dir0:me.dir0 || me.dir}; };
const idxOf = (id, lg) => { const r = sigRow(id, lg); return r ? r[0] : null; };
// a first move as shown: assets, the numbers behind it and today's Index values, so it can be graded later
function recItem(L, ev, mode){
  const a = mainOf(ev, mode), lg = L.lg, ids = arr => arr.map(x => x.pos === "PICK" ? x.id : String(x.id));
  const val = {}; for(const x of ev.give.concat(ev.get)){ const i = x.pos === "PICK" ? null : idxOf(x.id, lg); val[x.pos === "PICK" ? x.id : x.id] = [Math.round(x.v || 0), i]; }
  return {k:"rec-" + mode, pid:a && a.pos !== "PICK" ? String(a.id) : null, x:{me:L.me.rid, them:ev.them.rid, give:ids(ev.give), get:ids(ev.get),
    eq:+ev.eq.total.toFixed(4), now:+ev.eq.now.toFixed(4), fut:+ev.eq.fut.toFixed(4), acc:+ev.acc.toFixed(3), val,
    sh:ev.shape || null, pf:ev.pf && ev.pf.n != null ? {z:+ev.pf.z.toFixed(2), n:ev.pf.n, l:ev.pf.likes != null ? +ev.pf.likes.toFixed(2) : null} : null,
    th:ev.eqTh ? {u:+ev.eqTh.u.toFixed(4), now:+ev.eqTh.now.toFixed(4), fut:+ev.eqTh.fut.toFixed(4), c:isContending(ev.them) ? 1 : 0, dTh:+ev.dTh.toFixed(1)} : null}};
}
function logLabels(lg, sell){
  const items = sell.filter(p => p.sig).map(p => ({k:"label", pid:String(p.id), x:{l:p.sig.dir, mk:p.sig.mk != null ? +p.sig.mk.toFixed(3) : null, ix:p.sig.ix, c:p.sig.comps ? p.sig.comps.ratio : null, idx:idxOf(p.id, lg)}}));
  if(items.length) engineLog(lg, items, null);
}
function flagLog(L, flags, D){
  const d = L.me.dv2, recs = [];
  if(d && d.bb) recs.push(recItem(L, d.bb, "buy"));
  if(d && d.bs) recs.push(recItem(L, d.bs, "sell"));
  engineLog(L.lg, flags.map(f => ({k:f.k, pid:f.pid, x:{...(f.x || {}), idx:f.pid ? idxOf(f.pid, L.lg) : null}})).concat(recs.filter(r => r.pid)), {...teamCtx(L), rej:D ? D.rejected || 0 : 0});
}
