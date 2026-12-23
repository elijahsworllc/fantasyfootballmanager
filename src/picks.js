/* =====================================================================
   Rookie picks across leagues (Dec 23, 2026), from Elijah:
   "Sort your leagues by draft picks: I want to see what leagues have 1.01 and/or multiple firsts", and
   "track what leagues other rebuilders are very close in max points for, so I can prioritize that league
   and trade off a few productive assets to secure better picks."
   - Your leagues on Home: a "Rookie picks" order (best next-year first on top) with 1.01 / Top 3 / 2+ firsts filters.
   - Rebuilder: "Max points races", every league where another team that will pick early is within reach of your slot.
   Slots: teams that miss the playoffs pick first, fewest max points first. A league whose last rookie draft went by
   record instead is read that way (pkRule). Playoff teams' slots stay open until the playoffs decide them.
   ===================================================================== */
const PK = {on: new Set(store.get("pkF", [])), rule: store.get("pkRules", {}), ruleBusy: false, memo: new Map(), all: false, mv: false};
const PK_F = [["one", "1.01"], ["top", "Top 3"], ["two", "2+ firsts"]];
const pkPP = r => { const s = r.settings || {}; return (s.ppts || 0) + (s.ppts_decimal || 0)/100; };
const pkRaw = lid => (S.raw || []).find(z => z && z.lg && z.lg.league_id === lid) || null;

// next year's first-round slot of every team: {roster id: {slot, set}}. During the season the Rebuilder's sim answers
// when it has run; before that (and once the regular season is over) it's read straight from Sleeper's standings.
function pkSlots(lid){
  const z = pkRaw(lid); if(!z || !Array.isArray(z.rosters) || !z.rosters.length) return null;
  const D = PO.L[lid], R = D && !D.err && D.rbs, by = PK.rule[lid] === "record" ? "record" : "mpf";
  const hit = PK.memo.get(lid); if(hit && hit.z === z && hit.R === R && hit.by === by) return hit.v;
  const set = z.lg.settings || {}, N = z.rosters.length, P = Math.min(set.playoff_teams || 6, N), over = z.lg.status === "post_season" || z.lg.status === "complete";
  const v = {};
  if(R && !over) D.teams.forEach((t, j) => { v[t.rid] = {slot: rbLikely(R.dist[j]), set: R.locked}; });
  else {
    const st = r => r.settings || {}, w = r => (st(r).wins || 0) + (st(r).ties || 0)/2, pf = r => (st(r).fpts || 0) + (st(r).fpts_decimal || 0)/100;
    let o = z.rosters.slice().sort((a, b) => w(b) - w(a) || pf(b) - pf(a));
    // division winners hold the top seeds, the way Sleeper seeds them
    if((set.divisions || 0) > 1 && o.every(r => st(r).division)){ const seen = new Set(), win = o.filter(r => !seen.has(st(r).division) && seen.add(st(r).division)); o = win.concat(o.filter(r => !win.includes(r))); }
    const mp = by === "mpf" && o.some(r => pkPP(r) > 0);
    const out = o.slice(P).sort((a, b) => mp ? pkPP(a) - pkPP(b) : w(a) - w(b) || pf(a) - pf(b));
    out.concat(o.slice(0, P).reverse()).forEach((r, k) => { v[r.roster_id] = {slot: k + 1, set: over && k < N - P}; });
  }
  PK.memo.set(lid, {z, R, by, v});
  return v;
}
// your picks in one league: next year's firsts with their slots (best first), its seconds, and the firsts after that
function pkOf(x){
  const b = x.b, lg = x.r.league; if(!b || !b.me || !((lg.settings || {}).type > 0)) return null;
  const sl = pkSlots(x.id), nx = +lg.season + 1, ps = b.me.picks || [];
  const f = ps.filter(p => p.season === nx && p.round === 1).map(p => { const t = sl && sl[p.orig], from = b.teams.find(z => z.rid === p.orig);
    return {slot: t ? t.slot : null, set: !!(t && t.set), own: p.orig === b.me.rid, from: from ? from.name : ""}; }).sort((a, c) => (a.slot || 99) - (c.slot || 99));
  const cnt = (y, r) => ps.filter(p => p.season === y && p.round === r).length;
  return {nx, f, n2: cnt(nx, 2), later: [nx + 1, nx + 2].map(y => [y, cnt(y, 1)])};
}
const pkHas = {one: k => k.f.some(p => p.slot === 1), top: k => k.f.some(p => p.slot && p.slot <= 3), two: k => k.f.length >= 2};
const pkPass = R => { if(!R.pk) return !PK.on.size; return [...PK.on].every(k => pkHas[k](R.pk)); };
const pkN = (n, one, many) => `${n || "no"} ${n === 1 ? one : many}`;
// the quiet line under the league name: what's behind the firsts
function pkMeta(R){ const k = R.pk; if(!k) return R.x.r.league.settings && R.x.r.league.settings.type ? "Reading your picks…" : "Redraft";
  return `${pkN(k.n2, "second", "seconds")} · ’${String(k.later[0][0]).slice(2)} ${k.later[0][1] === 1 ? "first" : pkN(k.later[0][1], "first", "firsts")}`; }
function pkCells(R){ const k = R.pk; if(!k) return "";
  if(!k.f.length) return `<span class="pkno">No ${k.nx} 1st</span>`;
  const cell = p => `<span class="pkc${p.slot === 1 ? " one" : p.slot && p.slot <= 3 ? " top" : ""}${p.set ? "" : " open"}" title="${esc(`${k.nx} 1st${p.own ? ", your own" : `, from ${p.from}`}${p.set ? "" : ". Slot not final yet"}`)}"><b>${p.slot ? rbSlot(1, p.slot) : "1st"}</b></span>`;
  // three on a wide screen, two on a phone so the league name still fits
  const n = k.f.length, more = (c, by) => n > c ? `<span class="pkm ${by}">+${n - c}</span>` : "";
  return k.f.slice(0, 3).map(cell).join("") + more(3, "w") + more(2, "p"); }
// the filters sit where the hint was while this order is on; any mix works together (1.01 and 2+ firsts)
function pkBar(rows){ return `<span class="pkbar" role="group" aria-label="Filter by picks">${PK_F.map(([k, l]) => `<button data-pkf="${k}" class="${PK.on.has(k) ? "on" : ""}" aria-pressed="${PK.on.has(k)}">${l}<i>${rows.filter(R => R.pk && pkHas[k](R.pk)).length}</i></button>`).join("")}</span>`; }

LG_SORTS.splice(1, 0, ["pk", "Rookie picks"]);
LG_NOTE.pk = "Your best first in next year's rookie draft, earliest slot first.";
{ const _rows = lgRows; lgRows = function(){ const rows = _rows.apply(this, arguments); if(LGP.sort() === "pk"){ for(const R of rows) R.pk = pkOf(R.x); setTimeout(pkRules, 0); } return rows; }; }
{ const _s = lgSortRows; lgSortRows = function(rows, s){ if(s !== "pk") return _s.apply(this, arguments);
    const key = R => R.pk ? R.pk.f.map(p => p.slot || 50) : [];
    return rows.sort((a, c) => { const p = key(a), q = key(c), n = Math.max(p.length, q.length);
      for(let i = 0; i < n; i++){ const d = (p[i] ?? 99) - (q[i] ?? 99); if(d) return d; }
      return !!c.pk - !!a.pk || a.x.name.localeCompare(c.x.name); }); }; }

/* How each league orders its rookie draft: compare last season's final standings with the draft that followed.
   Checked on Elijah's leagues Dec 23: 24 of 29 with a past season went exactly by max points, 2 by record, 3 were a few
   trades or edits off. Only a clear match for record changes anything. Asked once per league, then kept on this device. */
async function pkRules(){
  if(PK.ruleBusy || !S.raw) return; PK.ruleBusy = true;
  const todo = S.raw.filter(z => z && z.lg && z.mine && (z.lg.settings || {}).type > 0 && +z.lg.previous_league_id > 0 && !(z.lg.league_id in PK.rule)); let i = 0, hit = false;
  const one = async z => { const lid = z.lg.league_id, p = z.lg.previous_league_id;
    const [pl, ro, ds] = await Promise.all([getJSON(`/v1/league/${p}`), getJSON(`/v1/league/${p}/rosters`), getJSON(`/v1/league/${lid}/drafts`)]);
    const d0 = (ds || []).find(d => (d.settings || {}).rounds <= 8 && d.status === "complete"); if(!d0 || !pl || !Array.isArray(ro)){ PK.rule[lid] = "mpf"; return; }
    const d = await getJSON(`/v1/draft/${d0.draft_id}`), s = d && d.slot_to_roster_id; if(!s){ PK.rule[lid] = "mpf"; return; }
    const w = r => (r.settings.wins || 0) + (r.settings.ties || 0)/2, pf = r => r.settings.fpts || 0, P = (pl.settings || {}).playoff_teams || 6;
    const out = ro.slice().sort((a, b) => w(b) - w(a) || pf(b) - pf(a)).slice(P), got = f => out.slice().sort(f).filter((r, k) => +s[k + 1] === r.roster_id).length;
    const mp = got((a, b) => pkPP(a) - pkPP(b)), rec = got((a, b) => w(a) - w(b) || pf(a) - pf(b));
    PK.rule[lid] = rec >= out.length - 1 && rec > mp ? "record" : "mpf"; if(PK.rule[lid] === "record"){ hit = true; const D = PO.L[lid]; if(D){ D.rbs = null; D.ord = null; } } };
  await Promise.all([0, 1, 2].map(async () => { while(i < todo.length){ const z = todo[i++]; try{ await one(z); }catch(e){} } }));
  if(todo.length) store.set("pkRules", PK.rule);
  PK.ruleBusy = false; if(hit) render();
}

/* ---------- max points races, every league at once ---------- */
// a race: you own your first, you aren't contending, and a team likely to miss the playoffs is within reach of your max points
function pkRace(y){
  const m = rbMine(y); if(!m || m.g === "ct" || !m.D.M.weeks.length) return null;
  const D = m.D, bp = rbBp(y.lg.league_id), own = !bp || !bp.me || bp.me.picks.some(p => p.season === +y.lg.season + 1 && p.round === 1 && p.orig === D.teams[D.me].rid);
  const near = own ? rbNear(D) : null; if(!near) return null;
  if(!m.race) return null;   // the board's own test: your slot isn't settled and someone is fighting you for it
  const R = D.rbs, k0 = rbLikely(R.dist[D.me]) - 1, riv = D.teams.map((t, j) => ({j, t, gap: R.pp0[j] - R.pp0[D.me], po: D.status[j] === "out" ? 0 : D.status[j] === "alive" ? D.sim[j].po : 1}))
    .filter(z => z.j !== D.me && z.po < .5 && (Math.abs(z.gap) <= near.reach || R.dist[z.j][k0] >= .1)).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
  if(!riv.length) return null;
  const slot = rbLikely(R.dist[D.me]), open = m.dl.w.open, g = Math.min(1, Math.abs(riv[0].gap)/near.reach);
  return {y, m, D, bp, riv, reach: near.reach, wl: near.wl, slot, under: riv.find(z => z.gap < 0) || null, over: riv.find(z => z.gap >= 0) || null, open,
    pri: (1 - g)*(slot <= 3 ? 1.3 : slot <= 6 ? 1.1 : 1)*(m.dl.urg === "now" ? 1.3 : m.dl.urg === "soon" ? 1.15 : 1)};
}
// what a sale does to the race: for one or two productive veterans at a time, how far your best lineup falls without
// them, then the same season sim with your weekly score down by that much. The cheapest sale that makes you a 70%
// favorite for the better slot wins; if none gets there, the one that moves the odds most.
async function pkMove(r){
  const D = r.D; if(!r.bp || !r.open) return null;
  const mine = r.y.mine, lg = r.y.lg, ids = (mine.players || []).filter(p => !(mine.taxi || []).includes(p)), cache = {}, base = lineupPts(lg, ids, cache);
  const without = ps => { const out = new Set(ps.map(p => p.id)); return {ps, v: ps.reduce((t, p) => t + p.v, 0), w: base.pts - lineupPts(lg, ids.filter(i => !out.has(i)), cache).pts}; };
  const vets = r.bp.me.pl.filter(p => base.starters.has(p.id) && p.v >= 400 && p.age && p.age >= (RB_VET_AGE[p.pos] || 99)).map(p => without([p])).filter(z => z.w >= 1).sort((a, b) => b.w - a.w).slice(0, 4);
  if(!vets.length) return null;
  const sets = vets.slice(); for(let i = 0; i < vets.length; i++) for(let j = i + 1; j < vets.length; j++) sets.push(without([vets[i].ps[0], vets[j].ps[0]]));
  // the slot to play for: one better than where you're headed, or holding 1.01
  const k = Math.max(1, r.slot - 1), p0 = rbTop(D.rbs.dist[D.me], k);
  for(const z of sets){ await uiIdle(); const mean = D.M.mean.slice(); mean[D.me] -= z.w; z.p1 = rbTop(rbSim({...D, M: {...D.M, mean}}, 1000).dist[D.me], k); }
  const good = sets.filter(z => z.p1 >= .7 && z.p1 - p0 >= .1).sort((a, b) => a.v - b.v)[0] || sets.filter(z => z.p1 - p0 >= .05).sort((a, b) => b.p1 - a.p1)[0];
  return good ? {...good, k, p0} : null;
}
async function pkMoves(list){
  if(PK.mv) return; const todo = list.filter(r => r.D.pkmv === undefined && r.open && r.bp); if(!todo.length) return;
  PK.mv = true; let n = 0;
  try{ for(const r of todo){ if(S.view !== "rebuild") break; try{ r.D.pkmv = await pkMove(r); }catch(e){ r.D.pkmv = null; } if(++n === 6) render(); } }finally{ PK.mv = false; }
  if(S.view === "rebuild") render();
}
const pkLast = p => p.name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i, "").split(" ").slice(1).join(" ") || p.name;
function pkRacesHTML(lgs, cur){
  const list = lgs.map(pkRace).filter(Boolean).sort((a, b) => b.open - a.open || b.pri - a.pri); if(!list.length) return "";
  setTimeout(() => pkMoves(list), 60);
  const cap = 6, shown = PK.all ? list : list.slice(0, cap), wks = Math.max(...list.map(r => r.wl));
  const row = r => { const {y, D, m} = r, me = D.teams[D.me], mv = D.pkmv, x = g => 50 + (g < 0 ? -1 : 1)*(11 + 36*Math.min(1, Math.abs(g)/r.reach)), lav = jdAvOr(y.lg.league_id);
    const pts = r.riv.slice(0, 4).map((z, i) => `<i class="pkv${z === r.under ? " u" : z === r.over ? " o" : ""}" style="left:${x(z.gap).toFixed(1)}%;z-index:${5 - i}" title="${esc(`${z.t.name}: ${poPF(Math.abs(z.gap))} max points ${z.gap < 0 ? "fewer" : "more"} than you`)}">${poAv(z.t, "sm")}</i>`).join("");
    const say = [r.under && `<span><b>${poPF(-r.under.gap)}</b> more than ${esc(r.under.t.name)}</span>`, r.over && `<span><b>${poPF(r.over.gap)}</b> fewer than ${esc(r.over.t.name)}</span>`].filter(Boolean).join("");
    return `<button class="pkr${y === cur ? " on" : ""}" data-rblg="${esc(y.lg.league_id)}">
      <span class="pkh"><img src="${esc(lav || SLP_DEF_AV)}" alt="" loading="lazy" onerror="this.onerror=null;this.src=SLP_DEF_AV"><span class="t"><b>${esc(y.lg.name)}</b><small class="${m.dl.urg === "now" ? "crit" : m.dl.urg === "soon" ? "warn" : ""}">${esc(m.dl.t[0].toUpperCase() + m.dl.t.slice(1))}</small></span><em>${rbSlot(1, r.slot)}</em></span>
      <span class="pkt" aria-hidden="true">${pts}<i class="pkv me" style="left:50%">${poAv(me, "sm")}</i></span>
      <span class="pks">${say}</span>
      ${mv ? `<span class="pkmv">Trade away ${esc(mv.ps.map(pkLast).join(" and "))} <span>${mv.k === 1 ? "1.01" : `${rbSlot(1, mv.k)} or better`} goes <s>${pct(mv.p0)}</s> <b>${pct(mv.p1)}</b></span></span>` : ""}</button>`; };
  return `<section class="pkraces glass"><div class="pbh"><span class="lab">Max points races</span><small class="rbsum">${list.length} ${list.length === 1 ? "league" : "leagues"} where a rival is within reach · up to ${wks} ${wks === 1 ? "week" : "weeks"} left</small></div>
    <div class="pkax" aria-hidden="true"><span>← Fewer max points · earlier pick</span><span>More →</span></div>
    <div class="pkl">${shown.map(row).join("")}</div>${list.length > cap ? `<button class="linkbtn rbmore" data-pkall="1">${PK.all ? "Show fewer" : `Show all ${list.length}`}</button>` : ""}</section>`;
}
{ const base = rbBoard; rbBoard = function(lgs, cur){ setTimeout(pkRules, 0); return pkRacesHTML(lgs, cur) + base.apply(this, arguments); }; }
document.addEventListener("click", e => { const el = e.target.closest("[data-pkf],[data-pkall]"); if(!el) return;
  if(el.dataset.pkall){ PK.all = !PK.all; render(); return; }
  const k = el.dataset.pkf; PK.on.has(k) ? PK.on.delete(k) : PK.on.add(k); store.set("pkF", [...PK.on]); render(); const b = $("lgbox"); if(b) b.scrollTop = 0; });
// Ask / search: "1.01", "firsts", "rookie picks" open the list in this order
JUMPS.unshift({k: "rookiepicks", icon: "sprout", label: "Rookie picks", detail: "Your leagues by next year's firsts", words: "1.01 101 first firsts 1st 1sts rookie picks draft capital multiple top 3", run: () => { store.set("lgSort", "pk"); go("home"); setTimeout(() => { const p = $("myleagues"); if(p) p.scrollIntoView({block: "start", behavior: "smooth"}); }, 350); }});
