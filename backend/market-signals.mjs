// Market signals and outliers (Dec 2, 2026). Runs nightly after the FFU Index.
//
// For each player, per league shape (Superflex "sf", 1QB "oneqb"):
//   idx       FFU Index value (fitted only on real trades)
//   idxTrend  the Index's 30-day trend (share change over the last 30 days)
//   n30       trades in the FFU database in the last 30 days that included him
//   comps     what those trades actually paid for him, relative to his Index value (median of the implied price:
//             the other side's power mean with the rest of his own side taken out, P = 1.45), and how many
//   vsMkt     Index vs today's market price, after putting both on one scale (median ratio of the top players)
// The app uses these to label players ("Sell high" only with evidence) and to check offers (src/signals.js).
//
// It also lists the outliers for the weekly audit: our value far from the market or the experts, big 30-day movers,
// players whose recent trades disagree with our value, and trades that look lopsided at Index prices.
//
// Output (store): market-signals.json { built, scale, sf: {pid: [idx, idxTrend, n30, comps, compsN, vsMkt]}, oneqb, outliers }
import fs from "node:fs";
import path from "node:path";
import { getJSON } from "./sleeper.mjs";
import { readJSON } from "./db.mjs";
import { tradeFilter, LOPSIDED } from "./clean.mjs";

const DIR = process.env.DATA_DIR || process.argv[2] || "data-branch";
const P = 1.45, DAY = 864e5, NOW = Date.now(), WIN = 30 * DAY;
const idx = readJSON(DIR, "ffu-index.json", null);
if (!idx || !idx.sf) { console.log("no ffu-index.json yet: skipping market signals"); process.exit(0); }
const cal = readJSON(DIR, "ffu-cal.json", null);   // the values users see: comparable trades and gaps are measured on them
const market = readJSON(DIR, "market.json", { leagues: {}, tx: [] }), crawled = readJSON(DIR, "trades-db.json", { leagues: {}, trades: [] });
const dp = readJSON(DIR, "dp.json", { players: {} }).players || {};
const shapes = { ...crawled.leagues, ...market.leagues };
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const r3 = x => x == null || !isFinite(x) ? null : +x.toFixed(3);

// ---- names for the audit (facts file first, Sleeper's player list as a fallback)
const names = {}, facts = readJSON(DIR, "player-facts.json", { players: {} }).players || {};
try { const pl = await getJSON("/v1/players/nfl"); for (const [id, p] of Object.entries(pl || {})) if (p && p.position) names[id] = [`${p.first_name || ""} ${p.last_name || ""}`.trim(), p.position, p.age || null]; }
catch (e) { console.log("players list unavailable:", e.message); }
for (const [id, e] of Object.entries(dp)) if (!names[id] && e[6]) names[id] = [e[6], e[5], e[7] || null];
const nm = id => (names[id] || [`Player ${id}`])[0], posOf = id => (names[id] || [])[1] || (facts[id] || [])[0] || "?";

// ---- market snapshots: today and ~30 days ago
const snapFiles = fs.existsSync(path.join(DIR, "values")) ? fs.readdirSync(path.join(DIR, "values")).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : [];
const load = f => f ? JSON.parse(fs.readFileSync(path.join(DIR, "values", f), "utf8")) : null;
const today = load(snapFiles[snapFiles.length - 1]);
const monthAgo = load(snapFiles.slice().reverse().find(f => Date.parse(f.slice(0, 10)) <= NOW - 29 * DAY));

// ---- comparable trades in the last 30 days, priced at Index values
const val = (shape, key) => { const C = cal || idx, r = C[shape] && C[shape][key]; return r ? r[0] : null; };
const CL = tradeFilter(DIR), comps = { sf: {}, oneqb: {} }, n30 = { sf: {}, oneqb: {} }, lop = [];
const seen = new Set();
for (const t of market.tx.concat(crawled.trades)) {
  if (t.type !== "trade" || (t.status && t.status !== "complete") || seen.has(t.id) || !t.rids || t.rids.length !== 2 || t.ts < NOW - WIN) continue;
  seen.add(t.id);
  if (!CL.keep(t)) continue;
  const meta = shapes[t.lid] || {}; if (meta.type === 0) continue;   // dynasty and keeper trades only
  const shape = meta.qbs === 2 ? "sf" : "oneqb", side = { [t.rids[0]]: [], [t.rids[1]]: [] };
  let ok = true;
  for (const [pid, rid] of Object.entries(t.adds || {})) if (side[rid]) { const v = val(shape, pid); n30[shape][pid] = (n30[shape][pid] || 0) + 1; if (!v) ok = false; side[rid].push({ id: pid, v }); }
  for (const pk of t.picks || []) if (side[pk.to]) { const v = val(shape, `${pk.season}-${pk.round}`); if (!v) ok = false; side[pk.to].push({ id: `${pk.season} R${pk.round}`, v, pick: true }); }
  const A = side[t.rids[0]], B = side[t.rids[1]];
  if (!ok || !A.length || !B.length) continue;
  const pw = S => S.reduce((s, x) => s + Math.pow(x.v, P), 0), gap = 1 - Math.min(pw(A), pw(B)) ** (1 / P) / Math.max(pw(A), pw(B)) ** (1 / P);
  if (gap > LOPSIDED) continue;   // dumps and collusion never price anything
  if (gap > 0.5 && t.ts >= NOW - 7 * DAY) lop.push({ lid: t.lid, ts: t.ts, gap: r3(gap), shape, a: A.map(x => x.pick ? x.id : nm(x.id)), b: B.map(x => x.pick ? x.id : nm(x.id)) });
  for (const [S, O] of [[A, B], [B, A]]) for (const x of S) {
    if (x.pick || Math.pow(x.v, P) < 0.4 * pw(S)) continue;   // only where he is the main piece of his side, so the price is his
    const rest = pw(S) - Math.pow(x.v, P), implied = pw(O) - rest;
    if (implied <= 0) continue;
    const ratio = Math.max(0.2, Math.min(5, implied ** (1 / P) / x.v));
    (comps[shape][x.id] ||= []).push(ratio);
  }
}

// ---- one scale for Index, market and experts: median ratio over players both value well
function scaleOf(a, b, min) { const r = []; for (const id in a) { const x = a[id], y = b(id); if (x >= min && y > 0) r.push(x / y); } return median(r) || 1; }
const out = { built: NOW, method: "Index value and 30-day trend (FFU Index, trades only); trades and comparable-trade prices from the last 30 days in the FFU database at Index values (P 1.45, lopsided trades left out); Index vs market after a median scale match", scale: {}, sf: {}, oneqb: {} };
const flat = shape => { const o = {}; for (const [k, r] of Object.entries(idx[shape] || {})) if (!k.includes("-")) o[k] = r[0]; return o; };
for (const shape of ["sf", "oneqb"]) {
  const I = flat(shape), mk = today && today[shape] || {}, k = scaleOf(I, id => mk[id], 1500);
  const dpCol = shape === "sf" ? 1 : 0, kd = scaleOf(I, id => (dp[id] || [])[dpCol], 1500);
  out.scale[shape] = { market: r3(k), experts: r3(kd) };
  for (const [id, r] of Object.entries(idx[shape] || {})) {
    if (id.includes("-")) continue;
    const c = comps[shape][id] || [], m = mk[id];
    out[shape][id] = [r[0], r3(r[2] ?? null), n30[shape][id] || 0, c.length ? r3(median(c)) : null, c.length, m > 0 ? r3(r[0] / (m * k) - 1) : null];
  }
}

// ---- outliers for the weekly audit (Superflex shape, players worth a real roster spot)
const MIN = 1500, rows = Object.entries(out.sf).filter(([, r]) => r[0] >= MIN);
const row = (id, r, extra = {}) => ({ id, name: nm(id), pos: posOf(id), idx: r[0], ...extra });
const mk = today && today.sf || {}, mk30 = monthAgo && monthAgo.sf || {};
const mkTrend = id => mk[id] > 0 && mk30[id] > 0 ? mk[id] / mk30[id] - 1 : null;
const top = (arr, f, n) => arr.slice().sort((a, b) => f(b) - f(a)).slice(0, n);
out.outliers = {
  day: new Date(NOW).toISOString().slice(0, 10), shape: "sf", minValue: MIN,
  // our value vs the market price: either we know something, or the Index needs a look
  valueVsMarket: top(rows.filter(([, r]) => r[5] != null && Math.abs(r[5]) >= 0.3), ([, r]) => Math.abs(r[5]), 25).map(([id, r]) => row(id, r, { vsMkt: r[5], market: mk[id] || null })),
  // our value vs the experts' (DynastyProcess / FantasyPros consensus), on one scale
  valueVsExperts: top(rows.filter(([id]) => (dp[id] || [])[1] > 0).map(([id, r]) => [id, r, r[0] / (dp[id][1] * (out.scale.sf.experts || 1)) - 1]).filter(x => Math.abs(x[2]) >= 0.4), x => Math.abs(x[2]), 20).map(([id, r, g]) => row(id, r, { vsExperts: r3(g) })),
  // what moved most in 30 days, by our Index and by the market
  risers: top(rows.filter(([, r]) => r[1] >= 0.15), ([, r]) => r[1], 15).map(([id, r]) => row(id, r, { idxTrend: r[1], mkTrend: r3(mkTrend(id)) })),
  fallers: top(rows.filter(([, r]) => r[1] <= -0.15), ([, r]) => -r[1], 15).map(([id, r]) => row(id, r, { idxTrend: r[1], mkTrend: r3(mkTrend(id)) })),
  marketMovers: top(rows.filter(([id]) => mkTrend(id) != null && Math.abs(mkTrend(id)) >= 0.2), ([id]) => Math.abs(mkTrend(id)), 15).map(([id, r]) => row(id, r, { mkTrend: r3(mkTrend(id)), idxTrend: r[1] })),
  // real trades paying well above or below our value
  compsDisagree: top(rows.filter(([, r]) => r[4] >= 4 && r[3] != null && Math.abs(r[3] - 1) >= 0.2), ([, r]) => Math.abs(r[3] - 1), 20).map(([id, r]) => row(id, r, { comps: r[3], trades: r[4] })),
  // big gaps that still passed cleaning (over 50%, under the 75% lopsided cut), last 7 days
  lopsidedTrades: { count: lop.length, top: lop.sort((a, b) => b.gap - a.gap).slice(0, 20) }
};
fs.writeFileSync(path.join(DIR, "market-signals.json"), JSON.stringify(out));
// a daily copy of the Index values (players and picks), so the engine's calls can be graded 30/60/90 days later
// (backend/engine-outcomes.mjs). Kept for 150 days.
const HIST = path.join(DIR, "index-history"), stamp = new Date(NOW).toISOString().slice(0, 10);
fs.mkdirSync(HIST, { recursive: true });
const snap = {}; for (const shape of ["sf", "oneqb"]) { snap[shape] = {}; for (const [k, r] of Object.entries(idx[shape] || {})) snap[shape][k] = r[0]; }
fs.writeFileSync(path.join(HIST, `${stamp}.json`), JSON.stringify(snap));
for (const f of fs.readdirSync(HIST)) if (/^\d{4}-\d{2}-\d{2}\.json$/.test(f) && Date.parse(f.slice(0, 10)) < NOW - 150 * DAY) fs.rmSync(path.join(HIST, f));
const o = out.outliers;
console.log(`market-signals.json: ${Object.keys(out.sf).length} sf / ${Object.keys(out.oneqb).length} 1QB players; scale market ×${out.scale.sf.market}; outliers: ${o.valueVsMarket.length} vs market, ${o.valueVsExperts.length} vs experts, ${o.risers.length} risers, ${o.fallers.length} fallers, ${o.compsDisagree.length} comps, ${o.lopsidedTrades.count} big-gap trades`);
