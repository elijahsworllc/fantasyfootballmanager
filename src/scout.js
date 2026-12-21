/* =====================================================================
   Manager Scout (was Leaguemate Report, Dec 7, 2026; merged with the Managers list Dec 21)
   A scouting report on any Sleeper manager: how they've done, how they trade, what they like and how active they
   are, rolled into a shark-to-fish tier and three plain "trade angle" lines.

   Sources (all free):
   - Sleeper's public API, called from the browser (no server cost, no shared rate limit). Seasons that are over
     never change, so their answers are read from the device cache after the first look; only this season goes
     back to the network.
   - The FFU database through /api/app/scout (one small read, cached at Vercel's edge): the trade profile priced
     on each trade's own day, and their latest trades in every league we've crawled.
   - FFU values (the same values every other tool uses) to price trades at today's values.

   Verified before it's shown (the Data checks card lists each one):
   - Each record adds up: Sleeper's game-by-game W/L string has as many games as wins + losses + ties.
   - Each league balances: wins across the league equal losses.
   - Titles are confirmed twice: the final in the playoff bracket and the league's own "latest winner" field must
     agree. A disagreement is flagged and not counted.
   - The signup date (decoded from the Sleeper user id, calibrated on a draft's own timestamp) can't be later than
     their first league.
   - Coverage: leagues that failed to load are named, and the report says what share it's based on.
   - Trades found both in the FFU database and live on Sleeper must match.

   Opt-outs: accounts in ffu_optout get no report.
   ===================================================================== */

const SC = {q: "", R: null, busy: false, step: "", p: 0, err: null, calls: 0, lid: "", recent: store.get("scoutRecent", [])};
const SC_EPOCH = 1454362509294;   // Sleeper ids carry a timestamp (ms since this epoch, top 42 bits): draft 1265843865269567488 was created 1756163205016
const SC_URL = FFU_API + "/api/app/scout?u=";
const SC_FIRST = 2017;            // Sleeper's first fantasy football season
const SC_MAX_LG = 400, SC_MAX_TX = 16;   // league-seasons read (a 241-league manager is ~620 calls the first time, cached after), current leagues read week by week
const SC_POS = ["QB","RB","WR","TE","Picks"];
// chart colors for positions (validated for color-blind separation on the dark surface; every use is also labeled)
const SC_PC = {QB:"#F0587E", RB:"#16A890", WR:"#4A9AE8", TE:"#C97F2E", Picks:"#9B7BFF", K:"#8C98A6", DEF:"#8C98A6"};

function scJoined(id){ try{ const ms = Number(BigInt(String(id)) >> 22n) + SC_EPOCH; return ms > 1420070400000 && ms < Date.now() + 864e5 ? ms : null; }catch(e){ return null; } }
const scPf = st => (st.fpts || 0) + (st.fpts_decimal || 0)/100;
const scPp = st => (st.ppts || 0) + (st.ppts_decimal || 0)/100;
const scPa = st => (st.fpts_against || 0) + (st.fpts_against_decimal || 0)/100;
const scPct = (w, l, t) => w + l + t ? (w + t/2)/(w + l + t) : null;
const scClamp = x => Math.max(0, Math.min(1, x));
const scRec = (w, l, t) => `${w}-${l}${t ? "-" + t : ""}`;
const scMon = ms => new Date(ms).toLocaleDateString(undefined, {month: "short", year: "numeric"});

/* ---------- 1. pull: Sleeper (browser) + FFU database ---------- */
async function scRun(input){
  input = String(input || "").trim().replace(/^@/, ""); if(!input || SC.busy) return;
  Object.assign(SC, {q: input, busy: true, err: null, R: null, step: "Finding the manager on Sleeper…", p: .02, calls: 0}); render();
  try{
    const user = await getJSON(`/v1/user/${encodeURIComponent(input)}`).catch(() => null); SC.calls++;
    if(!user || !user.user_id) throw new Error(`No Sleeper account called "${input}". Check the spelling (it's their username, not their team name).`);
    const uid = String(user.user_id), cached = scCacheGet(uid);
    if(cached){ SC.R = cached; SC.busy = false; scRemember(user); render(); scReveal(); return; }
    const dbP = fetch(SC_URL + encodeURIComponent(uid)).then(r => r.ok ? r.json() : null).catch(() => null);
    if(!S.season){ const st = await getJSON("/v1/state/nfl").catch(() => ({})); S.season = st.season || String(new Date().getFullYear()); }
    const cur = +S.season, joined = scJoined(uid), from = Math.max(SC_FIRST, joined ? new Date(joined).getFullYear() : SC_FIRST);
    // their leagues, season by season (finished seasons come from the device cache after the first look)
    SC.step = "Reading their leagues, season by season…"; render();
    const yrs = []; for(let y = cur; y >= from; y--) yrs.push(y);
    const lists = await pool(yrs, 6, async y => { const a = await getJSON(`/v1/user/${uid}/leagues/nfl/${y}`, {cache: y < cur ? "prefer" : "network"}); SC.calls++; return a; });
    const db = await dbP;
    if(db && db.optout){ SC.R = {optout: true, user: scUser(user)}; SC.busy = false; render(); return; }
    let lgs = []; yrs.forEach((y, i) => { if(Array.isArray(lists[i])) for(const lg of lists[i]) lgs.push(lg); });
    const seasonsFailed = yrs.filter((y, i) => !Array.isArray(lists[i]));
    lgs = lgs.filter(lg => lg && lg.league_id).sort((a, b) => +b.season - +a.season);
    const capped = lgs.length > SC_MAX_LG ? lgs.length : 0; lgs = lgs.slice(0, SC_MAX_LG);
    // rosters for every league; the playoff bracket for every finished league that has playoffs
    const jobs = [];
    for(const lg of lgs){ const done = lg.status === "complete";
      jobs.push({lg, k: "ros", path: `/v1/league/${lg.league_id}/rosters`, fin: done});
      if(done && ((lg.settings || {}).playoff_week_start || 0) > 0) jobs.push({lg, k: "br", path: `/v1/league/${lg.league_id}/winners_bracket`, fin: true}); }
    // this season's trades and pickups, week by week, in leagues with lineups to manage (best ball has none)
    const live = lgs.filter(lg => +lg.season === cur && !((lg.settings || {}).best_ball) && lg.status !== "pre_draft").slice(0, SC_MAX_TX);
    const wk = Math.max(1, Math.min(18, S.nflWeek || S.week || 18));
    let market = null;
    if(live.length) try{ const r = await fetch(MARKET_URL + live.map(lg => lg.league_id).sort().join(",")); if(r.ok) market = await r.json(); }catch(e){}
    const fresh = market && Date.now() - market.built < 36*3.6e6 && String(market.season) === String(cur);
    for(const lg of live){ const have = fresh && market.leagues && market.leagues[lg.league_id];
      for(let w = have ? Math.max(1, wk - 1) : 1; w <= wk; w++) jobs.push({lg, k: "tx", w, path: `/v1/league/${lg.league_id}/transactions/${w}`, fin: w < wk - 1}); }
    let n = 0; SC.step = `Reading ${lgs.length} league${lgs.length === 1 ? "" : "s"} across ${yrs.length} season${yrs.length === 1 ? "" : "s"}…`; render();
    const got = await pool(jobs, 8, async j => { const d = await getJSON(j.path, {cache: j.fin ? "prefer" : "network"}); SC.calls++; n++;
      if(n % 6 === 0 || n === jobs.length){ SC.p = .05 + .85*n/jobs.length; scPaintProgress(); } return d; });
    const raw = {user, uid, cur, joined, yrs, seasonsFailed, capped, lgs, ros: {}, br: {}, tx: {}, failed: [], db, market: fresh ? market : null};
    jobs.forEach((j, i) => { const d = got[i], lid = j.lg.league_id;
      if(!d || d.error){ if(j.k === "ros") raw.failed.push(j.lg.name || lid); return; }
      if(j.k === "ros") raw.ros[lid] = d; else if(j.k === "br") raw.br[lid] = d; else if(Array.isArray(d)) (raw.tx[lid] ||= []).push(...d.map(t => normTx(t, lid))); });
    if(fresh) for(const t of market.tx || []) if(raw.tx[t.lid] !== undefined || live.some(lg => lg.league_id === t.lid)){ const a = (raw.tx[t.lid] ||= []); if(!a.some(x => x.id === t.id)) a.push(t); }
    SC.step = "Pricing their trades and checking the numbers…"; SC.p = .93; render();
    const R = scCompile(raw); await scPriceTrades(R, raw);
    R.calls = SC.calls; R.built = Date.now();
    SC.R = R; scCachePut(uid, R); scRemember(user);
  }catch(e){ SC.err = e.message || String(e); }
  SC.busy = false; render(); scReveal();
}
function scReveal(){ setTimeout(() => { const el = document.querySelector(".scback, .schero, .scsearch + .err"); if(!el) return; const hd = document.querySelector(".top"), y = el.getBoundingClientRect().top + window.scrollY - 12 - (hd ? Math.max(0, hd.getBoundingClientRect().bottom) : 0);
  if(Math.abs(window.scrollY - y) > 40) window.scrollTo({top: y, behavior: reduceMotion() ? "auto" : "smooth"}); }, 60); }
function scPaintProgress(){ const el = document.querySelector(".scprog i"); if(el) el.style.setProperty("--p", SC.p.toFixed(3)); const c = document.querySelector(".scprog .calls"); if(c) c.textContent = `${SC.calls} Sleeper calls`; }
const scUser = u => ({id: String(u.user_id), name: u.display_name || u.username, handle: u.username || "", avatar: u.avatar || null});
function scRemember(u){ const x = {q: u.username || u.display_name, name: u.display_name || u.username};
  SC.recent = [x].concat(SC.recent.filter(r => r.q.toLowerCase() !== String(x.q).toLowerCase())).slice(0, 8); store.set("scoutRecent", SC.recent); }
// a finished report stays good for 6 hours on this device (5 kept)
function scCacheGet(uid){ const c = store.get("scout:" + uid, null); return c && c.v === 3 && Date.now() - c.built < 6*3.6e6 ? c : null; }
function scCachePut(uid, R){ const keep = store.get("scoutKeys", []).filter(k => k !== uid); keep.unshift(uid);
  for(const k of keep.slice(5)) try{ localStorage.removeItem("cc:scout:" + k); }catch(e){}
  store.set("scoutKeys", keep.slice(0, 5)); store.set("scout:" + uid, R); }

/* ---------- 2. compile + verify (pure: raw Sleeper/FFU answers in, report out) ---------- */
function scCompile(raw){
  const {uid, cur} = raw, L = [], checks = [];
  let recOk = 0, recN = 0, balOk = 0, balN = 0, tConf = 0, tFlag = [], missing = 0;
  for(const lg of raw.lgs){
    const ros = raw.ros[lg.league_id]; if(!Array.isArray(ros)) continue;
    const me = ros.find(r => String(r.owner_id) === uid || (r.co_owners || []).map(String).includes(uid));
    if(!me){ missing++; continue; }
    const set = lg.settings || {}, st = me.settings || {}, w = st.wins || 0, l = st.losses || 0, t = st.ties || 0, g = w + l + t;
    const N = ros.length, pf = scPf(st), rank = 1 + ros.filter(r => scPf(r.settings || {}) > pf).length;
    const bb = !!set.best_ball, done = lg.status === "complete", pp = scPp(st);
    // check: the game-by-game string matches the record
    const rs = me.metadata && me.metadata.record; if(typeof rs === "string" && rs.length && g){ recN++; if(rs.replace(/[^WLT]/g, "").length === g) recOk++; }
    // check: the league's wins and losses balance
    if(g){ let sw = 0, sl = 0; for(const r of ros){ const s = r.settings || {}; sw += s.wins || 0; sl += s.losses || 0; } balN++; if(sw === sl) balOk++; }
    // titles and playoffs: bracket final vs the league's own winner field
    let title = null, po = null, fin2 = false, titleNote = null;
    if(done){ const br = raw.br[lg.league_id], meta = +((lg.metadata || {}).latest_league_winner_roster_id || 0) || null;
      const f = Array.isArray(br) ? br.find(m => m.p === 1) : null, bw = f && f.w != null ? +f.w : null;
      if(Array.isArray(br) && br.length) po = br.some(m => +m.t1 === me.roster_id || +m.t2 === me.roster_id);
      if(bw != null && meta != null){ if(bw === meta){ title = bw === me.roster_id; if(title) tConf++; } else { title = false; if(bw === me.roster_id || meta === me.roster_id) tFlag.push(lg.name); titleNote = "Sources disagree"; } }
      else if(bw != null || meta != null){ title = (bw ?? meta) === me.roster_id; if(title) titleNote = "One source"; }
      if(f && f.l != null && +f.l === me.roster_id) fin2 = true;
      if(title) po = true; }
    L.push({lid: lg.league_id, name: lg.name || "League", season: +lg.season, status: lg.status, type: set.type || 0, bb, N, rid: me.roster_id,
      w, l, t, g, pf, pa: scPa(st), pp, rank, pfP: N > 1 ? (N - rank)/(N - 1) : .5, eff: !bb && pp > 0 && pf > 0 && pf <= pp*1.001 && g >= 3 ? pf/pp : null,
      title, titleNote, po, fin2, done, poTeams: set.playoff_teams || 0, players: (me.players || []).map(String), lg});
  }
  const cs = L.filter(x => x.season === cur), past = L.filter(x => x.season < cur), played = L.filter(x => x.g > 0);
  const sum = a => a.reduce((o, x) => (o.w += x.w, o.l += x.l, o.t += x.t, o), {w: 0, l: 0, t: 0});
  const now = sum(cs), car = sum(L);
  const finished = L.filter(x => x.done && x.title != null), titles = L.filter(x => x.title);
  const poK = L.filter(x => x.done && x.po != null), poMade = poK.filter(x => x.po).length;
  const bySeason = [...new Set(L.map(x => x.season))].sort((a, b) => a - b).map(y => { const a = L.filter(x => x.season === y), s = sum(a);
    return {season: y, ...s, pct: scPct(s.w, s.l, s.t), n: a.length, titles: a.filter(x => x.title).length, pfP: a.length ? a.reduce((q, x) => q + x.pfP, 0)/a.length : null}; });
  // player saturation: who they roster across this season's leagues
  const sat = {}, satOf = cs.filter(x => x.players.length).length;
  for(const x of cs) for(const pid of new Set(x.players)) sat[pid] = (sat[pid] || 0) + 1;
  const saturation = Object.entries(sat).filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([pid, k]) => ({pid, n: k, of: satOf, pct: satOf ? k/satOf : 0}));
  // activity this season: their own moves, week by week
  const ridOf = {}; for(const x of cs) ridOf[x.lid] = x.rid;
  const wk = {}, liveTrades = []; let adds = 0, trades = 0, last = 0, txLeagues = 0, maxLeg = 0;
  for(const [lid, arr] of Object.entries(raw.tx)){ const rid = ridOf[lid]; if(rid == null) continue; txLeagues++;
    for(const t of arr){ if(t.status !== "complete" || !(t.rids || []).includes(rid)) continue; maxLeg = Math.max(maxLeg, t.leg || 0);
      if(t.type === "trade"){ trades++; liveTrades.push(scTradeFrom(t, lid, rid, cur)); }
      else if(t.type === "waiver" || t.type === "free_agent"){ if(!Object.values(t.adds || {}).some(r => +r === rid)) continue; adds++; }
      else continue;
      wk[t.leg || 0] = (wk[t.leg || 0] || 0) + 1; last = Math.max(last, t.ts || 0); } }
  const weeks = Array.from({length: Math.max(maxLeg, 0)}, (_, i) => wk[i + 1] || 0);
  const lgWeeks = txLeagues*Math.max(1, maxLeg);
  const effA = cs.concat(past.filter(x => x.season === cur - 1)).filter(x => x.eff != null), eff = effA.length ? effA.reduce((q, x) => q + x.eff, 0)/effA.length : null;
  const db = raw.db || {}, prof = db.profile || null;
  // trades: FFU database (every crawled league, all seasons) + live this season, matched by Sleeper id
  const dbTrades = (db.trades || []).map(t => { const i = (t.owners || []).map(String).indexOf(uid); if(i < 0) return null;
    return scTradeFrom({id: t.id, ts: Date.parse(t.ts), rids: t.rids, adds: t.adds, picks: t.picks}, t.league_id, +t.rids[i], +t.season); }).filter(Boolean);
  const byId = new Map(); let both = 0, agree = 0;
  for(const t of dbTrades) byId.set(t.id, t);
  for(const t of liveTrades){ const d = byId.get(t.id); if(d){ both++; if(scSameTrade(d, t)) agree++; } byId.set(t.id, t); }
  const names = {}; for(const x of L) names[x.lid] = x.name;
  const tradeList = [...byId.values()].sort((a, b) => b.ts - a.ts).slice(0, 12).map(t => ({...t, lg: names[t.lid] || "A league we haven't loaded", shape: db.leagues && db.leagues[t.lid] || null}));

  // ---------- checks ----------
  const lgN = raw.lgs.length, loaded = L.length + missing;
  checks.push({k: "rec", ok: recOk === recN, label: "Records add up", detail: recN ? `${recOk} of ${recN} leagues: Sleeper's game-by-game results match the win-loss record` : "No game-by-game results to compare yet"});
  checks.push({k: "bal", ok: balOk === balN, label: "Leagues balance", detail: balN ? `${balOk} of ${balN} leagues: total wins equal total losses` : "No games played yet"});
  checks.push({k: "titles", ok: !tFlag.length, label: "Titles confirmed twice", detail: titles.length || tFlag.length ? `${tConf} title${tConf === 1 ? "" : "s"} confirmed by both the playoff bracket and the league's winner field${tFlag.length ? `; not counted where they disagree: ${tFlag.join(", ")}` : ""}` : "No titles to confirm"});
  const firstSeason = L.length ? Math.min(...L.map(x => x.season)) : null, jy = raw.joined ? new Date(raw.joined).getFullYear() : null;
  checks.push({k: "joined", ok: !jy || !firstSeason || jy <= firstSeason, label: "Signup date fits", detail: jy ? `Joined ${scMon(raw.joined)}; first league found: ${firstSeason || "none"}` : "Signup date couldn't be read from the account id"});
  checks.push({k: "cover", ok: !raw.failed.length && !raw.seasonsFailed.length && !raw.capped, label: "Every league loaded", detail: `${loaded} of ${lgN} leagues read${raw.failed.length ? `; failed: ${raw.failed.slice(0, 4).join(", ")}${raw.failed.length > 4 ? "…" : ""}` : ""}${raw.seasonsFailed.length ? `; seasons that didn't load: ${raw.seasonsFailed.join(", ")}` : ""}${missing ? `; ${missing} where they've since left the league` : ""}${raw.capped ? `; only the ${SC_MAX_LG} most recent of ${raw.capped} were read, so career totals are partial` : ""}`});
  checks.push({k: "trades", ok: both === agree, label: "Trades match in both sources", detail: both ? `${agree} of ${both} trades found in the FFU database and live on Sleeper are identical` : dbTrades.length ? "No overlap to compare this time (different leagues)" : "Nothing to compare: no FFU database trades for this manager"});

  const R = {v: 3, user: scUser(raw.user), cur, joined: raw.joined, firstSeason, leagues: L.map(({players, lg, ...x}) => x),
    now: {...now, pct: scPct(now.w, now.l, now.t), n: cs.length, bb: cs.filter(x => x.bb).length, dyn: cs.filter(x => x.type === 2).length},
    career: {...car, pct: scPct(car.w, car.l, car.t), n: L.length, seasons: bySeason.length},
    titles: {n: titles.length, of: finished.length, list: titles.map(x => ({season: x.season, name: x.name, note: x.titleNote})), runnerUp: L.filter(x => x.fin2).length},
    playoffs: {made: poMade, of: poK.length, exp: poK.length ? poK.reduce((q, x) => q + (x.poTeams && x.N ? x.poTeams/x.N : .5), 0)/poK.length : null},
    pfP: played.length ? played.reduce((q, x) => q + x.pfP*x.g, 0)/played.reduce((q, x) => q + x.g, 0) : null,
    bySeason, saturation, eff, effN: effA.length,
    activity: {weeks, adds, trades, last, perWeek: lgWeeks ? adds/lgWeeks : null, leagues: txLeagues},
    db: prof ? {...prof, cats: db.cats || SC_POS} : null, excluded: db.excluded || null, dbOn: !!raw.db,
    trades: tradeList, checks, sources: {sleeper: true, ffu: !!raw.db, market: !!raw.market}};
  // expected wins from points scored (how often they'd win if every week were a coin flip weighted by points rank)
  const xw = played.reduce((q, x) => q + x.pfP*x.g, 0), aw = played.reduce((q, x) => q + x.w + x.t/2, 0);
  R.luck = played.length >= 2 ? (aw - xw)/Math.max(1, played.length) : null;
  scRate(R);
  return R;
}
function scTradeFrom(t, lid, rid, season){
  const got = [], gave = [];
  for(const [pid, r] of Object.entries(t.adds || {})) (+r === rid ? got : gave).push({id: String(pid)});
  for(const p of t.picks || []){ const x = {pick: {season: +p.season, round: +p.round}}; if(+p.to === rid) got.push(x); else if(+p.from === rid) gave.push(x); }
  const other = (t.rids || []).map(Number).find(r => r !== rid);
  return {id: String(t.id), ts: t.ts || 0, lid, rid, other, season, got, gave, teams: (t.rids || []).length};
}
function scSameTrade(a, b){ const k = s => s.map(x => x.id || `${x.pick.season}-${x.pick.round}`).sort().join(","); return k(a.got) === k(b.got) && k(a.gave) === k(b.gave); }

/* ---------- 3. the rating: shark to fish ---------- */
// Skill, not luck: points scored against the league (40% of the weight with titles and playoffs), lineup
// efficiency, trades priced on their own day, then record. Small samples are pulled toward the middle.
const SC_TIERS = [
  {k: "hole", min: 80, name: "Black Hole", c: "#A98BFF", fish: "Shark", blurb: "Elite. Value goes in and doesn't come back out. Check every offer twice."},
  {k: "nova", min: 65, name: "Supernova", c: "#FF8A5C", fish: "Shark", blurb: "Consistently strong. Expect a fair fight and few gifts."},
  {k: "star", min: 45, name: "Star", c: "#F2CF7E", fish: "Even", blurb: "Solid and steady. Wins some, loses some."},
  {k: "comet", min: 30, name: "Comet", c: "#46E6F5", fish: "Fish", blurb: "Shows flashes, but doesn't hold it. Good timing beats them."},
  {k: "debris", min: 0, name: "Space Debris", c: "#8C98A6", fish: "Fish", blurb: "Drifting. Often the friendliest partner for your offers."}];
const SC_PROTO = {k: "proto", name: "Protostar", c: "#C9B8FF", fish: "Unrated", blurb: "Not enough history yet: under three league-seasons with games played."};
function scRate(R){
  const L = R.leagues.filter(x => x.g > 0), n = L.length, parts = [];
  const add = (k, label, v, w, raw) => { if(v != null && isFinite(v)) parts.push({k, label, v: scClamp(v), w, raw}); };
  add("pf", "Points scored vs league", R.pfP, .30, R.pfP != null ? `Top ${Math.max(1, Math.round((1 - R.pfP)*100))}% on average` : "");
  const fin = R.titles.of, avgN = L.length ? L.reduce((q, x) => q + x.N, 0)/L.length : 12;
  if(fin >= 1){ const rate = (R.titles.n + 2/avgN)/(fin + 2); add("titles", "Titles", rate*avgN/3, .20, `${R.titles.n} in ${fin} finished league${fin === 1 ? "" : "s"} (typical: 1 in ${Math.round(avgN)})`); }
  if(R.playoffs.of >= 1){ const e = R.playoffs.exp || .5, r = (R.playoffs.made + 2*e)/(R.playoffs.of + 2); add("po", "Playoff trips", .5 + (r - e)/(2*Math.max(e, 1 - e)), .10, `${R.playoffs.made} of ${R.playoffs.of} (typical: ${Math.round(e*100)}%)`); }
  if(R.eff != null && R.effN >= 1) add("eff", "Lineup efficiency", (R.eff - .78)/.16, .15, `${Math.round(R.eff*100)}% of their best possible score`);
  if(R.db && R.db.pricing != null && R.db.pricedN >= 3){ const g = R.db.pricing/1000; add("trade", "Trade results", .5 - g*2.5, .10, g > .02 ? `Gives ~${Math.round(g*100)}% more than they get` : g < -.02 ? `Gets ~${Math.round(-g*100)}% more than they give` : "Trades near even"); }
  const pc = R.career.pct; if(pc != null) add("win", "Win rate", .5 + (pc - .5)*1.6, .15, `${Math.round(pc*100)}% career`);
  const tw = parts.reduce((q, p) => q + p.w, 0), raw = tw ? parts.reduce((q, p) => q + p.v*p.w, 0)/tw*100 : 50;
  const score = Math.round(50 + (raw - 50)*n/(n + 3));
  R.score = {v: score, raw: Math.round(raw), parts: parts.map(p => ({...p, share: p.w/tw})), n};
  R.tier = n < 3 ? SC_PROTO : SC_TIERS.find(t => score >= t.min);
  R.badges = scBadges(R); R.angles = scAngles(R);
}
function scBadges(R){
  const b = [], a = R.activity, d = R.db, pr = d && d.pricedN >= 4 ? d.pricing/1000 : null;
  if(pr != null && pr <= -.06) b.push({k: "fleece", t: "Fleecer", d: `Gets ~${Math.round(-pr*100)}% more than they give, valued on each trade's own day (${d.pricedN} trades)`});
  if(pr != null && pr >= .06) b.push({k: "spend", t: "Big Spender", d: `Pays ~${Math.round(pr*100)}% over value, priced on each trade's own day (${d.pricedN} trades)`});
  const tn = Math.max(d ? d[0] || d.n || 0 : 0, a.trades);
  if(tn >= 12) b.push({k: "machine", t: "Trade Machine", d: `${tn} trades this season`});
  else if(!tn && R.now.n - R.now.bb >= 3) b.push({k: "vault", t: "The Vault", d: `No trades this season in ${R.now.n - R.now.bb} leagues with trading`});
  const top = R.saturation[0]; if(top && top.n >= 4 && top.pct >= .5) b.push({k: "collect", t: "Collector", d: `Rosters ${pname(top.pid)} in ${top.n} of ${top.of} leagues`});
  if(a.perWeek != null && a.perWeek >= 1.2) b.push({k: "tinker", t: "Tinkerer", d: `${a.perWeek.toFixed(1)} pickups per league per week`});
  const quiet = a.leagues && (!a.last || Date.now() - a.last > 30*864e5);
  if(quiet || (R.eff != null && R.eff < .75)) b.push({k: "ghost", t: "Ghost", d: quiet ? `No moves in ${a.last ? "over 30 days" : "any league this season"}` : `Sets only ${Math.round(R.eff*100)}% of their best possible score`});
  if(R.eff != null && R.eff >= .9 && R.effN >= 2) b.push({k: "ace", t: "Lineup Ace", d: `${Math.round(R.eff*100)}% of their best possible score, every week`});
  if(R.luck != null && R.luck >= 1.2) b.push({k: "lucky", t: "Lucky", d: `About ${R.luck.toFixed(1)} more wins per league than their points deserve`});
  if(R.luck != null && R.luck <= -1.2) b.push({k: "unlucky", t: "Snakebitten", d: `About ${(-R.luck).toFixed(1)} fewer wins per league than their points deserve`});
  if(R.now.n >= 4 && R.now.bb/R.now.n >= .6) b.push({k: "bb", t: "Best Ball Grinder", d: `${R.now.bb} of ${R.now.n} leagues this season are best ball`});
  if(R.now.dyn >= 3) b.push({k: "dyn", t: "Dynasty Lifer", d: `${R.now.dyn} dynasty leagues`});
  if(R.titles.n >= 3) b.push({k: "rings", t: "Ring Collector", d: `${R.titles.n} titles`});
  return b;
}
function scAngles(R){
  const out = [], d = R.db, a = R.activity, cats = (d && d.cats) || SC_POS;
  const top = R.saturation.find(s => s.n >= 3 && s.pct >= .4);
  if(top) out.push({k: "sat", t: `Rosters <b>${esc(pname(top.pid))}</b> in ${top.n} of ${top.of} leagues. A believer: sell him to them, don't try to buy him.`});
  const pr = d && d.pricedN >= 3 ? d.pricing/1000 : null;
  if(pr != null && pr >= .04) out.push({k: "price", t: `Has paid <b>~${Math.round(pr*100)}% over value</b> on trade day. Open near fair; they'll stretch.`});
  else if(pr != null && pr <= -.04) out.push({k: "price", t: `Wins their trades by <b>~${Math.round(-pr*100)}%</b>. Check every offer they send against FFU values.`});
  if(d && Array.isArray(d.buy)){ const bi = d.buy.indexOf(Math.max(...d.buy)), si = Array.isArray(d.sell) ? d.sell.indexOf(Math.max(...d.sell)) : -1;
    if(d.buy[bi] >= 30) out.push({k: "buys", t: `Buys <b>${cats[bi] === "Picks" ? "draft picks" : cats[bi] + "s"}</b> most (${d.buy[bi]}% of what they take in)${si >= 0 && si !== bi && d.sell[si] >= 30 ? ` and sells ${cats[si] === "Picks" ? "picks" : cats[si] + "s"}` : ""}. Lead with that.`}); }
  if(a.leagues && a.last && Date.now() - a.last > 21*864e5) out.push({k: "slow", t: `Slow to move: last pickup or trade ${esc(ago(a.last))}. Send one clean offer with a message.`});
  else if(a.trades >= 6) out.push({k: "busy", t: `Deals often (${a.trades} trades this season). Expect a counteroffer; leave room for one.`});
  if(R.tier && (R.tier.k === "debris" || R.tier.k === "comet")) out.push({k: "tier", t: `Rated <b>${R.tier.name}</b>: below-average results. Fair offers framed around their needs tend to land.`});
  else if(R.tier && R.tier.k === "hole") out.push({k: "tier", t: `Rated <b>Black Hole</b>: top results across the board. Don't send your first offer as your best one.`});
  if(!out.length) out.push({k: "none", t: "Not enough trades or overlap yet to read their habits. Start with a fair, simple 1-for-1."});
  return out.slice(0, 3);
}

/* ---------- 4. price trades at today's FFU values ---------- */
async function scPriceTrades(R, raw){
  const lgById = {}; for(const lg of raw.lgs) lgById[lg.league_id] = lg;
  const keyOf = t => { const lg = lgById[t.lid]; if(lg) return fcKey(lg); const s = t.shape; if(!s) return null;
    return `${s.qbs === 2 ? 2 : 1}|${nearest(s.teams || 12, [8,10,12,14])}|${nearest(s.ppr == null ? 1 : s.ppr, [0,.5,1])}|${(s.type || 0) >= 1 ? 1 : 0}`; };
  for(const t of R.trades){ const k = keyOf(t); if(!k) continue;
    try{ const fc = await fcValues(k), val = x => x.pick ? (fc.picks[`${x.pick.season} ${["1st","2nd","3rd","4th"][x.pick.round - 1]}`] || (x.pick.round <= 4 ? 300 : 150)) : ((fc.players[x.id] || {}).v || 0);
      for(const x of t.got.concat(t.gave)){ x.v = val(x); if(x.id){ const p = fc.players[x.id]; x.pos = p ? p.pos : (((S.proj || {})[x.id] || {}).player || {}).position || ""; x.nm = p && p.name ? p.name : pname(x.id); } }
      const G = pmOf(t.got), V = pmOf(t.gave); if(G > 0 || V > 0) t.edge = (G - V)/Math.max(G, V); t.dyn = k.endsWith("|1"); }catch(e){}
    for(const x of t.got.concat(t.gave)) if(x.id && !x.nm) x.nm = pname(x.id); }
  for(const s of R.saturation) s.nm = pname(s.pid);
}

/* ---------- 5. the screen ---------- */
VIEWS.add("scout");
function scTierIcon(k, s = 22){
  const P = {hole: '<circle cx="12" cy="12" r="4.2" fill="currentColor" opacity=".25"/><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="3.6" transform="rotate(-18 12 12)"/>',
    nova: '<circle cx="12" cy="12" r="3.4"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/>',
    star: '<path d="M12 3l2.3 6.2L20.5 12l-6.2 2.3L12 21l-2.3-6.7L3.5 12l6.2-2.8z"/>',
    comet: '<circle cx="16" cy="8" r="3.2"/><path d="M13.6 10.4L4 20M15 11.8l-6.5 6.5M12.2 9l-6.5 6.5"/>',
    debris: '<path d="M5 9l3-3 3 1 1 3-3 2-3-1z"/><path d="M14 14l3-1 2 2-1 3-3 0-1-2z"/><circle cx="17.5" cy="6.5" r="1.2"/><circle cx="7" cy="17.5" r="1"/>',
    proto: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" stroke-dasharray="2 3"/>'};
  return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || P.proto}</svg>`;
}
function scSearch(){
  scMates();   // loads the league blueprints the list's "Full report" links need
  let h = `<form class="glass scsearch" data-scform="1" autocomplete="off"><label for="scq">Scout any Sleeper username</label><div class="scrow"><input id="scq" name="scq" type="search" inputmode="search" spellcheck="false" autocapitalize="none" placeholder="e.g. jahswor" value="${esc(SC.busy ? SC.q : "")}" ${SC.busy ? "disabled" : ""}><button class="pri" type="submit" ${SC.busy ? "disabled" : ""}>Scout</button></div>`;
  const fold = !!(SC.R || SC.busy), extra = [];
  if(SC.recent.length) extra.push(`<div class="screc"><small>Recent</small>${SC.recent.map(r => `<button type="button" class="scchip ghosty" data-scq="${esc(r.q)}">${esc(r.name)}</button>`).join("")}</div>`);
  if(extra.length) h += fold ? `<details class="scmore"><summary>Recent reports</summary>${extra.join("")}</details>` : extra.join("");
  return h + `</form>`;
}
function scMates(){
  const lgs = [], by = {};
  if(!S.bp){ if(typeof loadBlueprints === "function" && !S.bpLoading && S.results && S.results.length) setTimeout(() => loadBlueprints().then(() => { if(S.view === "scout") render(); }).catch(() => {}), 0); return {lgs, by}; }
  for(const b of S.bp){ const id = b.lg.league_id, m = b.teams.filter(t => t !== b.me && t.owner).map(t => ({id: t.owner, name: t.name}));
    if(m.length){ lgs.push({id, name: b.lg.name}); by[id] = m; } }
  return {lgs, by};
}
function viewScout(){
  let h = `<section class="pagehead">${backBtn("trades", "Trades")}<h1 class="h1">Manager Scout</h1><div class="sub">Your league-mates ranked by how likely they are to trade with you. Open anyone's full report, or search any Sleeper username.</div></section>`;
  h += scSearch();
  if(SC.busy) return h + `<div class="glass scload"><div class="scprog" style="--p:${SC.p}"><span class="pospin" aria-hidden="true"></span><span class="t"><b>${esc(SC.step)}</b><small class="calls">${SC.calls} Sleeper calls</small></span><i style="--p:${SC.p.toFixed(3)}"></i></div><div class="skel" aria-hidden="true"><i style="height:150px"></i><i style="height:90px"></i><i style="height:260px"></i></div></div>`;
  if(SC.err) return h + `<div class="err">${esc(SC.err)}</div>` + scList();
  const R = SC.R;
  if(!R) return h + scList();
  h += `<button class="ghost sm scback" data-scback="1">${svgI("managers", 15)}All league-mates</button>`;
  if(R.optout) return h + `<div class="glass ccempty"><b>${esc(R.user.name)}</b> asked to be left out of FFU, so there's no report for this account.</div>`;
  return h + scReport(R);
}
// Dec 21: Manager Scout and Leaguemate Report are one page. With no report open it lists your league-mates by trade fit
// (the old Managers page, each card with "Full report"); a report has a way back to that list.
function scList(){ return viewManagers().replace(/^<section class="pagehead">[\s\S]*?<\/section>/, ""); }
function scEmpty(){
  return `<div class="glass scempty"><div class="sclad">${SC_TIERS.slice().reverse().map(t => `<span style="--tc:${t.c}">${scTierIcon(t.k, 20)}<b>${t.name}</b><small>${t.fish}</small></span>`).join("")}</div><p>Type a username, or pick a leaguemate above. The first report reads Sleeper directly and takes a few seconds; finished seasons are saved on this device, so the next look is instant.</p></div>`;
}
const scPctS = x => x == null ? "–" : `${Math.round(x*100)}%`;
function scRing(v, c){ const r = 34, C = 2*Math.PI*r, f = scClamp(v/100);
  return `<svg class="scring" viewBox="0 0 84 84" role="img" aria-label="Rating ${v} out of 100"><circle cx="42" cy="42" r="${r}" fill="none" stroke="var(--hair-2)" stroke-width="7"/><circle cx="42" cy="42" r="${r}" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(C*f).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 42 42)"/><text x="42" y="47" text-anchor="middle">${v}</text></svg>`; }
function scReport(R){
  const T = R.tier, u = R.user, av = u.avatar ? `<img src="https://sleepercdn.com/avatars/thumbs/${esc(u.avatar)}" alt="" loading="lazy" onerror="this.remove()">` : "";
  const shared = (S.raw || []).find(x => x && x.mine && x.lg && String(x.mine.owner_id) !== R.user.id && R.leagues.some(l => l.lid === x.lg.league_id));
  let h = `<article class="glass schero" style="--tc:${T.c}"><div class="scid"><span class="scav" data-i="${esc((u.name || "?")[0].toUpperCase())}">${av}</span><div class="t"><b>${esc(u.name)}</b><small>${u.handle && u.handle !== u.name ? "@" + esc(u.handle) + " · " : ""}${R.joined ? `On Sleeper since ${scMon(R.joined)}` : R.firstSeason ? `First league ${R.firstSeason}` : "New to Sleeper"} · ${R.now.n} league${R.now.n === 1 ? "" : "s"} this season</small></div>${scRing(R.score.v, T.c)}</div>
    <div class="sctier"><span class="ptier" style="--tc:${T.c}">${scTierIcon(T.k, 18)}${T.name}</span><span class="scfish">${T.fish}</span><p>${esc(T.blurb)}</p></div>
    ${R.tier.k === "proto" ? "" : `<div class="scscale" role="img" aria-label="Shark meter: ${R.score.v} of 100">${SC_TIERS.slice().reverse().map((t, i, a) => `<i style="--c:${t.c};--w:${((i === a.length - 1 ? 100 : a[i + 1].min) - t.min)}" title="${t.name}: ${t.min}+"></i>`).join("")}<b style="--x:${R.score.v}"></b></div><div class="scscalel"><span>Fish</span><span>Shark</span></div>`}
  </article>`;
  // headline numbers
  const tile = (big, lab, sub, hot) => `<div class="pst${hot ? " hot" : ""}"><b>${big}</b><small>${lab}</small>${sub ? `<em>${sub}</em>` : ""}</div>`;
  h += `<div class="pstats n4 scstats" style="--n:4;--tc:${T.c}">${tile(R.now.n ? scRec(R.now.w, R.now.l, R.now.t) : "–", "This season", R.now.pct != null ? scPctS(R.now.pct) + " wins" : "No games yet")}${tile(scRec(R.career.w, R.career.l, R.career.t), "Career", `${scPctS(R.career.pct)} · ${R.career.seasons} season${R.career.seasons === 1 ? "" : "s"}`)}${tile(String(R.titles.n), R.titles.n === 1 ? "Title" : "Titles", R.titles.of ? `in ${R.titles.of} finished` : "None finished", R.titles.n > 0)}${tile(R.playoffs.of ? scPctS(R.playoffs.made/R.playoffs.of) : "–", "Playoff rate", R.playoffs.of ? `${R.playoffs.made} of ${R.playoffs.of}` : "")}</div>`;
  // trade angle
  h += `<section class="glass scangle"><h2>Trade angle</h2><ul>${R.angles.map(a => `<li>${a.t}</li>`).join("")}</ul>${shared ? `<button class="ghost tint" data-scbuild="${esc(JSON.stringify({lid: shared.lg.league_id, uid: u.id}))}">Build an offer to ${esc(u.name)}</button>` : ""}</section>`;
  if(R.badges.length) h += `<div class="scbadges">${R.badges.map(b => `<span class="scbadge b-${b.k}" tabindex="0" title="${esc(b.d)}"><b>${esc(b.t)}</b><small>${esc(b.d)}</small></span>`).join("")}</div>`;
  h += `<div class="scgrid"><div class="sccol">`;
  // rating breakdown
  h += `<section class="glass scsec"><h2>How the rating is built</h2><div class="scparts">${R.score.parts.map(p => `<div class="scpart"><span class="l"><b>${esc(p.label)}</b><small>${esc(p.raw)}</small></span><span class="m" role="img" aria-label="${Math.round(p.v*100)} of 100"><i style="--v:${p.v.toFixed(3)};--c:${T.c}"></i></span><span class="v">${Math.round(p.v*100)}</span></div>`).join("")}</div><p class="scfine">Weights: ${R.score.parts.map(p => `${esc(p.label.toLowerCase())} ${Math.round(p.share*100)}%`).join(", ")}. Based on ${R.score.n} league-season${R.score.n === 1 ? "" : "s"} with games; small samples are pulled toward 50.</p></section>`;
  // seasons chart
  h += scSeasonChart(R);
  // saturation
  if(R.saturation.length) h += `<section class="glass scsec"><h2>Who they keep rostering</h2><p class="scfine">Players on their roster in two or more of this season's ${R.saturation[0].of} leagues.</p><ul class="scsat">${R.saturation.map(s => { const pos = ((S.proj[s.pid] || {}).player || {}).position || "";
      return `<li title="${esc(s.nm || pname(s.pid))}: ${s.n} of ${s.of} leagues">${headshot(s.pid, "head sm")}<span class="n"><b>${esc(s.nm || pname(s.pid))}</b>${pos ? `<small style="--c:${SC_PC[pos] || "#8C98A6"}">${pos}</small>` : ""}</span><span class="bar"><i style="--v:${s.pct.toFixed(3)}"></i></span><span class="v">${s.n}/${s.of}</span></li>`; }).join("")}</ul></section>`;
  h += `</div><div class="sccol">`;
  // how they trade (FFU database)
  h += scTradeStyle(R);
  h += scTrades(R);
  h += scActivity(R);
  h += `</div></div>`;
  h += scLeagues(R);
  h += scChecks(R);
  return h;
}
function scSeasonChart(R){
  const a = R.bySeason.filter(s => s.pct != null); if(!a.length) return "";
  const W = 320, H = 150, pl = 30, pr = 6, pt = 18, pb = 22, bw = Math.min(24, (W - pl - pr)/a.length*.55), step = (W - pl - pr)/a.length, y = v => pt + (1 - v)*(H - pt - pb);
  let g = `<line x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}" class="ax"/><line x1="${pl}" x2="${W - pr}" y1="${y(.5)}" y2="${y(.5)}" class="mid"/><text x="${pl - 5}" y="${y(.5) + 3}" class="tk">50%</text><text x="${pl - 5}" y="${y(1) + 3}" class="tk">100%</text>`;
  a.forEach((s, i) => { const x = pl + step*i + (step - bw)/2, top = y(s.pct), hgt = Math.max(2, y(0) - top), r = Math.min(4, hgt/2);
    g += `<g class="bar" tabindex="0"><title>${s.season}: ${scRec(s.w, s.l, s.t)} (${scPctS(s.pct)}) in ${s.n} league${s.n === 1 ? "" : "s"}${s.titles ? `, ${s.titles} title${s.titles === 1 ? "" : "s"}` : ""}</title><rect x="${x - 4}" y="${pt}" width="${bw + 8}" height="${H - pt - pb}" fill="transparent"/>
      <path d="M${x},${y(0)}V${top + r}q0,-${r} ${r},-${r}h${bw - 2*r}q${r},0 ${r},${r}V${y(0)}z" fill="${s.pct >= .5 ? "var(--cyan)" : "#5A6B8C"}"/>
      <text x="${x + bw/2}" y="${top - 5}" class="vl">${Math.round(s.pct*100)}</text>${s.titles ? `<text x="${x + bw/2}" y="${top - 16}" class="tr">${"★".repeat(Math.min(3, s.titles))}</text>` : ""}
      <text x="${x + bw/2}" y="${H - 6}" class="xl">${a.length > 6 ? "’" + String(s.season).slice(2) : s.season}</text></g>`; });
  return `<section class="glass scsec"><h2>Win rate by season</h2><p class="scfine">All leagues combined; the line is .500. ★ = a title that season.</p><svg class="scchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Win rate by season">${g}</svg></section>`;
}
function scTradeStyle(R){
  const d = R.db;
  if(!R.dbOn) return `<section class="glass scsec"><h2>How they trade</h2><p class="scfine">The FFU trade database didn't answer, so this uses live Sleeper trades only.</p></section>`;
  if(R.excluded) return `<section class="glass scsec"><h2>How they trade</h2><p class="scfine">High-volume account (${R.excluded[0]} trades in ${R.excluded[1]} leagues this season), so it's left out of FFU values and trade profiles.</p></section>`;
  if(!d) return `<section class="glass scsec"><h2>How they trade</h2><p class="scfine">No trades from this manager in the FFU database yet (we crawl more leagues every 6 hours).</p></section>`;
  const cats = d.cats || SC_POS, bars = (arr, lab) => `<div class="scmix"><small>${lab}</small>${cats.map((c, i) => `<div class="r" title="${c}: ${arr[i] || 0}% of value"><span class="k"><i style="--c:${SC_PC[c]}"></i>${c}</span><span class="bar"><i style="--v:${((arr[i] || 0)/100).toFixed(3)};--c:${SC_PC[c]}"></i></span><span class="v">${arr[i] || 0}%</span></div>`).join("")}</div>`;
  const pr = d.pricing == null ? null : d.pricing/1000, n = d[0] || d.n;
  return `<section class="glass scsec"><h2>How they trade</h2><div class="sckv"><span><b>${d.trades ?? n ?? 0}</b><small>trades this season</small></span><span><b>${d.leagues || 0}</b><small>leagues traded in</small></span><span><b>${pr == null ? "–" : (pr > 0 ? "+" : "") + Math.round(pr*100) + "%"}</b><small>${pr == null ? "not priced yet" : pr > .02 ? "pays over value" : pr < -.02 ? "wins on value" : "trades even"}</small></span></div><div class="scmixes">${bars(d.buy || [], "What they take in")}${bars(d.sell || [], "What they send out")}</div><p class="scfine">From the FFU trade database (every league we've crawled, not just yours), each trade valued on its own day${d.pricedN ? `; ${d.pricedN} priced` : ""}.</p></section>`;
}
function scTrades(R){
  if(!R.trades.length) return `<section class="glass scsec"><h2>Recent trades</h2><p class="scfine">No trades found${R.activity.leagues ? " this season" : ""}.</p></section>`;
  const side = a => a.length ? a.map(x => x.pick ? `<span class="pk">${x.pick.season} R${x.pick.round}</span>` : `<span>${esc(x.nm || pname(x.id))}${x.pos ? ` <small style="--c:${SC_PC[x.pos] || "#8C98A6"}">${x.pos}</small>` : ""}</span>`).join("") : "<span class=\"sub\">Nothing</span>";
  return `<section class="glass scsec"><h2>Recent trades</h2><ol class="sctr">${R.trades.slice(0, 10).map((t, i) => { const e = t.edge, col = e == null ? "" : e > .08 ? "up" : e < -.08 ? "dn" : "ev";
    return `${i === 5 ? `</ol><details class="scmoretr"><summary>${Math.min(10, R.trades.length) - 5} more trade${Math.min(10, R.trades.length) - 5 === 1 ? "" : "s"}</summary><ol class="sctr">` : ""}<li><div class="h"><b>${esc(t.lg)}</b><small>${t.ts ? new Date(t.ts).toLocaleDateString(undefined, {month: "short", day: "numeric", year: new Date(t.ts).getFullYear() !== new Date().getFullYear() ? "numeric" : undefined}) : ""}</small>${e != null ? `<span class="edge ${col}" title="At today's FFU values">${col === "ev" ? "Even" : (e > 0 ? "+" : "") + Math.round(e*100) + "%"}</span>` : ""}</div><div class="sides"><div><small>Got</small>${side(t.got)}</div><div><small>Gave</small>${side(t.gave)}</div></div></li>`; }).join("")}</ol>${R.trades.length > 5 ? "</details>" : ""}<p class="scfine">Chips: how each trade looks at today's FFU values for that league's format (+ = they came out ahead). The trade-day verdict is in "How they trade".</p></section>`;
}
function scActivity(R){
  const a = R.activity; if(!a.leagues) return `<section class="glass scsec"><h2>Activity</h2><p class="scfine">No leagues with lineups to manage this season${R.now.bb ? " (best ball only)" : ""}.</p>${R.eff != null ? `<div class="sckv"><span><b>${scPctS(R.eff)}</b><small>lineup efficiency</small></span></div>` : ""}</section>`;
  const W = 320, H = 70, mx = Math.max(1, ...a.weeks), n = a.weeks.length || 1, step = W/n, bw = Math.min(16, step*.62);
  const bars = a.weeks.map((v, i) => { const hh = v ? Math.max(3, v/mx*(H - 16)) : 0, x = i*step + (step - bw)/2, r = Math.min(3, hh/2);
    return `<g tabindex="0"><title>Week ${i + 1}: ${v} move${v === 1 ? "" : "s"}</title><rect x="${i*step}" y="0" width="${step}" height="${H}" fill="transparent"/>${hh ? `<path d="M${x},${H - 12}V${H - 12 - hh + r}q0,-${r} ${r},-${r}h${bw - 2*r}q${r},0 ${r},${r}V${H - 12}z" fill="var(--violet)"/>` : `<rect x="${x}" y="${H - 13}" width="${bw}" height="1" fill="var(--hair-3)"/>`}${(i + 1) % (n > 12 ? 3 : 2) === 1 ? `<text x="${x + bw/2}" y="${H - 1}" class="xl">${i + 1}</text>` : ""}</g>`; }).join("");
  return `<section class="glass scsec"><h2>Activity this season</h2><div class="sckv"><span><b>${a.adds}</b><small>pickups</small></span><span><b>${a.trades}</b><small>trades</small></span><span><b>${a.last ? esc(ago(a.last)) : "–"}</b><small>last move</small></span><span><b>${scPctS(R.eff)}</b><small>lineup efficiency</small></span></div>
    <svg class="scchart act" viewBox="0 0 ${W} ${H}" role="img" aria-label="Moves per week">${bars}</svg><p class="scfine">Waiver and free-agent pickups plus trades, by week, across ${a.leagues} league${a.leagues === 1 ? "" : "s"} with lineups (best ball left out). Lineup efficiency: points scored as a share of their best possible lineup (Sleeper's max points), this season and last.</p></section>`;
}
function scLeagues(R){
  const cur = R.leagues.filter(x => x.season === R.cur), past = R.leagues.filter(x => x.season < R.cur);
  const typ = x => x.bb ? "Best ball" : ["Redraft", "Keeper", "Dynasty"][x.type] || "Redraft";
  const fin = x => x.title ? `<span class="scwin">★ Champion</span>` : x.fin2 ? "Runner-up" : x.done ? (x.po ? "Playoffs" : x.po === false ? "Missed" : "–") : `<span class="sub">Live</span>`;
  const row = x => `<tr><td><b>${esc(x.name)}</b><small>${typ(x)} · ${x.N} teams</small></td><td class="num">${x.g ? scRec(x.w, x.l, x.t) : "–"}</td><td class="num">${x.g ? `${x.rank}<small>/${x.N}</small>` : "–"}</td><td>${fin(x)}</td></tr>`;
  const tbl = a => `<div class="sctbl"><table><thead><tr><th>League</th><th>Record</th><th title="Rank in points scored">PF rank</th><th>Finish</th></tr></thead><tbody>${a.map(row).join("")}</tbody></table></div>`;
  return `<section class="glass scsec"><h2>Leagues</h2>${cur.length ? `<h3>${R.cur} · ${cur.length}</h3>${tbl(cur)}` : ""}${past.length ? `<details${cur.length ? "" : " open"}><summary>Past seasons · ${past.length} league${past.length === 1 ? "" : "s"}${R.titles.list.length ? ` · ${R.titles.list.length} title${R.titles.list.length === 1 ? "" : "s"}` : ""}</summary>${tbl(past)}</details>` : ""}</section>`;
}
function scChecks(R){
  const ok = R.checks.filter(c => c.ok).length;
  return `<details class="glass scchecks"><summary><span class="scok ${ok === R.checks.length ? "all" : "some"}">${ok === R.checks.length ? "✓" : "!"}</span><b>Data checks: ${ok} of ${R.checks.length} passed</b><small>${R.calls || 0} Sleeper calls · ${R.built ? "built " + esc(ago(R.built)) : ""}</small></summary><ul>${R.checks.map(c => `<li class="${c.ok ? "ok" : "no"}"><b>${c.ok ? "✓" : "!"} ${esc(c.label)}</b><span>${esc(c.detail)}</span></li>`).join("")}</ul><p class="scfine">Sources: Sleeper's public API (records, rosters, playoff brackets, transactions${R.sources.market ? "; the FFU nightly copy for earlier weeks" : ""}), the FFU trade database${R.sources.ffu ? "" : " (unavailable this time)"}, and FFU values for pricing. Reports are saved on this device for 6 hours. <button class="ghost sm" data-screfresh="1">Rebuild now</button></p></details>`;
}

/* ---------- wiring ---------- */
document.addEventListener("submit", e => { const f = e.target.closest("[data-scform]"); if(!f) return; e.preventDefault(); const q = (f.querySelector("#scq") || {}).value; scRun(q); });
document.addEventListener("change", e => { if(e.target.dataset && e.target.dataset.sclg){ SC.lid = e.target.value; render(); } });
document.addEventListener("click", e => {
  const t = e.target.closest("[data-scq],[data-scout],[data-scbuild],[data-screfresh],[data-scback]"); if(!t) return;
  if(t.dataset.scback){ SC.R = null; SC.err = null; SC.q = ""; render(); try{ scrollTo({top: 0}); }catch(_){} return; }
  if(t.dataset.scq){ scRun(t.dataset.scq); return; }
  if(t.dataset.scout){ if(S.view !== "scout") go("scout"); scRun(t.dataset.scout); try{ scrollTo({top: 0}); }catch(_){} return; }
  if(t.dataset.screfresh && SC.R){ try{ localStorage.removeItem("cc:scout:" + SC.R.user.id); }catch(_){} scRun(SC.R.user.handle || SC.R.user.id); return; }
  if(t.dataset.scbuild){ try{ const d = JSON.parse(t.dataset.scbuild), b = (S.bp || []).find(x => x.lg.league_id === d.lid), tm = b && b.teams.find(x => String(x.owner) === String(d.uid));
    if(tm && typeof loadIntoBuilder === "function") loadIntoBuilder({lid: d.lid, rid: tm.rid, give: [], get: []}, false); else go("trades"); }catch(err){ console.warn(err); } }
});
// ?go=scout&u=username opens a report straight away
{ const qs = new URLSearchParams(typeof FFU_QS === "string" ? FFU_QS : location.search), q = qs.get("u"); if(q) SC.q = q; if(qs.get("go") === "scout" && typeof ffuGoTo === "function") ffuGoTo("scout"); }
{ const base = render; render = function(){ const r = base.apply(this, arguments); if(S.view === "scout" && SC.q && !SC.R && !SC.busy && !SC.err && !SC.auto){ SC.auto = 1; setTimeout(() => scRun(SC.q), 0); } return r; }; }

/* ---------- where it lives ---------- */
{ const g = CC_TOOLS.find(x => x[0] === "Trades"); if(g && !g[1].some(x => x[0] === "scout")) g[1].splice(3, 0, ["scout", "Manager Scout", "managers", "#FF9A5C", {go: "scout"}, 1]); }
{ const st = WSTAGES.find(s => s.id === "trade"); if(st && !st.tools.includes("scout")) st.tools.push("scout"); }
WTOOL.scout = {d: "Who to trade with", what: "Your league-mates ranked by trade fit. Open anyone, or type a Sleeper username, for their record across every league, titles, recent trades, the players they keep rostering, how active they are, and a shark-to-fish rating with three trade angles.",
  when: "Before you send an offer, or when a new manager joins a league.", steps: ["Pick a league-mate near the top, or search a username", "Read the rating and the trade angle", "Build an offer from the report"], min: 1};
if(typeof WRENAME !== "undefined") WRENAME.scout = "Manager Scout";
JUMPS.push({k: "scout", icon: "managers", label: "Manager Scout", detail: "League-mates by trade fit, or scout any Sleeper user", words: "scout scouting report leaguemate league mate manager rival opponent shark fish username lookup search profile record history championships titles who is", run: () => go("scout")});
if(typeof RELATED !== "undefined"){ RELATED.scout = ["managers", "trade", "offers"]; if(RELATED.managers && !RELATED.managers.includes("scout")) RELATED.managers.unshift("scout"); }
if(typeof TOOL_ORDER !== "undefined" && !TOOL_ORDER.includes("scout")) TOOL_ORDER.splice(TOOL_ORDER.indexOf("managers") + 1, 0, "scout");
{ const base = toolStatus; toolStatus = function(id){ if(id !== "scout") return base(id); return {t: SC.R && SC.R.user ? `Last: ${SC.R.user.name}` : "Scout any Sleeper manager"}; }; }
// "scout jahswor" / "who is jahswor" in the ask bar
{ const base = interpret;
  interpret = function(raw){ const I = base(raw), low = raw.toLowerCase();
    if(/\b(scout|leaguemate|league-mate|shark|fish|who is|manager report)\b/.test(low)){ const j = JUMPS.find(z => z.k === "scout"), m = raw.match(/\b(?:scout|who is)\s+@?([A-Za-z0-9_]{2,25})\b/i);
      I.list = I.list.filter(z => z.label !== j.label); I.list.unshift({icon: j.icon, label: m ? `Scout ${m[1]}` : j.label, detail: j.detail, run: m ? () => { go("scout"); scRun(m[1]); } : j.run, score: 999}); }
    return I; }; }
// Managers cards get a "Full report" link
{ const base = viewManagers; viewManagers = function(){ let h = base(); if(!MG.data) return h;
    const own = {}; for(const b of S.bp || []) for(const t of b.teams) if(t.owner) own[b.lg.league_id + ":" + t.rid] = t.owner;
    let i = 0; const rows = MG.data.slice();
    return h.replace(/<article class="glass ccmgr"([^>]*)><div class="ccmgr-h"><div><b>([^<]*)<\/b>/g, (m0, a, nm) => { const r = rows.find(x => esc(x.name) === nm), o = r && own[r.lid + ":" + r.rid]; i++;
      return o ? `<article class="glass ccmgr"${a}><div class="ccmgr-h"><div><b>${nm}</b><button class="scmini" data-scout="${esc(o)}" title="Open the full report">Full report →</button>` : m0; }); }; }
