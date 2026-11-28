/* =====================================================================
   Trade deadlines (Nov 28, 2026)
   Sleeper keeps trading open through the games of the deadline week and closes it when that week's
   last game ends (support.sleeper.com, "When is my trade deadline"). One place decides whether a
   league is open and when it closes; every trade screen uses it:
   - Trade Finder, Trade Optimizer and Trade Check list only leagues where trading is open, in the
     same order as the Sleeper app, with a small deadline note on each league.
   - A Deadline Watch banner on those screens, a header feed item and the Trades tile flag leagues
     that close within a week.
   ===================================================================== */
const TW_H = 36e5, TW_D = 864e5;
const lgOf = id => { const x = (S.raw || []).find(z => z.lg && z.lg.league_id === id) || (S.bp || []).find(z => z.lg && z.lg.league_id === id); return x ? x.lg : null; };
function twLastKick(w){ const k = S.kick && S.kick[w]; if(!k || !k.ok || !k.byTeam) return null; let m = 0; for(const v of Object.values(k.byTeam)) if(v && v.ts > m) m = v.ts; return m || null; }
// when the deadline week's last game ends: exact for a week whose kickoffs we have, projected a week at a time otherwise
function twClose(dl){
  for(const w of [S.nflWeek, S.week].filter(Boolean)){ const lk = twLastKick(w); if(lk) return {ts: lk + (dl - w) * 7 * TW_D + 3.5 * TW_H, approx: dl !== w}; }
  const ds = Object.values(S.sched || {}).map(g => g && g.date).filter(Boolean).sort();
  if(ds.length && S.week) return {ts: Date.parse(ds[ds.length - 1] + "T20:15:00-05:00") + (dl - S.week) * 7 * TW_D + 3.5 * TW_H, approx: true};
  return null;
}
function tradeWin(lg){
  if(!lg) return {open:false, why:"League not loaded."};
  const set = lg.settings || {}, wk = S.nflWeek || S.week;
  if(set.disable_trades) return {open:false, why:"Trades are turned off in this league."};
  if(lg.status && lg.status !== "in_season") return {open:false, why: lg.status === "complete" ? "This season is over." : "The season isn't underway."};
  const dl = set.trade_deadline;
  if(!dl || dl >= 99) return {open:true, dl:null};
  if(wk && wk > dl) return {open:false, why:`Trade deadline passed (week ${dl}).`, dl};
  const c = twClose(dl), left = c ? c.ts - Date.now() : null;
  if(left != null && left <= 0) return {open:false, why:`Trade deadline passed (week ${dl}).`, dl};
  const urg = left != null ? (left <= 2 * TW_D ? "now" : left <= 7 * TW_D ? "soon" : null) : (dl === wk ? "now" : dl === wk + 1 ? "soon" : null);
  return {open:true, dl, closes: c ? c.ts : null, approx: !!(c && c.approx), left, urg};
}
const twLeft = ms => { const d = Math.floor(ms / TW_D), h = Math.floor(ms % TW_D / TW_H), m = Math.floor(ms % TW_H / 6e4); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${Math.max(1, m)}m`; };
function twWhen(w){
  if(!w.closes) return `week ${w.dl}`;
  const d = new Date(w.closes);
  return w.approx ? `${d.toLocaleDateString([], {weekday:"short", month:"short", day:"numeric"})}, after the last game` : d.toLocaleString([], {weekday:"short", hour:"numeric", minute:"2-digit"});
}
// leagues keep the order Sleeper lists them in (the user's own order), never re-sorted by deadline
const slpIdx = id => { const m = S._slpIdx && S._slpIdx.raw === S.raw ? S._slpIdx : (S._slpIdx = {raw: S.raw, at: new Map((S.raw || []).map((x, i) => [x && x.lg && x.lg.league_id, i]))}); const i = m.at.get(id); return i == null ? 1e6 : i; };
const slpCmp = (a, b) => slpIdx(a) - slpIdx(b);
// a tag only when it matters (closing within a week); otherwise the deadline lives in the row's small print
const twChip = w => !w.open || !w.urg ? "" : `<span class="twchip ${w.urg}" title="Trading closes ${esc(twWhen(w))}">Closes in ${w.left != null ? twLeft(w.left) : "this week"}</span>`;
const twNote = w => w.open && w.dl && !w.urg ? ` · deadline wk ${w.dl}` : "";
// one short line for any league: "Closes in 1d 6h", "Deadline wk 11" or "No trade deadline"
const twRef = w => !w || !w.open ? "" : w.urg ? `Closes in ${w.left != null ? twLeft(w.left) : "this week"}` : w.dl ? `Deadline wk ${w.dl}` : "No trade deadline";
const twRefTag = w => { const t = twRef(w); return t ? `<span class="twref${w.urg ? " " + w.urg : ""}"${w.closes ? ` title="Trading closes ${esc(twWhen(w))}"` : ""}>${esc(t)}</span>` : ""; };

// every league you're in, with its trade window
function twAll(){
  const out = [];
  for(const r of S.results || []){ if(!r.league || !r.roster) continue; out.push({id: r.league.league_id, name: r.league.name, w: tradeWin(r.league)}); }
  return out;
}
// leagues closing within a week; alerts (feed, tiles) name the one closing first, lists keep Sleeper order
function twSoon(){ return twAll().filter(x => x.w.open && x.w.urg).sort((a, b) => (a.w.closes || Infinity) - (b.w.closes || Infinity)); }

function twBanner(){
  const soon = twSoon().sort((a, b) => slpCmp(a.id, b.id)), all = twAll(), open = all.filter(x => x.w.open);
  if(all.length && !open.length) return `<section class="twbar glass closed"><div class="t"><b>Trading is closed in all ${all.length} of your leagues</b><small>Every trade deadline has passed or trades are turned off. Offers you already sent are still in Offers.</small></div></section>`;
  if(!soon.length) return "";
  const now = soon.filter(x => x.w.urg === "now").length;
  return `<section class="twbar glass ${now ? "now" : "soon"}" aria-label="Trade deadlines">
    <div class="t"><b>${soon.length === 1 ? "1 league closes to trades" : `${soon.length} leagues close to trades`} ${now ? "within 2 days" : "this week"}</b><small>Get deals done here first. Trading stays open through that week's games and closes when the last one ends.</small></div>
    <div class="twlist">${soon.slice(0, 6).map(x => `<button class="twrow" data-team="${esc(x.id)}" data-anchor="trades" data-from="trades"><span class="nm">${esc(x.name)}</span><span class="when">${esc(twWhen(x.w))}</span>${twChip(x.w)}<span class="chev" aria-hidden="true">›</span></button>`).join("")}</div>
  </section>`;
}
const twClosedList = closed => !closed.length ? "" : `<details class="twclosed"><summary>${closed.length} league${closed.length > 1 ? "s" : ""} closed to trades</summary><div>${closed.map(x => `<span><b>${esc(x.name)}</b> · ${esc(x.w.why)}</span>`).join("")}</div></details>`;

/* ---------- Trade Optimizer: open leagues only, in Sleeper order, banner on top ---------- */
leagueOpen = function(L){ const w = tradeWin(L.lg); return w.open ? {ok:true, deadline:w.dl, win:w} : {ok:false, why:w.why}; };
{ const base = optLeagues;
  optLeagues = function(){ return base().filter(L => tradeWin(L.lg).open).sort((a, b) => slpCmp(a.lg.league_id, b.lg.league_id)); }; }
{ const base = viewOptimizer;
  viewOptimizer = function(){
    const h = base(), i = h.indexOf("</section>"), closed = twAll().filter(x => !x.w.open);
    const add = twBanner() + twClosedList(closed);
    return i < 0 ? add + h : h.slice(0, i + 10) + add + h.slice(i + 10);
  }; }

/* ---------- Trade Check: the league picker lists open leagues, in Sleeper order ---------- */
function tradeLeagues(){
  const a = cbLeagues(), open = a.filter(y => tradeWin(y.lg).open);
  if(TR.lid && open.length && !open.some(y => y.lg.league_id === TR.lid)) TR.lid = null;
  return open.length ? open : a;
}
