/* =====================================================================
   Market projections (Nov 30, 2026): what the betting markets expect, scored in each league's own rules.
   backend/prices.mjs + backend/market-proj.mjs turn Kalshi ladders and Polymarket over/under lines into expected
   stats for every player with a market (yards, catches, TDs, attempts, plus the chance of 100-yard style
   bonuses) and freeze each line at kickoff; /api/app/proj serves the week. Here they're blended into Sleeper's
   stat projection (market stats replace the ones they cover, Sleeper fills the rest) and scored by pinfo().
   Shown next to Sleeper's number everywhere; lineups use them when "Projections: Market" is on (Market Watch).
   ===================================================================== */
var MKT = null;   // {wk, season, data, at, p, blend}
var MKT_CARD = {data:null, at:0, p:null};   // running scorecard (backend/market-score.mjs)
const MKT_SRC = { get(){ return store.get("projSrc", "sleeper"); }, set(v){ store.set("projSrc", v === "market" ? "market" : "sleeper"); } };
function mktOn(){ return MKT_SRC.get() === "market"; }
function mktLoad(){
  if(!S.season || !S.week) return null;
  if(MKT && MKT.wk === S.week && (MKT.p || Date.now() - MKT.at < 15*60e3)) return MKT.p || null;   // refresh every 15 minutes
  const keep = MKT && MKT.wk === S.week ? MKT.data : null;
  MKT = {wk:S.week, season:S.season, data:keep, at:Date.now(), blend:{}, p:null};
  if(!MKT_CARD.p && !MKT_CARD.at) MKT_CARD.p = fetch(`${FFU_API}/api/app/proj?card=1`).then(r => r.ok ? r.json() : null).catch(() => null).then(c => { MKT_CARD.data = c; MKT_CARD.at = Date.now(); MKT_CARD.p = null; });
  MKT.p = fetch(`${FFU_API}/api/app/proj?season=${S.season}&week=${S.week}`).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
    MKT.p = null; MKT.at = Date.now(); MKT.blend = {};
    if(d) MKT.data = d;
    (S.raw || []).forEach(x => { if(x) x.cache = null; });
    if(S.results && S.results.length) runAnalysis();
    render();
  });
  return MKT.p;
}
{ const base = runAnalysis; runAnalysis = function(){ mktLoad(); return base(); }; }

const MK_STATS = ["pass_yd","pass_td","pass_int","pass_cmp","pass_att","rush_yd","rush_att","rec","rec_yd"];
// stats that move with a market stat: scaled by the same ratio (first downs with yards, targets with catches)
const MK_SCALE = {rec_yd:["rec_fd"], rush_yd:["rush_fd"], pass_yd:["pass_fd"], rec:["rec_tgt"]};
const MK_BONUS = {bonus_rec_yd_100:["rec_yd",100], bonus_rec_yd_200:["rec_yd",200], bonus_rush_yd_100:["rush_yd",100], bonus_rush_yd_200:["rush_yd",200],
  bonus_pass_yd_300:["pass_yd",300], bonus_pass_yd_400:["pass_yd",400], bonus_pass_cmp_25:["pass_cmp",25], bonus_rush_att_20:["rush_att",20]};
const MK_TDSPLIT = {RB:.8, QB:1, WR:.05, TE:0};
function mktMix(base, src, pos, atQuantile){
  const st = Object.assign({}, base);
  for(const k of MK_STATS){
    if(src[k] == null) continue;
    for(const d of MK_SCALE[k] || []) if(base[d] && base[k]) st[d] = base[d] * src[k] / base[k];
    st[k] = src[k];
  }
  if(src.pass_att != null && src.pass_cmp != null) st.pass_inc = Math.max(0, src.pass_att - src.pass_cmp);
  if(src.td != null){   // markets price rushing + receiving TDs together: split them the way Sleeper does for this player
    const rt = base.rush_td || 0, ct = base.rec_td || 0, r = rt + ct > 0 ? rt / (rt + ct) : (MK_TDSPLIT[pos] ?? .5);
    st.rush_td = src.td * r; st.rec_td = src.td * (1 - r);
  }
  for(const [b, [k, line]] of Object.entries(MK_BONUS)){
    if(atQuantile){ if(src[k] != null) st[b] = src[k] >= line ? 1 : 0; }
    else if(src[b] != null) st[b] = src[b];
  }
  return st;
}
// the player's market blend (league-independent, cached per load)
function mktBlend(pid, pos, base){
  const m = MKT && MKT.data && MKT.data.players && MKT.data.players[pid];
  if(!m || m.gone || !["QB","RB","WR","TE"].includes(pos)) return null;
  if(MKT.blend[pid]) return MKT.blend[pid];
  const b = base || {}, q = m.q || {}, at = i => { const o = {}; for(const k in q) o[k] = q[k][i]; return o; };
  return MKT.blend[pid] = {stats: mktMix(b, m.stats || {}, pos), lo: mktMix(b, at(0), pos, true), hi: mktMix(b, at(2), pos, true), n: m.n, src: m.src || [], kick: m.kick, keys: Object.keys(m.stats || {})};
}
// pinfo() hook: market points in this league's scoring, with a 10th–90th percentile range
function mktFor(pid, pos, base, sc){
  const bl = mktBlend(pid, pos, base); if(!bl) return null;
  return {raw: leagueScore(bl.stats, sc, pos), lo: leagueScore(bl.lo, sc, pos), hi: leagueScore(bl.hi, sc, pos), n: bl.n, src: bl.src, keys: bl.keys};
}
const mkSrc = src => src.map(s => s === "kalshi" ? "Kalshi" : s === "polymarket" ? "Polymarket" : s).join(" + ");
const mkGap = f => f && f.mk ? f.mk.raw - f.sl : 0;
// a gap worth flagging: at least 2 points and 15% of Sleeper's number
const mkBig = f => f && f.mk && Math.abs(mkGap(f)) >= 2 && Math.abs(mkGap(f)) >= .15 * Math.max(f.sl, 1);

// every player on your rosters with a market line, once per player (in the league where he starts, else the first)
function mktPlayers(){
  const by = {};
  for(const x of S.raw || []){
    if(!x || x.error || !x.mine || !x.lg || x.lg.status !== "in_season") continue;
    const starters = new Set(x.mine.starters || []);
    for(const pid of x.mine.players || []){
      const f = pinfo(pid, x.lg); if(!f || !f.mk || f.reason) continue;
      const e = by[pid], st = starters.has(pid);
      if(!e) by[pid] = {pid, f, start: st, leagues: [x.lg.name]};
      else { e.leagues.push(x.lg.name); if(st && !e.start){ e.f = f; e.start = true; } }
    }
  }
  return Object.values(by);
}
function mktRow(e){
  const f = e.f, g = mkGap(f), cls = g > 0 ? "up" : g < 0 ? "dn" : "";
  return `<button class="wxrow mkrow" data-opentool="start"><span class="t"><b>${esc(pname(e.pid))}</b><small>${esc(pmeta(e.pid))} · ${e.start ? "starting" : "bench"} · ${e.leagues.length} league${e.leagues.length > 1 ? "s" : ""} · range ${f.mk.lo.toFixed(1)}–${f.mk.hi.toFixed(1)}</small></span>
    <span class="mknums"><span class="mkm num">${f.mk.raw.toFixed(1)}</span><span class="mks num">Sleeper ${f.sl.toFixed(1)}</span></span><span class="wxadj ${cls}">${g > 0 ? "+" : g < 0 ? "−" : ""}${Math.abs(g).toFixed(1)}</span></button>`;
}
function mktGameCards(){
  const t = (MKT && MKT.data && MKT.data.teams) || {}, games = {};
  for(const [team, v] of Object.entries(t)) if(v.game) (games[v.game] ||= {game: v.game, kick: v.kick, sides: {}}).sides[team] = v;
  return Object.values(games).sort((a, b) => (a.kick || 0) - (b.kick || 0)).map((g, i) => {
    const [away, home] = g.game.split("@"), A = g.sides[away] || {}, H = g.sides[home] || {};
    const fav = (H.win ?? .5) >= (A.win ?? .5) ? home : away, wp = Math.max(H.win ?? 0, A.win ?? 0);
    return `<article class="glass wxcard" style="--i:${i}"><div class="wxtop"><b class="wxgame">${esc(g.game.replace("@", " @ "))}</b><span class="wxkick">${g.kick ? esc(new Date(g.kick).toLocaleString([], {weekday:"short", hour:"numeric", minute:"2-digit"})) : ""}</span></div>
      <div class="wxfc">Implied score: ${esc(away)} ${A.pts != null ? A.pts.toFixed(1) : "–"} · ${esc(home)} ${H.pts != null ? H.pts.toFixed(1) : "–"}${A.pts != null && H.pts != null ? ` · total ${(A.pts + H.pts).toFixed(1)}` : ""}</div>
      ${wp ? `<div class="wxfx"><span class="up">${esc(fav)} ${Math.round(wp*100)}% to win</span></div>` : ""}</article>`;
  }).join("");
}
// track record: every finished week, the frozen market and Sleeper projections scored against what happened (full PPR)
function mktCardHTML(){
  const c = MKT_CARD.data, s = c && c.scorings && c.scorings.ppr;
  if(!s || !s.n) return `<section class="glass mkcard"><b>Track record</b><small>Each finished week, the market and Sleeper projections frozen at kickoff are graded against what actually happened. The first graded week shows up here after its games end.</small></section>`;
  const better = s.maeMarket < s.maeSleeper;
  return `<section class="glass mkcard"><b>Track record · ${c.weeks.length} week${c.weeks.length > 1 ? "s" : ""}, ${s.n} player games</b>
    <div class="mkcrow"><span>Average miss (full PPR)</span><span class="num ${better ? "up" : ""}">Market ${s.maeMarket.toFixed(2)}</span><span class="num ${better ? "" : "up"}">Sleeper ${s.maeSleeper.toFixed(2)}</span></div>
    <div class="mkcrow"><span>Closer projection</span><span class="num">Market ${Math.round(s.marketCloser*100)}%</span><span class="num">Sleeper ${100 - Math.round(s.marketCloser*100)}%</span></div>
    ${s.orderMarket != null ? `<div class="mkcrow"><span>Start/sit pairs ordered right</span><span class="num">Market ${Math.round(s.orderMarket*100)}%</span><span class="num">Sleeper ${Math.round(s.orderSleeper*100)}%</span></div>` : ""}
    <small>Only players with market lines who played. ${better ? "So far the markets have been closer." : "So far Sleeper has been closer; keep lineups on Sleeper until that changes."}</small></section>`;
}
function viewMarket(){
  mktLoad();
  let h = `<section class="pagehead">${backBtn("home","Home")}<h1 class="h1">Market Watch</h1><div class="sub">What the betting markets expect from your players this week, scored in each league's rules, next to Sleeper's projection.</div></section>`;
  const d = MKT && MKT.data, on = mktOn();
  h += `<section class="glass mksrc"><b>Projections used for lineups</b><div class="mkseg" role="radiogroup">
    <button data-mktsrc="sleeper" role="radio" aria-checked="${!on}" class="${!on ? "on" : ""}">Sleeper</button>
    <button data-mktsrc="market" role="radio" aria-checked="${on}" class="${on ? "on" : ""}">Market (beta)</button></div>
    <small>${on ? "Lineups, Must fix and Start/Sit use market numbers where a player has them, and Sleeper's everywhere else. Weather and questionable tags aren't applied on top: the markets already price them." : "Market numbers are shown for comparison; lineups still use Sleeper. Switch to try market projections for lineup calls."}</small></section>`;
  if(!d){
    return h + (MKT && MKT.p ? `<div class="statusline"><span class="livedot" style="background:var(--violet)"></span>Loading market lines…</div><div class="skel" aria-hidden="true"><i style="height:90px"></i><i style="height:240px"></i></div>`
      : `<div class="glass ccempty">No market lines for week ${S.week} yet. Player markets usually open a few days before each game.</div>`);
  }
  const rows = mktPlayers(), up = rows.filter(e => mkGap(e.f) > 0 && mkBig(e.f)).sort((a, b) => mkGap(b.f) - mkGap(a.f)),
    dn = rows.filter(e => mkGap(e.f) < 0 && mkBig(e.f)).sort((a, b) => mkGap(a.f) - mkGap(b.f)), rest = rows.filter(e => !mkBig(e.f)).sort((a, b) => (b.start - a.start) || b.f.mk.raw - a.f.mk.raw);
  const nPl = Object.values(d.players || {}).filter(p => !p.gone).length;
  h += `<section class="glass lvsum"><span class="lvsoon">Week ${S.week} markets</span><div class="lvstats">
    <div><b class="num">${rows.length}</b><span>of your players have market lines</span></div>
    <div><b class="num">${up.length}</b><span>the markets like more</span></div>
    <div><b class="num">${dn.length}</b><span>the markets like less</span></div></div>
    <small class="lvat">${nPl} players with lines league-wide · updated ${d.built ? new Date(d.built).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}) : "–"} · lines freeze at kickoff</small></section>`;
  h += mktCardHTML();
  if(up.length) h += `<section class="glass wxlist"><h2 class="h2">Markets like more than Sleeper</h2>${up.slice(0, 10).map(mktRow).join("")}</section>`;
  if(dn.length) h += `<section class="glass wxlist"><h2 class="h2">Markets like less than Sleeper</h2>${dn.slice(0, 10).map(mktRow).join("")}</section>`;
  if(rest.length) h += `<details class="glass wxlist wxmore"><summary>Everyone else with a line (${rest.length})</summary>${rest.map(mktRow).join("")}</details>`;
  if(!rows.length) h += `<div class="glass ccempty">None of your players have market lines yet this week. Lines open a few days before each game.</div>`;
  const cards = mktGameCards(); if(cards) h += `<h2 class="h2 wxh">Every game the markets have priced</h2><div class="lvgrid">${cards}</div>`;
  h += `<details class="glass wxhow"><summary>How market projections work</summary>
    <p>Kalshi and Polymarket list many lines for each player and stat: 20+, 40+, 60+ receiving yards, 3+, 4+, 5+ catches, 1+ and 2+ touchdowns. Each price is the market's chance of clearing that line. Together they trace the player's whole range of outcomes, so we read off the expected yards, catches and touchdowns, a floor and ceiling (the 10th and 90th percentiles), and the chance of bonus lines like 100 yards.</p>
    <p>Those expected stats replace the matching stats in Sleeper's projection; Sleeper fills in whatever the markets don't price (kickers, defenses, fumbles, two-point plays). Then each league scores them with its own rules, so PPR, TE premium and yardage bonuses all count. Rushing and receiving touchdowns are priced together and split the way Sleeper splits them for that player.</p>
    <p>Only real two-sided books count; an empty order book says nothing and is skipped. Each line updates hourly until kickoff, then freezes, and every week we score the frozen market projections and Sleeper's against what actually happened.</p></details>`;
  h += `<p class="src">Prices: Kalshi and Polymarket, recorded hourly. Not betting advice.</p>`;
  return h;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-mktsrc]"); if(!b) return;
  MKT_SRC.set(b.dataset.mktsrc);
  (S.raw || []).forEach(x => { if(x) x.cache = null; });
  if(S.results && S.results.length) runAnalysis();
  render();
});

// register the tool (id "odds": "market" is already the Trade market): rail (Game day), tool order and status, related tools, the Week Path's Set lineups stage, ⌘K
Object.assign(NI, { odds:'<path d="M4 19V5M4 19h16"/><path d="m7.5 14.5 3.5-4 3 2.5 4.5-6"/>' });
{ const gd = CC_TOOLS.find(([n]) => n === "Game day"); if(gd && !gd[1].some(t => t[0] === "odds")){ const i = gd[1].findIndex(t => t[0] === "weather"); gd[1].splice(i + 1, 0, ["odds","Market Watch","odds","#4BE3A0",{go:"odds"}, 1]); } }
if(!TOOL_ORDER.includes("odds")) TOOL_ORDER.splice(TOOL_ORDER.indexOf("weather") + 1, 0, "odds");
{ const base = toolStatus; toolStatus = function(id){
  if(id !== "odds") return base(id);
  if(!(MKT && MKT.data)) return {t:"Betting-market projections"};
  const rows = mktPlayers(), big = rows.filter(e => e.start && mkBig(e.f)).length;
  return big ? {t:`${big} starter${big > 1 ? "s" : ""} the markets see differently`, hot:"info"} : {t:`${rows.length} of your players have lines`};
}; }
RELATED.odds = ["start","fix","weather"];
for(const k of ["start","fix","weather"]) if(!(RELATED[k] ||= []).includes("odds")) RELATED[k].push("odds");
{ const st = WSTAGES.find(s => s.id === "set"); if(st && !st.tools.includes("odds")) st.tools.push("odds"); }
WTOOL.odds = {d:"Betting lines for your players", what:"What the betting markets expect from each of your players this week, scored in each league's rules, next to Sleeper's projection.", when:"Thursday through Sunday morning, when a start/sit call is close.", steps:["See where the market and Sleeper disagree", "Check the track record to see which has been closer", "Switch lineups to market projections if you trust them more"]};
const MKT_JUMP = {k:"odds", icon:"odds", label:"Market Watch", detail:"Betting-market projections next to Sleeper's", words:"market watch odds betting vegas kalshi polymarket props lines implied projections", run:() => go("odds")};
JUMPS.push(MKT_JUMP);
// ask bar: odds / betting / props questions open Market Watch ("market" alone stays the Trade market)
{ const base = interpret; interpret = function(raw){ const I = base(raw), low = raw.toLowerCase();
  if(/\b(odds|betting|bets?|vegas|sportsbooks?|kalshi|polymarket|props?|implied|market (watch|projections?|lines?|numbers?)|over\/under|o\/u)\b/.test(low) && !(I.list || []).some(x => x.label === "Market Watch"))
    (I.list ||= []).unshift({icon:"odds", label:"Market Watch", detail:"Betting-market projections next to Sleeper's", run:() => go("odds"), score:999});
  return I; }; }
