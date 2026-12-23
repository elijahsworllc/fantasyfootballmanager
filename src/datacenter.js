/* =====================================================================
   Data Center (Dec 18, 2026): edges only.
   A finding shows here only if it passes the quality bar (claude/data-center-spec.md in the project):
     1. it changes a move you can still make before it locks,
     2. it isn't on another app's default screen (an inactive starter is "Lineups", not an edge),
     3. it's worth at least +0.5% win chance this week,
     4. it's backed by data the app already trusts (projections rescored per league, exact ESPN kickoffs,
        the app's own injury factors and win-chance curve, league transactions).
   v1 edges, both built from data the app already loads:
   - Late-swap pivot: a Questionable or Doubtful starter whose inactive news (90 minutes before his kickoff)
     lands after every eligible bench player has locked. The move is a free agent who still plays after the news.
     Value = P(he sits) × (win chance with the free agent − win chance with your best later option).
   - Block their fix: your opponent starts someone who can't play and their bench can't cover it. Adding the
     best free agent at that slot first leaves them the next best. Value = P(they'd act) × the win-chance swing.
   Win chance uses the same curve as analyze() (margin / 24 through a logistic, slope 1.7), so numbers agree
   with Matchup Preview and Lineups. Everything checked and cut is listed, so the page shows its work.
   ===================================================================== */
VIEWS.add("datacenter");
NI.dc = `<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6" opacity=".6"/><path d="M12 12l5.2-5.2"/><circle cx="12" cy="12" r="1.3"/>`;
const DC = {rs: null, txAsk: false, poQ: false, cands: null, candsAt: null};
const DC_MIN = 0.005;                    // gate 3: +0.5% win chance
const DC_NEWS = 90 * 60e3;               // NFL inactives are posted 90 minutes before kickoff
const DC_ACT = 15 * 60e3;                // a pivot must still be open at least 15 minutes after the news
const dcWin = m => 1/(1 + Math.exp(-1.7*m/24));
const dcPct = g => `+${(g*100).toFixed(1)}%`;
const dcHealthy = f => !!f && !f.reason && !f.status;
function dcSoon(){ if(DC.rs) return; DC.rs = setTimeout(() => { DC.rs = null; if(S.view === "datacenter") render(); }, 600); }

// players worth considering as adds: on an NFL team with a real projection (or a defense)
function dcCands(){
  if(DC.cands && DC.candsAt === S.loadedAt) return DC.cands;
  DC.candsAt = S.loadedAt;
  return DC.cands = Object.values(S.proj || {}).filter(e => e.player && e.player.team && ((e.stats && e.stats.pts_ppr > 0.5) || e.player.position === "DEF")).map(e => e.player_id);
}
// how likely a manager is to make a move this week: adds in the last three weeks of league transactions
function dcActive(lid, rid){
  const T = S.tx && S.tx.byLeague && S.tx.byLeague[lid];
  if(!T) return {p: .6, n: null};
  const from = Math.max(1, (S.week || 1) - 3);
  const n = T.filter(t => (t.type === "waiver" || t.type === "free_agent") && t.status === "complete" && (t.leg || 0) >= from && Object.values(t.adds || {}).includes(rid)).length;
  return {p: n >= 3 ? .85 : n >= 1 ? .6 : .25, n};
}
// dynasty values for a league (FantasyCalc market + FFU factors, same as the rest of the app); loads in the background
function dcVals(lg){
  if(typeof fcKey !== "function" || typeof fcValues !== "function") return null;
  const P = fcValues(fcKey(lg)); if(!P.done && !P.dcAsk){ P.dcAsk = true; P.then(v => { P.done = v; dcSoon(); }).catch(() => { P.done = {players: {}, failed: true}; dcSoon(); }); }
  return P.done || null;
}
// who goes if you need a roster spot: an open spot first; else an unlocked bench player. Redraft: lowest projection.
// Dynasty and keeper: lowest value, and only if he's depth (under 300). An edge is never worth cutting a real asset.
const DC_DROP_MAX = 300;
function dcDrop(x, r, info, keep){
  const lg = x.lg, res = new Set(x.mine.reserve || []), taxi = new Set(x.mine.taxi || []);
  const active = (x.mine.players || []).filter(p => !res.has(p) && !taxi.has(p));
  if(lg.roster_positions.length - active.length > 0) return {open: true};
  const starters = new Set(r.current || []), dyn = ((lg.settings || {}).type || 0) > 0;
  const pool = active.filter(p => !starters.has(p) && !keep.has(p)).map(p => ({id: p, f: info(p)})).filter(z => z.f && !z.f.locked);
  if(!pool.length) return {none: true};
  if(!dyn){ pool.sort((a, b) => a.f.raw - b.f.raw); return {id: pool[0].id, f: pool[0].f, v: null, dyn}; }
  const fc = dcVals(lg); if(!fc) return {wait: true};
  pool.forEach(z => { z.v = fc.players && fc.players[z.id] ? fc.players[z.id].v || 0 : 0; });
  pool.sort((a, b) => a.v - b.v || a.f.raw - b.f.raw);
  const d = pool[0];
  return d.v >= DC_DROP_MAX ? {costly: true, f: d.f, v: d.v, dyn} : {id: d.id, f: d.f, v: d.v, dyn};
}
// a move needs a usable drop: say why when it doesn't have one
function dcDropBlock(d){
  if(!d || d.none) return "no bench player you could drop";
  if(d.wait) return "checking dynasty values before naming a drop";
  if(d.costly) return `needs a roster spot, and your cheapest bench player (${d.f.full}, value ${Math.round(d.v).toLocaleString()}) is too valuable to cut for it`;
  return null;
}

/* ---------- the edges in one league ---------- */
function dcLeague(r, x){
  const out = {edges: [], checked: [], n: 0};
  const lg = r.league, lid = lg.league_id;
  if(!r.match || !r.slots || !x || !x.mine || !Array.isArray(x.matchups)) return out;
  const info = pid => pid && pid !== "0" ? (r._c[pid] ||= pinfo(pid, lg)) : null;
  const now = Date.now(), M0 = r.match.me - r.match.opp, used = new Set();
  const rostered = new Set(x.rosters.flatMap(q => (q.players || []).concat(q.taxi || [], q.reserve || [])));
  const allowed = new Set(r.slots.flatMap(s => SLOT_ELIG[s] || []));
  const fas = dcCands().filter(id => !rostered.has(id) && allowed.has(((S.proj[id] || {}).player || {}).position))
    .map(id => ({id, f: info(id)})).filter(a => a.f && !a.f.locked && dcHealthy(a.f) && a.f.eff >= 1)
    .map(a => ({...a, k: kickoff(a.f.team)})).filter(a => a.k).sort((a, b) => b.f.eff - a.f.eff);
  const eligFor = i => SLOT_ELIG[r.slots[i]] || [];
  const fits = (g, el) => g.elig.some(p => el.includes(p));
  const benchOut = new Set(r.moves ? r.moves.outs.filter(Boolean).map(o => o.pid) : []);

  // 1. late-swap pivots
  const res = new Set(x.mine.reserve || []), taxi = new Set(x.mine.taxi || []), startSet = new Set(r.current);
  const bench = (x.mine.players || []).filter(p => !startSet.has(p) && !res.has(p) && !taxi.has(p));
  r.current.forEach((pid, i) => {
    const f = info(pid); if(!f || f.locked || f.reason || !["Questionable", "Doubtful"].includes(f.status)) return;
    out.n++;
    if(benchOut.has(pid)){ out.checked.push({lid, t: `${f.full} (${f.status}): Lineups already has a better start for this slot`}); return; }
    const kf = kickoff(f.team);
    if(!kf || kf.approx){ out.checked.push({lid, t: `${f.full} (${f.status}): waiting on exact kickoff times`}); return; }
    const news = kf.ts - DC_NEWS, cut = news + DC_ACT;
    if(news <= now){ out.checked.push({lid, t: `${f.full} (${f.status}): inactives are out, so Lineups has the final word`}); return; }
    const el = eligFor(i), benchI = bench.map(info).filter(g => g && fits(g, el) && !g.locked && dcHealthy(g));
    const late = benchI.filter(g => { const k = kickoff(g.team); return k && k.ts >= cut; }).sort((a, b) => b.eff - a.eff);
    const early = benchI.filter(g => !late.includes(g) && g.eff >= 1).sort((a, b) => b.eff - a.eff);
    const fb = late[0] ? late[0].eff : 0;
    const fa = fas.find(a => fits(a.f, el) && a.k.ts >= cut && !used.has(a.id));
    const sf = FACTOR[f.status], p = 1 - sf, base = M0 - f.eff;
    const gain = fa && fa.f.eff > fb ? p*(dcWin(base + fa.f.eff) - dcWin(base + fb)) : 0;
    if(gain < DC_MIN){
      out.checked.push({lid, t: late[0] && (!fa || fa.f.eff <= fb + 1) ? `${f.full} (${f.status}): ${late[0].full} plays after the news, so you're covered`
        : !fa ? `${f.full} (${f.status}): no free agent plays after his news` : `${f.full} (${f.status}): a later pivot adds under 0.5% win chance`}); return; }
    const drop = dcDrop(x, r, info, new Set([pid, fa.id].concat(late.slice(0, 1).map(g => g.pid)))), why = dcDropBlock(drop);
    if(why){ out.checked.push({lid, t: `${f.full} (${f.status}): ${fa.f.full} would cover him, but ${why}`}); return; }
    used.add(fa.id);
    out.edges.push({kind: "late", lid, r, x, gain, f, fa, late: late[0] || null, early: early.slice(0, 3), kf, news, p, slot: r.slots[i], drop, lock: news});
  });

  // 2. block their fix
  const me = x.matchups.find(m => m.roster_id === x.mine.roster_id), opp = me && me.matchup_id != null && x.matchups.find(m => m.matchup_id === me.matchup_id && m.roster_id !== me.roster_id);
  const oro = opp && (x.rosters || []).find(q => q.roster_id === opp.roster_id);
  if(opp && oro){
    const oSet = new Set(opp.starters || []), ores = new Set((oro.reserve || []).concat(oro.taxi || []));
    const oBench = (oro.players || []).filter(p => !oSet.has(p) && !ores.has(p));
    const act = dcActive(lid, opp.roster_id);
    (opp.starters || []).forEach((pid, i) => {
      const f = info(pid); if(f && f.locked) return;
      if(f && !(f.reason || OUT_STATUSES.has(f.status) || f.status === "Doubtful")) return;
      out.n++;
      const el = eligFor(i), who = f ? `${f.full} (${f.reason ? f.reason.toLowerCase() : f.status})` : `empty ${SLOT_LABEL[r.slots[i]] || r.slots[i]} slot`;
      const ob = oBench.map(info).filter(g => g && fits(g, el) && !g.locked && dcHealthy(g)).sort((a, b) => b.eff - a.eff);
      const fb = ob[0] ? ob[0].eff : 0, cand = fas.filter(a => fits(a.f, el) && !used.has(a.id)), top = cand[0];
      if(!top){ out.checked.push({lid, t: `Their ${who}: no free agent left to take`}); return; }
      const nextV = Math.max(fb, cand[1] ? cand[1].f.eff : 0), cur = f ? f.eff : 0;
      const gain = act.p*(dcWin(M0 - (nextV - cur)) - dcWin(M0 - (top.f.eff - cur)));
      if(top.f.eff - nextV < 2 || gain < DC_MIN){ out.checked.push({lid, t: `Their ${who}: ${ob[0] && fb >= top.f.eff - 2 ? `their bench covers it (${ob[0].full})` : "taking the best free agent moves under 0.5% win chance"}`}); return; }
      const drop = dcDrop(x, r, info, new Set([top.id])), why = dcDropBlock(drop);
      if(why){ out.checked.push({lid, t: `Their ${who}: taking ${top.f.full} first ${why.startsWith("needs") ? why : "is on hold: " + why}`}); return; }
      used.add(top.id);
      out.edges.push({kind: "block", lid, r, x, gain, f, who, top, next: cand[1] || null, ob: ob[0] || null, nextV, act, slot: r.slots[i], oppRid: opp.roster_id, drop, lock: top.k.ts});
    });
  }
  return out;
}

/* ---------- across every league ---------- */
function dcAll(){
  const lgs = (S.raw || []).filter(x => x && !x.error && x.mine && x.lg && lgLive(x.lg));
  const E = [], C = [], skip = [], wait = [];
  let n = 0, live = 0;
  for(const x of lgs){
    const r = (S.results || []).find(z => z.league && z.league.league_id === x.lg.league_id);
    if(!r || r.sev === "off" || !r.match) continue;
    live++;
    // In Sleeper's playoffs, teams knocked out or that missed the cut still get consolation games: those are skipped,
    // and a league waits here until Playoff Prep has read its bracket.
    const po = x.lg.status === "post_season", m = po && typeof poMine === "function" ? poMine(x) : null;
    if(po && !m){ wait.push(x.lg.name); continue; }
    if(po && m.s !== "title"){ skip.push(x.lg.name); continue; }
    const o = dcLeague(r, x); n += o.n;
    o.edges.forEach(e => { e.title = m && m.s === "title"; E.push(e); });
    C.push(...o.checked);
  }
  E.sort((a, b) => b.gain - a.gain || a.lock - b.lock);
  return {E, C, n, live: live - skip.length - wait.length, skip, wait};
}

// the menu's one-line hint asks for this on every screen update: the answer is kept for a few seconds
const DCH = {r:null, at:0, A:null};
function dcHint(){ if(DCH.r !== S.results || Date.now() - DCH.at > 5000){ DCH.A = dcAll(); DCH.r = S.results; DCH.at = Date.now(); } return DCH.A; }

/* ---------- the screen ---------- */
const dcName = id => { const x = (S.raw || []).find(z => z && z.lg && z.lg.league_id === id); return x ? x.lg.name : "League"; };
const dcTime = ts => kickLabel({ts});
function dcOpp(e){ try{ return typeof mpOpp === "function" ? mpOpp(e.r) || "Your opponent" : "Your opponent"; }catch(_){ return "Your opponent"; } }
function dcDropLine(d){
  if(!d) return " You'll need a roster spot.";
  if(d.open) return " You have an open roster spot.";
  return ` Drop ${esc(d.f.full)}${d.dyn && d.v != null ? ` (value ${Math.round(d.v).toLocaleString()})` : ""}.`;
}
function dcLateCard(e, k){
  const f = e.f, fa = e.fa.f, lid = e.lid, nm = dcName(lid);
  const items = [];
  e.early.slice(0, 2).forEach(g => { const kk = kickoff(g.team); if(kk) items.push({ts: kk.ts, h: `<span class="dct gone"><small>${esc(kickLabel(kk))}</small><b>${esc(g.full)}</b><i>locks first</i></span>`}); });
  items.push({ts: e.news, h: `<span class="dct news"><small>${esc(dcTime(e.news))}</small><b>Inactives</b><i>${esc(f.full)}: ${Math.round(e.p*100)}% to sit</i></span>`});
  items.push({ts: e.kf.ts + 1, h: `<span class="dct me"><small>${esc(kickLabel(e.kf))}</small><b>${esc(f.full)}</b><i>${esc(f.status)}</i></span>`});
  if(e.late) items.push({ts: kickoff(e.late.team).ts + 2, h: `<span class="dct ok"><small>${esc(kickLabel(kickoff(e.late.team)))}</small><b>${esc(e.late.full)}</b><i>${fmt(e.late.eff)} pts</i></span>`});
  items.push({ts: e.fa.k.ts + 3, h: `<span class="dct go"><small>${esc(kickLabel(e.fa.k))}</small><b>${esc(fa.full)}</b><i>free agent · ${fmt(fa.eff)} pts</i></span>`});
  items.sort((a, b) => a.ts - b.ts);
  const why = e.early.length ? `${esc(e.early.slice(0, 2).map(g => g.full).join(" and "))} lock${e.early.length > 1 ? "" : "s"} before the news.` : "Nobody on your bench who fits the slot plays after the news.";
  return `<article class="glass dccard" id="dc-e${k}">
    <div class="dceye">Edge ${k + 1} · ${dcPct(e.gain)} win chance · ${esc(nm)}${e.title ? ` · <span class="dctitle">title run</span>` : ""}</div>
    <h3>${esc(f.full)}'s pivot locks before the news</h3>
    <p class="dcp">${esc(f.team)} kicks off ${esc(kickLabel(e.kf))}, so his inactive news lands about ${esc(dcTime(e.news))}. ${why}${e.late ? ` Your only later option is ${esc(e.late.full)} (${fmt(e.late.eff)} pts).` : ""}</p>
    <div class="dctl" role="list" aria-label="Lock times, earliest first">${items.map(i => `<span role="listitem">${i.h}</span>`).join("")}</div>
    <div class="dcmove"><b>The move:</b> add ${esc(fa.full)} (${esc(fa.pos)} · ${esc(fa.team)}, ${esc(kickLabel(e.fa.k))}).${dcDropLine(e.drop)} Keep ${esc(f.full)} in. If he's inactive, swap in ${esc(fa.full)}.</div>
    <div class="dcfoot"><span>${esc(f.status)}: FFU's injury factor has him sitting ${Math.round(e.p*100)}% of the time${(e.r.league.settings || {}).max_subs ? ` · this league allows auto-subs` : ""}</span>
      <span class="dcbtns">${slpClaimBtn(lid, e.fa.id, e.drop && !e.drop.open ? e.drop.id : "", null, null)}<a class="ghost sm" href="${leagueLink(lid)}" target="_blank" rel="noopener">Open ${ICON.ext}</a></span></div></article>`;
}
function dcBlockCard(e, k){
  const lid = e.lid, nm = dcName(lid), opp = dcOpp(e), t = e.top.f, slot = SLOT_LABEL[e.slot] || e.slot;
  const act = e.act.n == null ? "League activity is still loading, so this assumes a typical manager." : e.act.n === 0 ? `${esc(opp)} hasn't added anyone in three weeks.` : `${esc(opp)} made ${e.act.n} add${e.act.n === 1 ? "" : "s"} in the last three weeks.`;
  return `<article class="glass dccard" id="dc-e${k}">
    <div class="dceye">Edge ${k + 1} · ${dcPct(e.gain)} win chance · ${esc(nm)}${e.title ? ` · <span class="dctitle">title run</span>` : ""}</div>
    <h3>Take ${esc(opp)}'s answer at ${esc(slot)}</h3>
    <p class="dcp">${e.f ? `They start ${esc(e.who)}.` : `Their ${esc(slot)} slot is empty.`} ${e.ob ? `Their best bench option is ${esc(e.ob.full)} (${fmt(e.ob.eff)} pts).` : `Nobody on their bench fits the slot.`} ${esc(t.full)} is the best free agent left at ${fmt(t.eff)} pts; ${e.nextV > 0 ? `after him it's ${fmt(e.nextV)}.` : "after him there's nobody who fits."}</p>
    <div class="dcbars">
      <div><span>If they add ${esc(t.full)}</span><i style="--w:${Math.min(100, t.eff/Math.max(t.eff, 1)*100).toFixed(0)}%"></i><b>${fmt(t.eff)}</b></div>
      <div><span>If you take him first</span><i class="lo" style="--w:${Math.min(100, e.nextV/Math.max(t.eff, 1)*100).toFixed(0)}%"></i><b>${fmt(e.nextV)}</b></div>
    </div>
    <div class="dcmove"><b>The move:</b> add ${esc(t.full)} (${esc(t.pos)} · ${esc(t.team)}) before they do.${dcDropLine(e.drop)}</div>
    <div class="dcfoot"><span>${act} Win chance is weighted by how likely they are to act.</span>
      <span class="dcbtns">${slpClaimBtn(lid, e.top.id, e.drop && !e.drop.open ? e.drop.id : "", null, null)}<a class="ghost sm" href="${leagueLink(lid)}" target="_blank" rel="noopener">Open ${ICON.ext}</a></span></div></article>`;
}
function dcWarm(lgs){
  if(!S.kick[S.week] && typeof loadKick === "function") loadKick();
  if(!S.tx && !DC.txAsk && typeof loadTx === "function"){ DC.txAsk = true; loadTx().then(dcSoon).catch(() => {}); }
  // which playoff games are for the title: Playoff Prep works each league out, one at a time, in the background
  if(!DC.poQ && typeof poLoad === "function"){ const ps = lgs.filter(x => x.lg.status === "post_season" && !PO.L[x.lg.league_id]);
    if(ps.length){ DC.poQ = true; if(typeof poQueue === "function") poQueue(ps, () => dcSoon()); else (async () => { for(const y of ps){ if(!PO.L[y.lg.league_id]) await poLoad(y); dcSoon(); } })(); } }
}
function viewDataCenter(){
  let h = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Data Center</h1><div class="sub">Only what changes a move you can still make. Worked out from your rosters, exact lock times and your matchups, and nothing you'd find on a default screen.</div></section>`;
  const lgs = (S.raw || []).filter(x => x && !x.error && x.mine && x.lg && lgLive(x.lg));
  if(!lgs.length) return h + `<div class="glass ccempty">None of your leagues has games this week. Edges come back when the season does.</div>`;
  dcWarm(lgs);
  const A = dcAll(), E = A.E, tot = E.reduce((s, e) => s + e.gain, 0);
  const cut = Math.max(0, A.n - E.length);
  h += `<section class="glass dchero">
    <div class="dcbig"><b>${E.length}</b><span>${E.length === 1 ? "edge" : "edges"} right now</span></div>
    <div class="dcsum">${E.length ? `Worth <b>${dcPct(tot)}</b> win chance in total. ` : "Nothing cleared the bar right now. "}Checked ${A.n} situation${A.n === 1 ? "" : "s"} across ${A.live} matchup${A.live === 1 ? "" : "s"}; ${cut} didn't make it.${A.skip.length ? ` ${A.skip.length} consolation game${A.skip.length === 1 ? "" : "s"} skipped.` : ""}${A.wait.length ? ` Reading ${A.wait.length} more playoff bracket${A.wait.length === 1 ? "" : "s"}…` : ""}</div>
    <div class="dcgates" aria-label="The quality bar"><span>Changes a move</span><span>Not on a default screen</span><span>+0.5% win chance or more</span><span>Backed by data</span></div></section>`;
  if(E.length > 1) h += `<ol class="glass dcledger">${E.map((e, k) => `<li><a href="#dc-e${k}"><span class="n">${k + 1}</span><span class="t"><b>${e.kind === "late" ? `Late-swap pivot: ${esc(e.f.full)}` : `Block their fix: ${esc(e.top.f.full)}`}</b><small>${esc(dcName(e.lid))}</small></span><span class="v">${dcPct(e.gain)}</span></a></li>`).join("")}</ol>`;
  h += E.map((e, k) => e.kind === "late" ? dcLateCard(e, k) : dcBlockCard(e, k)).join("");
  if(A.C.length) h += `<details class="glass dcchk"${E.length ? "" : " open"}><summary>Checked, no edge (${A.C.length})</summary><ul>${A.C.slice(0, 40).map(c => `<li><b>${esc(dcName(c.lid))}</b><span>${esc(c.t)}</span></li>`).join("")}</ul></details>`;
  else if(!E.length) h += `<div class="glass ccempty">No questionable starters on either side of your matchups. When one shows up, this page checks whether you can still pivot or take your opponent's fix.</div>`;
  return h;
}
document.addEventListener("click", e => { const a = e.target.closest(".dcledger a[href^='#dc-e']"); if(!a) return; const t = document.querySelector(a.getAttribute("href")); if(!t) return;
  e.preventDefault(); t.scrollIntoView({block: "start", behavior: reduceMotion() ? "auto" : "smooth"}); });

/* ---------- where it lives ---------- */
{ const g = CC_TOOLS.find(c => c[0] === "Game day"); if(g && !g[1].some(t => t[0] === "datacenter")) g[1].splice(1, 0, ["datacenter", "Data Center", "dc", "#46E6F5", {go: "datacenter"}, 1]); }
{ const st = WSTAGES.find(s => s.id === "set"); if(st && !st.tools.includes("datacenter")) st.tools.unshift("datacenter"); }
WTOOL.datacenter = {d: "Edges you can still act on", what: "Checks every matchup for moves other apps don't show: a questionable starter whose pivot locks before his news, or an opponent hole you can close first. Only edges worth +0.5% win chance or more make the page.",
  when: "Thursday through Sunday, before lineups lock.", steps: ["Read the top edge", "Make the move in Sleeper", "Check back after Friday's injury reports"], min: 2};
JUMPS.unshift({k: "datacenter", icon: "dc", label: "Data Center", detail: "Edges you can still act on", words: "data center datacenter late swap pivot inactive inactives questionable doubtful block opponent free agent advanced analytics", run: () => go("datacenter")});
if(typeof RELATED !== "undefined"){ RELATED.datacenter = ["fix", "matchups", "waivers"]; if(RELATED.fix && !RELATED.fix.includes("datacenter")) RELATED.fix.push("datacenter"); }
if(typeof TOOL_ORDER !== "undefined" && !TOOL_ORDER.includes("datacenter")){ const k = TOOL_ORDER.indexOf("live"); TOOL_ORDER.splice(k < 0 ? 1 : k + 1, 0, "datacenter"); }
{ const base = toolStatus; toolStatus = function(id){ if(id !== "datacenter") return base(id);
    try{ if(!(S.raw || []).length) return {t: "Edges you can still act on"}; const A = dcHint(); return {t: A.E.length ? `${A.E.length} edge${A.E.length === 1 ? "" : "s"} · ${dcPct(A.E.reduce((s, e) => s + e.gain, 0))}` : `Checked ${A.n}, nothing cleared the bar`}; }catch(_){ return {t: "Edges you can still act on"}; } }; }
{ const base = interpret;
  interpret = function(raw){ const I = base(raw), low = raw.toLowerCase();
    if(/\b(data center|edges? (this week|right now|to act on)|late[- ]swap|pivot|inactives?|block (a |the )?(claim|pickup)|opponent'?s? (hole|fix))\b/.test(low) && !/scoring edge/.test(low)){
      const j = JUMPS.find(z => z.k === "datacenter"); I.list = I.list.filter(z => z.label !== j.label); I.list.unshift({icon: j.icon, label: j.label, detail: j.detail, run: j.run, score: 999}); }
    return I; }; }
// ?go=datacenter (this file loads after ui20.js reads the link, so it picks its own view up)
{ const qs = new URLSearchParams(typeof FFU_QS === "string" ? FFU_QS : location.search); if(qs.get("go") === "datacenter" && typeof ffuGoTo === "function") ffuGoTo("datacenter"); }
