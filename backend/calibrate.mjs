// The one FFU value (Dec 27, 2026; built on FFU trades alone since Dec 29). Runs nightly after the FFU Index and writes the
// numbers every screen uses: the app, the Trade Optimizer, the Trade Database and the data API.
//
//   own    = (Index − cut)^g, scaled so the top 24 average TOP24. The Index and g come only from real trades in the FFU
//            database (ffu-index.mjs)
//   value  = own, leaning on the outside market price only where FFU has few recent trades: weight n30 / (n30 + K)
//   guard  never more than CAP from the market price, so one bad night can't publish a wild number
//   stale  if FFU's newest trade is over STALE_DAYS old, the safer blend is used until trades flow again:
//            half-way from market to the Index, at most 15%
//
// On 39,586 real Superflex trades (Dec 29): a real trade's gap ÷ the gap of randomly paired sides (lower is better; can't be
// improved by squashing values together) and the edge shown to the side sending more pieces:
//   old app values 0.353 / +16.8%   raw Index 0.318 / +19.2%   market price 0.291 / +0.9%   this 0.280 / −0.6%
// Those trades also trained the Index, so the win over the market price is somewhat optimistic; tradedb.mjs re-measures it daily.
//
// Players without a market row (retired, barely traded, defenders) get no value.
//
// In:  ffu-index.json, values/<day>.json, inhouse.json (last night's)
// Out: inhouse.json   { players: {id: {f, f1, n}}, picks }   factors for the app's price table (f Superflex, f1 1QB)
//      ffu-cal.json   { sf: {asset: [value, trades, trend30, trades30]}, oneqb, offsets, align, base }
//      ffu-history/<day>.json   each day's values, for trade-day prices (150 days)
import fs from "node:fs";
import path from "node:path";
import { readJSON } from "./db.mjs";

export const CAP = 0.35, K = 25, MIN_TRADES = 20, TOP24 = 7200, STALE_DAYS = 4, SAFE = { w: 0.5, cap: 0.15 };
export const assetOf = k => { const m = /^FP_(\d{4})_(\d)$/.exec(k); return m ? `${m[1]}-${m[2]}` : k.startsWith("FP_") ? null : k; };   // tiered picks follow their round
const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };

// market: {key: price} for one shape; index: {asset: [value, trades, trend30, trades30]} → {asset: factor}
// curve: {cut, g} from the Index = FFU's own values; null = the safer blend
export function factors(market, index, curve = null) {
  const mk = {}; for (const [k, v] of Object.entries(market)) { const a = assetOf(k); if (a && v > 0) mk[a] = v; }
  const both = Object.keys(mk).filter(a => index[a] && index[a][1] >= MIN_TRADES), f = {}; for (const a in mk) f[a] = 1;
  if (both.length < 100) return { mk, f, compared: both.length };   // not enough to compare: market prices, unchanged
  const xs = both.map(a => index[a][0]).sort((p, q) => p - q), ys = both.map(a => mk[a]).sort((p, q) => p - q), n = xs.length;
  const onCurve = v => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m] < v) lo = m + 1; else hi = m; }
    if (lo >= n) return ys[n - 1]; if (lo === 0) return ys[0] * v / xs[0]; return ys[lo - 1] + (v - xs[lo - 1]) / ((xs[lo] - xs[lo - 1]) || 1) * (ys[lo] - ys[lo - 1]); };
  let val = a => onCurve(index[a][0]), w = SAFE.w, cap = Math.log(1 + SAFE.cap);
  if (curve) { const own = a => Math.pow(Math.max(60, index[a][0] - curve.cut), curve.g), t = both.filter(a => !a.includes("-")).map(own).sort((p, q) => q - p).slice(0, 24), k = TOP24 / (t.reduce((s, x) => s + x, 0) / t.length);
    val = a => own(a) * k; w = 1; cap = Math.log(1 + CAP); }
  for (const a of both) { const n30 = index[a][3] ?? 0, d = w * n30 / (n30 + K) * Math.log(val(a) / mk[a]); f[a] = Math.exp(Math.max(-cap, Math.min(cap, d))); }
  return { mk, f, compared: both.length };
}

export function run(DIR, now = Date.now()) {
  const idx = readJSON(DIR, "ffu-index.json", null), prev = readJSON(DIR, "inhouse.json", {}), VD = path.join(DIR, "values");
  const days = fs.readdirSync(VD).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort(); if (!days.length) throw new Error("no market snapshots");
  const snap = JSON.parse(fs.readFileSync(path.join(VD, days[days.length - 1]), "utf8")), day = days[days.length - 1].slice(0, 10);
  if (Object.keys(snap.sf || {}).length < 200) throw new Error("tonight's market snapshot looks incomplete: last night's values stay");
  const fresh = idx && idx.curve && idx.curve.edge != null && now - (idx.newestTrade || 0) <= STALE_DAYS * 864e5, curve = fresh ? idx.curve : null, lim = curve ? CAP : SAFE.cap;
  const F = {}, players = {}, picks = {}, r4 = x => +x.toFixed(4), cal = { built: now, day, scale: "market", offsets: idx ? idx.formatOffsets || null : null,
    base: curve ? "ffu" : "blend", curve, method: curve ? "built nightly from real trades in the FFU database" : "FFU trades are not up to date: market price moved half-way toward the FFU Index", align: {} };
  for (const sh of ["sf", "oneqb"]) {
    const ix = (idx && idx[sh]) || {}, R = F[sh] = factors(snap[sh] || {}, ix, curve); cal[sh] = {};
    for (const [a, m] of Object.entries(R.mk)) { const r = ix[a] || [0, 0, null, 0]; cal[sh][a] = [Math.round(m * R.f[a]), r[1], r[2], r[3] ?? 0];
      const e = (a.includes("-") ? picks : players)[a] ||= { f: 1, f1: 1, n: r[1] }; e[sh === "sf" ? "f" : "f1"] = r4(R.f[a]); }
    const dev = Object.keys(R.mk).filter(a => ix[a]).map(a => Math.abs(R.f[a] - 1)), top = Object.keys(R.mk).sort((a, b) => R.mk[b] - R.mk[a]).slice(0, 24);
    cal.align[sh] = { compared: R.compared, medianOff: dev.length ? r4(median(dev)) : 0, atCap: dev.filter(x => x >= lim / (1 + lim) - .01).length, top24: r4(median(top.map(a => R.f[a]))) };
  }
  const fit = { p: 1.45, trades: (idx && idx.trades) || (prev.fit || {}).trades || 0, leagues: (idx && idx.leagues) || (prev.fit || {}).leagues || 0, base: cal.base, cap: lim };
  fs.writeFileSync(path.join(DIR, "inhouse.json"), JSON.stringify({ built: now, method: cal.method, fit, holdout: prev.holdout || { trades: 0, marketMean: 0, inhouseMean: 0, marketMedian: 0, inhouseMedian: 0 }, cal: { day, base: cal.base, cap: lim, align: cal.align }, players, picks }));
  fs.writeFileSync(path.join(DIR, "ffu-cal.json"), JSON.stringify(cal));
  // each day's values; days before this existed are that day's market at tonight's factors
  const HD = path.join(DIR, "ffu-history"); fs.mkdirSync(HD, { recursive: true }); let made = 0;
  for (const f of days) { const d = f.slice(0, 10), out = path.join(HD, f); if (Date.parse(d) < now - 150 * 864e5 || (d !== day && fs.existsSync(out))) continue;
    const s = JSON.parse(fs.readFileSync(path.join(VD, f), "utf8")), o = {}; for (const sh of ["sf", "oneqb"]) { o[sh] = {}; for (const [k, v] of Object.entries(s[sh] || {})) { const a = assetOf(k); if (a && v > 0) o[sh][a] = Math.round(v * (F[sh].f[a] ?? 1)); } }
    fs.writeFileSync(out, JSON.stringify(o)); made++; }
  for (const f of fs.readdirSync(HD)) if (Date.parse(f.slice(0, 10)) < now - 150 * 864e5) fs.rmSync(path.join(HD, f));
  const A = cal.align.sf; return `${curve ? "FFU trades only (power " + curve.g + ")" : "SAFE BLEND, FFU trades are stale"}; ${Object.keys(cal.sf).length} assets for ${day}; ${A.compared} compared with the Index: typically ${(A.medianOff * 100).toFixed(1)}% from market, ${A.atCap} at the ${lim * 100}% limit, top 24 at ×${A.top24}; ${made} day(s) of history written`;
}
if (import.meta.url === `file://${process.argv[1]}`) console.log("calibrate:", run(process.env.DATA_DIR || process.argv[2] || "data-branch"));
