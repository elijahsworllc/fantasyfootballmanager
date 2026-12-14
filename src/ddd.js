/* =====================================================================
   FFU DDD: data-driven decisions (Dec 13, 2026). The top of the team page.
   One question: of everything this team could do right now, what moves its title chances the most?
   Every candidate move is scored in one currency, title equity, the same one the trade engine ranks by:
     this season's title odds + 0.15 × playoff odds (where most leagues pay)
     + expected titles over the next three seasons from the team's share of future value (dynasty 2.18,
       keeper 0.85, redraft 0; futTitles in the engine).
   Candidates, each priced from the league's own simulations:
   - Lineup: the change in this week's win chance (projected scores, the lineup check's curve) × what a
     win is worth (Playoff Prep's exact sim: title and playoff odds after a win minus after a loss).
   - Waiver claims that fill a hole or upgrade this week's lineup: the same way, on top of the lineup.
   - Trades on both paths (the two-sided, mutual-benefit search): the equity the trade adds × the chance
     the partner says yes.
   - Shopping veterans (the trade block): what converting a vet into young value at 95% of his price adds
     to future titles, minus what losing him costs this season, × the chance someone buys
     (1 − 0.6^contenders he'd start for).
   The call is the path whose best move adds the most; moves are ranked by expected equity, at most five,
   and the numbers on screen are the numbers they're ranked by.
   ===================================================================== */
const DDD = {cache: new Map(), MIN: 0.0005, MAX: 5};
const dddEq = o => (o.title || 0) + 0.15*(o.po || 0);
const dddPct = x => { const a = Math.abs(x*100); return (x < 0 ? "−" : "+") + (a < 0.1 ? "<0.1" : a < 10 ? a.toFixed(1) : Math.round(a)) + "%"; };
const dddWp = (x, opp) => 1/(1 + Math.exp(-1.7*(x - opp)/24));   // the lineup check's win curve (res.match.win)
const dddNames = arr => arr.map(a => a.name.replace(" (via trade)", "")).join(" + ");
const dddUid = a => a.pos === "PICK" ? "PK:" + String(a.k || "").slice(2) : a.id;

// the season sim and trade search for a league (the team page's own, or Home's when it already ran)
function dddLeague(lid){
  const st = S.sim[lid] || {}, L = st.L || (S.dir && S.dir.leagues && S.dir.leagues[lid]) || null;
  const D = st.detail || (L && L.detail && !L.detail.error ? L.detail : null);
  return {L, D, busy: !!st.busy, phase: st.phase, err: st.error};
}
// what one point a week, from now to the end, is worth in title equity (same seed as the trade engine's base: common random numbers)
function dddPerPoint(L){
  if(L._dddK != null) return L._dddK;
  const base = L.base800 ||= simulate(L, null, 800, 11), up = simulate(L, {[L.me.i]: 6}, 800, 11);
  return L._dddK = Math.max(0, (dddEq(up[L.me.i]) - dddEq(base[L.me.i]))/6);
}
// future titles if this team's future value were y (the engine's futTitles, for one team)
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
    // later rounds as coin flips: a win keeps every one of them alive, a loss ends it
    let p2 = 1; while(p2 < P.M.P) p2 *= 2; const rounds = Math.round(Math.log2(p2));
    return {v: Math.pow(0.5, Math.max(0, rounds - g.round)), src: "playoffs", round: g.round, rounds};
  }
  return {v: 0, src: "none"};
}

// every candidate move for one team, scored and ranked
function dddBuild(x){
  const id = x.id, r = x.r, lg = r.league, out = {moves: [], wait: [], lid: id};
  const {L, D, busy, phase, err} = dddLeague(id);
  const tw = typeof tradeWin === "function" ? tradeWin(lg) : {open: true};
  const wv = dddWinValue(id);
  out.tw = tw; out.wv = wv; out.L = L; out.D = D;
  if(wv == null) out.wait.push("Playing out the rest of the season");
  if(!L || (!D && tw.open && !err)) out.wait.push(phase || "Simulating the rest of the season");
  out.err = err;

  // 1. this week's lineup
  const m = r.match, done = typeof isDone === "function" && isDone(id);
  let meAfter = m ? (r.moves && r.gain > 0 && !done ? m.meOpt : m.me) : null;
  if(m && wv && wv.v > 0 && r.moves && r.gain > 0 && !done){
    const p0 = dddWp(m.me, m.opp), p1 = dddWp(m.meOpt, m.opp), mv = typeof movesFor === "function" ? movesFor(r) : [];
    const first = mv.find(z => z.a) || mv[0], more = Math.max(0, mv.filter(z => z.a).length - 1);
    const crit = r.sev === "crit";
    out.moves.push({kind: "lineup", e: (p1 - p0)*wv.v, gross: (p1 - p0)*wv.v, crit, starts: new Set(mv.filter(z => z.a).map(z => z.a.pid || z.a.id).filter(Boolean)),
      what: first && first.a ? `Start ${first.a.full}${first.b ? ` over ${first.b.full}` : ""}${more ? ` (+${more} more swap${more === 1 ? "" : "s"})` : ""}` : "Set your best lineup",
      fact: `Win chance ${pct(p0)} → ${pct(p1)} this week`, when: (() => { const k = resDeadline(r, "startsit"); return k ? untilText(k.ts) : ""; })(),
      act: `<button class="primary sm" data-slplineup="${esc(id)}">Set lineup</button>`});
  }
  // 2. waiver claims that change this week's game
  const W = S.wv && S.wv.leagues ? S.wv.leagues.find(z => z.x && z.x.lg && z.x.lg.league_id === id) : null;
  if(!S.wv && !S.wvLoading && !S.wvError && typeof buildWaivers === "function") setTimeout(buildWaivers, 0);
  if(W && m && wv && wv.v > 0){
    const drops = (W.drops || []).slice();
    for(const f of (W.fills || []).slice(0, 2)){
      const p0 = dddWp(meAfter, m.opp), p1 = dddWp(meAfter + f.gain, m.opp), drop = W.open > 0 ? null : drops.shift();
      out.moves.push({kind: "claim", e: (p1 - p0)*wv.v, gross: (p1 - p0)*wv.v, crit: f.hole,
        what: `Claim ${f.a.f.full}${drop ? `, drop ${drop.f.full}` : ""}`,
        fact: `${f.hole ? "Fills an empty spot" : `+${fmt(f.gain)} pts at ${SLOT_LABEL[f.slot] || f.slot}`} · win chance ${pct(p0)} → ${pct(p1)}`,
        when: f.bid != null && W.faab ? `Bid $${f.bid} of $${W.faab.remaining}` : "",
        act: typeof slpClaimBtn === "function" ? slpClaimBtn(id, f.a.id, drop ? drop.id : null, f.bid, !!W.faab).trim() : ""});
      meAfter += f.gain;
    }
  }
  // 3. trades on both paths, and 4. the trade block
  if(L && L.me && tw.open && D){
    const k = dddPerPoint(L), me = L.me;
    const trade = (ev, mode) => ({kind: "trade", mode, ev, e: ev.eq.total*ev.acc, gross: ev.eq.total,
      what: mode === "buy" ? `Get ${dddNames(ev.get)} from ${ev.them.bp.name} for ${dddNames(ev.give)}` : `Sell ${dddNames(ev.give)} to ${ev.them.bp.name} for ${dddNames(ev.get)}`,
      fact: [youResult(L, ev), likely(ev.acc)].filter(Boolean).join(" · "), why: ev.whyThem || "",
      keys: ev.give.concat(ev.get).map(a => a.k)});
    const buys = (D.buy || []).filter(ev => ev.eq && ev.eq.total > 0).map(ev => trade(ev, "buy"));
    const sells = (D.sell || []).filter(ev => ev.eq && ev.eq.total > 0).map(ev => trade(ev, "sell"));
    const byE = (a, c) => c.e - a.e;
    buys.sort(byE); sells.sort(byE);
    // the block: veterans whose value leaks most by next season, priced for this team
    const shop = [];
    if(futHorizon(L.lg) > 0){
      const buyers = L.teams.filter(t => t !== me && (BUYERS.has(t.dir) || t.odds.po >= 0.35));
      for(const p of me.bp.pl){
        if(!isVet(p) || (p.v || 0) < 300) continue;
        let need = 0; const who = [];
        for(const t of buyers){ const g = lineupPts(L.lg, t.ids.concat(p.id), L.cache).pts - t.proj; if(g >= 1){ need++; who.push({name: t.bp.name, g}); } }
        if(!need) continue;
        const lost = me.starters.has(p.id) ? lineupPts(L.lg, me.ids.filter(z => z !== p.id), L.cache).pts - me.proj : 0;
        const fut = dddFut(L, me.bp.young + 0.95*(p.v || 0) - futV(p)) - dddFut(L, me.bp.young);
        const gross = fut + k*lost, chance = Math.min(0.9, 1 - Math.pow(0.6, need));
        if(gross <= 0) continue;
        const sig = typeof mktSig === "function" ? mktSig(p, L.lg) : {dir: "steady"};
        shop.push({p, need, who: who.sort((a, c) => c.g - a.g), lost, gross, e: gross*chance, sig, leak: (p.v || 0) - futV(p)});
      }
      shop.sort(byE);
    }
    const eb = buys[0] ? buys[0].e : 0, es = Math.max(sells[0] ? sells[0].e : 0, shop[0] ? shop[0].e : 0);
    out.path = Math.max(eb, es) < 0.002 ? "hold" : es > eb ? "sell" : "buy";
    out.eb = eb; out.es = es; out.bestBuy = buys[0] || null; out.bestSell = sells[0] || null; out.shopTop = shop[0] || null;
    // moves on the chosen path; the other path's best only when the call is close (within 25%)
    const pathMoves = out.path === "sell" ? sells : out.path === "buy" ? buys : [], used = new Set(), parts = {};
    const close = Math.min(eb, es) > 0 && Math.max(eb, es) < 1.25*Math.min(eb, es);
    const take = mv => { if(mv.keys.some(kk => used.has(kk)) || (parts[mv.ev.them.rid] || 0) >= 2) return false;
      mv.keys.forEach(kk => used.add(kk)); parts[mv.ev.them.rid] = (parts[mv.ev.them.rid] || 0) + 1; out.moves.push(mv); return true; };
    pathMoves.forEach(take);
    if(close){ const alt = (out.path === "sell" ? buys : sells).find(mv => !mv.keys.some(kk => used.has(kk))); if(alt){ alt.alt = true; take(alt); } }
    if(out.path !== "buy" && shop.length){
      const inTrades = new Set(out.moves.filter(mv => mv.kind === "trade").flatMap(mv => mv.ev.give.map(a => a.id)));
      const list = shop.filter(z => !inTrades.has(z.p.id)).slice(0, 3);
      if(list.length){ const e = list.reduce((s, z) => s + z.e, 0), z0 = list[0];
        const sigTxt = z0.sig && z0.sig.dir === "up" && z0.sig.short ? ` · price ${z0.sig.short}` : z0.sig && z0.sig.dir === "down" && z0.sig.short ? ` · price ${z0.sig.short}, wait for a bounce if you can` : "";
        out.moves.push({kind: "shop", e, gross: list.reduce((s, z) => s + z.gross, 0), list,
          what: `Put ${list.map(z => z.p.name).join(", ").replace(/, ([^,]*)$/, " and $1")} on the block`,
          fact: `${z0.p.name} starts for ${z0.need} contender${z0.need === 1 ? "" : "s"} (${z0.who.slice(0, 2).map(w => w.name).join(", ")}) and ${Math.round(z0.leak/Math.max(z0.p.v, 1)*100)}% of his price is this season alone${sigTxt}`,
          act: `<button class="ghost tint sm" data-edbuild="${esc(JSON.stringify({lid: id, rid: null, give: list.map(z => ({uid: z.p.id, id: z.p.id})), get: []}))}">Shop in trade builder</button>`});
      }
    }
  }
  // rank by expected equity; lineup problems that leave a starter who can't play always stay on the list
  out.moves = out.moves.filter(mv => mv.e >= DDD.MIN || mv.crit).sort((a, c) => c.e - a.e).slice(0, DDD.MAX);
  // a lineup change that starts a player a trade above it sends away: do the lineup first
  const lu = out.moves.find(mv => mv.kind === "lineup" && mv.starts);
  if(lu){ const gone = out.moves.filter(mv => mv.kind === "trade" && mv.e > lu.e && mv.ev.give.some(a => lu.starts.has(a.id)));
    if(gone.length) lu.fact += ` · set it before trade ${out.moves.indexOf(gone[0]) + 1} goes through`; }
  out.top = out.moves[0] || null;
  return out;
}

// the call: which way to go, said once, with the number that decides it
function dddCall(R, x){
  const L = R.L, tw = R.tw, wv = R.wv;
  if(tw.open && R.path){
    const b = R.bestBuy, s = R.bestSell || null, sh = R.shopTop;
    const sFact = s && R.es === s.e ? `Best sale: ${youResult(L, s.ev) || dddPct(s.gross) + " title equity"}` : sh ? `Shopping ${sh.p.name} adds ${dddPct(sh.e)} title equity` : "";
    const bFact = b ? `Best buy: ${youResult(L, b.ev) || dddPct(b.gross) + " title equity"}` : "No buy raises your odds";
    if(R.path === "hold") return {word: "Hold", line: `No trade adds more than 0.2% title equity. ${wv && wv.v > 0 ? "Win the week." : "Keep your value."}`, facts: [bFact, sFact].filter(Boolean)};
    const hi = R.path === "sell" ? R.es : R.eb, lo = R.path === "sell" ? R.eb : R.es;
    const ratio = lo > 0 ? hi/lo : null;
    const line = R.path === "sell"
      ? (ratio == null ? "No buy raises your title odds. Selling does." : ratio < 1.25 ? `Selling edges out buying (${ratio.toFixed(1)}×). Close, but the numbers say sell.` : `Selling is worth ${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}× your best buy.`)
      : (ratio == null ? "Selling only costs you. Buying adds." : ratio < 1.25 ? `Buying edges out selling (${ratio.toFixed(1)}×). Close, but the numbers say buy.` : `Your best buy is worth ${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}× your best sale.`);
    const word = R.path === "sell" ? (futHorizon(L.lg) > 0 && L.me.odds.po < 0.2 ? "Rebuild" : "Sell") : (L.me.odds.po >= 0.6 ? "Buy to win it" : "Buy");
    return {word, line, facts: R.path === "sell" ? [sFact, b ? bFact : ""].filter(Boolean) : [bFact, sFact].filter(Boolean)};
  }
  // trades closed (or not loaded): what's left is this week
  if(wv && wv.v > 0){
    let won;
    if(wv.src === "season"){
      // say the swing that's biggest: playoff odds, then a first-round bye, then the title
      const sw = [["playoff", wv.poW, wv.poL], ["bye", wv.byW, wv.byL], ["title", wv.tiW, wv.tiL]].filter(z => z[1] != null).sort((a, c) => Math.abs(c[1] - c[2]) - Math.abs(a[1] - a[2]))[0];
      won = sw && Math.abs(sw[1] - sw[2]) >= 0.01 ? `A win puts your ${sw[0]} odds at ${pct(sw[1])}, a loss at ${pct(sw[2])}` : "This week's result barely moves your odds, so take the free points";
    }else won = `Win and you're still alive: ${wv.rounds - wv.round} more round${wv.rounds - wv.round === 1 ? "" : "s"} to the title`;
    return {word: "Win this week", line: won + ".", facts: [tw.open ? "" : tw.why || "Trading is closed."].filter(Boolean)};
  }
  if(wv && wv.src === "bye") return {word: "Bye week", line: "You're through to the next round. Set next week's lineup once it's out.", facts: []};
  if(futHorizon(lg0(x)) > 0) return {word: "Next season", line: "Nothing this season changes your title equity now. Your sell list and draft slot are on Rebuild.", facts: [tw.why || ""].filter(Boolean)};
  return {word: "Season's done", line: "Nothing left here moves your title odds.", facts: []};
}
const lg0 = x => x.r.league;

function dddHTML(x){
  const R = dddBuild(x), call = dddCall(R, x); DDD.last = R;
  const max = Math.max(...R.moves.map(mv => mv.e), 1e-9);
  const wk = S.week ? `Week ${S.week}` : "", tw = R.tw;
  const when = [wk, tw.open && tw.left != null && tw.urg ? `trades close in ${twLeft(tw.left)}` : ""].filter(Boolean).join(" · ");
  const waiting = R.wait.length && !R.err;
  let h = `<section class="ddd glass rise" id="ddd" aria-label="FFU DDD: data-driven decisions">
    <div class="dddtop"><span class="dddtag">FFU DDD</span><span class="dddwhen">${esc(when)}</span></div>`;
  if(waiting && !R.moves.length) return h + `<div class="dddcall"><b>Scoring every move…</b><span>${esc(R.wait[0])}</span></div><div class="skel" aria-hidden="true"><i style="height:64px"></i><i style="height:64px"></i></div></section>`;
  h += `<div class="dddcall"><b>${esc(call.word)}</b><span>${esc(call.line)}</span></div>`;
  if(call.facts.length) h += `<div class="dddfacts">${call.facts.map(f => `<span>${esc(f)}</span>`).join("")}</div>`;
  if(R.moves.length){
    h += `<ol class="dddmoves">${R.moves.map((mv, i) => {
      const tag = i === 0 && mv.kind === "trade" ? "Decisive trade" : i === 0 ? "Do this first" : mv.alt ? "Other path" : "";
      let act = mv.act || "";
      if(mv.kind === "trade"){ const ev = mv.ev, build = esc(JSON.stringify({lid: x.id, rid: ev.them.rid, give: ev.give.map(a => ({uid: dddUid(a), id: a.id})), get: ev.get.map(a => ({uid: dddUid(a), id: a.id}))}));
        act = `<button class="${i === 0 ? "primary" : "ghost tint"} sm" data-edbuild="${build}">Open in trade builder</button><button class="ghost sm" data-copy="${esc(pitchText(ev, mv.mode))}">Copy message</button>`; }
      const why = mv.kind === "trade" && mv.why ? mv.why : "";
      const tw2 = mv.kind === "trade" && tw.urg ? `Trades close in ${twLeft(tw.left)}` : mv.when || "";
      return `<li class="dddmv${i === 0 ? " dddlead" : ""}"><span class="dddn">${i + 1}</span>
        <div class="dddt">${tag ? `<em class="dddchip">${esc(tag)}</em>` : ""}<b>${esc(mv.what)}</b>${why ? `<small>${esc(why)}</small>` : ""}<small class="dddfact">${esc(mv.fact)}</small>${tw2 ? `<small class="dddclock">${esc(tw2)}</small>` : ""}</div>
        <div class="dddimp" title="Expected title equity: what this move adds × the chance it happens"><b>${dddPct(mv.e)}</b><i style="--w:${Math.max(4, Math.round(mv.e/max*100))}%"></i></div>
        ${act ? `<div class="dddact">${act}</div>` : ""}</li>`; }).join("")}</ol>`;
  }else if(!waiting && !/^(Bye week|Season's done|Next season)$/.test(call.word)) h += `<p class="dddnone">No move adds more than 0.05% title equity right now. Holding is the call.</p>`;
  if(waiting) h += `<div class="statusline"><span class="livedot" style="background:var(--violet)"></span>${esc(R.wait[0])}…</div>`;
  if(R.err) h += `<p class="dddnone">${esc(R.err)}</p>`;
  h += `<details class="dddhow"><summary>How DDD decides</summary><p>Every move is scored in one number: title equity, your chance to win the title this season plus 15% of your playoff odds${futHorizon(R.L ? R.L.lg : x.r.league) > 0 ? ", plus expected titles over the next three seasons from your share of the league's future value" : ""}. Lineup changes and claims are priced by how much they raise this week's win chance times what a win is worth in the season simulation. Trades are priced by the simulated season with both rosters changed, times the chance the other manager says yes; nobody is offered a trade that hurts their own plan. The list is sorted by that number.</p></details>`;
  return h + `</section>`;
}
