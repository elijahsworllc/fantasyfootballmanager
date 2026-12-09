// Cleaning rules for the FFU database (Nov 24, 2026). Market sentiment should come from managers running their
// own teams, not from a handful of accounts trading in hundreds of leagues, and not from dumps or collusion.
//
//  1. Accounts are discarded only for patterns that distort the market, not for being busy (Dec 9: the old volume
//     rule, 4 robust SDs above the typical manager, excluded 309 accounts, mostly very active real managers, who are
//     the platform's core users). An account is excluded when, this season, it has
//       a) at least CLEAN_MAX_TRADES trades (1,000: beyond what one person runs by hand), or
//       b) at least 150 trades and CLEAN_PER_LEAGUE (20) or more per league it traded in (churning a few leagues), or
//       c) CLEAN_SAME_PARTNER (30) or more trades with the same manager in one league (trade farming / collusion).
//     Heavy traders who don't match are kept and capped by rule 2. Exclusions are re-checked every run; accounts
//     excluded under the old rule are judged on their recorded numbers, and when an account comes back in, the crawl
//     re-reads its leagues so its trades return. Their trades are removed from the trade database and never written
//     to Supabase. Seed accounts (FFU's own users) are never excluded, and neither are accounts the owner approved
//     (CLEAN_ALLOW, a GitHub Actions variable: Sleeper usernames or user ids, comma separated; they're listed under
//     `allowed` with their numbers and still capped by rule 2). Review page: /api/app/report?k=excluded (link from
//     `node backend/owner-links.mjs`).
//  2. Heavy traders who remain are capped: each counts at most like a manager at the 99th percentile of trade
//     volume. A trade's weight is min(1, cap / trades of its busier side).
//  3. Lopsided trades are discarded from value fitting and manager pricing: one side worth less than 25% of the
//     other at that day's market (a gap over 75%) with a real market price on each side.
import { readJSON } from "./db.mjs";

export const LOPSIDED = 0.75, MIN_TRADES = 150;
const MAX_TRADES = +(process.env.CLEAN_MAX_TRADES || 1000), PER_LEAGUE = +(process.env.CLEAN_PER_LEAGUE || 20), SAME_PARTNER = +(process.env.CLEAN_SAME_PARTNER || 30);
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

// count each account's trades this season (two-team trades with known owners)
export function tradeCounts(trades, owners) {
  const n = new Map(), lg = new Map(), seen = new Set(), pair = new Map();
  for (const t of trades) {
    if (t.type !== "trade" || seen.has(t.id) || !t.rids || t.rids.length !== 2) continue; seen.add(t.id);
    const o = owners[t.lid]; if (!o) continue;
    for (const r of t.rids) { const u = o[r]; if (!u) continue; n.set(u, (n.get(u) || 0) + 1); if (!lg.has(u)) lg.set(u, new Set()); lg.get(u).add(t.lid); }
    const a = o[t.rids[0]], b = o[t.rids[1]]; if (a && b) { const k = `${t.lid}|${a < b ? a : b}|${a < b ? b : a}`; pair.set(k, (pair.get(k) || 0) + 1); }
  }
  const partner = new Map();   // each account's most trades with one manager in one league
  for (const [k, c] of pair) { const [, a, b] = k.split("|"); for (const u of [a, b]) if (c > (partner.get(u) || 0)) partner.set(u, c); }
  return { n, lg, partner };
}

// decide who's out and where the cap sits (rule 1 above); exclusions are re-checked every run
export function reasonFor(c, leagues, partner) {
  if (c >= MAX_TRADES) return `${c} trades this season (limit ${MAX_TRADES})`;
  if (c >= MIN_TRADES && leagues && c / leagues >= PER_LEAGUE) return `${c} trades in ${leagues} league${leagues === 1 ? "" : "s"}: ${(c / leagues).toFixed(1)} per league (limit ${PER_LEAGUE})`;
  if (partner >= SAME_PARTNER) return `${partner} trades with the same manager in one league (limit ${SAME_PARTNER})`;
  return null;
}
export function decide(trades, owners, seeds = new Set(), prev = {}, allow = new Set()) {
  const { n, lg, partner } = tradeCounts(trades, owners), today = new Date().toISOString().slice(0, 10);
  const users = {}, released = [];
  // opt-outs stay out; earlier exclusions are judged again on the larger of their recorded and current numbers
  // (their trades were removed from the database while they were out, so current counts undercount them)
  for (const [u, e] of Object.entries(prev.users || {})) {
    if (e.optout) { users[u] = e; continue; }
    const c = Math.max(e.now || 0, e.trades || 0, n.get(u) || 0), L = Math.max(e.nowLeagues || 0, e.leagues || 0, lg.has(u) ? lg.get(u).size : 0);
    const why = seeds.has(u) || allow.has(u) ? null : reasonFor(c, L, Math.max(e.partner || 0, partner.get(u) || 0));
    if (why) users[u] = { ...e, why, rule: "v2" }; else released.push(u);
  }
  for (const [u, c] of n) {
    if (users[u] || seeds.has(u) || allow.has(u)) continue;
    const L = lg.get(u).size, p = partner.get(u) || 0, why = reasonFor(c, L, p);
    if (why) users[u] = { trades: c, leagues: L, partner: p, at: today, why, rule: "v2" };
  }
  const allowed = {};
  for (const u of allow) { const c = n.get(u) || 0, was = (prev.users || {})[u] || (prev.allowed || {})[u]; if (was || reasonFor(c, lg.has(u) ? lg.get(u).size : 0, partner.get(u) || 0)) allowed[u] = { trades: c, leagues: lg.has(u) ? lg.get(u).size : 0, approved: (prev.allowed || {})[u] ? prev.allowed[u].approved : today, was: was ? (was.why || was.was || null) : null }; }
  const kept = [...n.entries()].filter(([u]) => !users[u]).map(([, c]) => c).sort((a, b) => a - b);
  const cap = Math.max(40, kept[Math.floor(kept.length * 0.99)] || 40), weights = {};
  for (const [u, c] of n) if (!users[u] && c > cap) weights[u] = +(cap / c).toFixed(4);
  // trade counts for excluded accounts, refreshed every run (their numbers at exclusion stay in `trades`/`why`)
  for (const [u, e] of Object.entries(users)) if (n.has(u)) { e.now = Math.max(e.now || 0, n.get(u)); e.nowLeagues = Math.max(e.nowLeagues || 0, lg.get(u).size); e.partner = Math.max(e.partner || 0, partner.get(u) || 0); }
  // how many accounts each limit would catch (no ids): for tuning the limits
  const dist = { over250: 0, over500: 0, over1000: 0, perLeague: 0, samePartner: 0 };
  for (const [u, c] of n) { const L = lg.get(u).size; if (c >= 250) dist.over250++; if (c >= 500) dist.over500++; if (c >= 1000) dist.over1000++; if (c >= MIN_TRADES && c / L >= PER_LEAGUE) dist.perLeague++; if ((partner.get(u) || 0) >= SAME_PARTNER) dist.samePartner++; }
  return { built: Date.now(), rule: { version: 2, maxTrades: MAX_TRADES, perLeague: PER_LEAGUE, minTrades: MIN_TRADES, samePartner: SAME_PARTNER, lopsided: LOPSIDED }, cap, users, weights, allowed, released,
    stats: { accounts: n.size, excluded: Object.values(users).filter(e => !e.optout).length, optedOut: Object.values(users).filter(e => e.optout).length, released: released.length, capped: Object.keys(weights).length, allowed: Object.keys(allowed).length, dist } };
}

// what every valuation job uses: drop trades with an excluded account, weight capped accounts down
export function tradeFilter(dir) {
  const ex = readJSON(dir, "excluded.json", { users: {}, weights: {} }), db = readJSON(dir, "trades-db.json", { owners: {} });
  const owners = db.owners || {}, out = new Set(Object.keys(ex.users || {})), w = ex.weights || {};
  const who = t => (t.rids || []).map(r => (owners[t.lid] || {})[r]).filter(Boolean);
  return {
    keep: t => !who(t).some(u => out.has(u)),
    weight: t => who(t).reduce((m, u) => Math.min(m, w[u] ?? 1), 1),
    who, excluded: out.size, capped: Object.keys(w).length, cap: ex.cap || null,
  };
}
export const lopsided = gap => gap > LOPSIDED;
