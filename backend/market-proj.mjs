// Market projections: Kalshi ladders and Polymarket over/under lines → expected stats per Sleeper player.
// Both exchanges list several thresholds per player and stat ("Jahmyr Gibbs: 10+, 20+, 30+ receiving yards";
// "Receiving Yards O/U 9.5, 14.5, …"). Each price is a probability P(stat > threshold), so the prices trace the
// player's survival curve S(x). From S:
//   expected value  = area under S (yards), or the sum of P(stat ≥ k) over k = 1, 2, … (counts)
//   bonuses         = S at the bonus line (e.g. P(rec yards ≥ 100) prices a 100-yard bonus exactly)
//   floor / ceiling = the 10th and 90th percentiles (where S crosses 0.9 and 0.1)
// Scoring stays in the app: expected stats are linear in points, so each league scores them with its own rules.
// "td" is rushing + receiving touchdowns (the app splits it with Sleeper's rush/rec ratio).
//
// Output (private store, history/proj/ via backend/history.mjs): proj/<season>-w<week>.json
//   { built, season, week, players: {sleeperId: {stats, q, kick, game, n, src[, gone]}}, teams: {TEAM: {pts, win, kick}} }
// A player's line updates each run until kickoff and is then frozen, so the file ends the week holding the
// closing (pre-kickoff) market projection for every game: that's what the weekly scorecard grades.
import { kalshiTeam, eventTeams, sleeperTeam, polyTeams, defenseTeam } from "./market-players.mjs";

// Kalshi series and Polymarket market types → Sleeper stat keys. Counts are graded at k = 1, 2, …
const K_STAT = { KXNFLPASSYDS: "pass_yd", KXNFLPASSTDS: "pass_td", KXNFLPASSINT: "pass_int", KXNFLPASSCOMP: "pass_cmp", KXNFLPASSATT: "pass_att",
  KXNFLRSHYDS: "rush_yd", KXNFLRSHATT: "rush_att", KXNFLRECYDS: "rec_yd", KXNFLREC: "rec", KXNFLTD: "td", KXNFLRRYDS: "rr_yd" };
const P_STAT = { passing_yards: "pass_yd", passing_touchdowns: "pass_td", passing_attempts: "pass_att", passing_completions: "pass_cmp",
  rushing_yards: "rush_yd", receiving_yards: "rec_yd", receptions: "rec", anytime_touchdowns: "td", two_plus_touchdowns: "td" };
const COUNT = new Set(["pass_td", "pass_int", "pass_cmp", "pass_att", "rush_att", "rec", "td"]);
// bonus stat (Sleeper scoring key) → [stat, line]: expected bonus = P(stat ≥ line)
const BONUS = { bonus_rec_yd_100: ["rec_yd", 100], bonus_rec_yd_200: ["rec_yd", 200], bonus_rush_yd_100: ["rush_yd", 100], bonus_rush_yd_200: ["rush_yd", 200],
  bonus_pass_yd_300: ["pass_yd", 300], bonus_pass_yd_400: ["pass_yd", 400], bonus_rush_rec_yd_100: ["rr_yd", 100], bonus_rush_rec_yd_200: ["rr_yd", 200],
  bonus_pass_cmp_25: ["pass_cmp", 25], bonus_rush_att_20: ["rush_att", 20] };
// with a single threshold the curve's shape has to be assumed: spread (sd ÷ mean) by stat
const CV = { pass_yd: 0.28, rush_yd: 0.55, rec_yd: 0.65, rr_yd: 0.5, rec: 0.5, pass_cmp: 0.22, pass_att: 0.18, rush_att: 0.4 };

const clamp = (p, lo = 0.002, hi = 0.998) => Math.min(hi, Math.max(lo, p));
// Only real two-sided books count: a quote is the bid/ask midpoint, weighted by how tight the book is
// (1 / spread). An empty book (Polymarket props often show bid 0 / ask 1) says nothing and is skipped.
// Kalshi: yes bid/ask in dollars. At the extremes a one-sided book (bid 0, ask 2¢) still reads as ~1%.
export function kalshiQuote(m) {
  const b = +m.yes_bid_dollars || 0, a = +m.yes_ask_dollars || 0;
  if (a > 0 && a - b <= 0.12 && (b > 0 || a <= 0.05)) return { p: (a + b) / 2, w: 1 / Math.max(a - b, 0.01) };
  return null;
}
// Polymarket: the first outcome's book (Over / Yes)
export function polyQuote(m) {
  const b = +m.bestBid, a = +m.bestAsk;
  if (a > 0 && b > 0 && a - b <= 0.08) return { p: (a + b) / 2, w: 1 / Math.max(a - b, 0.01) };
  return null;
}
export const kalshiProb = m => (kalshiQuote(m) || {}).p ?? null;
export const polyProb = m => (polyQuote(m) || {}).p ?? null;

// Pool-adjacent-violators: make probabilities non-increasing in the threshold (a 20+ can't be likelier than 10+)
export function monotone(points) {
  const by = new Map();
  for (const { t, p, w = 1 } of points) { const e = by.get(t) || { t, s: 0, w: 0 }; e.s += p * w; e.w += w; by.set(t, e); }
  const blocks = [...by.values()].sort((x, y) => x.t - y.t).map(e => ({ ts: [e.t], s: e.s, w: e.w }));
  for (let i = 0; i < blocks.length - 1;) {
    if (blocks[i].s / blocks[i].w < blocks[i + 1].s / blocks[i + 1].w) {
      const m = blocks[i]; m.ts.push(...blocks[i + 1].ts); m.s += blocks[i + 1].s; m.w += blocks[i + 1].w; blocks.splice(i + 1, 1); if (i) i--;
    } else i++;
  }
  return blocks.flatMap(b => b.ts.map(t => ({ t, p: clamp(b.s / b.w) })));
}

// Survival curve S(x) = P(stat > x) from monotone points, anchored at S = 1 below zero, with an exponential tail
// past the last threshold (rate from the last two points). Returns S plus its expected value and quantiles.
export function curve(stat, rawPoints) {
  const pts = monotone(rawPoints.filter(x => x.p != null && isFinite(x.t)));
  if (!pts.length) return null;
  const count = COUNT.has(stat);
  // a lone line: assume a normal-ish shape with the stat's typical spread (counts: Poisson through that point)
  if (pts.length === 1) {
    const { t, p } = pts[0];
    if (count) { let lo = 0.01, hi = 60; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; poissonSF(mid, t) < p ? (lo = mid) : (hi = mid); } return poissonCurve((lo + hi) / 2); }
    const z = normInv(p), c = CV[stat] || 0.5, mean = Math.max(0.1, t / Math.max(0.15, 1 - c * z)), sd = c * mean;
    return { S: x => (x < 0 ? 1 : 1 - normCdf((x - mean) / sd)), mean, single: true, sd };
  }
  const x0 = count ? -0.5 : 0;   // counts: P(stat ≥ 0) = 1 sits at -0.5 on the half-integer grid
  const xs = pts.map(q => q.t), ps = pts.map(q => q.p), n = xs.length;
  const t1 = xs[0], p1 = ps[0], tl = xs[n - 1], pl = ps[n - 1];
  // upper tail past the last threshold: S decays exponentially (rate from the last two points)
  let beta = (tl - xs[n - 2]) / Math.log(ps[n - 2] / pl);
  if (!isFinite(beta) || beta <= 0) beta = Math.max(1, tl * 0.25);
  beta = Math.min(beta, Math.max(1, tl));   // keep the tail from running away on a flat last step
  // lower tail below the first threshold: the mirror image, 1 - S decays exponentially going down (rate from the
  // first two points), so the missing probability sits just under the first line rather than spread down to zero
  const F1 = 1 - p1, F2 = 1 - ps[1];
  let betaL = F2 > F1 && F1 > 0 ? (xs[1] - t1) / Math.log(F2 / F1) : NaN;
  const lowExp = isFinite(betaL) && betaL > 0;
  if (lowExp) betaL = Math.min(betaL, Math.max(1, t1 - x0));
  const S = x => {
    if (x <= x0) return 1;
    if (x < t1) return lowExp ? Math.max(0, 1 - F1 * Math.exp(-(t1 - x) / betaL)) : 1 - F1 * (x - x0) / (t1 - x0);
    if (x >= tl) return pl * Math.exp(-(x - tl) / beta);
    let i = 1; while (xs[i] < x) i++;
    const f = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ps[i - 1] + f * (ps[i] - ps[i - 1]);
  };
  let mean;
  if (count) { mean = 0; for (let k = 1; k <= 400; k++) { const s = S(k - 0.5); mean += s; if (s < 1e-5) break; } }
  else {
    const span = t1 - x0;
    mean = lowExp ? span - F1 * betaL * (1 - Math.exp(-span / betaL)) : span * (1 + p1) / 2;
    for (let i = 1; i < n; i++) mean += (xs[i] - xs[i - 1]) * (ps[i] + ps[i - 1]) / 2;
    mean += pl * beta;
  }
  return { S, mean };
}
function poissonSF(lam, t) { // P(X > t) for Poisson
  let p = Math.exp(-lam), c = p; const k0 = Math.floor(t);
  for (let k = 1; k <= k0; k++) { p *= lam / k; c += p; }
  return Math.max(0, 1 - c);
}
function poissonCurve(lam) { return { S: x => (x < 0 ? 1 : poissonSF(lam, x)), mean: lam, single: true }; }
export function quantile(c, a, count) {   // smallest x with S(x) ≤ 1 - a
  let lo = 0, hi = 1; while (c.S(hi) > 1 - a && hi < 1e5) hi *= 2;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; c.S(mid) > 1 - a ? (lo = mid) : (hi = mid); }
  return count ? Math.round(hi) : Math.round(hi * 10) / 10;
}
function normCdf(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
function normInv(p) { let lo = -6, hi = 6; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; normCdf(m) < p ? (lo = m) : (hi = m); } return (lo + hi) / 2; }

// "26NOV30" → "2026-11-30" (Kalshi event dates are US Eastern game dates)
const MON = { JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06", JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12" };
export const kalshiDate = ev => { const m = /-(\d{2})([A-Z]{3})(\d{2})/.exec(ev || ""); return m ? `20${m[1]}-${MON[m[2]]}-${m[3]}` : null; };
const etDate = ts => new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

// Sleeper schedule rows ({week, date, home, away}) → "date|TEAM" → week
export function weekIndex(schedule) {
  const ix = new Map();
  for (const g of schedule || []) for (const t of [g.home, g.away]) if (t && g.date) ix.set(`${g.date}|${sleeperTeam(t)}`, { week: g.week, game: `${sleeperTeam(g.away)}@${sleeperTeam(g.home)}` });
  return ix;
}

// Build this run's projections from the open markets. Returns {week: {players, teams}} for every week with markets.
export function build({ kalshi = [], poly = [], map = {}, schedule = [], now = Date.now() }) {
  const ix = weekIndex(schedule), acc = new Map();   // key "week|sid" → {stats: {stat: points[]}, kick, game, src:Set, n}
  const teams = new Map();                              // "week|TEAM" → {pts: points[], win: [], kick}
  const slot = (wk, key, kick, game) => { const k = `${wk}|${key}`; if (!acc.has(k)) acc.set(k, { wk, sid: key, pts: {}, kick, game, src: new Set(), n: 0 }); return acc.get(k); };
  const tslot = (wk, team, kick, game) => { const k = `${wk}|${team}`; if (!teams.has(k)) teams.set(k, { wk, team, pts: [], win: [], kick, game }); return teams.get(k); };
  for (const m of kalshi) {
    const stat = K_STAT[m._series || String(m.ticker).split("-")[0]], series = m._series || String(m.ticker).split("-")[0];
    const date = kalshiDate(m.event_ticker), kick = Date.parse(m.occurrence_datetime || "") || null;
    if (kick && kick <= now) continue;                                  // in progress: prices no longer pre-game
    const qt = kalshiQuote(m); if (!qt) continue; const { p, w: wt } = qt;
    if (stat) {
      const kid = m.custom_strike && m.custom_strike.football_player, hit = kid && (map.kalshi || {})[kid];
      if (!hit || !/^\d+$/.test(hit.sleeper)) continue;
      const team = kalshiTeam({ ticker: m.ticker, event: m.event_ticker }), w = team && ix.get(`${date}|${team}`); if (!w) continue;
      const e = slot(w.week, hit.sleeper, kick, w.game); (e.pts[stat] ||= []).push({ t: +m.floor_strike, p, w: wt }); e.src.add("kalshi"); e.n++;
    } else if (series === "KXNFLTEAMTOTAL" || series === "KXNFLGAME") {
      const team = kalshiTeam({ ticker: m.ticker, event: m.event_ticker }), w = team && ix.get(`${date}|${team}`); if (!w) continue;
      const e = tslot(w.week, team, kick, w.game);
      if (series === "KXNFLGAME") e.win.push(p); else e.pts.push({ t: +m.floor_strike, p, w: wt });
    }
  }
  for (const m of poly) {
    const kick = Date.parse(m.gameStartTime || m._start || "") || null; if (kick && kick <= now) continue;
    const qt = polyQuote(m); if (!qt) continue; const { p, w: wt } = qt;
    const [away, home] = polyTeams(m._event), date = kick ? etDate(kick) : null; if (!date || !away) continue;
    const stat = P_STAT[m.sportsMarketType];
    if (stat) {
      const hit = (map.poly || {})[String(m.id)]; if (!hit || !/^\d+$/.test(hit.sleeper)) continue;
      const w = ix.get(`${date}|${away}`) || ix.get(`${date}|${home}`); if (!w) continue;
      const t = m.sportsMarketType === "anytime_touchdowns" ? 0.5 : m.sportsMarketType === "two_plus_touchdowns" ? 1.5 : +m.line;
      if (!isFinite(t)) continue;
      const e = slot(w.week, hit.sleeper, kick, w.game); (e.pts[stat] ||= []).push({ t, p, w: wt }); e.src.add("polymarket"); e.n++;
    } else if (m.sportsMarketType === "team_totals" && isFinite(+m.line)) {   // win odds come from Kalshi only
      const team = defenseTeam(String(m.groupItemTitle || m.question || ""), []);   // "Panthers O/U 10.5" → CAR
      if (!team || (team !== away && team !== home)) continue;
      const w = ix.get(`${date}|${team}`); if (!w) continue;
      tslot(w.week, team, kick, w.game).pts.push({ t: +m.line, p, w: wt });
    }
  }
  const out = {};
  for (const e of acc.values()) {
    const stats = {}, q = {};
    for (const [stat, points] of Object.entries(e.pts)) {
      const c = curve(stat, points); if (!c) continue;
      if (stat !== "rr_yd") stats[stat] = Math.round(c.mean * 100) / 100;
      const count = COUNT.has(stat); q[stat] = [quantile(c, 0.1, count), quantile(c, 0.5, count), quantile(c, 0.9, count)];
      for (const [b, [s, line]] of Object.entries(BONUS)) if (s === stat) stats[b] = Math.round(c.S(line - 0.5) * 1000) / 1000;
    }
    if (!Object.keys(stats).length) continue;
    (out[e.wk] ||= { players: {}, teams: {} }).players[e.sid] = { stats, q, kick: e.kick, game: e.game, n: e.n, src: [...e.src].sort() };
  }
  for (const e of teams.values()) {
    const c = e.pts.length ? curve("team_pts", e.pts) : null, win = e.win.length ? e.win.reduce((a, b) => a + b, 0) / e.win.length : null;
    if (!c && win == null) continue;
    (out[e.wk] ||= { players: {}, teams: {} }).teams[e.team] = { pts: c ? Math.round(c.mean * 10) / 10 : null, win: win == null ? null : Math.round(win * 1000) / 1000, kick: e.kick, game: e.game };
  }
  return out;
}

// Merge a run into the week's file: lines update until kickoff, then stay frozen. A player whose markets
// vanish before kickoff (usually ruled out) is kept but marked gone, so the app ignores him.
export function mergeWeek(prev, cur, now = Date.now()) {
  const next = { players: { ...(prev.players || {}) }, teams: { ...(prev.teams || {}) } };
  for (const [sid, p] of Object.entries(cur.players || {})) { const old = next.players[sid]; if (!old || !(old.kick && old.kick <= now)) next.players[sid] = p; }
  for (const [sid, p] of Object.entries(next.players)) if (!(cur.players || {})[sid] && !(p.kick && p.kick <= now)) next.players[sid] = { ...p, gone: true };
  for (const [t, v] of Object.entries(cur.teams || {})) { const old = next.teams[t]; if (!old || !(old.kick && old.kick <= now)) next.teams[t] = v; }
  return next;
}
