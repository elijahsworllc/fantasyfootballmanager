// No longer part of the nightly job (Dec 27, 2026): its factors squashed elite values once the trade store grew. See calibrate.mjs.
// In-house market values (FFU): what players are worth according to the trades people actually make.
//
// Model. Every asset i (player, or a pick class like "2027 1st") gets a factor a_i, a log-multiplier on
// the market price on the day of the trade:  value_i(t) = market_i(t) * exp(a_i).
// A trade is fair when both sides are worth the same after the stud premium:
//     r_t = log pm(side A) - log pm(side B) ~ 0,   pm(S) = (sum v^p)^(1/p)
// We pick the factors that make real trades as fair as possible, with a pull toward 0 (the market price)
// that fades as an asset shows up in more trades:
//     minimize  sum_t w_t * huber(r_t)  +  lambda * sum_i a_i^2
// w_t halves every HALF_LIFE days, so recent trades count more. Huber loss limits the pull of lopsided
// trades (dumps, collusion). Players without a market price get a small floor price.
// Held-out check: the last 20% of trades (by date) are not used for fitting; we report how much fairer
// they look with in-house values than with market values alone.
//
// Speed (Dec 8, 2026): the trade store passed 900k trades and this fit took 83 minutes, so the nightly job hit its limit
// every day from Dec 5. The fit now runs on flat typed arrays (same model and update rule, ~20× faster), and the
// lambda search + held-out check (9 extra fits) run only when FIT_SCORE=1 (the weekly scoring night); other nights reuse
// the last lambda and held-out numbers and do the one final fit. Trades older than FIT_WINDOW_DAYS (365) are left out
// (weight under 6% at a 90-day half-life).
// Input (data branch): market.json (trades + league shapes), values/YYYY-MM-DD.json (daily market snapshots).
// Output: inhouse.json  { built, method, fit, holdout, players: {id: {f, n}}, picks: {"2027-1": {f, n}} }
import fs from "node:fs";
import path from "node:path";
import { readJSON } from "./db.mjs";
import { tradeFilter, lopsided } from "./clean.mjs";

const DIR = process.env.DATA_DIR || process.argv[2] || "data-branch";
const P = 1.45, HALF_LIFE = 90, HUBER = 0.35, FLOOR_SHARE = 0.5, CLAMP = 0.7;
const LAMBDAS = [0.5, 1, 2, 4, 8, 16, 32, 64];   // 16 was the best at the top of the old grid (Nov 23), so the grid goes higher
const WINDOW = +(process.env.FIT_WINDOW_DAYS || 365) * 864e5;
const PREV = (() => { try { return JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR || process.argv[2] || "data-branch", "inhouse.json"), "utf8")); } catch { return null; } })();
const SCORE = process.env.FIT_SCORE === "1" || !PREV || !PREV.fit || !PREV.fit.lambda || !PREV.holdout;   // tune + held-out check tonight?

const market = JSON.parse(fs.readFileSync(path.join(DIR, "market.json"), "utf8"));
const snapFiles = fs.readdirSync(path.join(DIR, "values")).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const snapDays = snapFiles.map(f => f.slice(0, 10));
const snapCache = new Map();
function snapFor(ts) {
  const d = new Date(ts).toISOString().slice(0, 10);
  let i = 0; while (i < snapDays.length - 1 && snapDays[i + 1] <= d) i++;
  if (!snapCache.has(i)) snapCache.set(i, JSON.parse(fs.readFileSync(path.join(DIR, "values", snapFiles[i]), "utf8")));
  return snapCache.get(i);
}
const floorOf = vals => { const v = Object.values(vals).filter(x => x > 0).sort((a, b) => a - b); return (v[0] || 50) * FLOOR_SHARE; };

// ---- build trades: each side is a list of {key, price}
// the user's own leagues (market.json) plus every crawled league (trades-db.json), deduplicated
let crawled = { leagues: {}, trades: [] };
crawled = readJSON(DIR, "trades-db.json", null) || (console.log("no trades-db.json yet: own leagues only"), crawled);
const shapes = { ...crawled.leagues, ...market.leagues };
const all = new Map(); for (const t of market.tx.concat(crawled.trades)) if (t.type === "trade" && !all.has(t.id)) all.set(t.id, t);
const CL = tradeFilter(DIR); let dropEx = 0, dropLop = 0;
const trades = [];
const NOW0 = Date.now();
for (const t of all.values()) {
  if (!t.rids || t.rids.length !== 2 || !(t.ts >= NOW0 - WINDOW)) continue;
  if (!CL.keep(t)) { dropEx++; continue; }                                        // extreme-volume accounts (clean.mjs)
  const meta = shapes[t.lid] || {}; if (meta.type === 0) continue;               // redraft trades don't price dynasty value
  const shape = meta.qbs === 2 ? "sf" : "oneqb";
  const snap = snapFor(t.ts); const vals = snap[shape]; if (!vals) continue;
  const floor = floorOf(vals); const sides = { [t.rids[0]]: [], [t.rids[1]]: [] };
  for (const [pid, rid] of Object.entries(t.adds || {})) if (sides[rid]) sides[rid].push({ key: "P:" + pid, price: vals[pid] > 0 ? vals[pid] : floor, priced: vals[pid] > 0 });
  for (const pk of t.picks || []) if (sides[pk.to]) { const k = `FP_${pk.season}_${pk.round}`; sides[pk.to].push({ key: `K:${pk.season}-${pk.round}`, price: vals[k] > 0 ? vals[k] : floor, priced: vals[k] > 0 }); }
  const A = sides[t.rids[0]], B = sides[t.rids[1]];
  if (!A.length || !B.length || !A.some(x => x.priced) || !B.some(x => x.priced)) continue;   // need a real price on each side
  const pmP = S => Math.pow(S.reduce((s, x) => s + Math.pow(x.price, P), 0), 1 / P), ga = pmP(A), gb = pmP(B);
  if (lopsided(Math.abs(ga - gb) / Math.max(ga, gb))) { dropLop++; continue; }   // dumps, collusion, mistakes
  trades.push({ ts: t.ts, A, B, shape, cw: CL.weight(t) });
}
console.log(`cleaning: ${dropEx} trades with excluded accounts and ${dropLop} lopsided trades left out; ${CL.capped} heavy traders capped`);
trades.sort((a, b) => a.ts - b.ts);
const now = Date.now();
for (const t of trades) t.w = Math.pow(0.5, (now - t.ts) / 864e5 / HALF_LIFE) * t.cw;

// ---- fit (flat arrays: key ids, price^P per item; exp(P·a) computed once per key per pass)
const KEY = new Map(), KEYS = [], kid = k => { let i = KEY.get(k); if (i === undefined) { i = KEYS.length; KEY.set(k, i); KEYS.push(k); } return i; };
for (const t of trades) for (const S of ["A", "B"]) { const L = t[S]; t["i" + S] = Int32Array.from(L, x => kid(x.key)); t["p" + S] = Float64Array.from(L, x => Math.pow(x.price, P)); }
function fit(train, lambda, iters = 400) {
  const NK = KEYS.length, a = new Float64Array(NK), m = new Float64Array(NK), v = new Float64Array(NK), g = new Float64Array(NK), ea = new Float64Array(NK);
  const on = new Uint8Array(NK); for (const t of train) { for (const k of t.iA) on[k] = 1; for (const k of t.iB) on[k] = 1; }
  const live = []; for (let k = 0; k < NK; k++) if (on[k]) live.push(k);
  const lr = 0.03, b1 = 0.9, b2 = 0.999;
  for (let it = 1; it <= iters; it++) {
    for (const k of live) { ea[k] = Math.exp(P * a[k]); g[k] = 0; }
    for (const t of train) {
      const iA = t.iA, pA = t.pA, iB = t.iB, pB = t.pB; let sA = 0, sB = 0;
      for (let j = 0; j < iA.length; j++) sA += pA[j] * ea[iA[j]];
      for (let j = 0; j < iB.length; j++) sB += pB[j] * ea[iB[j]];
      const r = (Math.log(sA) - Math.log(sB)) / P, dr = Math.abs(r) <= HUBER ? r : HUBER * Math.sign(r), c = 2 * t.w * dr;   // huber derivative
      for (let j = 0; j < iA.length; j++) g[iA[j]] += c * pA[j] * ea[iA[j]] / sA;
      for (let j = 0; j < iB.length; j++) g[iB[j]] -= c * pB[j] * ea[iB[j]] / sB;
    }
    const c1 = 1 - Math.pow(b1, it), c2 = 1 - Math.pow(b2, it);
    for (const k of live) {
      const grad = g[k] + 2 * lambda * a[k];
      m[k] = b1 * m[k] + (1 - b1) * grad; v[k] = b2 * v[k] + (1 - b2) * grad * grad;
      a[k] = Math.max(-CLAMP, Math.min(CLAMP, a[k] - lr * (m[k] / c1) / (Math.sqrt(v[k] / c2) + 1e-8)));
    }
  }
  a.live = live; return a;
}
const logpm = (ids, ps, a) => { let s = 0; for (let j = 0; j < ids.length; j++) s += ps[j] * Math.exp(P * a[ids[j]]); return Math.log(s) / P; };
const absGap = (t, a) => { const x = Math.exp(logpm(t.iA, t.pA, a)), y = Math.exp(logpm(t.iB, t.pB, a)); return Math.abs(x - y) / Math.max(x, y, 1); };
const median = xs => { const s = xs.slice().sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const mean = xs => xs.reduce((s, x) => s + x, 0) / Math.max(xs.length, 1);

let best, base, better, worse, test, tried;
if (SCORE) {
  // time-ordered split: tune lambda on the end of the training window, then score on trades never used for tuning
  const cut = Math.floor(trades.length * 0.8), train = trades.slice(0, cut); test = trades.slice(cut);
  const vcut = Math.floor(train.length * 0.8), tune = train.slice(0, vcut), val = train.slice(vcut);
  const none = new Float64Array(KEYS.length);
  best = null; tried = [];
  for (const lambda of LAMBDAS) {
    const a = fit(tune, lambda); const g = val.map(t => absGap(t, a));
    const row = { lambda, valMean: +mean(g).toFixed(4) }; tried.push(row);
    if (!best || row.valMean < best.valMean) best = row;
  }
  const aT = fit(train, best.lambda), gT = test.map(t => absGap(t, aT)), g0 = test.map(t => absGap(t, none));
  base = { median: median(g0), mean: mean(g0) }; best.median = median(gT); best.mean = mean(gT);
  better = test.filter((t, i) => gT[i] < g0[i] - 0.005).length; worse = test.filter((t, i) => gT[i] > g0[i] + 0.005).length;
  console.log(`trades usable: ${trades.length} (tune ${tune.length}, validate ${val.length}, held out ${test.length})`);
  for (const r of tried) console.log(`  lambda ${r.lambda}: validation mean |gap| ${(r.valMean * 100).toFixed(1)}%`);
  console.log(`held-out (never used): market median ${(base.median*100).toFixed(1)}% mean ${(base.mean*100).toFixed(1)}%  ->  in-house median ${(best.median*100).toFixed(1)}% mean ${(best.mean*100).toFixed(1)}%  (fairer on ${better}, less fair on ${worse} of ${test.length})`);
} else {   // other nights: last scoring night's lambda and held-out numbers
  best = { lambda: PREV.fit.lambda, median: PREV.holdout.inhouseMedian, mean: PREV.holdout.inhouseMean };
  base = { median: PREV.holdout.marketMedian, mean: PREV.holdout.marketMean }; better = PREV.holdout.fairer; worse = PREV.holdout.lessFair; tried = PREV.holdout.tried; test = { length: PREV.holdout.trades };
  console.log(`trades usable: ${trades.length}; lambda ${best.lambda} and held-out numbers from the last scoring night (${PREV.holdout.asOf || new Date(PREV.built).toISOString().slice(0, 10)}); set FIT_SCORE=1 to re-score`);
}
// ---- final fit on every trade with the best lambda, and publish
const a = fit(trades, best.lambda, 500);
const count = new Map(); for (const t of trades) for (const x of t.A.concat(t.B)) count.set(x.key, (count.get(x.key) || 0) + 1);
const players = {}, picks = {};
for (const ki of a.live) {
  const k = KEYS[ki], f = a[ki], n = count.get(k) || 0; if (!n || Math.abs(f) < 0.005) continue;
  const e = { f: +Math.exp(f).toFixed(4), n };
  if (k.startsWith("P:")) players[k.slice(2)] = e; else picks[k.slice(2)] = e;
}
const out = {
  built: now, method: "trade-implied factor on market price; huber loss; ridge toward market; 90-day half-life",
  fit: { p: P, lambda: best.lambda, halfLife: HALF_LIFE, windowDays: WINDOW / 864e5, huber: HUBER, clamp: [+Math.exp(-CLAMP).toFixed(3), +Math.exp(CLAMP).toFixed(3)], trades: trades.length, leagues: new Set([...all.values()].map(t => t.lid)).size, ownLeagues: Object.keys(market.leagues).length },
  holdout: { asOf: SCORE ? new Date(now).toISOString().slice(0, 10) : (PREV.holdout.asOf || new Date(PREV.built).toISOString().slice(0, 10)), trades: test.length, marketMedian: +base.median.toFixed(4), marketMean: +base.mean.toFixed(4), inhouseMedian: +best.median.toFixed(4), inhouseMean: +best.mean.toFixed(4), fairer: better, lessFair: worse, tried },
  players, picks
};
fs.writeFileSync(path.join(DIR, "inhouse.json"), JSON.stringify(out));
console.log(`inhouse.json: ${Object.keys(players).length} players and ${Object.keys(picks).length} pick classes adjusted (lambda ${best.lambda}); held-out mean |gap| ${(base.mean * 100).toFixed(1)}% -> ${(best.mean * 100).toFixed(1)}%`);
