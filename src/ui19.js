/* =====================================================================
   Injury Watch (Nov 29, 2026)
   One place for every injury that touches your lineups this week, built for game-day speed:
   - Your starters who are Out, Doubtful or Questionable, grouped by kickoff, soonest first, with how
     many lineups each one is in and whether a healthy bench swap exists.
   - "Changed today": every status change for a player on your rosters (Q → Out, newly tagged,
     cleared), newest first, as Sleeper publishes it.
   - Live: while the app is open, FFU re-reads Sleeper's injury tags every 3 minutes on game days
     (every 15 otherwise) and on return to the app. A change for one of your starters raises a toast
     and a haptic, and lines up the swap.
   - One button fixes every lineup with an Out/Doubtful starter (Finish in Sleeper, or one-tap moves).
   Status memory is per week and per device; nothing leaves the device.
   ===================================================================== */
VIEWS.add("injuries");
NI.injury = `<path d="M12 21s-7-4.4-7-10.2A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7 2.8C19 16.6 12 21 12 21z"/><path d="M12 11v4M10 13h4"/>`;
const INJ = { at:0, busy:false, timer:null, log:null, seen:null, wk:null };
const INJ_BAD = s => OUT_STATUSES.has(s) || s === "Doubtful";
const INJ_TAG = {Questionable:"Q", Doubtful:"D", Out:"OUT", IR:"IR", PUP:"PUP", Sus:"SUS", NA:"NA", DNR:"DNR", COV:"COV"};
function injMem(){
  if(INJ.wk !== S.week){ INJ.wk = S.week; INJ.seen = store.get(`injSeen:${S.week}`, null); INJ.log = store.get(`injLog:${S.week}`, []); }
  return INJ;
}
function injMine(){ const m = new Set(); for(const r of S.results || []) for(const p of (r.roster && r.roster.players) || []) m.add(p); return m; }
const injStatus = pid => { const e = S.proj[pid] && S.proj[pid].player; return e && e.injury_status || null; };
const injKick = pid => { const e = S.proj[pid] && S.proj[pid].player, k = S.kick && S.kick[S.week]; const t = e && e.team && k && k.byTeam && k.byTeam[e.team]; return t && t.ts ? {ts:t.ts} : null; };

// compare today's tags with the last ones this device saw; log the differences
function injDiff(){
  const M = injMem(), mine = injMine(), now = {}, changes = [];
  for(const pid of mine){ const s = injStatus(pid); if(s) now[pid] = s; }
  if(M.seen){
    const ids = new Set([...Object.keys(M.seen), ...Object.keys(now)]);
    for(const pid of ids){ if(!mine.has(pid)) continue; const a = M.seen[pid] || null, b = now[pid] || null; if(a !== b) changes.push({pid, from:a, to:b, at:Date.now()}); }
  }
  M.seen = now; store.set(`injSeen:${S.week}`, now);
  if(changes.length){ M.log = changes.concat(M.log || []).slice(0, 80); store.set(`injLog:${S.week}`, M.log); }
  return changes;
}
// a fresh read of Sleeper's tags (the week's projections carry them) without reloading every league
async function injCheck(manual){
  if(INJ.busy || !S.results.length || !S.season || !S.week) return;
  INJ.busy = true; if(manual) render();
  try{
    const pos = ["QB","RB","WR","TE","K","DEF"].map(p => "position%5B%5D=" + p).join("&");
    const proj = await getJSON(`${API}/projections/nfl/${S.season}/${S.week}?season_type=regular&${pos}`, {cache:"network"});
    const mine = injMine();
    for(const e of proj || []){ if(!mine.has(e.player_id) || !e.player) continue; const cur = S.proj[e.player_id];
      if(cur && cur.player){ cur.player.injury_status = e.player.injury_status || null; cur.player.injury_body_part = e.player.injury_body_part; } }
    INJ.at = Date.now();
    const ch = injDiff();
    if(ch.length){ runAnalysis(); injAnnounce(ch); }
    render();
  }catch(e){ if(manual) showToast("Couldn't reach Sleeper. Try again in a moment."); }
  finally{ INJ.busy = false; if(manual) render(); }
}
function injAnnounce(ch){
  const start = new Set(); for(const r of S.results || []) for(const p of r.current || []) start.add(p);
  const bad = ch.filter(c => start.has(c.pid) && INJ_BAD(c.to) && !(injKick(c.pid) && injKick(c.pid).ts < Date.now()));
  if(!bad.length) return;
  showToast(bad.length === 1 ? `${pname(bad[0].pid)} is now ${bad[0].to}: swaps ready in Injury Watch` : `${bad.length} of your starters just went out: swaps ready in Injury Watch`);
  try{ hapticErr(); }catch(e){}
}
// game day: every 3 minutes while the app is open and visible; otherwise every 15
function injSchedule(){
  clearTimeout(INJ.timer);
  const k = S.kick && S.kick[S.week], soon = k && k.byTeam && Object.values(k.byTeam).some(t => t && t.ts && t.ts - Date.now() < 12 * 36e5 && t.ts - Date.now() > -4 * 36e5);
  INJ.timer = setTimeout(() => { if(document.visibilityState === "visible") injCheck(false); injSchedule(); }, (soon ? 3 : 15) * 6e4);
}
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && INJ.at && Date.now() - INJ.at > 90e3) injCheck(false); });
// first full load of the week: set the baseline (or catch what changed since last time), then keep watching
{ let started = false; const base = render;
  render = function(){ const r = base.apply(this, arguments);
    if(!started && S.results.length && S.proj && Object.keys(S.proj).length){ started = true; setTimeout(() => { const ch = injDiff(); if(ch.length) injAnnounce(ch); INJ.at = Date.now(); injSchedule(); }, 1500); }
    return r; }; }

/* ---------- the screen ---------- */
function injStarters(){
  // every starter with a tag, once, with the lineups he's in
  const by = {};
  for(const r of S.results || []){
    if(!r.current || r.sev === "off" || r.bestBall) continue;
    r.current.forEach((pid, i) => { if(!pid || pid === "0") return; const f = r._c && r._c[pid]; if(!f || !f.status || f.locked) return;
      const x = by[pid] ||= {pid, f, st:f.status, leagues:[], subs:0, k:injKick(pid)};
      const k = r.moves ? r.moves.outs.findIndex(o => o && o.pid === pid) : -1, sub = k >= 0 ? r.moves.ins[k] : null;
      x.leagues.push({r, slot: SLOT_LABEL[r.slots[i]] || r.slots[i], sub, done: isDone(r.league.league_id)}); if(sub) x.subs++; });
  }
  return Object.values(by);
}
function injRow(x){
  const tag = INJ_TAG[x.st] || x.st, bad = INJ_BAD(x.st) || x.f.marked, e = S.proj[x.pid] && S.proj[x.pid].player || {};
  const n = x.leagues.length, todo = x.leagues.filter(l => !l.done).length;
  return `<button class="injrow ${bad ? "bad" : "q"}" data-pcpick-open="${esc(x.pid)}">
    <span class="injtag ${bad ? "bad" : "q"}">${esc(x.f.marked ? "OUT" : tag)}</span>
    <span class="t"><b>${esc(x.f.full)}</b><small>${esc([e.position, e.team].filter(Boolean).join(" · "))}${e.injury_body_part ? ` · ${esc(e.injury_body_part)}` : ""} · starting in ${n}${todo < n ? ` (${n - todo} set)` : ""}</small></span>
    <span class="injfix">${bad ? (x.subs ? `<em>${x.subs === n ? "Swap ready" : `${x.subs} of ${n} swaps`}</em>` : `<em class="w">No bench sub</em>`) : `<em class="q">Watch</em>`}</span><span class="chev" aria-hidden="true">›</span></button>`;
}
function viewInjuries(){
  const M = injMem(), all = injStarters(), bad = all.filter(x => INJ_BAD(x.st) || x.f.marked), q = all.filter(x => !bad.includes(x));
  const fixPlans = S.results.filter(r => r.moves && r.current && !isDone(r.league.league_id) && r.moves.outs.some((o, i) => o && r.moves.ins[i] && (INJ_BAD(o.status) || o.marked))).map(lineupPlan).filter(Boolean);
  const slots = {}; for(const x of all){ const key = x.k ? x.k.ts : 9e15; (slots[key] ||= []).push(x); }
  const keys = Object.keys(slots).map(Number).sort((a, b) => a - b);
  const when = ts => ts >= 9e15 ? "Kickoff time unknown" : kickLabel({ts});
  const inact = ts => ts >= 9e15 ? "" : ` · inactives about ${new Date(ts - 90 * 6e4).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"})}`;
  const ago = INJ.at ? Math.max(0, Math.round((Date.now() - INJ.at) / 6e4)) : null;
  let h = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Injury Watch</h1>
    <div class="sub">Every injured or questionable starter in your lineups this week, by kickoff. FFU re-checks Sleeper's injury tags every few minutes on game day while the app is open.</div></section>
    <div class="injlive"><span class="livedot"></span><span>${INJ.busy ? "Checking Sleeper…" : ago == null ? "Watching for changes" : `Checked ${ago === 0 ? "just now" : `${ago} min ago`}`}</span><button class="ghost sm" data-injcheck="1" ${INJ.busy ? "disabled" : ""}>Check now</button></div>`;
  if(fixPlans.length) h += `<button class="cbtn wide injall" data-injfixall="1">Swap injured starters in ${fixPlans.length} lineup${fixPlans.length > 1 ? "s" : ""}</button><p class="sub injnote" style="margin-top:0">Every lineup with an out or doubtful starter and a healthy bench swap.</p>`;
  if(!all.length) h += `<div class="glass ccempty">No starter in any of your lineups has an injury tag right now.</div>`;
  for(const k of keys){
    const list = slots[k].sort((a, b) => (INJ_BAD(b.st) || b.f.marked) - (INJ_BAD(a.st) || a.f.marked) || b.leagues.length - a.leagues.length);
    h += `<section class="injslot"><div class="injhead"><b>${esc(when(k))}</b><small>${list.length} starter${list.length > 1 ? "s" : ""}${inact(k)}</small></div>${list.map(injRow).join("")}</section>`;
  }
  if(q.length && bad.length) h += `<p class="sub injnote">Questionable players usually get a final call when inactives are announced, about 90 minutes before kickoff. Tap one to bench him everywhere if the news is bad.</p>`;
  const log = (M.log || []).filter(c => injMine().has(c.pid)).slice(0, 25);
  h += `<section class="injlog"><div class="lab">Changed this week</div>${log.length ? log.map(c => { const to = c.to ? (INJ_TAG[c.to] || c.to) : "Cleared", fr = c.from ? (INJ_TAG[c.from] || c.from) : "No tag";
      return `<button class="injch" data-pcpick-open="${esc(c.pid)}"><span class="tm">${new Date(c.at).toLocaleTimeString([], {weekday:"short", hour:"numeric", minute:"2-digit"})}</span><span class="t"><b>${esc(pname(c.pid))}</b><small>${esc(fr)} → <span class="${c.to && INJ_BAD(c.to) ? "bad" : c.to ? "q" : "ok"}">${esc(to)}</span></small></span></button>`; }).join("")
    : `<p class="sub">Nothing yet. Changes to any player on your rosters show up here as Sleeper publishes them.</p>`}</section>`;
  return h;
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-injcheck],[data-injfixall],[data-pcpick-open]"); if(!el) return;
  if(el.dataset.injcheck){ injCheck(true); return; }
  if(el.dataset.pcpickOpen){ openPcheck(el.dataset.pcpickOpen); return; }
  if(el.dataset.injfixall){
    const plans = S.results.filter(r => r.moves && r.current && !isDone(r.league.league_id) && r.moves.outs.some((o, i) => o && r.moves.ins[i] && (INJ_BAD(o.status) || o.marked))).map(lineupPlan).filter(Boolean);
    if(plans.length) openSlp(slpOn() ? "plan" : "finish", plans);
  }
});

/* ---------- where it lives ---------- */
for(const g of CC_TOOLS) if(g[0] === "Game day"){ const i = g[1].findIndex(t => t[0] === "fix"); g[1].splice(i + 1, 0, ["injuries", "Injury Watch", "injury", "#FF8A9E", {go:"injuries"}]); }
{ const st = WSTAGES.find(s => s.id === "game"); if(st && !st.tools.includes("injuries")) st.tools.unshift("injuries"); }
WTOOL.injuries = {d:"Hurt starters by kickoff", what:"Every injured or questionable starter in your lineups, by kickoff, with swaps lined up. Re-checks Sleeper's injury tags every few minutes on game day.", when:"Game-day morning, and whenever news breaks.", steps:["Open it before the first kickoff", "Tap a player to see every lineup he's in", "Fix all lineups with an out starter in one go"]};
JUMPS.unshift({k:"injuries", icon:"injury", label:"Injury Watch", detail:"Injured and questionable starters, live", words:"injury injuries injured hurt out questionable doubtful inactive inactives status news report watch", run:() => go("injuries")});
if(typeof RELATED !== "undefined"){ RELATED.injuries = ["fix", "run", "live"]; }
{ const base = ccBadge; ccBadge = function(id){ if(id === "injuries" && S.results.length){ const n = injStarters().filter(x => INJ_BAD(x.st) || x.f.marked).length; return n ? `<span class="ccb crit">${n}</span>` : ""; } return base(id); }; }
{ const base = toolStatus; toolStatus = function(id){ if(id !== "injuries") return base(id); const a = injStarters(), b = a.filter(x => INJ_BAD(x.st) || x.f.marked).length, q = a.length - b;
    return b ? {t:`${b} out · ${q} questionable`, hot:"crit"} : q ? {t:`${q} questionable starter${q > 1 ? "s" : ""}`, hot:"warn"} : {t:"No injured starters"}; }; }
// Lineups: a row to Injury Watch next to Player check
{ const base = viewFix; viewFix = function(){ return base().replace(`<button class="pcentry glass" data-pcopen="1">`, `<button class="pcentry glass" data-go="injuries">${svgI("injury", 18)}<span class="t"><b>Injury Watch</b><small>Injured and questionable starters, by kickoff, checked live.</small></span><span class="chev" aria-hidden="true">›</span></button>$&`); }; }

// ask bar tuning (Nov 29), from a test of 35 differently worded questions
JUMPS.push(
  {k:"overlay", icon:"live", label:"Game-day scoreboard", detail:"Your matchup beside the game", words:"overlay pop out popout tv scoreboard stream watch widget float", run:() => ovlOpen()},
  {k:"live", icon:"live", label:"Live scores", detail:"Every matchup you're in, live", words:"live scores score scoring now winning losing", run:() => go("live")},
  {k:"matchups", icon:"diagnose", label:"Matchup preview", detail:"Your chance to win each matchup this week", words:"matchup matchups win odds chance opponent projected", run:() => go("matchups")},
  {k:"weather", icon:"weather", label:"Weather Watch", detail:"Wind, rain and snow for your starters' games", words:"weather wind rain snow cold forecast", run:() => go("weather")});
{ const base = interpret;
  interpret = function(raw){ const low = raw.toLowerCase().replace(/[’‘]/g, "'"), I = base(raw);
    const item = (j, extra) => Object.assign({icon:j.icon, label:j.label, detail:j.detail, run:j.run, score:999}, extra || {});
    const J = k => JUMPS.find(j => j.k === k);
    // "who's hurt / who's out / any injuries": the injury list, never a player whose name looks like the word (Jalen Hurts)
    const injQ = /\b(injur\w*|questionable|doubtful|inactives?|injury report|ruled out|game[- ]?time decisions?|status updates?)\b/.test(low) || /\b(who'?s|who is|whos|anyone|any(body)?|which)\b.*\b(hurt|out|injured|banged up|limited)\b/.test(low);
    if(injQ){ const named = (I.players || []).filter(p => !/\b(hurts?|out)\b/i.test(p.name) || !/\b(who'?s|who is|whos|any)\b/.test(low));
      if(!named.length){ I.players = []; I.list = I.list.filter(x => !/^Where is |^Sell |^Buy /.test(x.label)); I.list.unshift(item(J("injuries"))); } }
    // "is he playing / active / healthy?": the player check
    const P = I.players || [];
    if(P.length === 1 && /\b(playing|play today|active|healthy|available|suit(ing)? up|status|injured|hurt|out)\b/.test(low) && typeof openPcheck === "function"){
      I.list = I.list.filter(x => !/^Where is /.test(x.label)); I.list.unshift({icon:"lineups", label:`Is ${P[0].name} playing? Where he's starting`, detail:"His injury tag and every lineup he's in", run:() => openPcheck(P[0].id), score:999}); }
    // offers: "did anyone accept / respond"
    if(/\b(accept\w*|declin\w*|reject\w*|respond\w*|replied|answer\w*|counter\w*)\b/.test(low) && /\b(trade|offer|deal)s?\b/.test(low)){ const o = JUMPS.find(j => j.k === "offers"); if(o) I.list.unshift(item(o)); }
    // "how am I doing / will I win": live scores during games, the matchup preview otherwise
    if(/\b(how am i doing|how'?m i doing|am i winning|will i win|my matchups?|win this week|chance(s)? to win|who am i playing)\b/.test(low)) I.list.unshift(item(J(typeof LIVE !== "undefined" && LIVE.anyLive ? "live" : "matchups")));
    // the generic fallback gives way to a screen whose words match
    if(!I.list.length || /^Open the crystal ball$/.test(I.list[0].label)){
      if(/\b(what'?s (going on|up|new)|anything (i|to) (need|do)|what needs|help|where do i start)\b/.test(low)) I.list.unshift({icon:"brief", label:"What needs you this week", detail:"Your week brief: injuries, matchups and moves", run:() => go("brief"), score:999});
      else { const j = jumpMatches(raw)[0]; if(j && j.s >= 3) I.list.unshift(item(j)); }
    }
    const seen = new Set(); I.list = I.list.filter(x => x && !seen.has(x.label) && seen.add(x.label));
    return I; }; }
