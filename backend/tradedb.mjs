// Public Trade Database feed (Dec 7, 2026). Runs after every crawl and in the nightly job, after the FFU Index.
//
// Turns the FFU trade database (trades-db.json from the crawl + market.json from the users' own leagues) into small
// files the trade database page can read fast:
//   tradedb/values.json      every player's and pick's consensus value from the FFU Index, per format (Values + Trade check)
//   tradedb/meta.json        counts, most traded (7 days vs the 7 before), Index risers/fallers, a name for every asset
//   tradedb/s/NN.json.gz     64 shards. Each asset (player id, or "K2027-1" for a pick) lives in one shard (FNV-1a of
//                            the key, mod 64) with its newest trades (90 days, up to 400) and, for players, a summary
//                            per league shape: Index value, 30-day trend, a 90-day sparkline, trades in 30 days and
//                            the trade closest to the typical price paid for him.
// /api/app/tradedb reads one shard per search (api/_lib/app/tradedb.js); the page is trade-database.html.
//
// Each trade is a row: [ts (s), type (0 redraft, 1 keeper, 2 dynasty), qbs, teams, ppr, tep, starters | null,
//   sideA, sideB, tradeDayA, tradeDayB, nowA, nowB]. Sides list asset keys; a pick in the next rookie draft carries its
//   projected slot from the original team's standing when the crawl last read the league ("K2027-1E" / M / L).
//   Values are power sums of FFU Index values (P = 1.45, the same as market-signals), on the trade's shape, on the
//   trade's day (index-history) and today; null for redraft trades (the Index is fitted on dynasty and keeper trades)
//   or when an asset has no Index value.
// FAAB in a trade shows as "$15" (asset "F15"); trades the same two teams undo within 48 hours are dropped (both of them).
// meta.stats: trades by week and by month (by trade date) over the whole store, for the volume numbers on the page.
// No league ids, trade ids, names or user ids leave the store. Excluded and opted-out accounts are left out (clean.mjs);
// trades with a gap over 75% at trade-day values (dumps, collusion) are left out too.
//
//   node backend/tradedb.mjs <dir> [--names]    names come from tradedb/names.json, refreshed from Sleeper when it's
//                                                over a day old (or with --names); Sleeper asks for at most one a day
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { getJSON } from "./sleeper.mjs";
import { readJSON } from "./db.mjs";
import { tradeFilter, LOPSIDED } from "./clean.mjs";

const DIR = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : (process.env.DATA_DIR || "data-branch");
const NAMES = process.argv.includes("--names");
const NOW = Date.now(), DAY = 864e5, WIN = 90 * DAY, CAP = 400, SHARDS = 64, P = 1.45;
export const shardOf = key => { let h = 0x811c9dc5; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h % SHARDS; };

function main() {
  const crawled = readJSON(DIR, "trades-db.json", { leagues: {}, trades: [], owners: {}, ranks: {} });
  const market = readJSON(DIR, "market.json", { leagues: {}, tx: [] });
  // the calibrated FFU values (calibrate.mjs) and their daily history; the raw Index only until the first night they exist
  const cal = readJSON(DIR, "ffu-cal.json", null), idx = cal || readJSON(DIR, "ffu-index.json", null);
  const prevMeta = readJSON(path.join(DIR, "tradedb"), "meta.json", null);
  if (!crawled.trades.length && !market.tx.length) { console.log("tradedb: no trades yet, skipping"); return; }
  const shapes = { ...crawled.leagues, ...market.leagues }, ranks = crawled.ranks || {};
  const CL = tradeFilter(DIR);

  // ---- Index values by day (index-history) for trade-day prices; today's from ffu-index.json
  const HIST = path.join(DIR, cal ? "ffu-history" : "index-history"), days = fs.existsSync(HIST) ? fs.readdirSync(HIST).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : [];
  const histCache = new Map();
  const hist = f => { if (!histCache.has(f)) { try { histCache.set(f, JSON.parse(fs.readFileSync(path.join(HIST, f), "utf8"))); } catch { histCache.set(f, null); } } return histCache.get(f); };
  const today = { sf: {}, oneqb: {} };
  if (idx) for (const sh of ["sf", "oneqb"]) for (const [k, r] of Object.entries(idx[sh] || {})) today[sh][k] = r[0];
  const dayFile = ts => { const d = new Date(ts).toISOString().slice(0, 10); let lo = 0, hi = days.length - 1, best = null;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (days[m] <= d + ".json") { best = days[m]; lo = m + 1; } else hi = m - 1; } return best; };
  const valOn = (sh, key, ts) => { const f = dayFile(ts), s = f && hist(f); const v = s && s[sh] ? s[sh][key] : undefined; return v != null ? v : today[sh][key]; };
  const idxKey = a => a[0] === "K" ? a.slice(1).replace(/[EML]$/, "") : a;   // "K2027-1E" -> "2027-1"
  // a skill player nobody prices is a throw-in: he counts at the lowest price on the board. A defender or kicker has no
  // market at all, so a trade with one gets no value
  const nmFile = NAMES_FRESH || (readJSON(outDirN, "names.json", null) || {}).p || {}, low = {}; for (const sh of ["sf", "oneqb"]) low[sh] = Math.min(...Object.values(today[sh]).filter(v => v > 0));
  const throwIn = (sh, a) => cal && ["QB", "RB", "WR", "TE"].includes((nmFile[a] || [])[1]) ? low[sh] : null;
  const power = (sh, side, ts) => { let s = 0; for (const a of side) { if (a[0] === "F") continue; const v = (ts == null ? today[sh][idxKey(a)] : valOn(sh, idxKey(a), ts)) || throwIn(sh, a); if (!(v > 0)) return null; s += Math.pow(v, P); } return s; };
  const root = x => x == null ? null : Math.round(Math.pow(x, 1 / P));

  // ---- one row per completed two-team trade in the last 90 days
  const seen = new Set(), rows = [];
  for (const t of crawled.trades.concat(market.tx)) {
    if (t.type !== "trade" || (t.status && t.status !== "complete") || seen.has(t.id) || !t.rids || t.rids.length !== 2 || !(t.ts >= NOW - WIN)) continue;
    seen.add(t.id);
    if (!CL.keep(t)) continue;
    const L = shapes[t.lid]; if (!L) continue;
    const side = { [t.rids[0]]: [], [t.rids[1]]: [] }, rk = ranks[t.lid] || null;
    for (const [pid, rid] of Object.entries(t.adds || {})) if (side[rid]) side[rid].push(String(pid));
    const td = new Date(t.ts), next = td.getUTCMonth() >= 5 ? td.getUTCFullYear() + 1 : td.getUTCFullYear();   // next rookie draft (late April/May)
    for (const pk of t.picks || []) if (side[pk.to]) {
      let slot = ""; if (+pk.season === next && rk && rk[pk.orig] != null) slot = rk[pk.orig] < 1 / 3 ? "E" : rk[pk.orig] < 2 / 3 ? "M" : "L";
      side[pk.to].push(`K${pk.season}-${pk.round}${slot}`);
    }
    for (const f of t.faab || []) if (side[f.to] && f.amt > 0) side[f.to].push(`F${Math.round(f.amt)}`);
    const A = side[t.rids[0]], B = side[t.rids[1]]; if (!A.length || !B.length) continue;
    const type = L.type || 0, sh = L.qbs === 2 ? "sf" : "oneqb";
    let vA = null, vB = null, nA = null, nB = null;
    if (type && idx) {
      vA = power(sh, A, t.ts); vB = power(sh, B, t.ts);
      if (vA && vB && 1 - Math.min(vA, vB) ** (1 / P) / Math.max(vA, vB) ** (1 / P) > LOPSIDED) continue;   // dumps and collusion
      nA = power(sh, A, null); nB = power(sh, B, null);
    }
    rows.push({ ts: t.ts, lid: t.lid, type, sh, A, B, r: [Math.round(t.ts / 1000), type, L.qbs || 1, L.teams || null, L.ppr ?? null, L.tep || 0, L.st || null, A, B, root(vA), root(vB), root(nA), root(nB)] });
  }
  rows.sort((a, b) => b.ts - a.ts);
  // undone trades: the same league, the same assets going back within 48 hours. Both trades are dropped.
  { const sig = x => [x.A.slice().sort().join("+"), x.B.slice().sort().join("+")], last = new Map(), drop = new Set();
    for (let i = rows.length - 1; i >= 0; i--) { const x = rows[i], [a, b] = sig(x), back = last.get(`${x.lid}|${b}|${a}`);
      if (back != null && x.ts - rows[back].ts <= 2 * DAY) { drop.add(i); drop.add(back); }
      last.set(`${x.lid}|${a}|${b}`, i); }
    if (drop.size) { const keep = rows.filter((_, i) => !drop.has(i)); console.log(`tradedb: ${drop.size} trades dropped as undone within 48 hours`); rows.length = 0; for (const x of keep) rows.push(x); } }   // no spread: 300k+ arguments overflow the stack (Dec 8)

  // ---- assets -> their trades (newest first, capped), shards
  const byAsset = new Map();
  const baseKey = a => a[0] === "K" ? a.replace(/[EML]$/, "") : a;
  rows.forEach((x, i) => { for (const a of new Set(x.A.concat(x.B).filter(a => a[0] !== "F").map(baseKey))) { let l = byAsset.get(a); if (!l) byAsset.set(a, l = []); if (l.length < CAP) l.push(i); } });

  // retired and forgotten players: no price and under 5 trades in 90 days. They keep their name inside other trades but
  // leave the search and have no page of their own
  const gone = cal ? [...byAsset.keys()].filter(k => k[0] !== "K" && !today.sf[k] && !today.oneqb[k] && byAsset.get(k).length < 5) : [];
  // ---- per-player summary for each shape: value, trend, sparkline, trades in 30 days, the typical trade
  const sparkDays = []; for (let k = 9; k >= 0; k--) sparkDays.push(NOW - k * 10 * DAY);
  const median = a => { const s = [...a].sort((p, q) => p - q), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
  function summary(key, list) {
    if (key[0] === "K" || !idx) return null;
    const out = {};
    for (const sh of ["sf", "oneqb"]) {
      const v = today[sh][key]; if (!(v > 0)) continue;
      const r = idx[sh][key] || [], spark = sparkDays.map(ts => { const x = valOn(sh, key, ts); return x > 0 ? Math.round(x) : null; });
      let n30 = 0; const comps = [];
      for (const i of list) { const x = rows[i]; if (!x.type || x.sh !== sh) continue; if (x.ts >= NOW - 30 * DAY) n30++;
        const mine = x.A.includes(key) ? x.A : x.B.includes(key) ? x.B : null, other = mine === x.A ? x.B : x.A; if (!mine) continue;
        const pm = power(sh, mine, x.ts), po = power(sh, other, x.ts), me = valOn(sh, key, x.ts); if (!pm || !po || !(me > 0)) continue;
        if (Math.pow(me, P) < 0.4 * pm) continue;   // only trades where he's the main piece of his side
        const implied = po - (pm - Math.pow(me, P)); if (implied <= 0) continue;
        comps.push({ i, ratio: Math.pow(implied, 1 / P) / me }); }
      const med = median(comps.map(c => c.ratio));
      const typ = med == null || comps.length < 3 ? null : comps.reduce((b, c) => Math.abs(c.ratio - med) < Math.abs(b.ratio - med) ? c : b).i;
      const vol = new Array(12).fill(0); for (const i of list) { const x = rows[i]; if (!x.type || x.sh !== sh) continue; const k = Math.floor((NOW - x.ts) / (7 * DAY)); if (k < 12) vol[11 - k]++; }   // trades a week, oldest first
      out[sh] = { v: Math.round(v), t30: r[2] != null ? +(+r[2]).toFixed(3) : null, spark, n30, comps: comps.length, paid: med == null ? null : +med.toFixed(3), typ, vol };
    }
    return Object.keys(out).length ? out : null;
  }

  const outDir = path.join(DIR, "tradedb"), sDir = path.join(outDir, "s");
  fs.mkdirSync(sDir, { recursive: true });
  const shards = Array.from({ length: SHARDS }, () => ({ a: {}, rows: [], at: new Map() }));
  const goneSet = new Set(gone);
  for (const [key, list] of byAsset) {
    if (goneSet.has(key)) continue;
    const S = shards[shardOf(key)], local = list.map(i => { if (!S.at.has(i)) { S.at.set(i, S.rows.length); S.rows.push(rows[i].r); } return S.at.get(i); });
    const sum = summary(key, list); if (sum) for (const sh in sum) if (sum[sh].typ != null) sum[sh].typ = local[list.indexOf(sum[sh].typ)];
    S.a[key] = { t: local, s: sum };
  }
  shards.forEach((S, n) => fs.writeFileSync(path.join(sDir, String(n).padStart(2, "0") + ".json.gz"), zlib.gzipSync(JSON.stringify({ built: NOW, a: S.a, t: S.rows }), { level: 9 })));

  // ---- volume by trade date over the whole store (completed two-team-or-more trades, cleaned like the rest)
  const stats = { weeks: {}, months: {}, total: 0, dynasty: 0, leagues: 0 }, statLeagues = new Set(), seenS = new Set();
  const weekOf = ts => { const d = new Date(ts), day = (d.getUTCDay() + 6) % 7; d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); };   // Monday
  for (const t of crawled.trades.concat(market.tx)) {
    if (t.type !== "trade" || (t.status && t.status !== "complete") || seenS.has(t.id) || !(t.ts > 0) || !CL.keep(t)) continue; seenS.add(t.id);
    const L = shapes[t.lid] || {}, dyn = (L.type || 0) ? 1 : 0, w = weekOf(t.ts), m = new Date(t.ts).toISOString().slice(0, 7);
    (stats.weeks[w] ||= [0, 0])[dyn ? 0 : 1]++; (stats.months[m] ||= [0, 0])[dyn ? 0 : 1]++; stats.total++; stats.dynasty += dyn; statLeagues.add(t.lid);
  }
  stats.leagues = statLeagues.size;
  const wk = Object.keys(stats.weeks).sort(), keepW = wk.slice(-20); stats.weeks = Object.fromEntries(keepW.map(k => [k, stats.weeks[k]]));
  stats.months = Object.fromEntries(Object.keys(stats.months).sort().map(k => [k, stats.months[k]]));
  const full = keepW.slice(-5, -1).map(k => stats.weeks[k][0] + stats.weeks[k][1]);   // the last 4 complete weeks
  stats.avgWeek = full.length ? Math.round(full.reduce((a, b) => a + b, 0) / full.length) : null;
  console.log(`tradedb: store ${stats.total} trades (${stats.dynasty} dynasty/keeper) from ${stats.leagues} leagues; last 4 full weeks avg ${stats.avgWeek}/week; by week ${keepW.slice(-8).map(k => `${k.slice(5)} ${stats.weeks[k][0]}+${stats.weeks[k][1]}`).join(", ")}; by month ${Object.entries(stats.months).slice(-6).map(([k, v]) => `${k} ${v[0]}+${v[1]}`).join(", ")}`);

  // ---- meta: counts, most traded, movers, names
  const W7 = NOW - 7 * DAY, W14 = NOW - 14 * DAY, W30 = NOW - 30 * DAY;
  const most = { sf: new Map(), oneqb: new Map(), redraft: new Map() };
  const counts = { d30: 0, r30: 0, d7: 0, d24: 0, all: rows.length, leagues: new Set() };
  for (const x of rows) {
    if (x.ts >= W30) { x.type ? counts.d30++ : counts.r30++; }
    if (x.type && x.ts >= W7) counts.d7++;
    if (x.ts >= NOW - DAY) counts.d24++;
    if (x.ts < W14) continue;
    const m = most[x.type ? x.sh : "redraft"], cur = x.ts >= W7 ? 0 : 1;
    for (const a of new Set(x.A.concat(x.B).filter(a => a[0] !== "F").map(baseKey))) { let e = m.get(a); if (!e) m.set(a, e = [0, 0]); e[cur]++; }
  }
  const top = m => [...m.entries()].sort((a, b) => b[1][0] - a[1][0]).slice(0, 30).map(([k, [n, p]]) => [k, n, p]);
  const movers = {};
  if (idx) for (const sh of ["sf", "oneqb"]) {
    const live = Object.entries(idx[sh] || {}).filter(([k, r]) => !k.includes("-") && r[0] >= 1500 && r[2] != null && byAsset.has(k));
    movers[sh] = { up: live.filter(([, r]) => r[2] > 0).sort((a, b) => b[1][2] - a[1][2]).slice(0, 8).map(([k, r]) => [k, +(+r[2]).toFixed(3)]),
      down: live.filter(([, r]) => r[2] < 0).sort((a, b) => a[1][2] - b[1][2]).slice(0, 8).map(([k, r]) => [k, +(+r[2]).toFixed(3)]) };
  }
  // names: Sleeper's player list, kept in tradedb/names.json and refreshed at most once a day (Sleeper's guidance), by
  // whichever job gets there first (crawl or nightly). Before, only the nightly fetched it, and the nightly can be
  // bumped from the shared queue by a crawl, which left most players nameless (Dec 9).
  const nf = readJSON(outDirN, "names.json", null);
  let names = (nf && nf.p) || (prevMeta && prevMeta.names) || {};
  if (NAMES_FRESH) { names = NAMES_FRESH; fs.mkdirSync(outDirN, { recursive: true }); fs.writeFileSync(path.join(outDirN, "names.json"), JSON.stringify({ built: NOW, p: names })); }
  // until the nightly run has fetched Sleeper's list, the expert-values file has names for most players
  if (!Object.keys(names).length) for (const [id, e] of Object.entries(readJSON(DIR, "dp.json", { players: {} }).players || {})) if (e && e[6]) names[id] = [e[6], e[5] || null, null, e[7] || null];
  const used = {}; for (const k of byAsset.keys()) if (k[0] !== "K" && names[k]) used[k] = names[k];
  const meta = { built: NOW, window: 90, counts: { d30: counts.d30, r30: counts.r30, d7: counts.d7, d24: counts.d24, all: counts.all },
    most: { sf: top(most.sf), oneqb: top(most.oneqb), redraft: top(most.redraft) }, movers, names: used, gone, stats,
    // the page's opening list before anyone searches: newest dynasty/keeper and newest redraft kept apart, so the
    // Redraft filter still has trades after redraft deadlines pass (the newest 120 overall were all dynasty by December)
    recent: rows.filter(x => x.r[1] > 0).slice(0, 300).concat(rows.filter(x => x.r[1] === 0).slice(0, 120)).map(x => x.r).sort((a, b) => b[0] - a[0]),
    method: "Completed two-team trades from the FFU trade database (Sleeper), last 90 days. Excluded and opted-out accounts and trades with a gap over 75% at trade-day FFU Index values are left out. Values: power sums (P 1.45) of FFU Index values on the trade's day and today; none for redraft trades." };
  fs.writeFileSync(path.join(outDir, "meta.json"), JSON.stringify(meta));

  // ---- values.json: the market's consensus value of every player and pick, from the FFU Index (fitted only on these
  // trades), for the page's Values chart and Trade check. Per format: [key, value, 30-day trend, trades backing it,
  // trades in 30 days (dynasty/keeper, this format), 10-point 90-day sparkline]. Format offsets let the page adjust
  // for TE premium, league size and 6-point passing TDs the way the Index itself does.
  if (idx) {
    const n30 = { sf: new Map(), oneqb: new Map() };
    for (const x of rows) { if (!x.type || x.ts < W30) continue; const m = n30[x.sh]; for (const a of new Set(x.A.concat(x.B).filter(a => a[0] !== "F").map(baseKey))) m.set(a, (m.get(a) || 0) + 1); }
    const vals = { built: NOW, idxBuilt: idx.built, offsets: idx.offsets || idx.formatOffsets || null, scale: cal ? "market" : "top 24 Superflex assets average 9,000",
      method: "FFU values: built nightly from real trades in this database. TE premium, league size and 6-pt passing TDs apply offsets learned from the same trades." };
    for (const sh of ["sf", "oneqb"]) {
      vals[sh] = Object.entries(idx[sh] || {}).map(([k, r]) => { const key = /^\d{4}-\d$/.test(k) ? "K" + k : k;
        return [key, r[0], r[2], r[1], n30[sh].get(key) || 0, sparkDays.map(ts => { const v = valOn(sh, k, ts); return v > 0 ? Math.round(v) : 0; })]; })
        .filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    }
    fs.writeFileSync(path.join(outDir, "values.json"), JSON.stringify(vals));
    console.log(`tradedb: values.json ${vals.sf.length} Superflex / ${vals.oneqb.length} 1QB assets`);
  }
  // ---- the fairness check: do today's values make real trades come out even? (last 14 days, or 30 when there are few)
  //   edge    what the side sending more pieces appears to win by, in uneven trades. Near 0 = quantity isn't overpaid
  //   spread  a real trade's gap ÷ the gap when sides are paired at random (lower = values carry more information).
  //           Unlike a plain gap it can't be improved by squashing all values together
  if (cal) { const pick = d => rows.filter(x => x.type && x.sh === "sf" && x.ts >= NOW - d * DAY && x.r[11] > 0 && x.r[12] > 0 && x.A.concat(x.B).every(a => a[0] === "F" || today.sf[idxKey(a)] > 0));
    let use = pick(14), win = 14; if (use.length < 500) { use = pick(30); win = 30; }
    const L = use.map(x => [Math.log(x.r[11]), Math.log(x.r[12])]), un = []; use.forEach((x, i) => { const a = x.A.filter(k => k[0] !== "F").length, b = x.B.filter(k => k[0] !== "F").length; if (a !== b) un.push(a > b ? L[i][0] - L[i][1] : L[i][1] - L[i][0]); });
    const off = use.length > 1 ? (use.length >> 1) | 1 : 0; let act = 0, rnd = 0; L.forEach(([a, b], i) => { act += Math.abs(a - b); rnd += Math.abs(a - L[(i + off) % L.length][1]); });
    const newest = rows.length ? rows[0].ts : null, C = { built: NOW, day: cal.day, trades: use.length, window: win, newestTrade: newest, edge: un.length ? +(Math.exp(median(un)) - 1).toFixed(4) : null, spread: rnd ? +(act / rnd).toFixed(3) : null, align: cal.align, base: cal.base || null };
    C.problems = [...(newest && NOW - newest > 2 * DAY ? [`No new trades saved for ${Math.floor((NOW - newest) / DAY)} days`] : []), ...(use.length < 200 ? ["Too few recent trades to check"] : [...(Math.abs(C.edge || 0) > .06 ? [`Values favor the side sending ${C.edge > 0 ? "more" : "fewer"} pieces by ${Math.round(Math.abs(C.edge) * 100)}%`] : []), ...(C.spread > .4 ? ["Values explain real trades worse than usual"] : [])]), ...(cal.base === "blend" ? ["Using the backup values until new trades arrive"] : []), ...(Math.abs(cal.align.sf.top24 - 1) > .15 ? ["Top players have drifted from the market"] : [])];
    fs.writeFileSync(path.join(DIR, "calibration.json"), JSON.stringify(C));
    console.log(`tradedb: fairness on ${use.length} trades in ${win} days: edge to more pieces ${(C.edge * 100).toFixed(1)}%, spread ${C.spread}; ${C.problems.length ? "PROBLEMS: " + C.problems.join("; ") : "ok"}`); }
  const sz = fs.readdirSync(sDir).reduce((s, f) => s + fs.statSync(path.join(sDir, f)).size, 0);
  console.log(`tradedb: ${rows.length} trades (${counts.d30} dynasty/keeper + ${counts.r30} redraft in 30 days, ${counts.d24} in 24 hours); ${byAsset.size} assets in ${SHARDS} shards (${(sz / 1e6).toFixed(1)} MB gz); ${Object.keys(used).length} names${NAMES_FRESH ? " (refreshed from Sleeper)" : ""}`);
}

let NAMES_FRESH = null;
const outDirN = path.join(DIR, "tradedb");
const nfAge = (() => { try { return NOW - JSON.parse(fs.readFileSync(path.join(outDirN, "names.json"), "utf8")).built; } catch { return Infinity; } })();
if (NAMES || nfAge > DAY) {
  try { const pl = await getJSON("/v1/players/nfl"); NAMES_FRESH = {};
    for (const [id, p] of Object.entries(pl || {})) if (p && p.position) NAMES_FRESH[id] = [p.position === "DEF" ? `${p.first_name || ""} ${p.last_name || ""}`.trim() || id : `${p.first_name || ""} ${p.last_name || ""}`.trim(), p.position, p.team || null, p.age || null]; }
  catch (e) { console.log("tradedb: players list unavailable, keeping last names:", e.message); }
}
if (import.meta.url === `file://${process.argv[1]}`) main();
