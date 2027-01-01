/* =====================================================================
   Your leagues on Home (Dec 2, 2026)
   Every league in one panel that never drags the page down: about ten rows show, the rest scroll
   inside the panel. Sort and filter it any way you like (needs a move, Sleeper order, next lock,
   playoff odds, win-now, future, record, age, A–Z).
   Leagues fall into three lanes from the season sims: Contending, In the middle (push / retool / sell)
   and Rebuilding. The middle is where the decision is hardest and a move matters most, so for those
   teams the panel answers two questions right on the row:
   - Which specific move makes sense right now (the first trade: the catalyst that commits a direction),
     with the other path for comparison.
   - Which of your players decide it: the trade capital. Sell-high pieces contenders in that league
     actually need (selling them commits to the future), spend pieces you can move without hurting this
     week's lineup (spending them commits to now), and the deciding piece between the two.
   Sims and trade searches run in the background, one league at a time, middle teams first.
   ===================================================================== */
const LANE = {
  contend:{label:"Contending", short:"Contend", col:"#4BE3A0"},
  middle: {label:"Undecided", short:"Undecided", col:"#FFC15C"},   // "in the middle": 20–60% playoff odds, no clear lane yet
  rebuild:{label:"Rebuilding", short:"Rebuild", col:"#A08CFF"},
  // a league whose season sim hasn't finished yet: no lane until it has one, so the lane counts never jump around
  pending:{label:"Simulating", short:"…", col:"#7880AE"}
};
const LG_SORTS = [["move","Needs a move"],["sleeper","Sleeper order"],["next","Next lock"],["odds","Playoff odds"],["now","Win-now rank"],["fut","Future rank"],["rec","Record"],["age","Youngest"],["az","A–Z"]];
const LG_NOTE = {
  move:"Undecided teams first, the ones where one trade changes the most at the top.",
  sleeper:"Same order as your league list in the Sleeper app.",
  next:"Teams with a lineup decision first, by when it locks.",
  odds:"Playoff odds from 1,000 simulated seasons per league.",
  now:"Win-now rank: your best lineup's value against the rest of that league.",
  fut:"Future rank: young talent, age curves and picks against the rest of that league.",
  rec:"Best record first, ties broken by points scored.",
  age:"Value-weighted roster age, youngest first.",
  az:""};
const LGP = {
  sort(){ const s = store.get("lgSort", "move"); return LG_SORTS.some(x => x[0] === s) ? s : "move"; },
  filt: "all", open: new Set(), cache: new Map(), queued: false, kicked: false
};
let SPXH = "";   // the contend-to-rebuild scale (src/spectrum.js), when it has teams
const LG_ROWS = 10;   // rows visible before the panel scrolls

// three lanes from the eight sim directions (or the three-way team direction before the sims finish)
function laneOf(x, me){
  if(me) return BUYERS.has(me.dir) && me.dir !== "push" ? "contend" : LIMBO.has(me.dir) ? "middle" : "rebuild";
  if(!S.dirError && (S.dirLoading || !S.dir)) return "pending";   // sims queued or running: Home always starts them
  return x.dir === "contend" ? "contend" : x.dir === "rebuild" ? "rebuild" : "middle";
}
const lgSim = id => S.dir && S.dir.leagues && S.dir.leagues[id] || null;
const lgNames = arr => arr.map(a => a.name.replace(" (via trade)", "")).join(" + ");

// the players that decide which way a team goes, priced against what this league's buyers need
function lgPieces(x){
  const b = x.b; if(!b || !b.me || !b.me.pl) return null;
  const L = lgSim(x.id), key = (L ? "s" : "b") + (S.loadedAt ? +S.loadedAt : 0) + ":" + (S.bp ? S.bp.length : 0);
  const hit = LGP.cache.get(x.id); if(hit && hit.key === key + (SIG.data ? "m" : "")) return hit.val;
  const me = b.me, lg = b.lg, cache = L ? L.cache : {};
  const roster = me.roster || {}, ids = L ? L.me.ids : (roster.players || []).filter(p => !(roster.taxi || []).includes(p));
  const lu = L ? {pts:L.me.proj, starters:L.me.starters} : lineupPts(lg, ids, cache);
  const buyers = L ? L.teams.filter(t => t !== L.me && (BUYERS.has(t.dir) || t.odds.po >= 0.35)) : [];
  const byV = me.pl.slice().sort((a, c) => (c.v || 0) - (a.v || 0)), top2 = new Set(byV.slice(0, 2).map(p => p.id));
  const sell = [], spend = [];
  for(const p of me.pl){
    if((p.v || 0) < 150) continue;
    const st = lu.starters.has(p.id), old = isVet(p), young = !!isYoung(p);
    if((p.r || 0) >= 700 && old){
      let need = 0, best = null;
      for(const t of buyers){ const g = lineupPts(lg, t.ids.concat(p.id), cache).pts - t.proj; if(g >= 1){ need++; if(!best || g > best.g) best = {name:t.bp.name, g}; } }
      // the market decides the label: rising vets are the ones to sell now; a vet whose price just dropped is a hold
      const sig = mktSig(p, lg);
      if(!L || need) sell.push({id:p.id, name:p.name, pos:p.pos, age:p.age, v:p.v, st, need, best, old, sig,
        score:(p.v || 0) * (1 + 0.2 * need) * (sig.dir === "up" ? 1.25 : sig.dir === "down" ? 0.7 : 1)});
    }
    if(!st && !top2.has(p.id) && (p.v || 0) >= 300 && !(old && (p.r || 0) >= 700))
      spend.push({id:p.id, name:p.name, pos:p.pos, age:p.age, v:p.v, young, score:(p.v || 0) * (young ? 1.1 : 1)});
  }
  for(const k of (me.picks || []).filter(k => k.round <= 2 && k.val > 0))
    spend.push({id:"pk" + k.season + k.round + k.orig, name:pickLabel(k), pos:"PICK", v:k.val, pick:true, score:k.val});
  sell.sort((a, c) => c.score - a.score); spend.sort((a, c) => c.score - a.score);
  const key1 = byV[0] ? {id:byV[0].id, name:byV[0].name, pos:byV[0].pos, age:byV[0].age, v:byV[0].v, young:!!isYoung(byV[0]), old:isVet(byV[0])} : null;
  const val = {sell:sell.slice(0, 3), spend:spend.slice(0, 3), key:key1};
  if(SIG.data) logLabels(lg, val.sell);   // back end only: graded later to check the labels were right
  LGP.cache.set(x.id, {key:key + (SIG.data ? "m" : ""), val});
  return val;
}

// the piece the decision turns on: what you'd spend to push, or what you'd sell to retool
function lgDecider(lane, me, P, cat){
  // once the first trade is known, the deciding piece is the main thing you'd move in it
  if(cat && cat.ev){ const g = cat.ev.give.slice().sort((a, c) => (c.v || 0) - (a.v || 0))[0];
    if(g){ const m = P && P.sell.concat(P.spend).find(p => p.id === g.id || p.name === g.name) || {};
      return {...m, id:g.id, name:g.name, pos:g.pos, age:g.age, v:g.v, why:cat.mode === "buy" ? "spend" : "sell"}; } }
  if(!P) return null;
  const buy = me ? DIR[me.dir].mode === "buy" : false;
  if(lane === "middle") return buy ? (P.spend[0] ? {...P.spend[0], why:"spend"} : null) : (P.sell[0] ? {...P.sell[0], why:"sell"} : P.spend[0] ? {...P.spend[0], why:"spend"} : null);
  if(lane === "contend") return P.spend[0] ? {...P.spend[0], why:"spend"} : null;
  return P.sell[0] ? {...P.sell[0], why:"sell"} : null;
}

// the first trade: the best realistic move on the recommended path, and the best on the other path
function lgCatalyst(L){
  const D = L && L.detail; if(!D || D.error) return null;
  const pathFirst = D.primary === "sell" ? D.sell : D.buy, other = D.primary === "sell" ? D.buy : D.sell;
  const best = list => list[0] || null;   // already ranked by expected title equity (gain × accept odds), as the self-checks see them
  return {mode:D.primary, ev:best(pathFirst), alt:best(other), altMode:D.primary === "sell" ? "buy" : "sell"};
}
// Dec 2 presentation rule: the trade, who and why them, one result per side, and a plain likelihood. Nothing else.
function lgEvText(ev, mode, L){
  if(!ev) return null;
  const you = L ? youResult(L, ev) : "", them = ev.eqTh ? themResult(ev) : "";
  return {what:mode === "buy" ? `Get ${lgNames(ev.get)} for ${lgNames(ev.give)}` : `Sell ${lgNames(ev.give)} for ${lgNames(ev.get)}`,
    who:ev.them.bp.name, why:ev.whyThem || "", you, them, ww:!!(ev.eqTh && winWin(ev)), likely:likely(ev.acc)};
}

// background work: season sims once, then trade searches one league at a time (middle teams first)
function lgWork(){
  if(!S.results.length) return;
  if(currentView() !== "home" && !S.dir) return;   // off Home (the side column's First moves) only once the sims exist
  if(!SIG.p) loadSignals();
  if(!MGP.p && S.bp) loadPartners();
  // how each league-mate trades shapes who to ask: wait for it briefly (it re-renders when it lands)
  if(MGP.p && !MGP.done && Date.now() - MGP.t0 < 4000){ setTimeout(lgWork, 600); return; }
  if(!S.dir){
    if(!LGP.kicked && S.bp && !S.bpLoading && !S.dirLoading && !S.dirError){ LGP.kicked = true; setTimeout(() => { if(!S.dir && !S.dirLoading) loadDirection(); }, 150); }   // Dec 19: was 1.2 s; the sims now pause while you scroll, so no need to hold them back
    return;
  }
  if(LGP.queued) return;
  const all = Object.values(S.dir.leagues).filter(L => L.me && !L.detail && !L.detailBusy && tradeWin(L.lg).open);
  const want = id => LGP.open.has(id) ? 0 : LIMBO.has((S.dir.leagues[id].me || {}).dir) ? 1 : 9;
  const next = all.filter(L => want(L.lg.league_id) < 9).sort((a, c) => want(a.lg.league_id) - want(c.lg.league_id))[0];
  if(!next) return;
  LGP.queued = true; next.detailBusy = true;
  const run = () => { try{ next.detail = buildDetail(next); }catch(e){ next.detail = {error:e.message || String(e)}; }
    next.detailBusy = false; LGP.queued = false; if(currentView() === "home") render(); else try{ ccSync(); }catch(e){} };
  uiIdle().then(() => (window.requestIdleCallback || ((f) => setTimeout(f, 60)))(run, {timeout:1500}));
}

function lgRows(){
  const locks = lockMap();
  return teamList().map(x => {
    const L = lgSim(x.id), me = L && L.me, f = teamFacts(x), lane = laneOf(x, me);
    const tw = typeof tradeWin === "function" ? tradeWin(lgOf(x.id)) : {open:true};
    const lev = me ? (me.sens != null ? Math.max(0, me.sens - me.odds.po) : 0) + (0.3 - Math.abs(me.odds.po - 0.4)) : (x.dir === "none" ? 0.1 : 0);
    return {x, L, me, f, lane, tw, lev, lock:locks[x.id] || null};
  });
}
function lgSortRows(rows, s){
  const nul = (v, big) => v == null ? big : v, byName = (a, c) => a.x.name.localeCompare(c.x.name);
  const laneW = {middle:0, contend:1, rebuild:2, pending:3};
  const sorters = {
    move:(a, c) => (a.tw.open ? 0 : 1) - (c.tw.open ? 0 : 1) || laneW[a.lane] - laneW[c.lane] || c.lev - a.lev || nul(a.f.now, 99) - nul(c.f.now, 99) || byName(a, c),
    sleeper:(a, c) => typeof slpCmp === "function" ? slpCmp(a.x.id, c.x.id) : 0,
    next:(a, c) => ((a.lock || {k:{ts:9e15}}).k.ts - (c.lock || {k:{ts:9e15}}).k.ts) || byName(a, c),
    odds:(a, c) => nul(c.f.po, -1) - nul(a.f.po, -1) || byName(a, c),
    now:(a, c) => nul(a.f.now, 99) - nul(c.f.now, 99) || byName(a, c),
    fut:(a, c) => nul(a.f.fut, 99) - nul(c.f.fut, 99) || byName(a, c),
    rec:(a, c) => c.f.wp - a.f.wp || c.f.pf - a.f.pf,
    age:(a, c) => nul(a.f.age, 99) - nul(c.f.age, 99),
    az:byName};
  return rows.sort(sorters[s] || sorters.move);
}

function lgChip(p, kind){
  const sig = p.sig, dip = sig && sig.dir === "down";
  const lab = {sell:sigLabel(sig), spend:"Spend", key:"Cornerstone", decide:p.why === "sell" ? (dip ? "Deciding piece · sell (dipped)" : "Deciding piece · sell") : "Deciding piece · spend"}[kind];
  const sub = p.pos === "PICK" ? "pick" : `${p.pos}${p.age ? " · " + Math.floor(p.age) : ""}${sig && sig.short ? " · " + sig.short : ""}`;
  const evid = sig && sig.ev.length ? ` Market: ${sig.ev.join(", ")}.` : sig ? " Market: price steady over 30 days." : "";
  const tip = (kind === "sell" ? (p.need ? `${p.need} team${p.need > 1 ? "s" : ""} playing for this season would start him${p.best ? `, ${p.best.name} the most (+${p.best.g.toFixed(1)} pts/wk)` : ""}. ${dip ? "His price just dropped, so selling now sells low: hold unless you're rebuilding." : "Selling him commits this team to the future."}` : "An aging starter whose value fades: the main chip if you sell.")
    : kind === "spend" ? `Not in your best lineup, so moving him costs you nothing this week. Spending him (with others) buys a starter.`
    : kind === "decide" ? (p.why === "sell" ? "The sale that commits this team to next year. Price it first." : "The piece you'd pay with to push this year. Shop it first.")
    : p.young ? "Your most valuable player, and young: build around him either way." : "Your most valuable player, and he's aging: the biggest chip if you sell.") + evid;
  return `<span class="lgchip k-${kind}${dip ? " k-dip" : ""}" title="${esc(tip)}"><em>${lab}</em><b>${esc(p.name.replace(" (via trade)", ""))}</b><small>${esc(sub)}</small></span>`;
}

// one row: always shows lane, the numbers, and (for middle teams) the move and the pieces that decide it
function lgRowHTML(R, s){
  const {x, L, me, f, lane, tw} = R, id = x.id, open = LGP.open.has(id), ln = LANE[lane];
  const P = lgPieces(x), cat = lgCatalyst(L), dec = lgDecider(lane, me, P, tw.open ? cat : null);
  const sn = !me && lgSnap(id), dirLab = me ? DIR[me.dir].short : sn ? (DIR[sn.dir] ? DIR[sn.dir].short : ({contend:"Contend", rebuild:"Rebuild", middle:"Undecided"})[sn.lane] || "") : lane === "pending" ? "" : ({contend:"Contend", rebuild:"Rebuild", middle:"Undecided"})[lane] || "";
  const pri = s === "now" || s === "fut" || (s === "ffu" && R.fs) ? s : "odds";   // the one stat phones show
  const stat = (k, v, lab) => `<span class="lgst${s === k ? " on" : ""}${pri === k ? " pri" : ""}"><b>${v}</b><small>${lab}</small></span>`;
  // Dec 21: the next lineup lock reads like a random date on Home, so it shows only when sorting by it, and says what it is
  const lockTxt = R.lock && s === "next" ? `<span class="lglock k-${R.lock.kind}">Locks ${esc(kickLabel(R.lock.k))}</span>` : "";
  // the league's Sleeper picture, and the team's own picture when it has a custom one (not just your profile picture)
  const lav = typeof jdAvOr === "function" ? jdAvOr(id) : null, tav = lav && (x.b ? x.b.me.tav : R.tav) || null;
  const meta = [x.r.bestBall ? "Best ball" : x.rec, ({0:"Redraft", 1:"Keeper", 2:"Dynasty"})[(x.r.league.settings || {}).type] || "", (x.r.league.roster_positions || []).includes("SUPER_FLEX") ? "SF" : "1QB"].filter(Boolean).join(" · ");
  // the insight line: what to do next
  let ins = "";
  if(lane === "pending") ins = `<span class="lgins mute">Simulating the season…</span>`;
  else if(!tw.open) ins = `<span class="lgins mute">Trades closed${tw.why ? ` · ${esc(tw.why.replace(/\.$/, ""))}` : ""}</span>`;
  else if(lane === "middle"){
    const ev = cat && cat.ev, t = ev && lgEvText(ev, cat.mode, L);
    if(t){ const core = cat.mode === "buy" ? `Buy ${lgNames(ev.get)}` : `Sell ${lgNames(ev.give)}`;
      ins = `<span class="lgins"><i class="lgarrow" aria-hidden="true"></i><b>First move:</b> ${esc(core)}${t.you ? ` <span class="lgg">${esc(t.you)}</span>` : ""}</span>`; }
    else if(L && L.detailBusy) ins = `<span class="lgins mute"><i class="lgspin" aria-hidden="true"></i>Testing trades against ${L.N - 1} league-mates…</span>`;
    else if(L && L.detail && !cat) ins = `<span class="lgins mute">No clean trade at a fair price yet: hold your deciding piece</span>`;
    else if(dec) ins = `<span class="lgins"><i class="lgarrow" aria-hidden="true"></i><b>Deciding piece:</b> ${esc(dec.name.replace(" (via trade)", ""))} <span class="lgg">${dec.why === "sell" ? "sell to retool" : "spend to push"}</span></span>`;
    else ins = `<span class="lgins mute">${S.dirLoading ? "Simulating the season…" : "Pick a lane: contend or rebuild"}</span>`;
  } else if(lane === "contend" && me && cat && cat.ev && cat.mode === "buy"){
    const t = lgEvText(cat.ev, "buy", L);
    ins = `<span class="lgins"><i class="lgarrow" aria-hidden="true"></i><b>First move:</b> Buy ${esc(lgNames(cat.ev.get))}${t.you ? ` <span class="lgg">${esc(t.you)}</span>` : ""}</span>`;
  } else if(lane === "contend" && me && x.b){
    const g = x.b.me.grades || {}, w = ["QB","RB","WR","TE"].slice().sort((a, c) => (x.b.me.posRank[c] || 0) - (x.b.me.posRank[a] || 0))[0];
    ins = `<span class="lgins mute">Weak spot ${w}${g[w] ? ` (${g[w]})` : ""}${dec ? ` · pay with ${esc(dec.name.replace(" (via trade)", ""))}` : ""}</span>`;
  } else if(lane === "rebuild" && dec) ins = `<span class="lgins mute">Top sell chip: ${esc(dec.name)}${dec.need ? ` · ${dec.need} contender${dec.need > 1 ? "s" : ""} need him` : ""}</span>`;
  let h = `<div class="lgrow l-${lane}${open ? " open" : ""}${x.alert ? " al-" + x.alert : ""}" style="--lc:${ln.col}">
    <button class="lghead" data-lgx="${id}" aria-expanded="${open}" aria-controls="lgx-${id}">
      <span class="lgdot" aria-hidden="true"></span>
      <span class="lgt${lav ? " ic" : ""}">${lav ? `<span class="lgic" aria-hidden="true"><img class="lgli" src="${esc(lav)}" alt="" loading="lazy" onerror="this.onerror=null;this.src=SLP_DEF_AV">${tav ? `<img class="lgti" src="${esc(tav)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>` : ""}<span class="lgnm">${esc(x.name)}${x.alert === "crit" ? `<span class="lgfix" title="A starter can't play this week" aria-label="Needs a lineup fix"><svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M5 3h2v18H5zM8 4h10l-2.5 4L18 12H8z"/></svg></span>` : ""}</span><span class="lgmt">${dirLab && s !== "pk" ? `<em class="lgdir">${esc(dirLab)}</em>` : ""}${esc(s === "pk" ? pkMeta(R) : meta)}${lockTxt ? " · " : ""}${lockTxt}</span></span>
      <span class="lgstats${s === "pk" ? " pks" : ""}">${s === "pk" ? pkCells(R) : `${R.fs && typeof ffuTitle === "function" ? stat("ffu", R.fs.sc, "FFU").replace(' class="lgst', ` title="${esc(ffuTitle(R.fs))}" class="lgst`).replace("</small></span>", `</small><i class="lgmeter ffm" style="--p:${R.fs.sc}%;--g:${ffuGrad(R.fs, "90deg")}"></i></span>`) : ""}${f.po == null && R.sp && R.sp.po && R.sp.sd ? stat("odds", ord(R.sp.sd.k), `of ${R.sp.sd.N}`).replace(' class="lgst', ` title="Regular-season finish${R.sp.sd.inPO ? ", made the playoffs" : ""}" class="lgst${s === "rec" && s !== "odds" ? " on" : ""}`).replace("</small></span>", `</small><i class="lgmeter${R.sp.sd.inPO ? " po" : ""}" style="--p:${Math.round(100*(R.sp.sd.N - R.sp.sd.k + 1)/R.sp.sd.N)}%"></i></span>`) : stat("odds", f.po != null ? pct(f.po) : lane === "pending" || S.dirLoading ? "" : "–", "playoffs").replace("</small></span>", `</small><i class="lgmeter${f.po == null && (lane === "pending" || S.dirLoading) ? " wait" : ""}" style="--p:${f.po != null ? Math.round(f.po * 100) : 0}%"></i></span>`)}${stat("now", f.now ? ord(f.now) : "…", "now")}${stat("fut", f.fut ? ord(f.fut) : "…", "future")}`}</span>
      <span class="lgpill" title="${esc(me ? DIR[me.dir].line : "")}">${esc(dirLab)}</span>
      <span class="lgchev" aria-hidden="true"></span>
    </button>`;
  if(open) h += lgDetailHTML(R, P, dec, cat);
  return h + `</div>`;
}

function lgDetailHTML(R, P, dec, cat){
  const {x, L, me, lane, tw} = R, id = x.id;
  let h = `<div class="lgx" id="lgx-${id}">`;
  if(me) h += `<p class="lgverdict"><b style="color:${LANE[lane].col}">${esc(DIR[me.dir].label)}</b> · ${esc(confidence(me))}. ${esc(headline(L, me))}</p>`;   // one sentence, the deciding fact
  else if(S.dirLoading) h += `<p class="lgverdict mute">Simulating the rest of the season for every league…</p>`;
  else h += `<p class="lgverdict">${x.dir === "none" ? "No lane set yet." : `Lane: ${DIR3[x.dir]}.`} Win-now ${x.b ? ord(x.b.me.nowRank) : "–"}, future ${x.b ? ord(x.b.me.futRank) : "–"} of ${x.b ? x.b.N : "–"}.</p>`;
  if(tw.open && L){
    if(cat && (cat.ev || cat.alt)){
      const row = (ev, mode, main) => { const t = lgEvText(ev, mode, L); if(!t) return "";
        const cb = ev.give.concat(ev.get).every(a => a.cb) ? `<button class="lgbtn" data-cbt='${esc(JSON.stringify({lid:id, give:ev.give.map(a => ({id:a.id, name:a.name.replace(" (via trade)", "")})), get:ev.get.map(a => ({id:a.id, name:a.name.replace(" (via trade)", "")}))}))}'>Check it</button>` : "";
        const res = [t.you && `You: ${t.you}`, t.them && `Them: ${t.them}`].filter(Boolean).join(" · ");
        return `<div class="lgmove${main ? " main" : ""}"><span class="lgml">${main ? "First move" : "Other path"} · ${mode === "buy" ? "buy" : "sell"}${t.ww ? ` · <em class="lgww">win-win</em>` : ""}<em class="lglk">${esc(t.likely)}</em></span><b>${esc(t.what)}</b><span class="lgmm">With ${esc(t.who)}${t.why ? ` · ${esc(t.why)}` : ""}</span>${res ? `<span class="lgmm lgres">${esc(res)}</span>` : ""}${cb}</div>`; };
      h += `<div class="lgmoves">${row(cat.ev, cat.mode, true)}${row(cat.alt, cat.altMode, false)}</div>`;
    } else if(L.detailBusy || !L.detail) h += `<p class="lgverdict mute"><i class="lgspin" aria-hidden="true"></i>Testing trades against ${L.N - 1} league-mates…</p>`;
    else if(L.detail && L.detail.error) h += `<p class="lgverdict mute">${esc(L.detail.error)}</p>`;
    else h += `<p class="lgverdict mute">No clean trade at a fair price in this league right now.</p>`;
  }
  if(P){
    const chips = [];
    // only the pieces for the path you're on (spend chips when buying, sell chips when selling), then your cornerstone
    const buying = cat ? cat.mode === "buy" : me ? DIR[me.dir].mode === "buy" : false;
    if(dec) chips.push(lgChip(dec, "decide"));
    for(const p of (buying ? P.spend : P.sell).slice(0, 2)) if(!dec || p.id !== dec.id) chips.push(lgChip(p, buying ? "spend" : "sell"));
    if(P.key && !chips.some(c => c.includes(esc(P.key.name)))) chips.push(lgChip(P.key, "key"));
    if(chips.length) h += `<div class="lgcap"><span class="lgml">Trade capital</span><div class="lgchips">${chips.slice(0, 4).join("")}</div></div>`;
  }
  h += `<div class="lgacts"><button class="lgbtn pri" data-team="${id}">Full plan and offers</button><button class="lgbtn" data-go="optimizer">Trade optimizer</button><a class="lgbtn" href="${leagueLink(id)}" target="_blank" rel="noopener">Sleeper ↗</a></div>`;
  return h + `</div>`;
}

// one overall number across the direction build's phases (schedules, then the season sims), kept live by renderStatus
function lgSimFrac(){
  const ph = S.dirPhase || "", p = S.dirProgress || 0;
  return /^Building/.test(ph) ? (S.bpProgress || 0)*.4 : /^Reading/.test(ph) ? .4 : /^Loading every/.test(ph) ? .4 + p*.3 : /^Simulating/.test(ph) ? .7 + p*.3 : 0;
}
// words, not a percent: the orbit glyph and the thin trace under the words carry the progress
function lgSimText(){
  const ph = S.dirPhase || "";
  return /^Building/.test(ph) ? "Scoring every roster" : /^Reading/.test(ph) ? "Reading league trades" : /^Loading every/.test(ph) ? "Plotting schedules" : "Running season sims";
}
{ const _rs = renderStatus; renderStatus = function(){ _rs.apply(this, arguments); const el = $("lgstatus"); if(el && S.dirLoading){ const t = lgSimText(); el.style.setProperty("--p", lgSimFrac().toFixed(3)); if(el.lastChild && el.lastChild.nodeType === 3){ if(el.lastChild.nodeValue !== t) el.lastChild.nodeValue = t; } } }; }

// the side menu counts every league; pre-draft ones have no team to plan yet, so say why the numbers differ
const lgPreDraft = () => (S.results || []).filter(r => r.roster && r.league && r.league.status === "pre_draft").length;

function leaguesHTML(){
  if(!S.results.length) return "";
  setTimeout(lgWork, 0);
  const s = LGP.sort(), all = lgRows();
  if(!all.length) return "";
  const n = {all:all.length, contend:0, middle:0, rebuild:0, pending:0, issues:0};
  for(const R of all){ n[R.lane]++; if(R.x.alert) n.issues++; }
  const test = {all:() => true, contend:R => R.lane === "contend", middle:R => R.lane === "middle", rebuild:R => R.lane === "rebuild", issues:R => !!R.x.alert};
  if(!test[LGP.filt] || (LGP.filt !== "all" && !n[LGP.filt]) || (n.pending && ["contend", "middle", "rebuild"].includes(LGP.filt))) LGP.filt = "all";
  const inLane = all.filter(test[LGP.filt]), rows = lgSortRows(s === "pk" ? inLane.filter(pkPass) : inLane, s);
  const laneK = k => k === "contend" || k === "middle" || k === "rebuild", wait = n.pending > 0;
  const status = S.dirLoading || n.pending ? `<span class="lgstatus" id="lgstatus" style="--p:${lgSimFrac().toFixed(3)}"><i class="lgspin" aria-hidden="true"></i>${lgSimText()}</span>`
    : S.dir ? (() => { const busy = Object.values(S.dir.leagues).some(L => L.detailBusy); return busy ? `<span class="lgstatus"><i class="lgspin" aria-hidden="true"></i>Finding first moves</span>` : ""; })() : "";
  const more = rows.length > LG_ROWS;
  return `<section class="lgpanel glass" id="myleagues" aria-label="Your leagues">
    <div class="lghd"><div class="lgtt"><h2 class="h2 lgtitle">Your leagues</h2><span class="lgcount" title="${all.length} leagues with a team${lgPreDraft() ? `, plus ${lgPreDraft()} not drafted yet` : ""}"><b>${all.length}</b><small>league${all.length === 1 ? "" : "s"}</small></span>${typeof spxHTML === "function" ? "" : wait ? "" : status}</div></div>
    ${typeof spxHTML === "function" && (SPXH = spxHTML(all, n, status, wait)) ? SPXH : wait ? `<div class="lgwaitrow">${status}</div>` : `<div class="lglanes" role="group" aria-label="Filter by lane">${["contend", "middle", "rebuild"].filter(k => n[k]).map(k => `<button class="lglane${LGP.filt === k ? " on" : ""}" data-lgf="${LGP.filt === k ? "all" : k}" style="--lc:${LANE[k].col};flex:${Math.max(n[k], all.length * .28)}" aria-pressed="${LGP.filt === k}" title="${LGP.filt === k ? "Show all leagues" : `Show only ${LANE[k].label.toLowerCase()}`}"><b>${n[k]}</b><span>${k === "contend" ? "Contending" : k === "middle" ? "Undecided" : "Rebuilding"}</span></button>`).join("")}</div>`}
    <div class="lgtools">${s === "pk" ? pkBar(inLane) : ""}${LGP.filt !== "all" ? `<button class="lgclear" data-lgf="all"><u>✕ Show all ${all.length}</u></button>` : s === "pk" ? "" : `<span class="lghint">${wait ? "" : SPXH ? "Tap to filter" : "Tap a lane to filter"}</span>`}${typeof lgSortBtn === "function" ? lgSortBtn(s) : `<span class="lgsort">${chipSelect("Sort", "lgsort", LG_SORTS, s)}</span>`}</div>
    <div class="lgbox${more ? " more" : ""}${more && LGP.all ? " all" : ""}" id="lgbox" style="--rows:${LG_ROWS}" tabindex="0" aria-label="League list${more ? `, ${rows.length} leagues, scroll for more` : ""}">
      ${rows.map(R => lgRowHTML(R, s)).join("") || `<div class="empty" style="margin:0">No leagues in this group.</div>`}
    </div>
    ${more ? `<button class="lgfoot" data-lgmore aria-expanded="${!!LGP.all}">${LGP.all ? "Show fewer" : `Show all ${rows.length}`}</button>` : ""}
  </section>`;
}

document.addEventListener("click", e => {
  const x = e.target.closest("[data-lgx]");
  if(x){ const id = x.dataset.lgx; LGP.open.has(id) ? LGP.open.delete(id) : LGP.open.add(id); render(); if(LGP.open.has(id)) setTimeout(lgWork, 0); return; }
  const f = e.target.closest("[data-lgf]");
  if(f){ LGP.filt = f.dataset.lgf; render(); const b = $("lgbox"); if(b) b.scrollTop = 0; return; }
  const m = e.target.closest("[data-lgmore]");
  if(m){ LGP.all = !LGP.all; render(); if(!LGP.all){ const p = $("myleagues"); if(p) p.scrollIntoView({block:"start", behavior:"smooth"}); } return; }
  const s = e.target.closest("[data-lgsort]");
  if(s){ store.set("lgSort", s.dataset.lgsort); render(); const b = $("lgbox"); if(b) b.scrollTop = 0; return; }
});
// the list keeps its own scroll position when the page re-renders around it
{ const _render = render; render = function(){ const b = $("lgbox"), st = b ? b.scrollTop : 0; _render(); const n = $("lgbox"); if(n && st && n.scrollTop !== st) n.scrollTop = st; }; }

// on the Week Path home, right after Today's games
{ const base = viewHomeWeek; viewHomeWeek = function(){ const h = base(), i = h.indexOf('<nav class="wpath"'); const L = leaguesHTML();
    if(!L) return h; const j = h.indexOf('<section class="wlearn"'), at = j >= 0 && j < i ? j : i; return at >= 0 ? h.slice(0, at) + L + h.slice(at) : h + L; }; }
// other home layouts get it too, in place of the old long team list
if(typeof teamsSectionHTML === "function"){ const base = teamsSectionHTML; teamsSectionHTML = function(locks){ return S.results.length ? leaguesHTML() : base(locks); }; }

/* ---------- Dec 19: lanes show instantly on open ----------
   The season sims take a while after every open. The last finished result (lane, direction, playoff odds per league) is
   saved on this device, and Home shows it while the fresh sims run, then swaps in the new numbers. Only used for the same
   account and NFL week, and for up to 3 days. */
function lgSnap(id){
  if(S.dir) return null;
  const z = LGSNAP.get(); return z && z.L[id] ? {lane: z.L[id][0], dir: z.L[id][1], po: z.L[id][2]} : null;
}
const LGSNAP = {
  v: undefined,
  get(){ if(this.v !== undefined) return this.v;
    const z = store.get("laneSnap", null);
    this.v = z && z.u === S.username && z.wk === S.week && Date.now() - z.at < 3*864e5 && z.L ? z : null; return this.v; },
  save(){ if(!S.dir || !S.dir.leagues || !S.bp) return; const L = {};
    for(const R of lgRows()){ if(R.lane === "pending") continue;
      L[R.x.id] = [R.lane, R.me && R.me.dir || null, R.f.po != null ? Math.round(R.f.po * 1000) / 1000 : null]; }
    if(Object.keys(L).length){ store.set("laneSnap", {u: S.username, wk: S.week, at: Date.now(), L}); this.v = undefined; } }
};
{ const _lo = laneOf; laneOf = function(x, me){ const r = _lo(x, me); if(r === "pending"){ const s = lgSnap(x.id); if(s) return s.lane; } return r; }; }
{ const _tf = teamFacts; teamFacts = function(x){ const f = _tf(x); if(f.po == null){ const s = lgSnap(x.id); if(s) f.po = s.po; } return f; }; }
{ const _ld = loadDirection; loadDirection = async function(){ const r = await _ld.apply(this, arguments); try{ LGSNAP.save(); }catch(e){} return r; }; }
