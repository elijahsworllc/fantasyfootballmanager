// Prediction-market price recorder. Runs on a schedule from .github/workflows/prices.yml.
// Snapshots every open NFL market on Kalshi and the fantasy-relevant NFL game markets on Polymarket,
// and writes only the prices that changed since the previous run, so a season of history stays small.
//
// Output (OUT_DIR; backend/history.mjs stores it privately in the Supabase bucket under history/):
//   kalshi/YYYY-MM-DD/HHMM.ndjson.gz       first line {"ts":...}, then [ticker, yesBid, yesAsk, last, volume, openInterest]
//   kalshi/YYYY-MM-DD/HHMM.meta.ndjson.gz  one object per market seen for the first time (title, strike, game time, ...)
//   polymarket/YYYY-MM-DD/HHMM.ndjson.gz   first line {"ts":...}, then [marketId, bestBid, bestAsk, last, yesPrice, volume, liquidity]
//   polymarket/YYYY-MM-DD/HHMM.meta.ndjson.gz
//   players.json                           market player → Sleeper player id (backend/market-players.mjs)
//   proj/<season>-w<week>.json             market projections per player, frozen at kickoff (backend/market-proj.mjs),
//                                          with Sleeper's projection frozen at the same moment
//   proj/<season>-w<week>.score.json       the week graded against actual stats; proj/scorecard.json the running record
// Kalshi prices are in cents (0-100). Polymarket prices are in tenths of a cent (0-1000).
// STATE_FILE holds the last price seen per market; it is kept in the Actions cache, not in git.
// If it is missing, the run simply writes a full snapshot.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { indexSleeper, updateMapping, needsLookup } from "./market-players.mjs";
import { build as buildProj, mergeWeek } from "./market-proj.mjs";
import { grade, combine } from "./market-score.mjs";

const KALSHI = "https://api.elections.kalshi.com/trade-api/v2";
const GAMMA = "https://gamma-api.polymarket.com";
const POLY_NFL_SERIES = process.env.POLY_NFL_SERIES || "12185";
const OUT_DIR = process.env.OUT_DIR || "hist";
const STATE_FILE = process.env.STATE_FILE || ".prices-state.json";

// Polymarket market types worth keeping for fantasy: game lines, team scoring and player props.
// Quarter and half markets (most of the ~16,000 open NFL markets) are skipped.
const POLY_KEEP = new Set([
  "moneyline", "spreads", "totals", "team_totals", "team_touchdowns", "team_offensive_yards",
  "anytime_touchdowns", "two_plus_touchdowns", "first_touchdowns", "team_first_touchdowns",
  "passing_yards", "passing_touchdowns", "passing_attempts", "passing_completions",
  "rushing_yards", "receiving_yards", "receptions", "longest_reception",
]);

const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function getJSON(url, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "ffu-price-recorder", accept: "application/json" } });
      if (r.status === 429 || r.status >= 500) {
        const wait = (+r.headers.get("retry-after") || 2 ** i) * 1000;
        if (i < tries - 1) { await sleep(wait); continue; }
      }
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return await r.json();
    } catch (e) {
      if (i >= tries - 1) throw e;
      await sleep(1000 * 2 ** i);
    }
  }
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  const worker = async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { out[k] = { error: String(e.message || e) }; } } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}
const num = v => (v === undefined || v === null || v === "" ? null : +v);
const cents = v => (num(v) === null ? null : Math.round(+v * 100));
const milli = v => (num(v) === null ? null : Math.round(+v * 1000));

// ---------- Kalshi ----------
export async function kalshiSeries() {
  const j = await getJSON(`${KALSHI}/series?category=Sports&tags=Football`);
  return (j.series || []).map(s => s.ticker).filter(t => /NFL/.test(t)).sort();
}
export async function kalshiMarkets(series) {
  const all = [];
  const got = await pool(series, 4, async s => {
    const list = [];
    let cursor = "";
    for (let page = 0; page < 50; page++) {
      const j = await getJSON(`${KALSHI}/markets?series_ticker=${encodeURIComponent(s)}&status=open&limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      for (const m of j.markets || []) list.push({ ...m, _series: s });
      cursor = j.cursor;
      if (!cursor) break;
    }
    return list;
  });
  let failed = 0;
  for (const g of got) { if (Array.isArray(g)) all.push(...g); else failed++; }
  return { markets: all, failed };
}
export function kalshiRow(m) {
  return [m.ticker, cents(m.yes_bid_dollars), cents(m.yes_ask_dollars), cents(m.last_price_dollars), num(m.volume_fp), num(m.open_interest_fp)];
}
export function kalshiMeta(m) {
  return {
    ticker: m.ticker, series: m._series, event: m.event_ticker, title: m.title,
    yes: m.yes_sub_title, strike: num(m.floor_strike), cap: num(m.cap_strike), strike_type: m.strike_type,
    custom_strike: m.custom_strike || null, participant: m.primary_participant_key || null,
    game_time: m.occurrence_datetime || m.expected_expiration_time || null, close_time: m.close_time || null,
  };
}

// ---------- Polymarket ----------
// a game ("nfl-ne-det-2026-11-15"), or an event hung off one (e.g. a separate player-props event "nfl-ne-det-2026-11-15-…")
const GAME_SLUG = /^nfl-[a-z]{2,4}-[a-z]{2,4}-\d{4}-\d{2}-\d{2}(-|$)/;
export async function polymarketEvents(nowMs) {
  const keep = [];
  for (let offset = 0, page = 0; page < 40; page++, offset += 10) {
    const arr = await getJSON(`${GAMMA}/events?series_id=${POLY_NFL_SERIES}&closed=false&limit=10&offset=${offset}`);
    const list = Array.isArray(arr) ? arr : arr.events || arr.data || [];
    for (const e of list) {
      if (!GAME_SLUG.test(e.slug || "")) continue;
      const start = Date.parse(e.startTime || e.endDate || "");
      // Upcoming games and games still in progress; skip stale events that were never closed.
      if (!(start > nowMs - 8 * 3600e3)) continue;
      keep.push(e);
    }
    if (list.length < 10) break;
  }
  return keep;
}
export function polymarketMarkets(events) {
  const out = [];
  for (const e of events) for (const m of e.markets || []) {
    if (!POLY_KEEP.has(m.sportsMarketType) || m.closed) continue;
    out.push({ ...m, _event: e.slug, _start: e.startTime });
  }
  return out;
}
function firstPrice(m) {
  try { const p = JSON.parse(m.outcomePrices || "[]"); return p.length ? p[0] : null; } catch { return null; }
}
export function polyRow(m) {
  return [String(m.id), milli(m.bestBid), milli(m.bestAsk), milli(m.lastTradePrice), milli(firstPrice(m)), num(m.volumeNum), num(m.liquidityNum)];
}
export function polyMeta(m) {
  let outcomes = null;
  try { outcomes = JSON.parse(m.outcomes || "null"); } catch {}
  return {
    id: String(m.id), slug: m.slug, event: m._event, question: m.question, type: m.sportsMarketType,
    line: num(m.line), item: m.groupItemTitle || null, outcomes, game_time: m.gameStartTime || m._start || null,
    condition_id: m.conditionId || null,
  };
}

// ---------- Change detection and output ----------
export function diff(rows, prev) {
  const next = {}, changed = [];
  for (const r of rows) {
    const sig = r.slice(1).join(",");
    next[r[0]] = sig;
    if (prev[r[0]] !== sig) changed.push(r);
  }
  return { next, changed };
}
function writeGz(file, lines) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, zlib.gzipSync(lines.map(l => JSON.stringify(l)).join("\n") + "\n", { level: 9 }));
}

export async function run({ now = new Date() } = {}) {
  const state = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : {};
  const day = now.toISOString().slice(0, 10), hhmm = now.toISOString().slice(11, 16).replace(":", "");
  const ts = Math.floor(now.getTime() / 1000);
  const summary = {};
  let allK = [], allP = [], rawK = [], rawP = [], map = {};

  // Kalshi
  try {
    const series = await kalshiSeries();
    const { markets, failed } = await kalshiMarkets(series);
    const prev = state.kalshi || {};
    const { next, changed } = diff(markets.map(kalshiRow), prev);
    const fresh = markets.filter(m => !(m.ticker in prev)).map(kalshiMeta);
    allK = markets.map(kalshiMeta); rawK = markets;
    if (changed.length) writeGz(path.join(OUT_DIR, "kalshi", day, `${hhmm}.ndjson.gz`), [{ ts }, ...changed]);
    if (fresh.length) writeGz(path.join(OUT_DIR, "kalshi", day, `${hhmm}.meta.ndjson.gz`), fresh);
    state.kalshi = next;
    summary.kalshi = { series: series.length, failedSeries: failed, open: markets.length, changed: changed.length, newMarkets: fresh.length };
  } catch (e) { summary.kalshi = { error: String(e.message || e) }; }

  // Polymarket
  try {
    const events = await polymarketEvents(now.getTime());
    const markets = polymarketMarkets(events);
    const prev = state.poly || {};
    const { next, changed } = diff(markets.map(polyRow), prev);
    const fresh = markets.filter(m => !(String(m.id) in prev)).map(polyMeta);
    allP = markets.map(polyMeta); rawP = markets;
    if (changed.length) writeGz(path.join(OUT_DIR, "polymarket", day, `${hhmm}.ndjson.gz`), [{ ts }, ...changed]);
    if (fresh.length) writeGz(path.join(OUT_DIR, "polymarket", day, `${hhmm}.meta.ndjson.gz`), fresh);
    state.poly = next;
    const types = {}; for (const m of markets) types[m.sportsMarketType] = (types[m.sportsMarketType] || 0) + 1;
    summary.polymarket = { events: events.length, open: markets.length, changed: changed.length, newMarkets: fresh.length, types };
  } catch (e) { summary.polymarket = { error: String(e.message || e) }; }

  // Match new market players to Sleeper ids (downloads Sleeper's player list only when someone new shows up)
  try {
    const file = path.join(OUT_DIR, "players.json");
    map = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
    // all open markets, not only new ones, so a run whose player-list download failed is retried next time
    const meta = { kalshiMeta: allK, polyMeta: allP };
    if (needsLookup(map, meta, now.toISOString())) {
      const players = await getJSON("https://api.sleeper.app/v1/players/nfl");
      const r = updateMapping(map, meta, indexSleeper(players), now.toISOString());
      fs.mkdirSync(OUT_DIR, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(map));
      summary.players = { ...r, kalshi: Object.keys(map.kalshi || {}).length, polymarket: Object.keys(map.poly || {}).length };
    } else summary.players = { added: 0 };
  } catch (e) { summary.players = { error: String(e.message || e) }; }

  // Market projections for every week with open markets; each player's line freezes at kickoff
  try {
    const st = await getJSON("https://api.sleeper.app/v1/state/nfl"), season = st.season;
    const schedule = await getJSON(`https://api.sleeper.app/schedule/nfl/regular/${season}`);
    const weeks = buildProj({ kalshi: rawK, poly: rawP, map, schedule, now: now.getTime() });
    summary.projections = {};
    const SL_KEYS = ["pass_yd","pass_td","pass_int","pass_cmp","pass_att","rush_yd","rush_att","rush_td","rec","rec_yd","rec_td","rec_tgt","fum_lost","pass_2pt","rush_2pt","rec_2pt"];
    for (const [wk, cur] of Object.entries(weeks)) {
      // Sleeper's projection for the same players at the same moment, so the scorecard compares like with like
      const sp = await getJSON(`https://api.sleeper.app/projections/nfl/${season}/${wk}?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE`).catch(() => []);
      const sl = new Map((Array.isArray(sp) ? sp : []).map(e => [String(e.player_id), e]));
      for (const [sid, p] of Object.entries(cur.players)) { const e = sl.get(sid); if (!e) continue;
        p.pos = (e.player || {}).position || null; p.sl = Object.fromEntries(SL_KEYS.filter(k => (e.stats || {})[k] != null).map(k => [k, e.stats[k]])); }
      const file = path.join(OUT_DIR, "proj", `${season}-w${wk}.json`);
      const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
      const next = { built: now.toISOString(), season: +season, week: +wk, ...mergeWeek(prev, cur, now.getTime()) };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(next));
      summary.projections[wk] = { players: Object.keys(next.players).length, teams: Object.keys(next.teams).length };
    }
  } catch (e) { summary.projections = { error: String(e.message || e) }; }

  // Grade finished weeks (every line frozen for 8+ hours) once, against Sleeper's actual stats
  try {
    const dir = path.join(OUT_DIR, "proj"), graded = [];
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d{4}-w\d+\.json$/.test(f)).sort() : []) {
      const scoreFile = path.join(dir, f.replace(".json", ".score.json"));
      const wk = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), kicks = Object.values(wk.players || {}).map(p => p.kick || 0);
      if (!fs.existsSync(scoreFile) && kicks.length && Math.max(...kicks) < now.getTime() - 8 * 3600e3) {
        let act = await getJSON(`https://api.sleeper.app/stats/nfl/${wk.season}/${wk.week}?season_type=regular`).catch(() => null);
        if (act && !Array.isArray(act)) act = Object.entries(act).map(([player_id, stats]) => ({ player_id, stats }));
        if (act && act.length) { fs.writeFileSync(scoreFile, JSON.stringify(grade(wk, act))); summary.graded = (summary.graded || []).concat(wk.week); }
      }
      if (fs.existsSync(scoreFile)) graded.push(JSON.parse(fs.readFileSync(scoreFile, "utf8")));
    }
    if (summary.graded) fs.writeFileSync(path.join(dir, "scorecard.json"), JSON.stringify({ built: now.toISOString(), ...combine(graded), byWeek: graded }));
  } catch (e) { summary.graded = { error: String(e.message || e) }; }

  fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  console.log(JSON.stringify(summary));
  if (summary.kalshi.error && summary.polymarket.error) process.exitCode = 1;
  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) await run();
