// Deterministic fake Sleeper + FantasyCalc data for exercising the app offline.
let seed = 42;
// MOCK_LATE=1: week 13 of 14 regular-season weeks (Playoff Prep): 12 games played, league 2 has a median game, league 3 has divisions
// MOCK_PO=1 (with MOCK_LATE): week 15, the regular season is over and the playoffs have started (winners bracket, live points)
const LATE = !!(typeof process !== "undefined" && process.env.MOCK_LATE), POON = LATE && !!process.env.MOCK_PO, CUR = POON ? 16 : LATE ? 13 : 6; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const TEAMS = ["ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE","DAL","DEN","DET","GB","HOU","IND","JAX","KC","LV","LAC","LAR","MIA","MIN","NE","NO","NYG","NYJ","PHI","PIT","SF","SEA","TB","TEN","WAS"];
const FIRST = ["Puka","Garrett","Bijan","Jaylen","Rashee","Kyren","Drake","Ladd","Bo","Derrick","Mike","Kenneth","Tyjae","Rome","Jayden","Xavier","Bucky","Dalton","George","Jonathan","Josh","Lamar","Jalen","Joe","CJ","Caleb","Malik","Tee","Zay","Amon","Nico","Brock","Sam","Trey","Breece","Saquon","Jahmyr","Travis","Davante","Cooper"];
const LAST = ["Nacua","Wilson","Robinson","Waddle","Rice","Williams","London","McConkey","Nix","Henry","Evans","Walker","Spears","Odunze","Reed","Legette","Irving","Kincaid","Kittle","Taylor","Allen","Jackson","Hurts","Burrow","Stroud","Williams2","Nabers","Higgins","Flowers","St. Brown","Collins","Bowers","LaPorta","McBride","Hall","Barkley","Gibbs","Kelce","Adams","Kupp"];
const POS = []; for(let i=0;i<24;i++) POS.push("QB"); for(let i=0;i<60;i++) POS.push("RB"); for(let i=0;i<80;i++) POS.push("WR"); for(let i=0;i<28;i++) POS.push("TE"); for(let i=0;i<12;i++) POS.push("K");
const players = POS.map((pos, i) => {
  const id = String(1000 + i), team = TEAMS[i % 32];
  const r = rnd(); const inj = r < 0.05 ? "Out" : r < 0.08 ? "IR" : r < 0.14 ? "Questionable" : r < 0.16 ? "Doubtful" : null;
  const base = {QB:18, RB:11, WR:11, TE:7, K:8}[pos] * (0.4 + rnd()*1.1);
  return {id, pos, team: i === 7 ? null : team, inj, first: FIRST[i % FIRST.length], last: LAST[(i*7) % LAST.length] + (i >= 40 ? " " + String.fromCharCode(65 + (i % 26)) : ""), age: 21 + Math.floor(rnd()*13), pts: base};
});
const DEFS = TEAMS.map(t => ({id:t, pos:"DEF", team:t, inj:null, first:t, last:"Defense", age:null, pts: 6 + rnd()*4}));
const ALL = players.concat(DEFS);
// week 6 is always the coming Thu/Sun/Mon, so lock times stay in the future whenever the tests run
const WK6 = (()=>{ const d = new Date(); d.setUTCHours(12,0,0,0); d.setUTCDate(d.getUTCDate() + 1); while(d.getUTCDay() !== 4) d.setUTCDate(d.getUTCDate() + 1);
  const f = x => x.toISOString().slice(0,10), sun = new Date(d.getTime() + 3*864e5), mon = new Date(d.getTime() + 4*864e5); return {thu:f(d), sun:f(sun), mon:f(mon)}; })();
const BYE = new Set(["MIA","KC"]); // week 6 byes
function projections(week){
  return ALL.map(p => {
    const pts = p.pts * (0.8 + rnd()*0.4);
    const stats = {pts_ppr: pts};
    if(p.pos === "QB"){ stats.pass_yd = pts*12; stats.pass_td = pts/10; }
    else if(p.pos === "RB"){ stats.rush_yd = pts*5; stats.rush_att = pts; stats.rec = pts/6; stats.rec_tgt = pts/5; }
    else if(p.pos === "WR" || p.pos === "TE"){ stats.rec = pts/3.2; stats.rec_yd = pts*5; stats.rec_tgt = pts/2.4; }
    else if(p.pos === "K"){ stats.xpm = 3; stats.fgm_30_39 = 1.4; }
    else { stats.def_td = 0.3; stats.sack = 2.5; stats.int = 1; }
    return {player_id: p.id, player: {first_name: p.first, last_name: p.last, position: p.pos, team: p.team, injury_status: p.inj, fantasy_positions: [p.pos]}, stats};
  });
}
function schedule(){
  const g = [];
  for(let w = 1; w <= 18; w++){
    const ts = TEAMS.filter(t => !(w === CUR && BYE.has(t)));
    for(let i = 0; i + 1 < ts.length; i += 2){
      const day = w === CUR ? (i === 0 ? WK6.thu : i < 24 ? WK6.sun : WK6.mon) : `2026-${String(9 + Math.floor((w+5)/5)).padStart(2,"0")}-${String(((w*7)%28)+1).padStart(2,"0")}`;
      g.push({week:w, home:ts[i], away:ts[(i + w) % ts.length === i ? i+1 : i+1], date:day, status: w < CUR ? "complete" : "pre_game"});
    }
  }
  return g;
}
const SC = {rec:1, rec_yd:0.1, rush_yd:0.1, pass_yd:0.04, pass_td:4, rec_td:6, rush_td:6, xpm:1, fgm_30_39:3, sack:1, int:2, def_td:6, bonus_rec_te:0.5};
const ROSTER_POS = ["QB","RB","RB","WR","WR","TE","FLEX","SUPER_FLEX","K","DEF","BN","BN","BN","BN","BN","BN","BN","BN"];
const NAMES0 = ["Gridiron Dynasty SF","Devy Dreamers","The Taxi Squad League","Dynasty Degenerates 12T","Superflex Sickos","Best Ball Mania VII"];
// MOCK_N=60: that many leagues (the six above, repeated with a number), for speed checks at a real account's size
const NAMES = Array.from({length: Math.max(6, +(typeof process !== "undefined" && process.env.MOCK_N) || 6)}, (_, i) => i < 6 ? NAMES0[i] : `${NAMES0[i % 6]} ${Math.floor(i / 6) + 1}`);
// MOCK_LEAGUES=N (N > 6) adds more dynasty leagues, for screens that list many leagues (home leagues panel)
{ const extra = ["Fourth and Long","Red Zone Royalty","Waiver Wire Warriors","Dynasty Dads","Bench Mob","Gold Jacket League","Taxi Squad Two","The Commish Cup","Hail Mary League","Rookie Fever","Cap Space","Two Minute Drill","Playoff Push SF","Garbage Time","Sunday Scaries","Trade Bait 14","Moneyball Dynasty","Zero RB Club","Fantasy Fight Club","Endzone Elite","Couch GMs","Mock Draft Legends","Dynasty Den","Hard Count","Prime Time"];
  const n = +(typeof process !== "undefined" && process.env.MOCK_LEAGUES || 0); for(let i = 6; i < n; i++) NAMES.push(extra[(i - 6) % extra.length] + (i - 6 >= extra.length ? " " + (i - 5) : "")); }
const leagues = NAMES.map((name, i) => ({league_id: String(900000 + i), name, season:"2026", status: POON ? "post_season" : "in_season", total_rosters:12,
  roster_positions: ROSTER_POS, scoring_settings: SC,
  settings: {...(LATE && i === 1 ? {league_average_match: 1} : {}), ...(LATE && i === 2 ? {divisions: 2} : {}), type: 2, max_subs: i % 2 ? 0 : 2, waiver_type: 2, waiver_budget: 100, waiver_bid_min: 0, playoff_teams: 6, playoff_week_start: 15, start_week: 1, draft_rounds: 4, best_ball: i === 5 ? 1 : 0, trade_deadline: (LATE ? [6, 99, 5, 99, 11, 9] : [6, 7, 5, 99, 11, 9])[i % 6], disable_trades: i === 7 ? 1 : 0}}));
const ME = "1064668485038567424";
function rostersFor(lg, li){
  const pool = players.slice().sort(() => rnd() - 0.5), defs = DEFS.slice().sort(() => rnd() - 0.5);
  const out = [];
  for(let k = 0; k < 12; k++){
    const mine = pool.slice(k*16, k*16 + 15).map(p=>p.id).concat([defs[k].id]);
    // starters: take one per slot by position order
    const left = mine.slice(); const take = pos => { const j = left.findIndex(id => { const p = ALL.find(x=>x.id===id); return pos.includes(p.pos); }); return j < 0 ? "0" : left.splice(j,1)[0]; };
    const starters = ROSTER_POS.filter(s=>s!=="BN").map(s => take({QB:["QB"],RB:["RB"],WR:["WR"],TE:["TE"],FLEX:["RB","WR","TE"],SUPER_FLEX:["QB","RB","WR","TE"],K:["K"],DEF:["DEF"]}[s]));
    const G = LATE ? (li === 1 ? 24 : 12) + (POON ? (li === 1 ? 4 : 2) : 0) : 5, LW = [[11,10,9,8,8,7,6,6,5,4,3,2],[10,9,9,8,7,7,6,5,5,4,3,2],[9,9,8,8,7,6,6,5,5,4,3,2]];
    const wins = LATE ? Math.round((LW[li % 3][(k + 3*li) % 12]) * (li === 1 ? 2 : 1) - (li === 1 ? k % 3 : 0)) : Math.floor(rnd()*6);
    out.push({roster_id: k+1, owner_id: k === 0 ? ME : "u" + li + "_" + k, players: mine, starters, reserve: [], taxi: [],
      settings: {wins, losses: G - wins, ties: 0, fpts: (LATE ? 1300 + wins*40 : 500) + Math.floor(rnd()*300), fpts_decimal: 0, fpts_against: LATE ? 1500 : 0, waiver_budget_used: Math.floor(rnd()*60), ...(LATE && li === 2 ? {division: 1 + (k % 2)} : {})}});
  }
  return out;
}
const ROSTERS = {}; leagues.forEach((lg, i) => ROSTERS[lg.league_id] = rostersFor(lg, i));
// Leaguemate Report: one rival who shares three of your leagues and has two finished seasons behind him
const RIVAL = "996965469728550969";   // id decodes to Aug 2023
[[0, 4], [1, 7], [3, 2]].forEach(([li, k]) => { const r = ROSTERS[leagues[li].league_id][k]; if(r) r.owner_id = RIVAL; });
const PAST = {}, PAST_LG = {};
for(const y of [2024, 2025]) PAST[y] = [0, 1, 2].map(i => { const id = `7${y}0${i}`, bb = i === 2, me = 2 + i + (y - 2024);
  const W = [12,11,10,9,8,7,7,6,5,4,3,2], G = 14, rk = (y === 2025 && i === 0) ? me : 0;
  const ros = W.map((w, k) => { const slot = (k + 12 - rk) % 12, ww = W[slot]; return {roster_id: k + 1, owner_id: k === me ? RIVAL : `p${y}${i}_${k}`, co_owners: null, players: players.slice(k*10, k*10 + 10).map(p => p.id),
    settings: {wins: ww, losses: G - ww, ties: 0, fpts: 1500 + ww*45 + k, fpts_decimal: 20, fpts_against: 1700, ppts: Math.round((1500 + ww*45)*(bb ? 1 : 1.11)), ppts_decimal: 0}, metadata: {record: "W".repeat(ww) + "L".repeat(G - ww)}}; });
  const champ = ros.slice().sort((a, b) => b.settings.wins - a.settings.wins)[0].roster_id, second = ros.slice().sort((a, b) => b.settings.wins - a.settings.wins)[1].roster_id;
  const seeds = ros.slice().sort((a, b) => b.settings.wins - a.settings.wins).slice(0, 6).map(r => r.roster_id);
  const br = [{r:1, m:1, t1:seeds[2], t2:seeds[5], w:seeds[2], l:seeds[5]}, {r:1, m:2, t1:seeds[3], t2:seeds[4], w:seeds[3], l:seeds[4]}, {r:2, m:3, t1:seeds[0], t2:seeds[3], w:seeds[0], l:seeds[3]}, {r:2, m:4, t1:seeds[1], t2:seeds[2], w:seeds[1], l:seeds[2]}, {p:1, r:3, m:5, t1:champ, t2:second, w:champ, l:second}];
  const lg = {league_id: id, name: ["Dynasty Den", "Couch GMs Redraft", "Best Ball Blitz"][i] + " " + y, season: String(y), status: "complete", total_rosters: 12, roster_positions: ROSTER_POS, scoring_settings: SC,
    settings: {type: i === 0 ? 2 : 0, best_ball: bb ? 1 : 0, playoff_week_start: 15, playoff_teams: 6}, metadata: {latest_league_winner_roster_id: String(champ)}};
  PAST_LG[id] = {lg, ros, br}; return lg; });

// live game-day mock (global.MOCK_LIVE): every third game final, the next in the 3rd quarter, the rest not started
function liveState(team, week){ const games = schedule().filter(g=>g.week===week), i = games.findIndex(g=>g.home===team || g.away===team);
  return i < 0 ? null : i % 3 === 0 ? {state:"post", f:1} : i % 3 === 1 ? {state:"in", f:.55, period:3, clock:420} : {state:"pre", f:0}; }
const PBYID = {}; function pById(id){ if(!PBYID.n){ players.forEach(p=>PBYID[p.id] = p); PBYID.n = 1; } return PBYID[id]; }
function matchups(lid, week){
  return ROSTERS[lid].map((r, i) => { const pp = {};
    if(global.MOCK_LIVE) (r.starters || []).forEach((pid, k) => { const p = pById(pid), ls = p && liveState(p.team, week); pp[pid] = ls ? Math.round(p.pts * ls.f * (0.7 + ((+pid + i) % 7)/10) * 10)/10 : 0; });
    if(global.MOCK_LIVE && r.owner_id === ME && global.MOCK_BUMP) pp[r.starters[0]] = (pp[r.starters[0]] || 0) + global.MOCK_BUMP;
    let pts = Math.round(Object.values(pp).reduce((a, b) => a + b, 0)*100)/100;
    if(POON && week === CUR && !pts){ pts = Math.round((70 + ((i*37 + (+lid % 7)*11) % 45))*10)/10; }
    const mid = LATE ? (week % 2 ? Math.floor(i/2) + 1 : 1 + Math.min(i, (i + 3) % 12 === i ? i : 0) % 6) : Math.floor(i/2) + 1;
    if(POON && week === CUR){ const pm = poMid(lid); return {roster_id: r.roster_id, matchup_id: pm[r.roster_id] ?? null, starters: r.starters, players: r.players, players_points: pp, points: pm[r.roster_id] ? pts : 0}; }
    return {roster_id: r.roster_id, matchup_id: LATE && week % 2 === 0 ? [1,2,3,1,4,2,5,3,6,4,5,6][i] : mid, starters: r.starters, players: r.players, players_points: pp, points: pts}; });
}
// playoffs, week 16 (as Sleeper has it now): round 1 played (3 beat 6, 5 upset 4), the semifinals set, then the final and 3rd place
function winnersBracket(lid){
  const R = ROSTERS[lid].slice().sort((a, b) => b.settings.wins - a.settings.wins || b.settings.fpts - a.settings.fpts), id = k => R[k].roster_id;
  return [{r: 1, m: 1, t1: id(2), t2: id(5), w: id(2), l: id(5)}, {r: 1, m: 2, t1: id(3), t2: id(4), w: id(4), l: id(3)},
    {r: 2, m: 3, t1: id(0), t2: id(4), t2_from: {w: 2}, w: null, l: null}, {r: 2, m: 4, t1: id(1), t2: id(2), t2_from: {w: 1}, w: null, l: null},
    {r: 3, m: 5, t1: null, t2: null, t1_from: {w: 3}, t2_from: {w: 4}, w: null, l: null, p: 1}, {r: 3, m: 6, t1: null, t2: null, t1_from: {l: 3}, t2_from: {l: 4}, w: null, l: null, p: 3}];
}
// this week's playoff pairings: the two semifinals, a 5th-place game; everyone else has no game (matchup_id null)
function poMid(lid){ const b = winnersBracket(lid), o = {}; o[b[2].t1] = o[b[2].t2] = 1; o[b[3].t1] = o[b[3].t2] = 2; o[b[0].l] = o[b[1].l] = 3; return o; }
function users(lid, li){ return ROSTERS[lid].map(r => ({user_id: r.owner_id, display_name: r.owner_id === ME ? "jahswor" : "Mgr " + r.roster_id, metadata: {team_name: r.owner_id === ME ? "My Team" : ["Win Now Willie","Rebuild Rangers","Tank Commander","Gridiron Gang","QB Hoarder","Taxi Kings","The Bench Mob","Sunday Funday","Waiver Wolves","Flex Appeal","Hail Marys"][r.roster_id-2]}})); }
function transactions(lid, week){
  if(week > CUR - 1) return [];
  const R = ROSTERS[lid]; const out = [];
  for(let k = 0; k < 3; k++){ const a = R[(week*3 + k) % 12], b = R[(week*5 + k + 1) % 12]; if(a === b) continue;
    out.push({transaction_id: lid + "-" + week + "-" + k, type:"trade", status:"complete", created: Date.now() - (6-week)*7*864e5, status_updated: Date.now() - (6-week)*7*864e5, leg: week,
      adds: {[a.players[5]]: b.roster_id, [b.players[6]]: a.roster_id}, drops: {}, roster_ids: [a.roster_id, b.roster_id], draft_picks: [], settings: null}); }
  out.push({transaction_id: lid + "-w-" + week, type:"waiver", status:"complete", created: Date.now(), status_updated: Date.now(), leg: week, adds: {[players[150+week].id]: R[2].roster_id}, drops: {}, roster_ids:[R[2].roster_id], draft_picks: [], settings: {waiver_bid: 7 + week}});
  return out;
}
function fcValues(){
  const arr = players.filter((p, i) => i % 37 !== 5).map(p => ({player: {name: p.first + " " + p.last, position: p.pos, sleeperId: p.id, maybeAge: p.age + rnd()}, value: Math.round(p.pts * 380 * (1.4 - (p.age - 21)/25)), redraftValue: Math.round(p.pts * 300), trend30Day: Math.round((rnd()-0.5)*600)}));
  for(const y of [2027, 2028, 2029]) for(const [r, v] of [["1st",5200],["2nd",2100],["3rd",900],["4th",400]]){
    arr.push({player:{name:`${y} ${r}`, position:"PICK"}, value: v}); for(const t of ["Early","Mid","Late"]) arr.push({player:{name:`${y} ${r} (${t})`, position:"PICK"}, value: Math.round(v*(t==="Early"?1.25:t==="Mid"?1:0.8))}); }
  return arr;
}
function route(url){
  const u = new URL(url), p = u.pathname;
  if(u.hostname === "api.fantasycalc.com") return fcValues();
  if(p === "/api/app/inhouse"){ const fc = fcValues().filter(x=>x.player.sleeperId).slice(0, 40), players = {};
    fc.forEach((x, i)=>{ if(i % 2 === 0) players[x.player.sleeperId] = {f: i % 4 === 0 ? 1.12 : 0.9, n: 3 + i % 7}; });
    return {built:Date.now(), fit:{p:1.45, lambda:4, trades:771, leagues:80}, holdout:{trades:155, marketMean:0.159, inhouseMean:0.150, marketMedian:0.132, inhouseMedian:0.14}, players, picks:{"2028-1":{f:0.92, n:14}}}; }
  if(p === "/api/app/ranks"){ if(!global.MOCK_RANKS) return null; return global.MOCK_RANKS; }
  if(p === "/api/app/managers"){ const users = {}, today = Math.floor(Date.now()/864e5);
    leagues.forEach((lg, li) => ROSTERS[lg.league_id].forEach(r => { if(r.owner_id === ME || r.roster_id % 2) return; const k = r.roster_id;
      users[r.owner_id] = [6 + k, today - k, 1 + k % 4, 4 + k, (k % 3 - 1) * 90, 4 + k, k % 4 === 0 ? [10,50,25,10,5] : [5,15,55,15,10], [20,20,20,20,20], [(k % 3 - 1) * 120, 3]]; }));
    const excluded = {}; leagues.forEach(lg => { const r = ROSTERS[lg.league_id].find(x => x.roster_id === 3); if(r && r.owner_id !== ME) excluded[r.owner_id] = [412, 122]; });
    return {built:Date.now(), season:"2026", trades:20000, priced:14000, total:15000, cats:["QB","RB","WR","TE","Picks"], users, excluded}; }
  if(p === "/api/app/signals"){ const sf = {}, oneqb = {};   // [idx, idxTrend30, trades30, compsRatio, compsN, vsMkt]
    players.forEach((p, i) => { const v = Math.round(p.pts * 280), tr = [0.22, -0.18, 0.02, 0.11, -0.12, 0][i % 6];
      sf[p.id] = oneqb[p.id] = [v, tr, i % 9, i % 4 === 0 ? 1.25 : i % 4 === 1 ? 0.78 : 1.02, i % 9, i % 11 === 0 ? 0.45 : 0.05]; });
    return {built:Date.now(), cols:["idx","idxTrend","n30","comps","compsN","vsMkt"], sf, oneqb}; }
  if(p === "/api/app/flags") return {ok:true};
  if(p === "/api/app/scout"){ const u2 = u.searchParams.get("u"); if(u2 !== RIVAL) return {optout:false, profile:null, excluded:null, trades:[], leagues:{}};
    const lg0 = leagues[0].league_id, R0 = ROSTERS[lg0], mine = R0.find(r => r.owner_id === RIVAL), oth = R0[9];
    return {optout:false, cats:["QB","RB","WR","TE","Picks"], profile:{n:14, trades:14, lastDay:Math.floor(Date.now()/864e5) - 3, leagues:4, partners:9, pricing:-85, pricedN:7, buy:[8,22,46,14,10], sell:[12,18,10,10,50], buyPricing:[-60,4]},
      trades:[{id:"db-1", league_id:lg0, season:2026, ts:new Date(Date.now() - 9*864e5).toISOString(), rids:[mine.roster_id, oth.roster_id], owners:[RIVAL, oth.owner_id], adds:{[oth.players[1]]: mine.roster_id, [mine.players[2]]: oth.roster_id}, picks:[{season:2027, round:1, orig:oth.roster_id, to:mine.roster_id, from:oth.roster_id}]},
        {id:"db-2", league_id:"555", season:2025, ts:"2025-10-02T12:00:00Z", rids:[3, 8], owners:[RIVAL, "x"], adds:{[players[20].id]: 3, [players[33].id]: 8}, picks:[]}],
      leagues:{[lg0]:{type:2, teams:12, qbs:2, ppr:1}, "555":{type:2, teams:12, qbs:1, ppr:1}}}; }
  if(p === "/api/app/dp"){ const out = {};
    players.forEach((p, i) => { const v = Math.round(p.pts * 300 * (1.5 - (p.age - 21)/22) * (i % 3 === 0 ? 1.35 : i % 3 === 1 ? 0.8 : 1)); out[p.id] = [v, Math.round(v * (p.pos === "QB" ? 1.4 : 0.9)), i + 1, i + 1, (i % 30) + 1, p.pos, p.first + " " + p.last, p.age]; });
    return {built:Date.now(), scraped:"2026-11-20", source:"mock", players:out}; }
  if(u.hostname === "api.weather.gov"){
    let m = p.match(/^\/points\/([\d.-]+),([\d.-]+)$/);
    if(m) return {properties:{forecastHourly:`https://api.weather.gov/gridpoints/MOCK/${Math.round(+m[1]*100)},${Math.round(-m[2]*100)}/forecast/hourly`}};
    m = p.match(/^\/gridpoints\/MOCK\/(\d+),(\d+)\/forecast\/hourly$/);
    if(m){ const k = (3 * +m[1] + +m[2]) % 4, t0 = Math.floor(Date.now()/3.6e6)*3.6e6;   // four kinds of game weather, by stadium
      const kind = [{w:"5 mph", pop:10, f:"Sunny", t:61}, {w:"15 to 22 mph", pop:20, f:"Breezy", t:44}, {w:"10 mph", pop:80, f:"Rain Showers", t:39}, {w:"18 mph", pop:70, f:"Snow Showers", t:18}][k];
      return {properties:{periods: Array.from({length:24*8}, (_, i) => ({startTime: new Date(t0 + i*3.6e6).toISOString(), temperature: kind.t, windSpeed: kind.w, probabilityOfPrecipitation:{value: kind.pop}, shortForecast: kind.f}))}}; }
    return null;
  }
  if(u.hostname === "api.open-meteo.com"){ const n = 24; return {hourly:{time:Array.from({length:n},(_, i)=>i), temperature_2m:Array.from({length:n},()=>48), precipitation_probability:Array.from({length:n},()=>60), wind_speed_10m:Array.from({length:n},()=>17)}}; }
  if(u.hostname === "site.api.espn.com"){
    const wk = +u.searchParams.get("week"), games = schedule().filter(g=>g.week===wk);
    const toESPN = t => t === "WAS" ? "WSH" : t;
    return {events: games.map((g, i)=>{ const d = new Date(g.date + "T12:00:00Z"), dow = d.getUTCDay();
      let iso = dow === 4 ? new Date(Date.parse(g.date+"T00:15:00Z") + 864e5).toISOString() : dow === 1 ? new Date(Date.parse(g.date+"T00:15:00Z") + 864e5).toISOString() : i === 1 ? g.date + "T13:30:00Z" : i % 3 ? g.date + "T17:00:00Z" : g.date + "T20:25:00Z";
      const intl = i === 1;
      return {date: iso.replace(":00.000Z","Z"), name: g.away + " at " + g.home, shortName: g.away + (intl ? " VS " : " @ ") + g.home,
        competitions: [{neutralSite: intl, venue: {indoor: ["ATL","DET","LV","MIN","NO","IND","ARI","DAL","HOU","LAR","LAC"].includes(g.home), fullName: intl ? "Tottenham Hotspur Stadium" : "Stadium", address: intl ? {city: "London", country: "England"} : {city: "X", state: "Y", country: "USA"}},
          status: (()=>{ if(!global.MOCK_LIVE) return undefined; const ls = liveState(g.home, wk); return {type:{state: ls.state, shortDetail: ls.state === "in" ? "7:00 - 3rd" : ls.state === "post" ? "Final" : "Sun 1:00 PM"}, period: ls.period || 0, clock: ls.clock || 0}; })(),
          competitors: [{homeAway: "home", team: {abbreviation: toESPN(g.home)}}, {homeAway: "away", team: {abbreviation: toESPN(g.away)}}]}]}; })};
  }
  if(u.hostname !== "api.sleeper.app") return null;
  let m;
  if((m = p.match(/^\/v1\/user\/([^/]+)$/))){ if(/^(rival|996965469728550969)$/i.test(m[1])) return {user_id: RIVAL, username: "rival", display_name: "RivalRick", avatar: null}; if(/^nobody/i.test(m[1])) return null; return {user_id: ME, username: "jahswor", display_name: "jahswor"}; }
  if((m = p.match(/^\/v1\/user\/996965469728550969\/leagues\/nfl\/(\d+)$/))) return +m[1] === 2026 ? leagues : PAST[+m[1]] || [];
  if((m = p.match(/^\/v1\/league\/(7\d+)\/rosters$/))) return PAST_LG[m[1]] ? PAST_LG[m[1]].ros : null;
  if((m = p.match(/^\/v1\/league\/(7\d+)\/winners_bracket$/))) return PAST_LG[m[1]] ? PAST_LG[m[1]].br : [];
  if(p === "/v1/state/nfl") return {season: "2026", week: CUR, season_type: "regular"};
  if(p.startsWith("/schedule/nfl/")) return schedule();
  if((m = p.match(/^\/projections\/nfl\/\d+\/(\d+)/))) return projections(+m[1]);
  if(p.match(/^\/v1\/user\/[^/]+\/leagues\/nfl\/\d+$/)) return leagues;
  if((m = p.match(/^\/v1\/league\/(\d+)\/rosters$/))) return ROSTERS[m[1]];
  if((m = p.match(/^\/v1\/league\/(\d+)\/matchups\/(\d+)$/))) return matchups(m[1], +m[2]);
  if((m = p.match(/^\/v1\/league\/(\d+)\/users$/))) return users(m[1]);
  if((m = p.match(/^\/v1\/league\/(\d+)\/winners_bracket$/))) return POON ? winnersBracket(m[1]) : [];
  if((m = p.match(/^\/v1\/league\/(\d+)\/traded_picks$/))) return [];
  if((m = p.match(/^\/v1\/league\/(\d+)\/transactions\/(\d+)$/))) return transactions(m[1], +m[2]);
  if(p.startsWith("/v1/players/nfl/trending")) return [];
  if((m = p.match(/^\/stats\/nfl\/player\/(\w+)$/))){ const pl = ALL.find(x=>x.id === m[1]); if(!pl) return {}; const sch = schedule(); const o = {};
    for(let w = 1; w <= 18; w++){ if(w >= 6){ o[w] = null; continue; } const g = sch.find(z=>z.week===w && (z.home===pl.team || z.away===pl.team)); if(!g){ o[w] = null; continue; }
      const pts = Math.max(0, pl.pts*(0.4 + rnd()*1.2)); o[w] = {week:w, team:pl.team, opponent: g.home===pl.team ? g.away : g.home, is_away_team: g.away===pl.team, date:g.date, stats:{gp:1, pts_ppr:+pts.toFixed(1), rec:Math.round(pts/3), rec_tgt:Math.round(pts/2.4), rec_yd:Math.round(pts*5), rush_att:pl.pos==="RB"?Math.round(pts):0, rush_yd:pl.pos==="RB"?Math.round(pts*4):0, pass_yd:pl.pos==="QB"?Math.round(pts*12):0, pass_td:pl.pos==="QB"?2:0, off_snp:40+Math.round(rnd()*25), tm_off_snp:68}}; }
    return o; }
  if((m = p.match(/^\/stats\/nfl\/\d+\/(\d+)$/))){ const w = +m[1], sch = schedule().filter(z=>z.week===w);
    return players.filter(pl=>pl.team).map(pl=>{ const g = sch.find(z=>z.home===pl.team || z.away===pl.team); if(!g) return null;
      if(!LATE) return {player_id:pl.id, team:pl.team, opponent: g.home===pl.team ? g.away : g.home, player:{position:pl.pos}, stats:{pts_ppr:+(pl.pts*(0.5+rnd())).toFixed(1)}};
      // late-season mock: every player has a role trend (some rising, some fading) in points, snaps and touches
      const tr = (((+pl.id*13) % 7) - 3)/9, k = Math.max(.15, 1 + tr*(w - 7)/5), pts = Math.max(0, pl.pts*k*(0.75 + rnd()*0.5)), snp = Math.round(Math.max(8, Math.min(70, 44 + tr*(w - 7)*3.2 + rnd()*6)));
      const st = {gp:1, pts_ppr:+pts.toFixed(1), off_snp:snp, tm_off_snp:70};
      if(pl.pos === "QB"){ st.pass_yd = Math.round(pts*12); st.pass_td = +(pts/10).toFixed(1); st.pass_att = 34; st.rush_att = 3; }
      else if(pl.pos === "RB"){ st.rush_yd = Math.round(pts*5); st.rush_att = Math.round(pts); st.rec = +(pts/6).toFixed(1); st.rec_tgt = Math.round(pts/5); }
      else { st.rec = +(pts/3.2).toFixed(1); st.rec_yd = Math.round(pts*5); st.rec_tgt = Math.round(pts/2.4); }
      return {player_id:pl.id, team:pl.team, opponent: g.home===pl.team ? g.away : g.home, player:{position:pl.pos}, stats:st}; }).filter(Boolean); }
  return null;
}

// serve the built site from disk for http://localhost:8765/... so the tests need no web server
function serveLocal(r){
  const fs = require("fs"), path = require("path"), root = path.resolve(__dirname, "..");
  const pn = decodeURIComponent(new URL(r.request().url()).pathname), f = path.join(root, pn === "/" ? "index.html" : pn);
  if(!f.startsWith(root) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({ status: 404, body: "" });
  const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", webp: "image/webp", json: "application/json", webmanifest: "application/manifest+json" };
  return r.fulfill({ status: 200, contentType: types[path.extname(f).slice(1)] || "application/octet-stream", body: fs.readFileSync(f) });
}
module.exports = { serveLocal,route};
