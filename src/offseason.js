/* =====================================================================
   Off Season (Dec 23, 2026), from Elijah: a mostly passive dashboard that opens after week 17 and holds what a
   dynasty manager needs for the offseason in one place: a rookie pick tracker, trade targets for each team,
   dues and rookie draft dates, and every team's positions of need.
   - A team moves in the moment its season ends (Dec 28): it missed the playoffs, lost its playoff game, or its league
     finished. Teams still alive wait at the top of the page. Everything closes when the next season kicks off.
     "?offseason" in the address opens it early (on this device, for a look before then).
   - Nothing here uses the season sims: once Sleeper marks a league complete they have nothing to play out.
   - Draft order: the order Sleeper has once a commissioner sets it. Until then, teams that missed the playoffs
     by max points for (fewest first), then playoff teams in reverse order of finish.
   - A league renewed for the new season is followed to its new Sleeper league (rosters, trades, draft).
   - Your entries are saved per league under last season's league id: "off:<id>" (dates, notes, picks, saved targets) and
     "mny:<id>" (buy-in and paid), the same record the Money section uses. Both sync with your account.
   ===================================================================== */
VIEWS.add("offseason");
NI.offseason = `<path d="M12 3.2v17.6M4.4 7.6l15.2 8.8M19.6 7.6L4.4 16.4"/><path d="M9.6 4.6L12 7l2.4-2.4M9.6 19.4L12 17l2.4 2.4"/>`;
const OFF_HUE = "#8FD3FF", OFF_POS = ["QB", "RB", "WR", "TE"], OFF_RD = ["", "1st", "2nd", "3rd", "4th", "5th", "6th"];
const OFF = {M: null, p: null, busy: false, done: 0, n: 0, err: null, cell: null, all: {}, open: null, add: null, tsel: "best", sort: store.get("offSort", "need"), tab: null, st: undefined, home: null};
try{ if(/[?&]offseason\b/.test(location.search)) store.set("offPreview", true); }catch(_){}

/* ---------- when it's open ---------- */
// the season being built for: next year's from September on, this year's until then
const offYear = () => { const d = new Date(); return d.getFullYear() + (d.getMonth() >= 8 ? 1 : 0); };
// Sleeper's own calendar: past week 17, the NFL playoffs, the offseason and the preseason. Never during weeks 1-17.
function offLive(){ const t = OFF.st; if(!t) return false; return t.season_type !== "regular" || +t.week > 17; }
// a quick read of your own leagues, before the brackets load: is any dynasty team already out of its playoffs?
function offAnyOut(){
  if(OFF.M) return OFF.M.L.length > 0;
  return (S.raw || []).some(x => { if(x.error || !x.lg || !x.mine || !Array.isArray(x.rosters) || !(((x.lg.settings || {}).type || 0) > 0)) return false;
    if(x.lg.status === "complete") return true; const s = x.lg.settings, st = r => r.settings || {}; if(!["in_season", "post_season"].includes(x.lg.status) || !((S.nflWeek || S.week || 0) >= (s.playoff_week_start || 15))) return false;
    const ord = x.rosters.slice().sort((a, c) => (st(c).wins || 0) - (st(a).wins || 0) || (st(c).fpts || 0) - (st(a).fpts || 0));
    return ord.indexOf(x.mine) >= (s.playoff_teams || 6); }); }
const offOn = () => offLive() || !!store.get("offPreview", false) || offAnyOut();
{ const base = loadAll; loadAll = async function(){ const r = await base.apply(this, arguments);
    if(!S.error) try{ OFF.st = await getJSON("/v1/state/nfl"); }catch(_){}
    if(!S.error && offOn()){ OFF.stale = true; if(S.view === "offseason" || S.view === "home") render(); }
    return r; }; }

/* ---------- loading ---------- */
// a renewed league is next season's record, so its rookie picks are its own season's: value it as the year before
{ const base = buildBlueprint; buildBlueprint = function(x, users, traded, fc){ const lg = x.lg;
    if(lg.status !== "pre_draft" || !((lg.settings || {}).type > 0)) return base(x, users, traded, fc);
    const b = base({...x, lg: {...lg, season: String(+lg.season - 1)}}, users, traded, fc); b.lg = lg; return b; }; }
const offMineIn = rosters => (rosters || []).find(r => r.owner_id === S.userId || (r.co_owners || []).includes(S.userId));
const offHasPrev = lg => lg && lg.previous_league_id && lg.previous_league_id !== "0";
async function offSeason(y){   // your leagues for one season, with rosters filled in only where they're already loaded
  if(String(S.season) === String(y)) return (S.raw || []).filter(x => !x.error && x.lg);
  return (await getJSON(`/v1/user/${S.userId}/leagues/nfl/${y}`).catch(() => []) || []).map(lg => ({lg})); }
function offLoad(){
  if(OFF.busy || (OFF.M && !OFF.stale) || !S.userId || S.loading || S.refreshing || S.refreshWait) return;
  if(!S.bp){ if(!S.bpLoading && !S.bpError && typeof loadBlueprints === "function") loadBlueprints(); return; }
  OFF.busy = true; OFF.stale = false; OFF.err = null; OFF.done = 0;
  offBuild().then(M => { OFF.M = M; }).catch(e => { OFF.err = String(e && e.message || e); }).finally(() => { OFF.busy = false; if(["offseason", "home"].includes(S.view)) render(); });
}
async function offBuild(){
  const Y = offYear(), [last, next] = await Promise.all([offSeason(Y - 1), offSeason(Y), loadIndex()]);
  const dyn = x => ((x.lg.settings || {}).type || 0) > 0;
  const jobs = last.filter(x => dyn(x) && x.lg.status !== "pre_draft").map(A => ({A, B: next.find(z => z.lg.previous_league_id === A.lg.league_id) || null}));
  // a team you took over: its league is new to you this season but not new
  for(const B of next) if(dyn(B) && offHasPrev(B.lg) && !jobs.some(j => j.B === B)) jobs.push({A: null, B});
  OFF.n = jobs.length;
  const out = await pool(jobs, 8, async j => { const m = await offLeague(j, Y); OFF.done++; offTick(); await uiIdle(); return m; });
  const L = out.filter(m => m && !m.error && !m.alive), was = store.get("offIn", null), now = L.map(m => m.id);
  // teams that moved in since you last had the page open; the first time, everything is new, so nothing is marked
  if(was && was.u === S.userId){ for(const m of L) m.fresh = !was.ids.includes(m.id) || Date.now() - (was.at[m.id] || 0) < 2*864e5; }
  const at = {}; for(const id of now) at[id] = was && was.u === S.userId ? was.ids.includes(id) ? was.at[id] || 0 : Date.now() : 0;
  store.set("offIn", {u: S.userId, ids: now, at});
  return {Y, L, P: out.filter(m => m && m.alive).sort((a, c) => a.wk - c.wk || a.name.localeCompare(c.name))};
}
/* ---------- whose season is over ---------- */
// null while a team can still win its title, else how its season ended. Consolation games don't keep a team in.
const OFF_RN = ["Championship", "Semifinal", "Quarterfinal"];
function offEnd(lg, bracket, rid){
  const s = lg.settings || {}, done = lg.status === "complete" || offLive(), main = (bracket || []).filter(g => !g.p || g.p === 1), last = Math.max(0, ...main.map(g => g.r));
  const started = (S.nflWeek || S.week || 0) >= (s.playoff_week_start || 15), rn = rd => OFF_RN[last - rd] || `Round ${rd}`;
  if(!done && !started) return {alive: true, wk: 0, t: "Regular season"};
  if(!main.length) return done ? {t: ""} : {alive: true, wk: 0, t: "Bracket not set yet"};
  const mine = main.filter(g => g.t1 === rid || g.t2 === rid || g.w === rid || g.l === rid), lost = mine.find(g => g.l === rid), fin = main.find(g => g.r === last && (g.p === 1 || last === g.r));
  if(lost) return {t: lost.r === last ? "Runner-up" : `Lost the ${rn(lost.r).toLowerCase()}`};
  if(fin && fin.w === rid) return {t: "Champion"};
  if(!mine.length) return {t: "Missed the playoffs"};
  if(done) return {t: "Made the playoffs"};
  const next = mine.filter(g => g.w == null).sort((a, c) => a.r - c.r)[0], rd = next ? next.r : Math.min(last, Math.max(...mine.map(g => g.r)) + 1), type = s.playoff_round_type || 0;
  return {alive: true, wk: (s.playoff_week_start || 15) + (type === 2 ? 2*(rd - 1) : rd - 1), t: rn(rd)}; }
// the Tuesday after a league's final, when its season ends (Sleeper reopens dynasty trades once the playoffs are over)
function offFinal(lg, bracket){
  const s = lg.settings || {}, main = (bracket || []).filter(g => !g.p || g.p === 1), n = Math.max(1, ...main.map(g => g.r)), ty = s.playoff_round_type || 0, wk = (s.playoff_week_start || 15) + (ty === 2 ? 2*n : ty === 1 ? n + 1 : n) - 1;
  const d = OFF.st && OFF.st.season_start_date; if(!d || !/^\d{4}-\d\d-\d\d$/.test(d)) return null;
  const a = offDay0(d); a.setDate(a.getDate() + ((2 - a.getDay() + 7) % 7 || 7) + 7*(wk - 1)); return a.getTime(); }
const offDay0 = d => { const [y, m, k] = d.split("-").map(Number); return new Date(y, m - 1, k, 12); };
function offTick(){ const el = document.querySelector(".ofprog i"); if(el){ el.style.setProperty("--p", (OFF.done/Math.max(1, OFF.n)).toFixed(3)); const s = el.previousElementSibling; if(s) s.textContent = `Reading ${OFF.done} of ${OFF.n} leagues`; } }
async function offLeague({A, B}, Y){
  const lgA = A ? A.lg : await getJSON(`/v1/league/${B.lg.previous_league_id}`), idA = lgA.league_id, get = p => getJSON(p).catch(() => null);
  let br0 = null, end = {t: ""};
  if(A && A.mine){ br0 = await getJSON(`/v1/league/${idA}/winners_bracket`, {cache: "network"}).catch(() => null);
    if(lgLive(lgA) && typeof poSettle === "function") br0 = await poSettle(idA, br0, (lgA.settings || {}).playoff_week_start || 15, lgA.settings || {});   // Monday's losers, before Sleeper posts them
    end = offEnd(lgA, br0, A.mine.roster_id);
    if(end.alive) return (A.mine.players || []).length < 8 ? null : {id: idA, lid: idA, lg: lgA, name: lgA.name, alive: true, wk: end.wk, end: end.t, rec: poRec(A.mine)}; }
  const [rosA, bracket, rosB, drA, drB] = await Promise.all([A && A.rosters ? A.rosters : get(`/v1/league/${idA}/rosters`), br0 || get(`/v1/league/${idA}/winners_bracket`),
    B ? B.rosters || get(`/v1/league/${B.lg.league_id}/rosters`) : null, offHasPrev(lgA) ? get(`/v1/league/${idA}/drafts`) : null, B ? get(`/v1/league/${B.lg.league_id}/drafts`) : null]);
  const meB = offMineIn(rosB), useB = !!(meB && (meB.players || []).length >= 8), lg = useB ? B.lg : lgA, rosters = useB ? rosB : rosA, mine = useB ? meB : offMineIn(rosA);
  if(!mine || (mine.players || []).length < 8) return null;
  let b = (S.bp || []).find(z => z.lg.league_id === lg.league_id);
  const fc = await fcValues(fcKey(lg));
  if(!b){ const [users, traded] = await Promise.all([get(`/v1/league/${lg.league_id}/users`), get(`/v1/league/${lg.league_id}/traded_picks`)]); b = buildBlueprint({lg, rosters, mine}, users || [], traded || [], fc); }
  const draft = (drB || []).filter(d => +d.season === Y).sort((a, c) => (c.start_time || 0) - (a.start_time || 0))[0] || null, was = (drA || []).find(d => d.status === "complete" && d.last_picked) || null;
  const order = offOrder(rosA || rosters, bracket, draft, rosters, idA), N = rosters.length, name = rid => (b.teams.find(t => t.rid === rid) || {}).name || "Team";
  const drafted = !!(draft && draft.status === "complete");
  const picks = b.me.picks.filter(p => p.season === Y).map(p => { const s = order.slot(p.orig, p.round), tier = s == null ? p.tier : s <= N/3 ? "Early" : s > 2*N/3 ? "Late" : "Mid";
    return {...p, tier, slot: s, own: p.orig === b.me.rid, from: name(p.orig), firm: order.firm(p.orig)}; }).sort((a, c) => a.round - c.round || (a.slot || 99) - (c.slot || 99));
  const m = {id: idA, lid: lg.league_id, lg, b, N, Y, order, picks: drafted ? [] : picks, drafted, end: end.t, final: offFinal(lgA, bracket), renewed: !!B, draft, was: was ? was.start_time || was.last_picked : null, name: lg.name,
    later: b.me.picks.filter(p => p.season === Y + 1 && p.round === 1).length, gone: b.teams.flatMap(t => t.picks).filter(p => p.season === Y && p.orig === b.me.rid && !p.mine).map(p => p.round).sort()};
  const L = m.L = {lg, fc, cache: {}, N};   // what the trade pricing needs to know about a league
  for(const p of picks) p.now = optPrice(L, {k: "pk", id: "PICK", key: `${p.season}-${p.round}`, name: pickLabel(p), pos: "PICK", v: p.val, tier: p.tier, round: p.round, soon: true}).now;
  m.auto = offLane(m, true); m.lane = offLane(m); m.need = offNeed(m); m.assets = offAssets(m);
  m.targets = offTargets(m);
  const me = b.me.rid; m.lost = b.teams.flatMap(t => t === b.me ? [] : t.picks.filter(p => p.season === Y && p.orig === me).map(p => ({round: p.round, to: t.name, rid: t.rid, slot: order.slot(me, p.round)}))).sort((a, c) => a.round - c.round);
  // what a mock draft of this league needs: who picks where, and how strong each team is at each position
  m.mock = drafted ? null : {sf: offSF(lg), teams: b.teams.map(t => ({rid: t.rid, name: t.name, me: t === b.me, need: OFF_POS.map(k => (t.posRank[k] - 1)/Math.max(1, N - 1)), dir: offArch(t)})),
    own: b.teams.flatMap(t => t.picks.filter(p => p.season === Y && p.round <= 4).map(p => [p.round, order.slot(p.orig, p.round), t.rid])).filter(z => z[1])};
  return m;
}

const offSF = lg => { const rp = lg.roster_positions || []; return rp.includes("SUPER_FLEX") || rp.filter(z => z === "QB").length > 1; };
// everything you own there, best first, and where the whole pile ranks in the league
function offAssets(m){
  const {b, L} = m, me = b.me, all = optAssets(L, {bp: me}).filter(a => a.pos !== "PICK").sort((a, c) => c.now - a.now), pl = b.me.pl.reduce((s, p) => s + p.v, 0);
  return {rank: me.dynRank, fut: me.futRank, now: me.nowRank, players: pl, picks: me.pickVal, age: me.age,
    top: all.slice(0, 14).map(a => ({id: a.id, name: optName(a), pos: a.pos, age: a.age, now: a.now, fwd: a.fwd})),
    fade: all.filter(a => a.now >= 1500 && a.fwd < a.now*.86).sort((a, c) => (c.now - c.fwd) - (a.now - a.fwd)).slice(0, 3).map(a => ({id: a.id, name: optName(a), pos: a.pos, now: a.now, fwd: a.fwd}))}; }

/* ---------- the draft order ---------- */
function offOrder(ros, bracket, draft, now, id){
  const st = r => r.settings || {}, num = (r, k) => (st(r)[k] || 0) + (st(r)[k + "_decimal"] || 0)/100, N = ros.length;
  const stand = ros.slice().sort((a, c) => (st(c).wins || 0) - (st(a).wins || 0) || num(c, "fpts") - num(a, "fpts"));
  const seed = new Map(stand.map((r, i) => [r.roster_id, i + 1])), pp = new Map(ros.map(r => [r.roster_id, num(r, "ppts")])), hasPP = [...pp.values()].some(v => v > 0);
  const made = new Set(); for(const g of bracket || []) for(const t of [g.t1, g.t2]) if(typeof t === "number") made.add(t);
  const place = new Map(), outIn = new Map();   // final place where the bracket has decided it, else the round a team went out in
  for(const g of bracket || []){ if(g.p && g.w != null){ place.set(g.w, g.p); place.set(g.l, g.p + 1); } else if(g.l != null) outIn.set(g.l, g.r); }
  // (PK.rule, from the rookie picks work: a league whose last rookie draft went by record)
  const rec = typeof PK !== "undefined" && PK.rule && PK.rule[id] === "record";
  const ids = ros.map(r => r.roster_id), miss = ids.filter(i => !made.has(i)).sort((a, c) => hasPP && !rec ? pp.get(a) - pp.get(c) : seed.get(c) - seed.get(a));
  // the champion picks last; teams still playing sit behind the ones already out, by seed
  const key = i => place.has(i) ? place.get(i) : outIn.has(i) ? 50 - outIn.get(i) + seed.get(i)/100 : seed.get(i)/100;
  const inn = ids.filter(i => made.has(i)).sort((a, c) => key(c) - key(a)), k = new Map([...miss, ...inn].map((i, j) => [i, j + 1]));
  const set = draft && draft.draft_order ? new Map(now.filter(r => draft.draft_order[r.owner_id]).map(r => [r.roster_id, draft.draft_order[r.owner_id]])) : null, ok = set && set.size >= N - 1;
  const snake = ok && draft.type === "snake";
  return {set: ok, hasPP, pp, seed, made, slot(rid, rd){ const s = ok ? set.get(rid) : k.get(rid); return s == null ? null : snake && rd % 2 === 0 ? N + 1 - s : s; },
    firm: rid => ok || (!made.has(rid) && made.size > 0) || place.has(rid)};
}

/* ---------- where a team stands ---------- */
function offLane(m, auto){
  const set = auto ? null : optDirSet(m.lid) || optDirSet(m.id); if(set) return set === "contend" ? "contend" : set === "rebuild" ? "rebuild" : "middle";
  try{ const R = lgRows().find(r => r.x.id === m.lid); if(R && R.lane !== "pending") return R.lane; }catch(_){}
  return offArch(m.b.me); }
const offArch = t => ["jugg", "win"].includes(t.arch) ? "contend" : ["build", "reset"].includes(t.arch) ? "rebuild" : "middle";
// positions of need: the starters you'd play there against the rest of the league, weakest first
function offNeed(m){
  const me = m.b.me, N = m.N, want = posNeeds(m.lg);
  const L = OFF_POS.map(pos => { const pl = me.pl.filter(p => p.pos === pos).sort((a, c) => c.v - a.v); return {pos, rank: me.posRank[pos], s: (me.posRank[pos] - 1)/Math.max(1, N - 1), pl, n: want[pos]}; });
  const by = L.slice().sort((a, c) => c.s - a.s), weak = by.filter(z => z.rank > Math.ceil(2*N/3));
  return {L, by, weak, score: by.slice(0, 2).reduce((s, z) => s + z.s*z.s, 0)};
}

/* ---------- trade targets ---------- */
// Trade Check's own math (answerTrade in engine-v1.html) from both seats, so a target never opens there as a likely no
function offCheck(m, t, give, get){
  const me = m.b.me, lg = m.lg, V = (tm, a) => a.pos === "PICK" ? (tm.picks.find(p => `pk${p.season}-${p.round}-${p.orig}` === a.k) || {}).val || 0 : (tm.pl.find(p => p.id === a.id) || {}).v || 0;
  const g = give.map(a => V(me, a)), h = get.map(a => V(t, a)), pm = l => Math.pow(l.reduce((s, v) => s + Math.pow(v, STUD_P), 0), 1/STUD_P), diff = (pm(h) - pm(g))/Math.max(pm(g), pm(h), 1);
  const side = (tm, out, inn, from, pk) => { const o = new Set(out.map(a => a.id)), pl = tm.pl.filter(p => !o.has(p.id)).concat(inn.filter(a => a.pos !== "PICK").map(a => from.pl.find(p => p.id === a.id)).filter(Boolean));
    const now = (winNowValue(lg, pl).value - tm.now)/Math.max(tm.now, 1), fut = (pl.reduce((s, p) => s + futV(p), 0) + tm.pickVal + pk - tm.young)/Math.max(tm.young, 1);
    const w = ["jugg", "win"].includes(tm.arch) ? [.7, .3] : ["build", "reset"].includes(tm.arch) ? [.2, .8] : [.5, .5]; return {now, fit: w[0]*now + w[1]*fut, win: w[0] > .5}; };
  const pk = give.reduce((s, a, i) => s + (a.pos === "PICK" ? g[i] : 0), 0), A = side(me, give, get, t, -pk), B = side(t, get, give, me, pk);
  return {me: .5*diff + .5*A.fit, th: -.5*diff + .5*B.fit, hurts: B.win && B.now < -.01};
}
const OFF_YOUNG = {QB: 27, RB: 24.5, WR: 25.5, TE: 26};
function offTargets(m){
  const {b, L, N, lane} = m, me = b.me, W = new Map(b.teams.map(t => [t, {bp: t}])), assets = t => optAssets(L, W.get(t)), needOf = (t, pos) => (t.posRank[pos] - 1)/Math.max(1, N - 1);
  const r = a => ((L.fc.players[a.id] || {}).r || 0), young = a => a.pos !== "PICK" && a.age && a.age <= OFF_YOUNG[a.pos], mine = assets(me).filter(a => a.now > 0);
  const top = arr => new Set(arr.filter(a => a.pos !== "PICK").sort((a, c) => c.now - a.now).slice(0, 2).map(a => a.k)), myTop = top(mine), rosterIds = new Set(me.roster.taxi || []);
  const weakest = {}; for(const pos of OFF_POS){ const s = mine.filter(a => a.pos === pos && me.nowStarters.has(a.id)).map(r); weakest[pos] = s.length ? Math.min(...s) : 0; }
  // what you'd send: never your best two, never a position you're short at, and nothing your plan is built on
  const can = mine.filter(a => a.now >= 900 && !rosterIds.has(a.id) && (a.pos === "PICK" ? !(lane === "rebuild" && /^pk\d+-1-/.test(a.k)) : lane === "rebuild" ? !young(a) : !myTop.has(a.k) && (!me.nowStarters.has(a.id) || needOf(me, a.pos) <= .35) && needOf(me, a.pos) < .7));
  const packs = can.map(a => [a]); const pc = can.slice().sort((a, c) => c.now - a.now).slice(0, 18);
  for(let i = 0; i < pc.length; i++) for(let j = i + 1; j < pc.length; j++) if(pc[j].now >= pc[i].now*.25) packs.push([pc[i], pc[j]]);
  const P = packs.map(g => ({g, v: optPm(g), f: optPmF(g), hi: Math.max(...g.map(a => a.now))})), cand = [];
  for(const t of b.teams){ if(t === me || !t.pl.length) continue; const list = assets(t), keep = top(list), dir = offArch(t);
    for(const a of list){ if(a.pos === "PICK" || a.now < 2600 || keep.has(a.k)) continue;
      const need = needOf(me, a.pos), start = t.nowStarters.has(a.id), deep = needOf(t, a.pos) <= .34, yg = young(a);
      if(lane === "rebuild" ? !yg : lane === "contend" ? r(a) <= weakest[a.pos] : !(a.dec === 0)) continue;
      if(need < .3) continue;   // already strong there
      const gap = lane === "contend" && dir === "rebuild" && !yg ? .35 : lane === "rebuild" && dir === "contend" ? .3 : 0;
      cand.push({a, t, dir, need, start, deep, yg, s: .9*need + (start ? 0 : .3) + (deep ? .25 : 0) + gap + (a.flags.includes("buyLow") ? .2 : 0) - (a.flags.includes("fading") ? .45 : 0) - (OPT_HURT.has(a.inj) ? .1 : 0) + .6*Math.min(1, a.now/9000)}); } }
  cand.sort((x, y) => y.s - x.s);
  const got = [];
  for(const c of cand.slice(0, 45)){ const opts = [];
    for(const p of P){ const ratio = p.v/c.a.now; if(ratio < .93 || ratio > 1.05) continue;   // fair to them, leaning a little toward you
      // nobody trades a cornerstone for two aging pieces: the offer has to hold up at next season's price too, and be led by a real piece
      if(p.f < c.a.fwd*(c.dir === "contend" && !c.yg ? .8 : .88) || p.hi < c.a.now*.6) continue;
      let g = 0; for(const x of p.g){ if(x.pos === "PICK") g += c.dir === "rebuild" ? .55 : c.dir === "middle" ? .35 : .08;
        else { g += .6*needOf(c.t, x.pos) + (c.dir === "contend" ? (r(x) > 1500 ? .2 : -.1) : young(x) ? .3 : x.dec > 0 ? -.6 : 0); if(x.pos === c.a.pos && !(x.dec > 0 && c.yg)) g -= .6; if(lane === "rebuild" && x.dec > 0) g += .2; } }
      g = g/p.g.length - Math.abs(ratio - .97)*5 - .08*(p.g.length - 1);
      if(g >= .05) opts.push({g, give: p.g, ratio}); }
    const best = opts.sort((x, y) => y.g - x.g).slice(0, 14).find(o => { const k = offCheck(m, c.t, o.give, [c.a]); return !k.hurts && k.th > -.03 && k.me > -.01; });
    if(best) got.push({...c, ...best, score: c.s + .5*best.g}); }
  got.sort((x, y) => y.score - x.score);
  const out = [], use = {}, team = {}, ps = {};
  for(const x of got){ if(out.length >= 3) break; if((team[x.t.rid] || 0) >= 1 || (ps[x.a.pos] || 0) >= 2 || x.give.some(z => use[z.k])) continue;
    team[x.t.rid] = 1; ps[x.a.pos] = (ps[x.a.pos] || 0) + 1; for(const z of x.give) use[z.k] = 1; out.push(x); }
  return out;
}
const offLast = n => (n || "").replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i, "");
function offWhy(m, x){   // one plain line for each side
  const pos = x.a.pos, me = m.b.me, you = `You rank ${ord(me.posRank[pos])} of ${m.N} at ${pos}.`;
  const how = !x.start ? `He sits on their bench.` : x.deep ? `They rank ${ord(x.t.posRank[pos])} there.` : x.dir === "rebuild" && x.a.age >= 26 ? `They're rebuilding and he's ${Math.floor(x.a.age || 0)}.` : x.dir === "contend" && x.yg ? "They're built to win now." : `They're ${x.t.rec}.`;
  return `${you} ${how}`; }
function offThem(m, x){ const g = x.give.slice().sort((a, c) => c.now - a.now), pl = g.find(a => a.pos !== "PICK" && x.t.posRank[a.pos] > m.N/2);
  return pl ? `They rank ${ord(x.t.posRank[pl.pos])} at ${pl.pos}.` : g[0].pos === "PICK" && x.dir === "rebuild" ? "They're rebuilding and want picks." : ""; }

/* ---------- your entries ---------- */
const offMny = m => store.get("mny:" + m.id, null) || {}, offCfg = m => store.get("off:" + m.id, null) || {};
function offBuy(m){ const c = offMny(m); if(c.buy != null) return c.buy; const n = /\$\s?(\d{1,4})(?![\d,]|\s?k\b)/i.exec(m.name || ""); return n ? +n[1] : null; }
const offSave = (m, patch) => store.set("off:" + m.id, {...offCfg(m), ...patch});
const offIso = d => /^\d{4}-\d\d-\d\d$/.test(d || "") ? offDay0(d).getTime() : null;
// can this league trade now? Leagues with no deadline trade right through the playoffs; the rest reopen when the final is over
function offTrade(m){
  const s = m.lg.settings || {}, own = offIso(offCfg(m).trade); if(own) return {open: own <= Date.now(), t: own, src: "you"};
  if(s.disable_trades) return {off: true}; const dl = s.trade_deadline;
  if(m.renewed || m.lg.status !== "post_season" || !dl || dl >= 99) return {open: true};
  return {open: !!(m.final && m.final <= Date.now()), t: m.final, src: "est"}; }
// one pick's plan: shopping it, keeping it, or no call yet
const offPk = p => `${p.season}-${p.round}-${p.orig}`, offPlan = (m, p) => ((offCfg(m).pk || {})[offPk(p)]) || "";
const offSaved = (m, x) => (offCfg(m).tg || []).some(z => z.id === x.a.id);
const offPaid = m => !!((offMny(m).paid || {})[m.Y]);
// the rookie draft: Sleeper's time once it's scheduled, your own entry before that
function offDate(m){
  if(m.drafted) return {done: true, t: m.draft.last_picked || m.draft.start_time || 0, src: "sleeper"};
  if(m.draft && m.draft.start_time) return {t: m.draft.start_time, src: "sleeper"};
  const d = offIso(offCfg(m).draft); return d ? {t: d, src: "you"} : null; }
const OFF_DF = new Intl.DateTimeFormat(undefined, {month: "short", day: "numeric"}), OFF_TF = new Intl.DateTimeFormat(undefined, {hour: "numeric", minute: "2-digit"});
const offDay = t => OFF_DF.format(t), offUSD = n => "$" + Math.round(n).toLocaleString();
const offIn = t => { const a = new Date(), b = new Date(t), d = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate()))/864e5); return d === 0 ? "Today" : d === 1 ? "Tomorrow" : d < 0 ? "Passed" : `In ${d} days`; };
const offN = (n, w, p) => `${n} ${n === 1 ? w : p || w + "s"}`;

/* ---------- pieces ---------- */
const offSlot = p => p.slot ? `${p.round}.${String(p.slot).padStart(2, "0")}` : OFF_RD[p.round];
function offAv(m, cls){ const av = m.b.me.tav || (m.lg.avatar ? `https://sleepercdn.com/avatars/thumbs/${m.lg.avatar}` : null); return poAv({name: m.name, av}, cls); }
const offLaneTag = m => `<i class="ofl" style="--lc:${LANE[m.lane].col}">${LANE[m.lane].label}</i>`;
function offMore(k, n, cap, word){ return n > cap ? `<button class="linkbtn ofmore" data-ofall="${k}">${OFF.all[k] ? "Show less" : `Show all ${n}${word ? " " + word : ""}`}</button>` : ""; }

// 1. every rookie pick you own, laid out like the draft board itself
function offPicksHTML(M){
  const all = M.L.flatMap(m => m.picks.map(p => ({p, m}))), N = Math.max(12, ...all.map(z => z.p.slot || 0)), rds = [1, 2, 3, 4].filter(r => all.some(z => z.p.round === r));
  if(!all.length) return `<section class="ofsec ofpk"><div class="ofh"><h2>${M.Y} rookie picks</h2></div><p class="ofnote">${M.L.some(m => m.drafted) ? "Every rookie draft is done." : `You don't own a ${M.Y} rookie pick.`}</p></section>`;
  const cnt = {}; for(const z of all) if(z.p.slot) cnt[`${z.p.round}-${z.p.slot}`] = (cnt[`${z.p.round}-${z.p.slot}`] || 0) + 1;
  const mx = Math.max(1, ...Object.values(cnt)), sel = OFF.cell, firsts = all.filter(z => z.p.round === 1), one = cnt["1-1"] || 0, top3 = firsts.filter(z => z.p.slot && z.p.slot <= 3).length;
  const shop = all.filter(z => offPlan(z.m, z.p) === "shop").length;
  const multi = M.L.filter(m => m.picks.filter(p => p.round === 1).length > 1).length;
  const cell = (r, s) => { const n = cnt[`${r}-${s}`] || 0, k = `${r}-${s}`; return n ? `<button data-ofcell="${k}" aria-pressed="${sel === k}" style="--a:${(.1 + .9*(n/mx)**1.8).toFixed(2)}"${n/mx > .72 ? ' class="hi"' : ""} aria-label="${r}.${String(s).padStart(2, "0")}: ${offN(n, "pick")}">${n}</button>` : `<span aria-hidden="true"></span>`; };
  const board = `<div class="ofbd" style="--n:${N}" role="group" aria-label="Your ${M.Y} picks by round and slot"><em></em>${Array.from({length: N}, (_, i) => `<small>${i + 1}</small>`).join("")}
    ${rds.map(r => `<button class="r" data-ofcell="${r}-0" aria-pressed="${sel === r + "-0"}">${OFF_RD[r]}</button>${Array.from({length: N}, (_, i) => cell(r, i + 1)).join("")}`).join("")}</div>`;
  const [sr, ss] = sel ? sel.split("-").map(Number) : [0, 0], list = (sel === "shop" ? all.filter(z => offPlan(z.m, z.p) === "shop") : sel === "multi" ? all.filter(z => z.p.round === 1 && z.m.picks.filter(p => p.round === 1).length > 1) : sel ? all.filter(z => z.p.round === sr && (!ss || z.p.slot === ss)) : all)
    .sort((a, c) => sel === "multi" ? a.m.name.localeCompare(c.m.name) || (a.p.slot || 99) - (c.p.slot || 99) : a.p.round - c.p.round || (a.p.slot || 99) - (c.p.slot || 99) || c.p.now - a.p.now);
  const show = OFF.all.pk ? list : list.slice(0, 8);
  const ttl = sel === "shop" ? "Picks you're shopping" : sel === "multi" ? "Leagues with more than one 1st" : ss ? `Your picks at ${sr}.${String(ss).padStart(2, "0")}` : sr ? `Every ${OFF_RD[sr]}` : "Your best picks";
  const row = ({p, m}) => `<button class="ofr" data-ofgo="${esc(m.id)}"><b class="sl${p.slot && p.round === 1 && p.slot <= 3 ? " hot" : ""}">${offSlot(p)}</b>${offAv(m, "sm")}<span class="t"><b>${esc(m.name)}</b><small>${p.own ? "Your own pick" : `From ${esc(p.from)}`}${m.order.set || p.firm ? "" : " · slot can still move"}</small></span>${offPlan(m, p) ? `<i class="oftag ${offPlan(m, p)}">${offPlan(m, p) === "shop" ? "Shopping" : "Keeping"}</i>` : ""}</button>`;
  const stat = (v, l, k) => `<button data-ofcell="${k}" aria-pressed="${sel === k}"><b>${v}</b><span>${l}</span></button>`;
  return `<section class="ofsec ofpk"><div class="ofh"><h2>${M.Y} rookie picks</h2><small>${all.length} in ${offN(new Set(all.map(z => z.m.id)).size, "league")}</small></div>
    <div class="ofpg"><div class="ofpb"><div class="ofst">${stat(one, "at 1.01", "1-1")}${stat(firsts.length, "1sts", "1-0")}${stat(multi, "teams with 2 or more 1sts", "multi")}${shop ? stat(shop, "you're shopping", "shop") : ""}</div>${board}
      <p class="ofnote">Each number is how many picks you hold at that slot. Tap one to see the leagues. ${M.L.every(m => m.order.set) ? "Order set in Sleeper." : `Until a commissioner sets the order, teams that missed the playoffs go by fewest max points and playoff teams follow by finish.`}</p></div>
    <div class="ofpl"><div class="ofsh"><span>${ttl}</span>${sel ? `<button class="linkbtn" data-ofcell="${sel}">Clear</button>` : ""}</div>${show.map(row).join("")}${offMore("pk", list.length, 8)}</div></div></section>`;
}
// 2. one trade target: who, from whom, and an offer that prices out
function offTgt(m, x, wide){
  const a = x.a, build = esc(JSON.stringify({lid: m.lid, rid: x.t.rid, give: x.give.map(g => ({uid: g.pos === "PICK" ? "PK:" + g.k.slice(2) : g.id, id: g.id})), get: [{uid: a.id, id: a.id}]}));
  const giveT = x.give.map(optName).join(" + "), msg = `Hey ${x.t.name}, would you move ${optName(a)}? I'd send ${giveT}. Open to a counter.`;
  return `<div class="oftg">${headshot(a.id, "mini")}<div class="t"><b>${esc(optName(a))} <i class="p-${a.pos}">${a.pos}</i>${a.age ? `<small>${Math.floor(a.age)}</small>` : ""}</b>
      <small>${wide ? `<button class="linkbtn" data-ofgo="${esc(m.id)}">${esc(m.name)}</button>` : `From ${esc(x.t.name)}`}</small>
      <p>${esc(offWhy(m, x))}</p><p class="of4"><span>Offer</span> <b>${esc(giveT)}</b>. ${esc(offThem(m, x))}</p>
      <div class="ofact"><button class="linkbtn" data-edbuild="${build}">Open in trade builder</button><button class="linkbtn" data-copy="${esc(msg)}">Copy message</button><button class="linkbtn" data-ofsave="${esc(m.id)}|${esc(a.id)}" aria-pressed="${offSaved(m, x)}">${offSaved(m, x) ? "Saved" : "Save"}</button></div></div>
    <span class="v">${onum(a.now)}<small>for ${onum(optPm(x.give))}</small></span></div>`;
}
function offTargetsHTML(M){
  const all = M.L.flatMap(m => m.targets.slice(0, 1).map(x => ({m, x}))).sort((a, c) => c.x.score - a.x.score), seen = {}; let list = [];
  for(const z of all){ const k = z.x.a.id; if((seen[k] = (seen[k] || 0) + 1) > 1) continue; list.push(z); }
  if(!list.length) return "";
  const sv = M.L.flatMap(m => m.targets.filter(x => offSaved(m, x)).map(x => ({m, x}))), on = OFF.tsel === "saved" && sv.length; if(on) list = sv;
  const show = OFF.all.tg ? list.slice(0, 30) : list.slice(0, 4), open = M.L.filter(m => offTrade(m).open).length;
  return `<section class="ofsec oftgs"><div class="ofh"><h2>Trade targets</h2>${sv.length ? `<span class="ofsw"><button data-oftsel="best" aria-pressed="${!on}">Best fits</button><button data-oftsel="saved" aria-pressed="${!!on}">Saved ${sv.length}</button></span>` : `<small>Best fit across your teams</small>`}</div><p class="ofnx">${open === M.L.length ? "Every league here can trade now." : open ? `${offN(open, "league")} can trade now. The rest reopen when their final is over.` : "Trading reopens when each league's final is over."}</p>${show.map(z => offTgt(z.m, z.x, true)).join("")}${offMore("tg", Math.min(30, list.length), 4)}</section>`;
}
// 3. league dates: everything coming up in one list, then each league's draft and dues
function offEvents(M){
  const now = Date.now() - 864e5, by = new Map(), add = (t, l, m, est) => { if(!t || t < now) return; const k = new Date(t).toDateString() + "|" + l, e = by.get(k) || {k, t, l, L: [], est}; if(m) e.L.push(m); e.t = Math.min(e.t, t); by.set(k, e); };
  for(const m of M.L){ const d = offDate(m), c = offCfg(m), tr = offTrade(m);
    if(d && !d.done) add(d.t, "Rookie draft", m);
    if(!offPaid(m) && offBuy(m) !== 0) add(offIso(c.due), "Dues due", m);
    if(tr.t && !tr.open) add(tr.t, "Trading reopens", m, tr.src === "est");
    for(const z of c.dates || []) add(offIso(z.d), z.t, m); }
  for(const e of (typeof ROOK !== "undefined" && ROOK.data && ROOK.data.events) || []) add(offIso(e.d), e.t, null);
  return [...by.values()].sort((a, c) => a.t - c.t); }
const OFF_KIND = [["draft", "Rookie draft"], ["due", "Dues due"], ["trade", "Trading opens"], ["other", "Something else"]];
function offAddHTML(M){
  const A = OFF.add; if(!A) return `<button class="linkbtn ofmore" data-ofadd="1">Add a date</button>`;
  return `<form class="ofadd" data-ofform><label><span>What</span><select data-ofa="k" id="ofak">${OFF_KIND.map(([k, l]) => `<option value="${k}"${A.k === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
    <label><span>Date</span><input type="date" data-ofa="d" id="ofad" value="${esc(A.d || "")}" required></label>
    ${A.k === "other" ? `<label class="w"><span>Name</span><input data-ofa="t" id="ofat" maxlength="40" placeholder="League vote, waivers open, keeper deadline" value="${esc(A.t || "")}" required></label>` : ""}
    <label class="w"><span>League</span><select data-ofa="m" id="ofam"><option value="all">All ${M.L.length} leagues here</option>${M.L.slice().sort((a, c) => a.name.localeCompare(c.name)).map(m => `<option value="${esc(m.id)}"${A.m === m.id ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</select></label>
    <div class="w ofaa"><button class="primary sm" type="submit">Save date</button><button class="linkbtn" type="button" data-ofadd="0">Cancel</button></div></form>`; }
function offDatesHTML(M){
  const L = M.L.map(m => ({m, d: offDate(m), buy: offBuy(m), paid: offPaid(m)})), money = L.filter(z => z.buy > 0), due = money.filter(z => !z.paid);
  const ev = offEvents(M), key = z => z.d && !z.d.done ? z.d.t : 9e15, own = z => z.paid || !(z.buy > 0) ? 1 : 0;
  const list = L.slice().sort((a, c) => key(a) - key(c) || own(a) - own(c) || (c.m.gone.length > 0) - (a.m.gone.length > 0) || (c.buy || 0) - (a.buy || 0) || a.m.name.localeCompare(c.m.name));
  const show = OFF.all.dt ? list : list.filter((z, i) => i < 5 || z.m.id === OFF.ed), evs = OFF.all.ev ? ev : ev.slice(0, 5);
  const evr = e => { const on = OFF.ev === e.k, one = e.L.length === 1; return `<div class="ofev"><button ${e.L.length ? one ? `data-ofed="${esc(e.L[0].id)}"` : `data-ofev="${esc(e.k)}" aria-expanded="${on}"` : "disabled"}><span class="w"><b>${offDay(e.t)}</b><small>${offIn(e.t)}</small></span><span class="t"><b>${esc(e.l)}</b><small>${e.L.length ? one ? esc(e.L[0].name) : offN(e.L.length, "league") : "NFL"}${e.est ? " · expected" : ""}</small></span></button>${on ? `<p>${e.L.map(m => esc(m.name)).join("<br>")}</p>` : ""}</div>`; };
  const row = z => { const {m, d, buy, paid} = z, on = OFF.ed === m.id;
    const when = d ? d.done ? `<b>Drafted</b><small>${offDay(d.t)}</small>` : `<b>${offDay(d.t)}</b><small>${offIn(d.t)}</small>` : `<b class="no">No date</b>${m.was ? `<small>${offDay(m.was)} last year</small>` : ""}`;
    return `<div class="ofd${on ? " on" : ""}" id="ofd${m.id}"><button class="ofdr" data-ofed="${esc(m.id)}" aria-expanded="${on}"><span class="w">${when}</span><span class="t"><b>${esc(m.name)}</b><small>${buy == null ? "Add the buy-in" : buy === 0 ? "Free league" : paid ? `${offUSD(buy)} paid` : m.gone.length ? `${offUSD(buy)} due · picks traded` : `${offUSD(buy)} due`}</small></span></button>
      ${buy > 0 ? `<button class="ofck" role="checkbox" aria-checked="${paid}" data-ofpaid="${esc(m.id)}" aria-label="${esc(m.name)} ${M.Y} dues paid"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>` : ""}${on ? offEdit(m, d, buy) : ""}</div>`; };
  return `<section class="ofsec ofdt"><div class="ofh"><h2>League dates</h2></div>
    ${evs.length ? evs.map(evr).join("") : `<p class="ofnx">Nothing is on the calendar yet.</p>`}<div class="ofmr">${offMore("ev", ev.length, 5)}${OFF.add ? "" : offAddHTML(M)}</div>${OFF.add ? offAddHTML(M) : ""}
    <div class="ofsh"><span>Rookie drafts and dues</span><small>${money.length ? due.length ? `${offUSD(due.reduce((s, z) => s + z.buy, 0))} due in ${offN(due.length, "league")}` : `All ${M.Y} dues paid` : ""}</small></div>
    ${show.map(row).join("")}${offMore("dt", list.length, 5)}</section>`;
}
function offEdit(m, d, buy){
  const lock = d && d.src === "sleeper", c = offCfg(m), id = esc(m.id), tr = offTrade(m), dt = (k, v) => `<input type="date" id="of${k}${id}" data-offield="${k}" data-id="${id}" value="${esc(v || "")}" min="${m.Y - 1}-12-01" max="${m.Y}-09-15">`;
  return `<div class="ofed"><label><span>Rookie draft</span>${lock ? `<b>${offDay(d.t)} at ${OFF_TF.format(d.t)}</b>` : dt("draft", c.draft)}</label>
    <label><span>Buy-in</span><span class="ofin"><i>$</i><input id="ofb${id}" inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-offield="buy" data-id="${id}" value="${buy == null ? "" : buy}" placeholder="0"></span></label>
    <label><span>Dues due by</span>${dt("due", c.due)}</label><label><span>Trading opens</span>${dt("trade", c.trade)}</label>
    <p>${lock ? "The draft date comes from Sleeper." : "Sleeper's draft date replaces yours once it's scheduled."} ${tr.off ? "Trades are turned off in this league." : tr.open ? "This league can trade now." : tr.t && tr.src === "est" ? `Trading should reopen around ${offDay(tr.t)} when the final is over.` : ""}</p>
    ${(c.dates || []).length ? `<ul>${c.dates.map((z, i) => `<li><b>${offDay(offIso(z.d))}</b> ${esc(z.t)}<button class="linkbtn" data-ofdel="${id}|${i}">Remove</button></li>`).join("")}</ul>` : ""}
    <button class="linkbtn" data-ofadd="${id}">Add another date</button></div>`;
}
// 4. every team: where it's thin, what it holds and what to do about it
function offTeamsHTML(M){
  const f1 = m => m.picks.filter(p => p.round === 1).length, sv = m => m.picks.reduce((s, p) => s + optX(p.now), 0), k = OFF.sort, pr = m => m.b.me.posRank[k]/m.N;
  const list = M.L.slice().sort((a, c) => k === "az" ? a.name.localeCompare(c.name) : k === "val" ? a.assets.rank/a.N - c.assets.rank/c.N || a.name.localeCompare(c.name) : k === "new" ? !!c.fresh - !!a.fresh || c.need.score - a.need.score : k === "picks" ? f1(c) - f1(a) || sv(c) - sv(a) : OFF_POS.includes(k) ? pr(c) - pr(a) || a.name.localeCompare(c.name) : c.need.score - a.need.score);
  const ix = list.findIndex(m => m.id === OFF.open), show = OFF.all.tm ? list : list.filter((m, i) => i < 8 || i === ix);
  const thin = OFF_POS.map(p => ({p, n: M.L.filter(m => m.need.weak.some(z => z.pos === p)).length})).sort((a, c) => c.n - a.n)[0];
  const th = (id, l) => `<button data-ofsort="${id}" aria-pressed="${k === id}">${l}</button>`;
  const row = m => { const on = OFF.open === m.id, n1 = f1(m);
    return `<div class="oftm${on ? " on" : ""}" id="oft${m.id}"><button class="oftr" data-ofopen="${esc(m.id)}" aria-expanded="${on}">${offAv(m)}<span class="t"><b>${esc(m.name)}</b><small>${m.fresh ? `<i class="oftag">New</i> ` : ""}${offLaneTag(m)} · ${ord(m.assets.rank)} in value${m.end ? ` · ${esc(m.end)}` : ""}</small></span>
      ${m.need.L.map(z => `<span class="ps p-${z.pos}${m.need.weak.includes(z) ? " weak" : ""}" title="${z.pos}: ${ord(z.rank)} of ${m.N}"><b>${z.rank}</b><i style="--w:${(1 - z.s).toFixed(2)}"></i></span>`).join("")}<span class="pk"><b>${m.drafted ? "–" : n1}</b></span></button>${on ? offTeam(m, M) : ""}</div>`; };
  return `<section class="ofsec oftms"><div class="ofh"><h2>Your teams</h2><small>${thin && thin.n ? `${thin.p} is your thinnest spot, weak on ${offN(thin.n, "team")}` : `${M.L.length} teams`}</small></div>
    <div class="ofth"><span>${th("need", "Most needs")}${th("val", "Value")}${th("az", "A to Z")}</span>${OFF_POS.map(p => th(p, p)).join("")}${th("picks", "1sts")}</div>${show.map(row).join("")}${offMore("tm", list.length, 8, "teams")}
    <p class="ofnote">Each number is where your starters at that position rank in the league by FFU value. Orange means the bottom third. Tap a team to set its direction, shop its picks and save targets.</p></section>`;
}
function offPicksIn(m, M){
  const line = p => { const k = offPlan(m, p), near = typeof rookNear === "function" ? rookNear(m, p) : "", b = esc(JSON.stringify({lid: m.lid, rid: null, give: [{uid: "PK:" + offPk(p), id: "PICK"}], get: []}));
    const set = (v, l) => `<button data-ofpk="${esc(m.id)}|${offPk(p)}|${v}" aria-pressed="${k === v}">${l}</button>`;
    return `<div class="ofpr"><b class="sl${p.slot && p.round === 1 && p.slot <= 3 ? " hot" : ""}">${offSlot(p)}</b><span class="t"><b>${p.own ? "Your own" : `From ${esc(p.from)}`}</b><small>${onum(p.now)}${near ? ` · ${near}` : ""}</small></span><span class="ofsw">${set("keep", "Keep")}${set("shop", "Shop")}</span>${k === "shop" ? `<button class="linkbtn go" data-edbuild="${b}">Build an offer</button>` : ""}</div>`; };
  const gone = m.lost.map(z => `<div class="ofpr gone"><b class="sl">${z.slot ? `${z.round}.${String(z.slot).padStart(2, "0")}` : OFF_RD[z.round]}</b><span class="t"><b>Your own ${OFF_RD[z.round]}</b><small>${esc(z.to)} has it</small></span><button class="linkbtn" data-edbuild="${esc(JSON.stringify({lid: m.lid, rid: z.rid, give: [], get: [{uid: `PK:${M.Y}-${z.round}-${m.b.me.rid}`, id: "PICK"}]}))}">Get it back</button></div>`).join("");
  return m.drafted ? `<p class="ofln">Rookie draft done.</p>` : (m.picks.length ? m.picks.map(line).join("") : `<p class="ofln">You don't own a ${M.Y} pick here.</p>`) + gone; }
function offTeam(m, M){
  const d = offDate(m), buy = offBuy(m), paid = offPaid(m), A = m.assets, id = esc(m.id), set = optDirSet(m.lid) || optDirSet(m.id) || "", c = offCfg(m), tr = offTrade(m);
  const nm = p => `${esc(offLast(p.name))}${p.age ? ` <small>${Math.floor(p.age)}</small>` : ""} <em>${onum(p.v)}</em>`;
  const pos = m.need.by.map(z => `<div class="ofnp${m.need.weak.includes(z) ? " weak" : ""}"><b class="p-${z.pos}">${z.pos}</b><span>${ord(z.rank)}</span><p>${z.pl.slice(0, Math.max(z.n, 2) + 1).map(nm).join('<i></i>') || "Nobody with trade value"}</p></div>`).join("");
  const T = m.targets.map(x => offTgt(m, x, false)).join(""), extra = (c.tg || []).filter(z => !m.targets.some(x => x.a.id === z.id));
  const db = (v, l) => `<button data-ofdir="${id}|${v}" aria-pressed="${set === v}">${l}</button>`;
  return `<div class="ofx"><div class="ofxl"><div class="ofsh"><span>Direction for ${M.Y}</span></div><div class="ofdir ofsw">${db("", `Auto: ${LANE[m.auto].label}`)}${db("contend", "Contend")}${db("rebuild", "Rebuild")}</div>
      <p class="ofln">${ord(A.now)} of ${m.N} to win now, ${ord(A.fut)} in future value. Your targets follow this choice.</p>
      <div class="ofsh"><span>What you have</span><small>${ord(A.rank)} of ${m.N} in value</small></div>${pos}
      <p class="ofln">Players ${onum(A.players)} · picks ${onum(A.picks)} · average age ${A.age.toFixed(1)}</p>${A.fade.length ? `<p class="ofln">Losing value by next season: ${A.fade.map(z => `<b>${esc(offLast(z.name))}</b> ${onum(z.now)} to ${onum(z.fwd)}`).join(", ")}</p>` : ""}
      <button class="ghost sm" data-team="${esc(m.lid)}">Open team</button></div>
    <div class="ofxr"><div class="ofsh"><span>${M.Y} rookie picks</span><small>${`${M.Y + 1} 1sts: ${m.later}`}</small></div>${offPicksIn(m, M)}
      ${m.mock && typeof rookMockable === "function" && rookMockable(m) ? `<button class="linkbtn ofmore" data-rkmock="${id}">Mock draft this league</button>` : ""}
      <div class="ofsh"><span>Trade targets</span><small>${tr.off ? "Trades are off" : tr.open ? "Trading is open" : tr.t ? `Trading opens ${tr.src === "est" ? "around " : ""}${offDay(tr.t)}` : "Trading is closed"}</small></div>${T || `<p class="ofnote">No fair deal stands out here. ${m.need.weak.length ? "The players who would help cost more than you can spare." : "You're not thin anywhere."}</p>`}
      ${extra.length ? `<p class="ofln">Also saved: ${extra.map(z => `<b>${esc(z.name)}</b> <button class="linkbtn" data-ofsave="${id}|${esc(z.id)}">Remove</button>`).join(" ")}</p>` : ""}
      <div class="ofsh"><span>Dates</span><button class="linkbtn" data-ofdates="${id}">Edit</button></div><p class="ofln">Rookie draft <b>${d ? d.done ? "done" : offDay(d.t) : "has no date yet"}</b>. ${M.Y} dues: <b>${buy == null ? "add the buy-in" : buy === 0 ? "free league" : paid ? `${offUSD(buy)} paid` : `${offUSD(buy)} due${offIso(c.due) ? ` ${offDay(offIso(c.due))}` : ""}`}</b>. ${m.renewed ? `Renewed in Sleeper for ${M.Y}.` : `Not renewed in Sleeper for ${M.Y} yet.`}</p>
      ${(c.dates || []).map(z => `<p class="ofln"><b>${offDay(offIso(z.d))}</b> ${esc(z.t)}</p>`).join("")}
      <label class="ofnt"><span>Notes</span><textarea id="ofn${id}" data-offield="note" data-id="${id}" rows="2" maxlength="600" placeholder="Your plan for this team">${esc(c.note || "")}</textarea></label></div></div>`;
}
// teams still playing for a title, and what decides whether they move in
function offWaitHTML(M){
  const n = M.L.length, w = M.P.length, fresh = M.L.filter(m => m.fresh); if(!w && !fresh.length) return "";
  return `<div class="ofwait"><button data-ofall="wait" aria-expanded="${!!OFF.all.wait}"${w ? "" : " disabled"}><span><b>${n}</b> of ${n + w} teams are in the offseason</span>${w ? `<small>${w} still playing for a title</small>` : ""}<i style="--p:${(n/Math.max(1, n + w)).toFixed(3)}"></i></button>
    ${fresh.length ? `<p>Just moved in: ${fresh.slice(0, 4).map(m => `<button class="linkbtn" data-ofgo="${esc(m.id)}">${esc(m.name)}</button>`).join(" ")}${fresh.length > 4 ? ` and ${fresh.length - 4} more` : ""}</p>` : ""}
    ${OFF.all.wait && w ? `<ul>${M.P.map(m => `<li><b>${esc(m.name)}</b><small>${esc(m.end)}${m.wk ? ` in week ${m.wk}` : ""}</small></li>`).join("")}</ul><p>Each one moves in when it loses or its final is over.</p>` : ""}</div>`; }

/* ---------- the page ---------- */
function viewOffseason(){
  const Y = offYear(), head = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Off Season</h1><div class="sub">${offLive() ? `Where every dynasty team stands on the way to ${Y}.` : `Teams move in as their seasons end. Get a head start on ${Y}.`}</div></section>`;
  offLoad();
  const M = OFF.M;
  if(!M) return head + (OFF.err ? `<div class="glass ccempty">Couldn't load your offseason (${esc(OFF.err)}). Refresh to try again.</div>` : `<div class="glass poload ofprog"><span>Reading your leagues</span><i style="--p:${(OFF.done/Math.max(1, OFF.n)).toFixed(3)}"></i></div>`);
  if(!M.L.length) return head + `<div class="glass ccempty">${M.P.length ? "Your dynasty teams are all still playing for a title. Each one moves in here when its season ends." : "Off Season is for dynasty and keeper leagues. None of yours has a drafted team yet."}</div>`;
  return head + `<div class="ofshell">${offWaitHTML(M)}${offPicksHTML(M)}${offTeamsHTML(M)}${typeof rookHTML === "function" ? rookHTML(M) : ""}<div class="ofcols">${offTargetsHTML(M)}${offDatesHTML(M)}</div></div>`;
}
const offById = id => OFF.M && OFF.M.L.find(m => m.id === id);
document.addEventListener("click", e => {
  const el = e.target.closest("[data-ofcell],[data-ofall],[data-ofgo],[data-ofopen],[data-ofsort],[data-ofed],[data-ofpaid],[data-ofpk],[data-ofdir],[data-ofsave],[data-oftsel],[data-ofadd],[data-ofev],[data-ofdel],[data-ofdates]"); if(!el) return; const d = el.dataset, [a0, a1, a2] = (d.ofpk || d.ofdir || d.ofsave || d.ofdel || "").split("|"), am = a0 && offById(a0);
  if(d.ofcell){ OFF.cell = OFF.cell === d.ofcell ? null : d.ofcell; OFF.all.pk = false; }
  else if(d.ofall) OFF.all[d.ofall] = !OFF.all[d.ofall];
  else if(d.ofopen) OFF.open = OFF.open === d.ofopen ? null : d.ofopen;
  else if(d.ofgo){ OFF.open = d.ofgo; setTimeout(() => { const t = $("oft" + d.ofgo); if(t) t.scrollIntoView({block: "start", behavior: reduceMotion() ? "auto" : "smooth"}); }, 30); }
  else if(d.ofsort){ OFF.sort = d.ofsort; store.set("offSort", d.ofsort); }
  else if(d.ofed) OFF.ed = OFF.ed === d.ofed ? null : d.ofed;
  else if(d.ofpaid){ const m = offById(d.ofpaid); if(m){ const c = offMny(m); store.set("mny:" + m.id, {...c, paid: {...(c.paid || {}), [m.Y]: !offPaid(m)}}); } }
  else if(d.ofpk && am){ const pk = {...(offCfg(am).pk || {})}; if(pk[a1] === a2) delete pk[a1]; else pk[a1] = a2; offSave(am, {pk}); }
  else if(d.ofdir != null && am){ store.set("dir:" + am.lid, a1 || null); if(am.id !== am.lid) store.set("dir:" + am.id, null); offRetarget(am); }
  else if(d.ofsave && am){ const l = offCfg(am).tg || [], x = am.targets.find(z => z.a.id === a1); offSave(am, {tg: l.some(z => z.id === a1) ? l.filter(z => z.id !== a1) : x ? l.concat({id: a1, name: optName(x.a), from: x.t.name}) : l}); if(OFF.tsel === "saved" && !(offCfg(am).tg || []).length) OFF.tsel = "best"; }
  else if(d.oftsel) OFF.tsel = d.oftsel;
  else if(d.ofadd) OFF.add = d.ofadd === "0" ? null : {k: d.ofadd === "1" ? "draft" : "other", m: d.ofadd === "1" ? "all" : d.ofadd, d: "", t: ""};
  else if(d.ofev) OFF.ev = OFF.ev === d.ofev ? null : d.ofev;
  else if(d.ofdel && am) offSave(am, {dates: (offCfg(am).dates || []).filter((_, i) => i !== +a1)});
  else if(d.ofdates){ OFF.ed = d.ofdates; setTimeout(() => { const t = $("ofd" + d.ofdates); if(t) t.scrollIntoView({block: "center", behavior: reduceMotion() ? "auto" : "smooth"}); }, 30); }
  try{ haptic(); }catch(_){}
  render();
});
// a new direction changes which players are worth chasing
function offRetarget(m){ m.lane = offLane(m); m.targets = offTargets(m); }
document.addEventListener("input", e => { const el = e.target.closest("[data-ofa]"); if(el && OFF.add) OFF.add[el.dataset.ofa] = el.value; });
document.addEventListener("submit", e => { const f = e.target.closest("[data-ofform]"); if(!f) return; e.preventDefault(); const A = OFF.add, M = OFF.M; if(!A || !M || !offIso(A.d)) return; const t = (A.t || "").trim().slice(0, 40); if(A.k === "other" && !t) return;
  for(const m of A.m === "all" ? M.L : M.L.filter(z => z.id === A.m)) offSave(m, A.k === "other" ? {dates: (offCfg(m).dates || []).concat({d: A.d, t}).sort((a, c) => a.d.localeCompare(c.d)).slice(0, 20)} : {[A.k]: A.d});
  OFF.add = null; render(); });
document.addEventListener("change", e => { if(e.target.closest("#ofak")){ render(); return; } const el = e.target.closest("[data-offield]"); if(!el) return; const m = offById(el.dataset.id); if(!m) return;
  if(el.dataset.offield !== "buy") offSave(m, {[el.dataset.offield]: el.value || null});
  else { const raw = el.value.replace(/[$,\s]/g, ""), n = raw === "" ? null : Math.max(0, Math.min(1e6, Math.round(+raw) || 0)); store.set("mny:" + m.id, {...offMny(m), buy: n}); }
  render(); });

/* ---------- the trade tools in the offseason ---------- */
// they list leagues in season (cbLeagues in engine-v1.html); once a league finishes, dynasty leagues between seasons count too
function offOpenLg(x){ return (offLive() || x.lg.status === "complete") && !lgLive(x.lg) && ((x.lg.settings || {}).type || 0) > 0 && (x.mine.players || []).length >= 8; }

/* ---------- a way in from Home, just above Your leagues ---------- */
{ const base = viewHome; viewHome = function(){ const h = base(); if(!offOn()) return h; const i = h.indexOf('<section class="lgpanel'); if(i < 0) return h;
    return h.slice(0, i) + `<button class="ofhome" data-go="offseason">${svgI("offseason", 22)}<span><b>Off Season</b><small>Your assets, rookie picks, the ${offYear()} class and league dates</small></span>${svgI("next", 18)}</button>` + h.slice(i); }; }

/* ---------- where it lives: under Home on the toolbar and at the top of the menu, only while it's open ---------- */
CC_TOOLS.push(["Off Season", [["offseason", "Off Season", "offseason", OFF_HUE, {go: "offseason"}, 1]]]);
RELATED.offseason = ["rebuild", "trade", "scout"];
JUMPS.push({k: "offseason", icon: "offseason", label: "Off Season", detail: "Your assets, rookie picks, the rookie class and league dates", words: "mock draft prospects class assets calendar offseason off season rookie rookies draft pick picks tracker 1.01 dues due draft date needs positions targets", run: () => go("offseason")});
{ const base = toolStatus; toolStatus = function(id){ return id === "offseason" ? {t: "Assets, picks, rookies and dates"} : base(id); }; }
{ const base = ccRailHTML; ccRailHTML = function(){ let h = base(); if(!offOn()) return h; const defs = toolDefs(), i = h.indexOf(`<div class="nvsec">`); return i < 0 ? h : h.slice(0, i) + nvTool("offseason", defs, OFF_HUE, ccActive()) + h.slice(i); }; }
{ const base = renderMenu; renderMenu = function(){ base(); const p = $("mpanel"); if(!p || !offOn() || MENU.q.trim()) return; const g = p.querySelector(".mgroup"); if(!g) return;
    g.insertAdjacentHTML("afterend", `<div class="mgroup jdm">${nvTool("offseason", toolDefs(), OFF_HUE, ccActive())}</div>`); }; }
