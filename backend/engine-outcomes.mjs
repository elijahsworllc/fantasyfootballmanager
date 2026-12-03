// Engine outcomes (Dec 2, 2026): grade the engine's own calls against what happened next. Runs nightly after the
// market signals. Back end only; feeds the weekly audit, and (once enough calls are graded) the threshold tuning.
//
// Graded from the engine log (table ffu_flags, written by the app through /api/app/flags):
//   rec-buy / rec-sell  the first moves shown. Was a matching trade made within 21 days (same partner, same main
//                       piece)? Did the main piece move in another trade instead? Value edge at 30/60/90 days:
//                       (what you'd get, now vs then) − (what you'd give, now vs then), at FFU Index values.
//   label               the market labels on sellable veterans. "Sell high" (up) is right when the price is flat or
//                       lower 30 days later; "Dipped · hold" (down) is right when it's flat or higher.
//   dip / run           self-checks. "Selling after a drop" is right when the price recovered; "buying after a run"
//                       when it cooled off.
//   accept odds         completion rate of first moves by predicted accept odds (only shows what the user acted on).
// Values over time come from index-history/<day>.json (written by market-signals.mjs).
//
// Output (store): engine-outcomes.json { built, recs, labels, checks, accept, suggestions }
import fs from "node:fs";
import path from "node:path";
import { SB_URL, dbOn, readJSON } from "./db.mjs";

const DIR = process.env.DATA_DIR || process.argv[2] || "data-branch";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const DAY = 864e5, NOW = Date.now(), H = [30, 60, 90];
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const r3 = x => x == null || !isFinite(x) ? null : +x.toFixed(3);

// ---- the engine log, last 150 days (rows can also be passed in a file for testing: ENGINE_LOG=path)
let rows = [];
if (process.env.ENGINE_LOG) rows = JSON.parse(fs.readFileSync(process.env.ENGINE_LOG, "utf8"));
else if (dbOn) {
  const since = new Date(NOW - 150 * DAY).toISOString().slice(0, 10);
  for (let from = 0; from < 200000; from += 1000) {
    const h = { apikey: KEY, Range: `${from}-${from + 999}`, "Range-Unit": "items" }; if (!KEY.startsWith("sb_secret_")) h.Authorization = `Bearer ${KEY}`;
    const r = await fetch(`${SB_URL}/rest/v1/ffu_flags?select=day,lid,k,pid,shape,league_type,team,x&day=gte.${since}&order=id`, { headers: h });
    if (!r.ok) { console.log(`engine log unavailable: ${r.status} ${(await r.text()).slice(0, 160)}`); break; }
    const page = await r.json(); rows.push(...page); if (page.length < 1000) break;
  }
}
if (!rows.length) console.log("no engine log rows yet");

// ---- Index values on any day: the nearest snapshot on or before it (or up to 3 days after, for the first days)
const HIST = path.join(DIR, "index-history");
const days = fs.existsSync(HIST) ? fs.readdirSync(HIST).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map(f => f.slice(0, 10)).sort() : [];
const snaps = new Map(), snapOn = d => { if (!snaps.has(d)) snaps.set(d, JSON.parse(fs.readFileSync(path.join(HIST, d + ".json"), "utf8"))); return snaps.get(d); };
function dayFor(d) {   // a snapshot within 5 days before the day (or 3 after), otherwise none: no grading on stale values
  let best = null; for (const x of days) { if (x <= d) best = x; else break; }
  if (best && Date.parse(d) - Date.parse(best) > 5 * DAY) best = null;
  return best || days.find(x => x > d && Date.parse(x) - Date.parse(d) <= 3 * DAY) || null;
}
const pickKey = id => { const m = String(id).match(/(\d{4})\s+(\d)(?:st|nd|rd|th)/); return m ? `${m[1]}-${m[2]}` : null; };
function valueOn(shape, id, d) {
  const s = dayFor(d); if (!s) return null;
  const v = snapOn(s)[shape] || {}, k = String(id).startsWith("PICK:") ? pickKey(id) : String(id);
  return k && v[k] > 0 ? v[k] : null;
}
const plus = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const due = (d, n) => Date.parse(d) + n * DAY <= NOW;
// change in a set of assets' Index value between two days (null if any piece is unpriced)
function change(shape, ids, d0, d1) { let a = 0, b = 0; for (const id of ids) { const x = valueOn(shape, id, d0), y = valueOn(shape, id, d1); if (!x || !y) return null; a += x; b += y; } return a ? b / a - 1 : null; }

// ---- trades in the user's leagues (nightly cache) and the crawled database
const market = readJSON(DIR, "market.json", { tx: [] }), crawled = readJSON(DIR, "trades-db.json", { trades: [] });
const byLeague = new Map();
for (const t of market.tx.concat(crawled.trades)) if (t.type === "trade" && (!t.status || t.status === "complete")) { const a = byLeague.get(t.lid) || []; if (!a.some(x => x.id === t.id)) a.push(t); byLeague.set(t.lid, a); }

// ---- 1. first moves
const recs = rows.filter(r => r.k === "rec-buy" || r.k === "rec-sell");
const blank = () => ({ n: 0, made: 0, elsewhere: 0, edge: Object.fromEntries(H.map(h => [h, []])) });
const recOut = { buy: blank(), sell: blank(), changed: blank(), unchanged: blank() }, accB = {};
for (const r of recs) {
  const x = r.x || {}, mode = r.k.slice(4), main = r.pid, shape = r.shape || "sf";
  const t0 = Date.parse(r.day), win = (byLeague.get(r.lid) || []).filter(t => t.ts >= t0 && t.ts <= t0 + 21 * DAY);
  const moved = win.filter(t => t.adds && main in t.adds);
  const rid = t => (t.rids || []).map(Number), made = moved.some(t => rid(t).includes(+x.me) && rid(t).includes(+x.them) && +t.adds[main] === +(mode === "buy" ? x.me : x.them));
  const elsewhere = !made && moved.length > 0;
  const groups = [recOut[mode], (r.team || {}).dir0 && (r.team || {}).dir0 !== (r.team || {}).dir ? recOut.changed : recOut.unchanged];
  for (const g of groups) { g.n++; if (made) g.made++; if (elsewhere) g.elsewhere++; }
  for (const h of H) if (due(r.day, h)) {
    const gG = change(shape, x.get || [], r.day, plus(r.day, h)), gV = change(shape, x.give || [], r.day, plus(r.day, h));
    if (gG != null && gV != null) for (const g of groups) g.edge[h].push(gG - gV);
  }
  const b = Math.min(4, Math.floor((x.acc || 0) * 5)), a = accB[b] ||= { lo: b / 5, hi: (b + 1) / 5, n: 0, made: 0, predicted: [] };
  a.n++; if (made) a.made++; a.predicted.push(x.acc || 0);
}
const sumEdge = g => ({ n: g.n, made: g.made, madeRate: g.n ? r3(g.made / g.n) : null, elsewhere: g.elsewhere,
  edge: Object.fromEntries(H.map(h => [h, { graded: g.edge[h].length, median: r3(median(g.edge[h])), positive: g.edge[h].length ? r3(g.edge[h].filter(e => e > 0).length / g.edge[h].length) : null }])) });

// ---- 2. labels and 3. checks: once per player, day and call (many leagues share a player)
function grade(kind, rightWhen) {
  const seen = new Set(), by = {};
  for (const r of rows.filter(r => r.k === kind && r.pid)) {
    const call = kind === "label" ? (r.x || {}).l || "steady" : kind, key = `${r.pid}|${r.day}|${call}|${r.shape}`;
    if (seen.has(key)) continue; seen.add(key);
    const g = by[call] ||= { n: 0, graded: 0, right: 0, moves: [] }; g.n++;
    if (!due(r.day, 30)) continue;
    const c = change(r.shape || "sf", [r.pid], r.day, plus(r.day, 30)); if (c == null) continue;
    g.graded++; g.moves.push(c); if (rightWhen(call, c)) g.right++;
  }
  return Object.fromEntries(Object.entries(by).map(([k, g]) => [k, { calls: g.n, graded: g.graded, hitRate: g.graded ? r3(g.right / g.graded) : null, medianMove30: r3(median(g.moves)) }]));
}
const labels = grade("label", (call, c) => call === "up" ? c <= 0.02 : call === "down" ? c >= -0.02 : true);
const checks = { ...grade("dip", (k, c) => c >= -0.02), ...grade("run", (k, c) => c <= 0.02) };

// ---- what the grades say to change (needs 20+ graded calls before it says anything)
const sug = [], E = sumEdge;
const L = labels.up; if (L && L.graded >= 20 && L.hitRate < 0.5) sug.push(`"Sell high" was right only ${Math.round(L.hitRate * 100)}% of the time (${L.graded} graded): raise SIG_UP in src/signals.js (now 8%) or require two signals.`);
const D = labels.down; if (D && D.graded >= 20 && D.hitRate < 0.5) sug.push(`"Dipped · hold" was right only ${Math.round(D.hitRate * 100)}% of the time (${D.graded} graded): falling veterans kept falling, so let middle teams sell them.`);
if (checks.dip && checks.dip.graded >= 20 && checks.dip.hitRate < 0.5) sug.push(`The "selling after a drop" check was wrong ${Math.round((1 - checks.dip.hitRate) * 100)}% of the time: drop it or tighten it.`);
const sell30 = E(recOut.sell).edge[30], buy30 = E(recOut.buy).edge[30];
if (sell30.graded >= 15 && sell30.median < 0) sug.push(`Suggested sales lost value 30 days later (median ${Math.round(sell30.median * 100)}%): the age curves may be too steep, or sells are priced too cheaply.`);
if (buy30.graded >= 15 && buy30.median < -0.05) sug.push(`Suggested buys lost ${Math.round(-buy30.median * 100)}% value in 30 days: check whether buys chase recent runs.`);
const ch = E(recOut.changed), un = E(recOut.unchanged);
if (ch.edge[30].graded >= 10 && un.edge[30].graded >= 10) sug.push(`Direction changed by trades: median 30-day edge ${Math.round((ch.edge[30].median || 0) * 100)}% vs ${Math.round((un.edge[30].median || 0) * 100)}% when odds and trades agreed.`);

const out = { built: NOW, logRows: rows.length, historyDays: days.length, firstHistory: days[0] || null,
  recs: { buy: E(recOut.buy), sell: E(recOut.sell), directionChanged: ch, directionKept: un }, labels, checks,
  accept: Object.values(accB).sort((a, b) => a.lo - b.lo).map(a => ({ range: `${Math.round(a.lo * 100)}–${Math.round(a.hi * 100)}%`, n: a.n, made: a.made, rate: r3(a.made / a.n), predicted: r3(median(a.predicted)) })),
  suggestions: sug };
fs.writeFileSync(path.join(DIR, "engine-outcomes.json"), JSON.stringify(out));
console.log(`engine-outcomes.json: ${rows.length} log rows, ${recs.length} first moves (${out.recs.buy.made + out.recs.sell.made} made), ${days.length} days of Index history; ${sug.length} suggestion${sug.length === 1 ? "" : "s"}`);
