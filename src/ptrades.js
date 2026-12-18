/* =====================================================================
   Playoff trades (Dec 8, 2026): Playoff Prep, item (d)
   Trades aimed at the weeks that decide your title, one league at a time, on the Playoff Prep screen.

   Your side is judged on points in YOUR playoff weeks, not this week:
   - Each player's weekly rate in this league's scoring (this week's and next week's projections, injury weeks
     taken out: ppw), nudged by recent form (last three games against the season, ±15%).
   - Each playoff week on its own: zero on an NFL bye, and the opponent's points allowed to his position moves it
     ±12% (rank 1 = gives up the most). A first-round bye you've clinched isn't counted. Once the playoffs start,
     only the rounds still ahead count.
   - Your best lineup is set for every one of those weeks, before and after the trade; the gain is points per
     playoff week.
   Their side is judged the way they'd judge it: today's FFU price (contenders), later value (rebuilders and teams
   that are out, in dynasty). Offers are fair to them (92%–112% of what they give, by their own measure); a
   contender is never asked to weaken their own playoff lineup by more than 2 points a week.
   Sellers first: teams that are eliminated, or with under 10% playoff odds, get a bump; they have nothing left to
   play for this season. The finalists also get the season sim (title and playoff odds before and after).
   Players to target: the biggest playoff-week upgrades on other rosters, with their playoff matchups, form and
   the market's 30-day trend (FFU Index, recent trades).
   Trade deadlines: a league past its deadline shows which of your leagues are still open.
   ===================================================================== */
const PT = {res: {}, busy: {}, prep: null};
const PT_FORM = .15, PT_MATCH = .12, PT_MIN = 1, PT_LO = .92, PT_HI = 1.10;

// the weeks that decide your title in this league (playoff rounds still ahead; a clinched first-round bye left out)
function ptWeeks(D){
  if(D.knocked && D.knocked.has(D.me)) return [];
  const rounds = Math.max(1, Math.ceil(Math.log2(Math.max(2, D.M.P)))), cur = S.week || 1, bye = D.status[D.me] === "bye", out = [];
  for(let w = D.ps; w < D.ps + rounds && w <= 18; w++){ if(w < cur) continue; if(bye && w === D.ps) continue; out.push(w); }
  return out;
}
function ptMeta(L, id){ const p = ((S.proj[id] || (S.proj2 || {})[id]) || {}).player || {}, f = (L.fc && L.fc.players[id]) || {};
  return {pos: p.position || f.pos || "?", team: p.team || f.team || null}; }
function ptForm(id){ const g = (OPT.prod || {})[id] || [], n = g.length; if(n < 4) return 1;
  const ppg = g.reduce((s, x) => s + x, 0)/n, l3 = g.slice(-3).reduce((s, x) => s + x, 0)/Math.min(3, n);
  return ppg > 3 ? Math.max(1 - PT_FORM, Math.min(1 + PT_FORM, (.6*l3 + .4*ppg)/ppg)) : 1; }
// one player's points in one week: rate × form × matchup, zero on his NFL bye
function ptWk(L, id, w, C){
  const k = id + "|" + w; if(k in C) return C[k];
  const m = ptMeta(L, id), rate = ppw(id, L.lg, L.cache); if(!rate) return C[k] = 0;
  const sch = PO.nfl && Object.keys(PO.nfl).length ? PO.nfl : null;
  let mult = 1;
  if(sch && m.team && !isNaN(+id)){ const g = sch[m.team] && sch[m.team][w]; if(!g) return C[k] = 0;
    const r = poDef(g.opp, m.pos); if(r) mult = 1 + PT_MATCH*(16.5 - r)/15.5; }
  return C[k] = rate*ptForm(id)*mult;
}
// best lineup in each playoff week, averaged: points per playoff week
function ptPP(L, ids, weeks, C){
  if(!weeks.length) return 0;
  const slots = (L.lg.roster_positions || []).filter(p => p !== "BN" && SLOT_ELIG[p]).sort((a, b) => SLOT_ELIG[a].length - SLOT_ELIG[b].length);
  const uniq = [...new Set(ids)].filter(id => id && !String(id).startsWith("PICK")), el = uniq.map(id => ({id, e: eligOf(id)}));
  let tot = 0;
  for(const w of weeks){ const pl = el.map(p => ({...p, v: ptWk(L, p.id, w, C)})).sort((a, b) => b.v - a.v), used = new Set();
    for(const s of slots){ const E = SLOT_ELIG[s], b = pl.find(p => !used.has(p.id) && p.e.some(x => E.includes(x))); if(b){ used.add(b.id); tot += b.v; } } }
  return tot/weeks.length;
}
function ptStarters(L, ids, w, C){
  const slots = (L.lg.roster_positions || []).filter(p => p !== "BN" && SLOT_ELIG[p]).sort((a, b) => SLOT_ELIG[a].length - SLOT_ELIG[b].length);
  const pl = [...new Set(ids)].filter(id => id && !String(id).startsWith("PICK")).map(id => ({id, e: eligOf(id), v: ptWk(L, id, w, C)})).sort((a, b) => b.v - a.v), used = new Map();
  for(const s of slots){ const E = SLOT_ELIG[s], b = pl.find(p => !used.has(p.id) && p.e.some(x => E.includes(x))); if(b) used.set(b.id, s); }
  return used;
}

/* ---------- the search ---------- */
function ptSearch(L, D){
  const win = tradeWin(L.lg); if(!win.open) return {closed: win.why, win};
  const weeks = ptWeeks(D); if(!weeks.length) return {done: true, win};
  if(D.status[D.me] === "out") return {out: true, win, weeks};
  const C = {}, {T} = optTeams(L), M = T.get(L.me), red = optRedraft(L), act = teamActivity(L.lg.league_id), prof = optProfiles(L.lg.league_id);
  const myIds = L.me.ids, base = ptPP(L, myIds, weeks, C);
  const tStatus = t => { const j = D.idx[t.rid]; return j == null ? null : D.knocked && D.knocked.has(j) ? "out" : D.status[j]; };
  const tOdds = t => { const j = D.idx[t.rid]; return j == null ? null : D.sim[j]; };
  // what each side thinks a piece is worth
  const seller = t => { const s = tStatus(t), o = tOdds(t); return s === "out" || (o && o.po < .1 && s !== "in" && s !== "bye"); };
  const perceive = (t, P, a) => { if(!red && (seller(t) || P.dir === "Rebuild")) return a.fwd != null ? a.fwd : a.now; return a.now; };
  const pv = (t, P, list) => Math.pow(list.reduce((s, a) => s + optX(perceive(t, P, a)), 0), 1/OPT_P);
  // your pieces: what each one costs your playoff lineup
  const mine = optAssets(L, L.me).filter(a => a.now >= 400 && !(a.inj === "IR" && !(a.ros > 0)));
  for(const a of mine) a._ptCost = a.pos === "PICK" ? 0 : base - ptPP(L, myIds.filter(id => id !== a.id), weeks, C);
  const pool = mine.slice().sort((a, b) => b.now - a.now).slice(0, 16);
  const gives = []; for(let i = 0; i < pool.length; i++){ gives.push([pool[i]]); for(let j = i + 1; j < pool.length; j++){ if(pool[j].now < pool[i].now*.25) continue; gives.push([pool[i], pool[j]]); } }
  const cand = [], targets = [];
  for(const t of L.teams){ if(t === L.me) continue;
    const P = T.get(t), st = tStatus(t), contend = st === "in" || st === "bye" || (st === "alive" && !seller(t));
    const theirBase = contend ? ptPP(L, t.ids, weeks, C) : 0;
    const th = optAssets(L, t).filter(a => a.pos !== "PICK" && a.now >= 300 && !OPT_HURT.has(a.inj));
    for(const a of th){ a._ptGain = ptPP(L, myIds.concat([a.id]), weeks, C) - base; }
    const up = th.filter(a => a._ptGain >= PT_MIN).sort((a, b) => b._ptGain - a._ptGain).slice(0, 6);
    for(const a of up) targets.push({a, t, P, st, gain: a._ptGain});
    const gets = []; for(let i = 0; i < up.length; i++){ gets.push([up[i]]); for(let j = i + 1; j < up.length; j++) gets.push([up[i], up[j]]); }
    const pr = prof[t.rid] || null, a0 = act[t.rid] || {trades: 0, moves: 0, last: 0}, n = pr && pr.n != null ? pr.n : a0.trades, last = Math.max(a0.last || 0, pr && pr.last || 0);
    const actZ = (n >= 12 ? .15 : n === 0 ? -.4 : 0) + (last && Date.now() - last > 45*864e5 ? -.5 : 0);
    for(const get of gets){
      const gv = pv(t, P, get);
      for(const give of gives){
        if(give.length + get.length > 4) continue;
        const r = pv(t, P, give)/gv; if(r < PT_LO || r > PT_HI) continue;
        const room = rosterRoom(L, L.me, give, get); if(room.over > 1) continue;
        const drop = room.over ? optDropFor(L, L.me, give) : null; if(room.over && !drop) continue;
        if(rosterRoom(L, t, get, give).over > 1) continue;
        const outIds = new Set(give.concat(drop ? [drop] : []).filter(a => a.pos !== "PICK").map(a => a.id));
        const after = ptPP(L, myIds.filter(id => !outIds.has(id)).concat(get.map(a => a.id)), weeks, C), gain = after - base;
        if(gain < PT_MIN) continue;
        let thLoss = 0;
        if(contend){ const g = new Set(get.map(a => a.id)); thLoss = theirBase - ptPP(L, t.ids.filter(id => !g.has(id)).concat(give.filter(a => a.pos !== "PICK").map(a => a.id)), weeks, C); if(thLoss > 2) continue; }
        let z = -.3 + 7*Math.log(r) + actZ - .2*(give.length + get.length - 2) + (seller(t) ? (red ? .2 : .6) : 0) - (contend ? .3 : 0);
        if(!red && seller(t) && give.some(a => a.pos === "PICK" || (a.age && a.age <= 24))) z += .2;
        if(pr && pr.buys && give.some(a => (a.pos === "PICK" ? "Picks" : a.pos) === pr.buys)) z += .25;
        const acc = 1/(1 + Math.exp(-z)); if(acc < .15) continue;
        cand.push({t, P, give, get, drop, r, gain, after, base, thLoss, acc, st, seller: seller(t), contend, prof: pr, act: a0, score: gain*(.35 + acc)*(r > 1 ? 1 - 1.5*(r - 1) : 1)});
      }
    }
  }
  cand.sort((a, b) => b.score - a.score);
  // a short board: different partners and different targets, at most two per partner
  const board = [], used = new Set(), byT = {};
  for(const strict of [true, false]) for(const c of cand){ if(board.length >= 6) break; if(board.includes(c)) continue;
    if(c.get.some(a => used.has(a.k)) || (byT[c.t.rid] || 0) >= (strict ? 1 : 2)) continue;
    board.push(c); c.get.forEach(a => used.add(a.k)); byT[c.t.rid] = (byT[c.t.rid] || 0) + 1; }
  // finalists: the season sim with both rosters changed
  for(const o of board){ try{ o.ev = evalTrade(L, L.me, o.t, o.drop ? o.give.concat([o.drop]) : o.give, o.get); }catch(e){ o.ev = null; } }
  const seen = new Set(), tg = targets.sort((a, b) => b.gain - a.gain).filter(x => { if(seen.has(x.a.id)) return false; seen.add(x.a.id); return true; }).slice(0, 8);
  return {win, weeks, base, offers: board, tested: cand.length, targets: tg, C, red, M};
}

/* ---------- loading ---------- */
function ptPrep(){ return PT.prep ||= Promise.all([loadIndex(), loadNfl(), optLoadProd(), optLoadPulse(), typeof loadSignals === "function" ? loadSignals() : null,
  (typeof MG !== "undefined" && !MG.data && !MG.busy && typeof buildManagers === "function") ? buildManagers().catch(() => {}) : null]).catch(() => {}); }
function ptEnsure(D){
  const lid = D.lid; if(PT.res[lid] || PT.busy[lid]) return;
  // a result set while this pane is drawing shows on the next draw
  const now = r => { PT.res[lid] = r; setTimeout(() => { if(S.view === "playoffs") render(); }, 0); };
  // what needs no season sim: trading closed, no playoff weeks left for you, or out of the race
  const win = tradeWin(D.lg); if(!win.open) return now({closed: win.why, win});
  if(!ptWeeks(D).length) return now({done: true, win});
  if(D.status[D.me] === "out") return now({out: true, win, weeks: ptWeeks(D)});
  if(!S.dir){ if(S.dirError) return now({err: S.dirError}); if(!S.dirLoading && typeof loadDirection === "function") loadDirection(); return; }
  const L = S.dir.leagues && S.dir.leagues[lid]; if(!L) return now({err: "This league isn't in the season sim yet."});
  PT.busy[lid] = Promise.all([ptPrep(), PO.nflP || null]).then(() => new Promise(r => setTimeout(r, 0))).then(() => { const res = ptSearch(L, D); res.L = L; res.at = Date.now(); PT.res[lid] = res; })
    .catch(e => { PT.res[lid] = {err: String(e && e.message || e)}; }).finally(() => { delete PT.busy[lid]; if(S.view === "playoffs") render(); });
}
// fresh Sleeper data or a new sim: work it out again
{ const base = loadAll; loadAll = async function(){ const r = await base.apply(this, arguments); if(!FAST && !S.error){ PT.res = {}; PT.busy = {}; } return r; }; }

/* ---------- the pane ---------- */
const ptN = x => (Math.round(x*10)/10).toFixed(1);
const PT_ST = {bye: "Clinched a bye", in: "Clinched", alive: "In the hunt", out: "Eliminated"};
function ptWeekCells(res, id){ const L = res.L;
  return res.weeks.map(w => { const v = ptWk(L, id, w, res.C), m = ptMeta(L, id), g = m.team && PO.nfl && PO.nfl[m.team] && PO.nfl[m.team][w], r = g && poDef(g.opp, m.pos);
    return `<i class="ptc ${!g ? "bye" : poTone(r)}" title="Week ${w}: ${g ? `${g.home ? "vs" : "at"} ${esc(g.opp)}${r ? `, ${ord(r)}-most points allowed to ${esc(m.pos)}s` : ""}` : "NFL bye"} · ${ptN(v)} pts"><b>${g ? (g.home ? "" : "@") + esc(g.opp) : "BYE"}</b><small>${ptN(v)}</small></i>`; }).join(""); }
function ptAsset(res, a){
  if(a.pos === "PICK") return `<div class="ptas"><span class="t"><b>${esc(optName(a))}</b><small>Pick · FFU ${onum(a.now)}</small></span><span class="ptw"></span></div>`;
  const m = ptMeta(res.L, a.id), mo = PO.mom ? poMomCalc(a.id, PO.L[res.L.lg.league_id] || {lg: res.L.lg, cols: []}) : null;
  return `<div class="ptas">${headshot(a.id, "mini")}<span class="t"><b>${esc(optName(a))}${mo && mo.tone !== "flat" ? poArrow(mo) : ""}</b><small>${esc(m.pos)}${m.team ? " · " + esc(m.team) : ""} · FFU ${onum(a.now)}${a.inj ? " · " + esc(a.inj) : ""}</small></span><span class="ptw" style="--c:${res.weeks.length}">${ptWeekCells(res, a.id)}</span></div>`;
}
function ptWhy(res, o){
  const out = [], L = res.L, b = o.t.bp;
  out.push(`Your lineup scores <b>${ptN(o.base)} → ${ptN(o.after)}</b> a playoff week (week${res.weeks.length > 1 ? "s" : ""} ${res.weeks.join(", ")}).`);
  if(o.ev && o.ev.me) out.push(`Season sim: title odds <b>${pct(o.ev.me.t0)} → ${pct(o.ev.me.t1)}</b>.`);
  if(o.seller){ const j = PO.L[L.lg.league_id] && PO.L[L.lg.league_id].idx[o.t.rid], sim = j != null ? PO.L[L.lg.league_id].sim[j] : null;
    out.push(`${esc(b.name)} ${o.st === "out" ? "is eliminated" : `has ${sim ? poPct(sim.po) : "under 10%"} playoff odds`}: little left to play for this season${res.red ? "" : `, so they value ${o.give.some(a => a.pos === "PICK") ? "picks" : "what you send"} on later value`}.`); }
  else if(o.contend) out.push(`${esc(b.name)} is still playing for it, and their playoff lineup loses only ${ptN(Math.max(0, o.thLoss))} a week.`);
  out.push(o.r > 1.02 ? `You pay a little extra for the title run: they get ${Math.round(o.r*100)}% of what they give, by their measure.` : `Fair to them: ${Math.round(o.r*100)}% of what they give, by their measure${o.r >= 1 ? "" : " (close enough that fit carries it)"}.`);
  const p = o.prof; if(p && p.buys && o.give.some(a => (a.pos === "PICK" ? "Picks" : a.pos) === p.buys)) out.push(`Matches what they buy most: ${esc(p.buys)}.`);
  if(o.drop) out.push(`Your roster is full, so ${esc(optName(o.drop))} is dropped.`);
  return out;
}
function ptOffer(res, o, i){
  const L = res.L, b = o.t.bp, accC = o.acc >= .55 ? "hi" : o.acc >= .35 ? "md" : "lo", uid = a => a.pos === "PICK" ? "PK:" + a.k.slice(2) : a.id;
  const build = esc(JSON.stringify({lid: L.lg.league_id, rid: o.t.rid, give: o.give.map(a => ({uid: uid(a), id: a.id})), get: o.get.map(a => ({uid: uid(a), id: a.id}))}));
  const msg = `Hey ${b.name}, ${o.seller ? "tough season. Want to get something for next year out of it?" : "want to make a deal for the stretch run?"} Would you do ${optList(o.give)} for ${optList(o.get)}?${o.seller && !res.red && o.give.some(a => a.pos === "PICK" || (a.age && a.age <= 24)) ? " It gets you younger for next season." : ""} Open to a counter.`;
  const offer = esc(JSON.stringify({lid: L.lg.league_id, league: L.lg.name, partner: b.name, give: o.give.map(optName), get: o.get.map(optName), mode: "buy"}));
  return `<article class="glass ptoff rise" style="animation-delay:${Math.min(i, 6)*.05}s">
    <div class="pthd"><div class="ptgain"><b>+${ptN(o.gain)}</b><small>pts per playoff week</small></div><div class="ptwho"><b>${esc(b.name)}</b><small><span class="ptst s-${o.st || "na"}">${esc(PT_ST[o.st] || "")}</span> · ${esc(b.rec)}</small></div><span class="acc ${accC}" title="Chance they accept">${pct(o.acc)} accept</span></div>
    <div class="ptsides"><div class="ptside"><span class="lab">You get</span>${o.get.map(a => ptAsset(res, a)).join("")}</div><div class="ptside"><span class="lab">You send</span>${o.give.map(a => ptAsset(res, a)).join("")}${o.drop ? `<div class="sub ptdrop">+ drop ${esc(optName(o.drop))}</div>` : ""}</div></div>
    <ul class="ptwhy">${ptWhy(res, o).map(x => `<li>${x}</li>`).join("")}</ul>
    <div class="optact"><button class="ghost tint" data-edbuild="${build}">Open in trade builder</button><button class="ghost" data-copy="${esc(msg)}" data-offer="${offer}">Copy message</button></div></article>`;
}
function ptTargets(res){
  if(!res.targets.length) return "";
  const L = res.L;
  return `<section class="glass pttg"><div class="prh"><span class="lab">Players to target</span><small>biggest upgrades to your playoff lineup on other rosters</small></div><div class="pttgl">${res.targets.map(x => { const a = x.a, m = ptMeta(L, a.id);
      const f = L.fc.players[a.id] || {}, sig = typeof mktSig === "function" ? mktSig({id: a.id, pos: m.pos, v: f.v, trend: f.trend}, L.lg) : null, form = ptForm(a.id);
      const chips = []; if(sig && sig.dir === "up" && sig.short) chips.push(`<span class="ochip hot" title="${esc(sig.ev.join(" · "))}">▲ ${esc(sig.short)}</span>`); else if(sig && sig.dir === "down" && sig.short) chips.push(`<span class="ochip cold" title="${esc(sig.ev.join(" · "))}">▼ ${esc(sig.short)}</span>`);
      if(form >= 1.08) chips.push(`<span class="ochip up">Hot lately</span>`); else if(form <= .92) chips.push(`<span class="ochip cold">Cooling</span>`);
      if(x.st === "out") chips.push(`<span class="ochip">Owner eliminated</span>`);
      return `<div class="pttgr">${headshot(a.id, "mini")}<span class="t"><b>${esc(optName(a))}</b><small>${esc(m.pos)}${m.team ? " · " + esc(m.team) : ""} · on ${esc(x.t.bp.name)}${x.st ? ` (${esc((PT_ST[x.st] || "").toLowerCase())})` : ""}</small>${chips.length ? `<span class="sig">${chips.join("")}</span>` : ""}</span><span class="ptw" style="--c:${res.weeks.length}">${ptWeekCells(res, a.id)}</span><span class="ptg">+${ptN(x.gain)}</span></div>`; }).join("")}</div>
    <p class="pnote">+ = points per playoff week your best lineup gains with him added. Cells: his opponent and projected points each playoff week (colored by points that defense allows to his position).</p></section>`;
}
function ptOpenElsewhere(cur){
  // leagues still open to trades where you're still playing (each appears once its race is worked out)
  const open = poOrdered().filter(y => { const D = PO.L[y.lg.league_id]; return y.lg.league_id !== cur && D && !D.err && tradeWin(y.lg).open && D.status[D.me] !== "out" && !(D.knocked && D.knocked.has(D.me)); });
  return open.length ? `<div class="ptopen"><small>Still open to trades</small>${open.slice(0, 8).map(y => { const w = tradeWin(y.lg); return `<button class="scchip" data-polg="${esc(y.lg.league_id)}" data-potab="trades">${esc(y.lg.name)}${w.dl ? ` · wk ${w.dl}` : ""}</button>`; }).join("")}</div>` : `<p class="pnote">None of your leagues in the playoff race is still open to trades.</p>`;
}
function ptPane(D){
  const lid = D.lid, res = PT.res[lid];
  if(!res){ ptEnsure(D); return `<section class="glass poload"><span class="pospin" aria-hidden="true"></span>${S.dirLoading ? "Simulating every league's season first…" : "Finding trades for your playoff weeks…"}</section>`; }
  if(res.err) return `<section class="glass ccempty">Couldn't build playoff trades (${esc(res.err)}).</section>`;
  if(res.closed) return `<section class="glass ptclosed"><div class="prh"><span class="lab">Playoff trades</span></div><p><b>Trading is closed here.</b> ${esc(res.closed)}</p>${ptOpenElsewhere(lid)}</section>`;
  if(res.done) return `<section class="glass ptclosed"><div class="prh"><span class="lab">Playoff trades</span></div><p>${D.knocked && D.knocked.has(D.me) ? "You're out of this year's bracket." : "No playoff weeks left to play for."}</p></section>`;
  if(res.out) return `<section class="glass ptclosed"><div class="prh"><span class="lab">Playoff trades</span></div><p><b>You're out of the race here.</b> Contenders will pay for veterans who score in weeks ${res.weeks.join(", ")}: the Trade Optimizer builds those sells.</p><div class="optact"><button class="ghost tint" data-go="optimizer">Open the Trade Optimizer</button></div></section>`;
  const w = res.win, wk = res.weeks, deadline = w.dl ? (w.closes ? `Trades close in ${twLeft(w.closes - Date.now())}` : `Deadline week ${w.dl}`) : "No trade deadline";
  let h = `<section class="glass pthead"><div class="prh"><span class="lab">Playoff trades</span><small>${esc(deadline)}</small></div><p>Trades that raise your lineup in <b>week${wk.length > 1 ? "s" : ""} ${wk.join(", ")}</b>${D.status[D.me] === "bye" ? " (your first-round bye isn't counted)" : ""}, fair to the other side by their own measure (92%–110% of what they give). Your best lineup for those weeks: <b>${ptN(res.base)}</b> a week.</p></section>`;
  h += res.offers.length ? res.offers.map((o, i) => ptOffer(res, o, i)).join("") : `<section class="glass ccempty">No fair trade adds a point a week to your playoff lineup right now. ${res.targets.length ? "The players below would; ask their owners what it would take." : ""}</section>`;
  h += ptTargets(res);
  h += `<p class="pnote ptnote">How it's worked out: each player's weekly rate in this league's scoring (Sleeper projections, injury weeks taken out), nudged ±15% by his last three games, then week by week: zero on an NFL bye, ±12% by how many points the opponent allows to his position. Your best lineup is set for each playoff week before and after. Their side: today's FFU price for contenders, later value for teams that are out or rebuilding (dynasty). Title odds come from the season sim with both rosters changed. ${res.tested.toLocaleString()} fair trades checked.</p>`;
  return h;
}
