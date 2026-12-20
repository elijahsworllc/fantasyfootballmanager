/* ---------- Playoff Prep → playoff game-day run ----------
   The Lineups game-day run, narrowed to the leagues where you can still win the title.
   Leagues you're out of (missed, eliminated, knocked out, consolation games) and best ball leagues are left out.
   Order: first lock, then championship games, then lineups that are broken before ones that can be better,
   then the closest games (where a move is worth the most). Each step shows the bracket game it decides. */
function poRunAlive(){
  const out = [];
  for(const y of poLeagues()){ const m = poMine(y); if(!m || !["title", "bye", "in", "alive"].includes(m.s)) continue;
    const lid = y.lg.league_id, r = (S.results || []).find(z => z.league && z.league.league_id === lid);
    if(!r || r.bestBall || r.sev === "off") continue;   // best ball sets itself; "off" = no game this week (a bye round)
    const g = m.D.playoffsOn ? poMyGame(m.D) : null;
    if(g && g.opp == null) continue;
    out.push({lid, m, r, g}); }
  return out;
}
function poRunQueue(){
  const locks = lockMap(), kind = {fix: 0, startsit: 1, monitor: 2};
  const close = z => z.g && z.g.win != null ? Math.abs(z.g.win - .5) : 1;
  return poRunAlive().filter(z => locks[z.lid]).map(z => ({...z, lk: locks[z.lid]}))
    .sort((a, b) => a.lk.k.ts - b.lk.k.ts || (b.g && b.g.final ? 1 : 0) - (a.g && a.g.final ? 1 : 0) || kind[a.lk.kind] - kind[b.lk.kind] || close(a) - close(b));
}
// the button at the top of Playoff Prep
function poRunEntry(){
  const alive = poRunAlive(); if(!alive.length) return "";
  const q = poRunQueue(), set = alive.length - q.length, fin = q.filter(z => z.g && z.g.final).length;
  if(!q.length) return `<div class="porunok">${svgI("trophy", 15)}<span>All ${alive.length} lineup${alive.length > 1 ? "s" : ""} still alive for a title ${alive.length > 1 ? "are" : "is"} set.</span></div>`;
  const first = q[0].lk;
  return `<button class="runbtn porunbtn" data-runstart="po"><span class="t"><b>Playoff game-day run · ${q.length} league${q.length > 1 ? "s" : ""}</b><small>${fin ? `${fin} championship${fin > 1 ? "s" : ""} first. ` : ""}Only leagues still alive for the title. First lock ${esc(kickLabel(first.k))}${set ? ` · ${set} already set` : ""}</small></span><span class="go">Start →</span></button>`;
}
function poRunStart(){
  const q = poRunQueue(); RUN.poSet = poRunAlive().length - q.length;
  startRun(q.map(z => z.lid), "po");
}
// the line under the league name in each step: the game this lineup decides
function poRunCtx(lid){
  const y = poLeagues().find(z => z.lg.league_id === lid), m = y && poMine(y); if(!m) return "";
  const D = m.D, sim = D.sim[D.me];
  if(D.playoffsOn){ const g = poMyGame(D); if(!g || g.opp == null) return "";
    const nm = poRoundName(D, g.round), w = g.win != null && g.g.w == null ? g.win : null;
    return `<div class="porctx${g.final ? " fin" : ""}">${svgI("trophy", 14)}<span><b>${esc(nm)}</b> vs ${esc(D.teams[g.opp].name)}${w != null ? ` · ${w < .45 ? "underdog" : w > .6 ? "favored" : "close game"} ${poPct(w)}` : ""} · title odds ${poPct(sim.title)}</span></div>`; }
  return `<div class="porctx">${svgI("trophy", 14)}<span><b>${esc(PO_TIER[m.s].s)}</b> · playoff odds ${m.po === 1 ? "100%" : poPct(m.po)} · title odds ${poPct(sim.title)}</span></div>`;
}
