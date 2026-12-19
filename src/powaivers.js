/* =====================================================================
   Playoff Prep: late-season waiver targets and the schedule edge (Dec 8, 2026)
   Waiver targets: every free agent in the league, judged on your best lineup's points in the weeks that still
   count, after dropping the bench player you'd miss least (in dynasty, his value counts against dropping him).
   Player-weeks are the Playoff trades tab's (ptWk in ptrades.js: weekly rate in league scoring × recent form
   × matchup, zero on an NFL bye), so a waiver add and a trade are measured the same way. The weeks: the
   remaining regular-season weeks count fully while you're still chasing a spot (0.4 once you're in, none with
   a bye locked); playoff rounds count fully once you're in (scaled by your playoff odds while chasing); a
   clinched first-round bye week counts zero.
   Plus what's hard to find this late: handcuffs for your starting running backs, rising roles, players
   Sleeper users are adding fast today, and adds that would most help a playoff rival (take them first).
   FAAB: a rough bid from how much he adds per week against what you have left. Claims go through Finish in
   Sleeper like every other claim in the app.
   Schedule edge: players with the easiest (and toughest) playoff schedules by opponent rank against their
   position: yours, free agents, and other teams' players when trades are still open.
   ===================================================================== */
const POW = {res: {}, busy: {}, gen: 0, trend: null, trendP: null, tab: store.get("powTab", "mine")};
// the weeks that still count for team i, with how much each one counts
function powWeeks(D, i){
  const st = D.status[i], cur = S.week || 1, rounds = Math.max(1, Math.ceil(Math.log2(Math.max(2, D.M.P)))), po = D.sim[i].po, out = [];
  if(st === "out" || (D.knocked && D.knocked.has(i))) return out;
  if(D.playoffsOn && D.pb){ D.pb.wk.forEach((w, k) => { const p = D.pb.reach[k][i]; if(w >= cur && p > .02) out.push({w, k: p}); }); return out; }
  for(const w of D.weekNums) if(w >= cur) out.push({w, k: st === "alive" ? 1 : st === "in" ? .4 : 0});
  for(let w = D.ps; w < D.ps + rounds && w <= 18; w++){ if(w < cur) continue;
    out.push({w, k: st === "bye" && w === D.ps ? 0 : st === "alive" ? Math.max(.25, po) : 1}); }
  return out.filter(x => x.k > 0);
}
const powK = weeks => weeks.reduce((s, x) => s + x.k, 0) || 1;
// weighted points of the best lineup over those weeks (one week at a time, with the trades tab's player-weeks)
const powPts = (L, ids, weeks, C) => weeks.reduce((s, x) => s + x.k*ptPP(L, ids, [x.w], C), 0);
// a player's opponents over those weeks: average rank vs his position (1 = gives up the most)
function powSched(D, id, weeks){ const p = ((S.proj[id] || (S.proj2 || {})[id] || {}).player) || {}, rs = [];
  for(const x of weeks){ const g = PO.nfl && p.team ? (PO.nfl[p.team] || {})[x.w] : null, r = g ? poDef(g.opp, p.position) : null; if(r) rs.push(r); }
  return rs.length ? rs.reduce((a, b) => a + b, 0)/rs.length : null; }
function powTrend(){ return POW.trendP ||= getJSON("/v1/players/nfl/trending/add?lookback_hours=24&limit=300").then(a => { const o = {}; for(const t of a || []) o[t.player_id] = t.count; return POW.trend = o; }).catch(() => (POW.trend = {})); }
const powCtx = D => D._powL ||= {lg: D.lg, cache: {}};
const powPlayer = id => ((S.proj[id] || (S.proj2 || {})[id] || {}).player) || {};
async function powBuild(D){
  await Promise.all([PO.nflP, poMomLoad(), powTrend(), optLoadProd(), typeof loadDef === "function" && !CTX.def ? loadDef() : null].map(p => Promise.resolve(p).catch(() => null)));
  const lg = D.lg, x = D.x, L = powCtx(D), set = lg.settings || {}, C = {};
  const wMe = powWeeks(D, D.me); if(!wMe.length) return {none: true};
  const kMe = powK(wMe), ro = x.mine, keep = new Set((ro.taxi || []).concat(ro.reserve || []));
  const mine = (ro.players || []).filter(p => !keep.has(p)), base = powPts(L, mine, wMe, C);
  let fc = {players: {}}; try{ fc = await fcValues(fcKey(lg)); }catch(e){}
  const dyn = ((set.type || 0) !== 0), val = id => ((fc.players || {})[id] || {}).v || 0;
  // the bench player you'd miss least: his playoff-week points lost, plus (dynasty) his value
  const open = (lg.roster_positions || []).length - mine.length;
  let drop = null;
  if(open <= 0){ const loss = mine.map(id => ({id, lost: base - powPts(L, mine.filter(z => z !== id), wMe, C), v: val(id)}));
    drop = loss.filter(z => z.lost < 3).sort((a, b) => (a.lost + (dyn ? a.v/700 : 0)) - (b.lost + (dyn ? b.v/700 : 0)))[0] || null; }
  const roster = drop ? mine.filter(id => id !== drop.id) : mine;
  const rostered = new Set(x.rosters.flatMap(r => (r.players || []).concat(r.taxi || [], r.reserve || [])));
  const allowed = new Set((lg.roster_positions || []).flatMap(s => SLOT_ELIG[s] || []));
  const pool = Object.values(S.proj).filter(e => e.player && e.player.team && !rostered.has(e.player_id) && allowed.has(e.player.position)).map(e => e.player_id)
    .map(id => ({id, top: Math.max(0, ...wMe.map(w => ptWk(L, id, w.w, C)))})).filter(z => z.top > 1.5).sort((a, b) => b.top - a.top).slice(0, 90);
  // your starting running backs (any week that counts), for handcuffs
  const myRB = {}; for(const id of mine){ const p = powPlayer(id); if(p.position === "RB" && p.team && ppw(id, lg, L.cache) >= 9) myRB[p.team] = myRB[p.team] && ppw(myRB[p.team], lg, L.cache) > ppw(id, lg, L.cache) ? myRB[p.team] : id; }
  // the two strongest teams still playing, for blocks
  const rivals = D.teams.map((t, i) => ({i, ti: D.sim[i].title})).filter(z => z.i !== D.me && ["bye", "in", "alive"].includes(D.status[z.i])).sort((a, b) => b.ti - a.ti).slice(0, 2)
    .map(z => { const r = x.rosters.find(q => q.roster_id === D.teams[z.i].rid) || {}, ids = (r.players || []).filter(p => !(r.taxi || []).includes(p) && !(r.reserve || []).includes(p)), w = powWeeks(D, z.i);
      return {...z, ids, w, base: w.length ? powPts(L, ids, w, C) : 0}; });
  const tr = POW.trend || {}, out = [];
  const cuffSeen = new Set();
  for(const z of pool){
    const p = powPlayer(z.id), gain = powPts(L, roster.concat([z.id]), wMe, C) - base, per = gain/kMe;
    const tags = [], mo = poMom(z.id, D), sc = powSched(D, z.id, wMe.filter(w => w.w >= D.ps));
    let cuff = null; if(p.position === "RB" && myRB[p.team] && !cuffSeen.has(p.team)){ cuff = myRB[p.team]; }
    if(per < .6 && !cuff) continue;
    if(cuff){ cuffSeen.add(p.team); tags.push({t: `Handcuff for ${pname(cuff)}`, k: "cuff"}); }
    if(mo && mo.tone === "up") { const w = mo.why.find(q => q.v > 0 && q.k !== "sch"); tags.push({t: `Heating up${w ? ": " + w.t : ""}`, k: "up"}); }
    if(sc != null && sc <= 11) tags.push({t: `Soft playoff schedule (avg ${ord(Math.round(sc))})`, k: "soft"});
    if((tr[z.id] || 0) >= 300) tags.push({t: `Added in ${(tr[z.id]).toLocaleString()} Sleeper leagues today`, k: "hot"});
    if(p.injury_status && p.injury_status !== "Healthy") tags.push({t: p.injury_status, k: "inj"});
    let block = null;
    for(const rv of rivals){ if(!rv.w.length) continue; const g = (powPts(L, rv.ids.concat([z.id]), rv.w, C) - rv.base)/powK(rv.w); if(g >= 4 && (!block || g > block.g)) block = {i: rv.i, g}; }
    if(block) tags.push({t: `Would help ${D.teams[block.i].name} (+${fmt(block.g)}/wk)`, k: "block"});
    const score = per + (cuff ? 1.2 : 0) + (block ? .5*block.g : 0) + ((tr[z.id] || 0) >= 300 ? .4 : 0);
    out.push({id: z.id, p, gain, per, tags, cuff, block, mo, sc, score, trend: tr[z.id] || 0});
  }
  out.sort((a, b) => b.score - a.score);
  const faab = set.waiver_type === 2 && set.waiver_budget ? {budget: set.waiver_budget, left: set.waiver_budget - ((ro.settings || {}).waiver_budget_used || 0), min: set.waiver_bid_min || 0} : null;
  for(const c of out){ if(!faab) continue; const share = Math.min(.6, Math.max(.03, c.per/18 + (c.cuff ? .05 : 0) + (c.block ? .04 : 0) + (c.trend >= 1000 ? .05 : 0)));
    c.bid = Math.max(faab.min, Math.min(faab.left, Math.round(faab.left*share))); }
  return {list: out.slice(0, 6), drop, open, faab, weeks: wMe, kMe, waiverPos: !faab ? (ro.settings || {}).waiver_position : null, at: Date.now()};
}
function powRun(D){ const lid = D.lid, gen = POW.gen; if(POW.busy[lid]) return; POW.busy[lid] = true;
  powBuild(D).catch(e => ({err: String(e && e.message || e)})).then(r => { r.gen = gen; POW.res[lid] = r; POW.busy[lid] = false; if(S.view === "playoffs") render(); }); }
function powSection(D){
  const lid = D.lid, res = POW.res[lid];
  if(D.status[D.me] === "out" || (D.knocked && D.knocked.has(D.me))) return "";
  const head = sub => `<div class="prh"><span class="lab">Waiver targets for the playoffs</span><small>${sub}</small></div>`;
  // after a refresh the last list stays up while it's checked again on the new data (once this league's own result is fresh)
  if(res && res.gen !== POW.gen && !POW.busy[lid] && poFresh(lid)) setTimeout(() => { const q = POW.res[lid]; if(q && q.gen !== POW.gen && S.view === "playoffs") powRun(PO.L[lid]); }, 0);
  if(!res){ if(!POW.busy[lid]) setTimeout(() => { if(!POW.res[lid] && S.view === "playoffs") powRun(PO.L[lid] || D); }, 0);
    return `<section class="pwsec glass">${head("")}<p class="pnone"><span class="pospin sm" aria-hidden="true"></span>Checking every free agent against your playoff weeks…</p></section>`; }
  if(res.err) return `<section class="pwsec glass">${head("")}<p class="pnone">Couldn't check waivers: ${esc(res.err)}</p></section>`;
  if(res.none) return "";
  const wk = res.weeks, cols = wk.slice(-5), wkTxt = poWks(wk[0].w, wk[wk.length - 1].w);
  const hd = cols.length ? `<span class="pwk hd" style="--c:${cols.length}">${cols.map(x => `<i class="${x.w >= D.ps ? "po" : ""}">${x.w}${x.w >= D.ps ? "<s>PO</s>" : ""}</i>`).join("")}</span>` : "";
  const row = c => { const f = pinfo(c.id, D.lg) || {pos: c.p.position, team: c.p.team, full: pname(c.id)};
    return `<div class="pwrow"><button class="pwas" data-pcpick-open="${esc(c.id)}">${headshot(c.id, "mini")}<span class="pn"><b>${esc(f.full)}${c.mo ? poArrow(c.mo) : ""}</b><small>${esc(f.pos)}${f.team ? " · " + esc(f.team) : ""} · ${fmt(ppw(c.id, D.lg, {}))}/wk</small></span>
      <span class="pwk" style="--c:${cols.length}">${cols.map(x => poChip(f, {w: x.w})).join("")}</span><span class="pwval">${c.per >= .1 ? "+" + fmt(c.per) : "—"}<small>/wk</small></span></button>
      <div class="pwtags">${c.tags.map(t => `<span class="pwt ${t.k}">${esc(t.t)}</span>`).join("")}${slpClaimBtn(lid, c.id, res.drop ? res.drop.id : null, c.bid, !!res.faab)}</div></div>`; };
  const sub = [wkTxt, res.faab ? `$${res.faab.left} of $${res.faab.budget} FAAB left` : res.waiverPos ? `waiver priority #${res.waiverPos}` : "", res.drop ? `drop: ${pname(res.drop.id)}` : res.open > 0 ? `${res.open} open spot${res.open > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
  return `<section class="pwsec glass">${head(esc(sub))}
    ${res.list.length ? `<div class="pwsh"><span class="lab">Best adds</span>${hd}</div>${res.list.map(row).join("")}` : `<p class="pnone">No free agent adds a real amount to your playoff lineup. Your roster is set.</p>`}
    <p class="pnote">+/wk is what he adds to your best lineup over ${wkTxt}${res.drop ? `, after dropping ${esc(pname(res.drop.id))} (the bench player you'd miss least${(D.lg.settings || {}).type ? ", counting his value" : ""})` : ""}. Handcuffs are listed even when they add nothing yet: they're insurance for your starter. "Would help" flags the adds that most help the strongest teams still playing.${res.faab ? " Bids are a rough guide from the gain against your remaining budget." : ""}</p></section>`;
}

/* ---------- schedule edge (a): easiest and toughest playoff schedules by opponent rank vs position ---------- */
function powSchedule(D){
  if(!PO.nfl || !(CTX.def && CTX.def.rank)) return "";
  const cols = poCols(D).filter(c => c.po && !c.bye); if(!cols.length) return "";
  const weeks = cols.map(c => ({w: c.w, k: 1})), lg = D.lg, x = D.x, mineSet = new Set(x.mine.players || []);
  const rostered = new Set(x.rosters.flatMap(r => (r.players || []).concat(r.taxi || [], r.reserve || [])));
  const set = lg.settings || {}, dl = set.trade_deadline, tradesOpen = !set.disable_trades && !(dl && dl < 99 && (S.week || 0) > dl);
  const tabs = [["mine", "Your players"], ["fa", "Free agents"]].concat(tradesOpen ? [["trade", "Trade targets"]] : []);
  const tab = tabs.some(t => t[0] === POW.tab) ? POW.tab : "mine";
  const owner = {}; for(const r of x.rosters) for(const p of r.players || []) owner[p] = r.roster_id;
  const ids = tab === "mine" ? [...mineSet] : Object.values(S.proj).filter(e => e.player && e.player.team && ["QB", "RB", "WR", "TE"].includes(e.player.position) && (tab === "fa" ? !rostered.has(e.player_id) : rostered.has(e.player_id) && !mineSet.has(e.player_id))).map(e => e.player_id);
  const floor = tab === "mine" ? 3 : tab === "fa" ? 5 : 9;
  const rows = ids.map(id => { const p = powPlayer(id); if(!["QB", "RB", "WR", "TE"].includes(p.position)) return null; const r = ppw(id, lg, powCtx(D).cache); if(r < floor) return null;
    const sc = powSched(D, id, weeks); return sc == null ? null : {id, p, r, sc}; }).filter(Boolean);
  const easy = rows.filter(z => z.sc <= 13).sort((a, b) => a.sc - b.sc || b.r - a.r).slice(0, 6), tough = tab === "mine" ? rows.filter(z => z.sc >= 20).sort((a, b) => b.sc - a.sc).slice(0, 4) : [];
  const row = z => { const f = pinfo(z.id, lg) || {pos: z.p.position, team: z.p.team, full: pname(z.id)}, oi = owner[z.id] != null ? D.idx[owner[z.id]] : null;
    return `<button class="pwas" data-pcpick-open="${esc(z.id)}">${headshot(z.id, "mini")}<span class="pn"><b>${esc(f.full)}</b><small>${esc(f.pos)} · ${esc(f.team || "FA")} · ${fmt(z.r)}/wk${tab === "trade" && oi != null ? ` · ${esc(D.teams[oi].name)}${D.status[oi] === "out" ? " (eliminated)" : ""}` : ""}</small></span>
      <span class="pwk" style="--c:${cols.length}">${cols.map(c => poChip(f, c)).join("")}</span><span class="pwval">${ord(Math.round(z.sc))}<small>avg</small></span></button>`; };
  const hd = `<span class="pwk hd" style="--c:${cols.length}">${cols.map(c => `<i class="po">${c.w}<s>PO</s></i>`).join("")}</span>`;
  return `<section class="pwsec glass"><div class="prh"><span class="lab">Playoff schedule edge</span><small>${poWks(cols[0].w, cols[cols.length - 1].w)}, by points allowed to the position</small></div>
    <div class="seg sm" style="--n:${tabs.length};--i:${tabs.findIndex(t => t[0] === tab)}" role="tablist" aria-label="Players"><i></i>${tabs.map(t => `<button role="tab" data-powtab="${t[0]}" aria-selected="${t[0] === tab}">${t[1]}</button>`).join("")}</div>
    <div class="pwsh"><span class="lab">Easiest</span>${hd}</div>${easy.length ? easy.map(row).join("") : `<p class="pnone">No one with a soft playoff schedule here.</p>`}
    ${tough.length ? `<div class="pwsh"><span class="lab">Toughest</span>${hd}</div>${tough.map(row).join("")}` : ""}
    <p class="pnote">Avg is the opponents' rank in points allowed to his position this season (1st = gives up the most), across your playoff weeks${D.status[D.me] === "bye" ? " after your first-round bye" : ""}. ${tab === "fa" ? "Free agents projecting 5+ points a week." : tab === "trade" ? "Other teams' players projecting 9+ a week." : ""}</p></section>`;
}
document.addEventListener("click", e => { const el = e.target.closest("[data-powtab]"); if(!el) return; POW.tab = el.dataset.powtab; store.set("powTab", POW.tab); render(); });
{ const base = loadAll; loadAll = async function(){ const r = await base.apply(this, arguments); if(!FAST && !S.error){ POW.gen++; POW.busy = {}; } return r; }; }

/* ---------- key playoff targets: the top 5 players on other rosters for the playoff schedule, and the top 5 heating up ----------
   Schedule: players projecting 7+ a week whose playoff opponents give up the most to their position (avg rank 13th or
   better), ranked by projected points per playoff week (ptWk: rate × form × matchup). Momentum: players whose last
   three games beat the rest of their season (poMom: points per game, targets + carries, snaps, schedule), ranked by
   that score weighted toward players who already score. Each shows its owner (eliminated owners are sellers), what he'd
   add to your lineup per playoff week, and a one-tap offer in the trade builder. */
function powTargets(D){
  if(D.status[D.me] === "out" || (D.knocked && D.knocked.has(D.me))) return "";
  const head = sub => `<div class="prh"><span class="lab">Key playoff targets</span><small>${sub}</small></div>`;
  if(D.playoffsOn) return "";
  const tw = typeof tradeWin === "function" ? tradeWin(D.lg) : {open: true};
  if(!tw.open) return `<section class="pwsec glass slim">${head(esc(tw.why || "Trades are closed in this league"))}</section>`;
  const cols = poCols(D).filter(c => c.po && !c.bye); if(!cols.length) return "";
  const weeks = cols.map(c => ({w: c.w, k: 1})), wl = cols.map(c => c.w), L = powCtx(D), x = D.x;
  // cached per league until schedules, recent form or defense ranks arrive (they change every number)
  const ck = `${!!PO.nfl}|${!!(OPT.prod && Object.keys(OPT.prod).length)}|${!!(CTX.def && CTX.def.rank)}`; if(D._powCk !== ck){ D._powC = {}; D._powCk = ck; } const C = D._powC;
  const myIds = (x.mine.players || []).filter(p => !(x.mine.taxi || []).includes(p) && !(x.mine.reserve || []).includes(p));
  const base = ptPP(L, myIds, wl, C), owner = {};
  for(const r of x.rosters) if(r.roster_id !== x.mine.roster_id) for(const p of r.players || []) owner[p] = r.roster_id;
  const OUTS = /^(Out|IR|PUP|Doubtful|Sus|NA|COV)$/i;
  const pool = Object.keys(owner).map(id => { const p = powPlayer(id); if(!["QB", "RB", "WR", "TE"].includes(p.position) || OUTS.test(p.injury_status || "")) return null;
    const rate = ppw(id, D.lg, L.cache); if(rate < 6) return null; return {id, p, rate, rid: owner[id]}; }).filter(Boolean);
  const avgPW = z => z._pw ??= wl.reduce((s, w) => s + ptWk(L, z.id, w, C), 0)/wl.length;
  const gainOf = z => z._g ??= ptPP(L, myIds.concat([z.id]), wl, C) - base;
  // at most two per position, so one position's big numbers don't crowd out the rest
  const top5 = list => { const per = {}, out = []; for(const z of list){ if((per[z.p.position] || 0) >= 2) continue; per[z.p.position] = (per[z.p.position] || 0) + 1; out.push(z); if(out.length >= 5) break; } return out; };
  const sched = top5(pool.filter(z => z.rate >= 7).map(z => (z.sc = powSched(D, z.id, weeks), z)).filter(z => z.sc != null && z.sc <= 13).sort((a, b) => avgPW(b) - avgPW(a)));
  const moms = PO.mom ? top5(pool.map(z => (z.mo = poMom(z.id, D), z)).filter(z => z.mo && z.mo.tone === "up" && z.mo.A && z.mo.A.n >= 2).sort((a, b) => b.mo.m*Math.min(1, b.rate/12) - a.mo.m*Math.min(1, a.rate/12))) : null;
  const row = (z, mode) => { const f = pinfo(z.id, D.lg) || {pos: z.p.position, team: z.p.team, full: pname(z.id)}, oi = D.idx[z.rid], ot = oi != null ? D.teams[oi] : null;
    const sell = oi != null && (D.status[oi] === "out" || (D.knocked && D.knocked.has(oi))), g = gainOf(z), mo = z.mo || poMom(z.id, D);
    const why = mode === "sch" ? `Opponents avg ${ord(Math.round(z.sc))} in points allowed to ${f.pos}s · ${fmt(avgPW(z))} projected per playoff week`
      : `${mo.why.filter(q => q.v > 0).slice(0, 2).map(q => q.t).join(" · ")}`;
    const build = esc(JSON.stringify({lid: D.lid, rid: z.rid, give: [], get: [{uid: z.id, id: z.id}]}));
    return `<div class="pwrow"><button class="pwas" data-pcpick-open="${esc(z.id)}">${headshot(z.id, "mini")}<span class="pn"><b>${esc(f.full)}${mo ? poArrow(mo) : ""}</b><small>${esc(f.pos)} · ${esc(f.team || "FA")} · ${ot ? esc(ot.name) : ""}${sell ? " (eliminated: a seller)" : ""}</small></span>
      <span class="pwk" style="--c:${cols.length}">${cols.map(c => poChip(f, c)).join("")}</span><span class="pwval">${g >= .1 ? "+" + fmt(g) : "—"}<small>for you/wk</small></span></button>
      <div class="pwtags"><span class="pwt ${mode === "sch" ? "soft" : "up"}">${esc(why)}</span>${sell ? `<span class="pwt hot">Seller</span>` : ""}<button class="ghost sm" data-edbuild="${build}">Build offer</button></div></div>`; };
  const hd = `<span class="pwk hd" style="--c:${cols.length}">${cols.map(c => `<i class="po">${c.w}<s>PO</s></i>`).join("")}</span>`;
  return `<section class="pwsec glass">${head(`on other rosters · ${poWks(wl[0], wl[wl.length - 1])}${tw.dl ? ` · trades open to week ${tw.dl}` : ""}${tw.urg && tw.left != null ? ` (closes in ${twLeft(tw.left)})` : ""}`)}
    <div class="pwsh"><span class="lab">Best playoff schedules</span>${hd}</div>${sched.length ? sched.map(z => row(z, "sch")).join("") : `<p class="pnone">No useful player on another roster has a soft playoff schedule.</p>`}
    <div class="pwsh"><span class="lab">Heating up late</span>${hd}</div>${moms == null ? `<p class="pnone"><span class="pospin sm" aria-hidden="true"></span>Reading every game so far…</p>` : moms.length ? moms.map(z => row(z, "mom")).join("") : `<p class="pnone">Nobody on another roster is trending up hard.</p>`}
    <p class="pnote">Schedules: players projecting 7+ a week whose playoff opponents give up the most to their position, ranked by projected points per playoff week (form and matchups included), at most two per position. Heating up: last three games against the rest of the season (points, targets + carries, snaps), favoring players who already score. "For you" is what he'd add to your best lineup per playoff week. Build offer opens the trade builder with him in it; the Playoff trades tab finds full, fair offers.</p></section>`;
}
