// Grows the FFU trade database beyond the user's own leagues.
// Each run: start from the seed users (platform users), add their league-mates, look up the leagues
// those people play in, and collect completed trades from every known league. Leagues and users are
// remembered in crawl-state.json, so each nightly run picks up where the last one stopped and the
// database grows by a bounded amount per run (Sleeper asks for fewer than 1,000 calls a minute).
// Stored per trade: league id, time, roster ids, player ids and picks moved. No names, no messages.
// Output (data branch): trades-db.json  { built, season, leagues: {lid: shape}, owners: {lid: {rosterId: userId}}, trades: [...] }, crawl-state.json
import fs from "node:fs";
import path from "node:path";
import { getJSON, pool } from "./sleeper.mjs";
import { upsert, remove, safely, dbOn, readJSON, writeGz, rest } from "./db.mjs";
import { decide } from "./clean.mjs";
import { trim, tradeCutoff } from "./db-trim.mjs";
import { recycle, KEEP_DAYS } from "./archive.mjs";

const OUT = process.env.OUT_DIR || "out";
const SEEDS = (process.env.SEED_USERS || process.env.SLEEPER_USERNAME || "jahswor").split(",").map(s => s.trim()).filter(Boolean);
const NEW_USERS = +(process.env.CRAWL_USERS || 500);     // new people whose leagues we look up per run
const MAX_LEAGUES = +(process.env.CRAWL_LEAGUES || 3000);  // leagues whose trades we refresh per run (the time budget usually stops first)
let GAP_MS = +(process.env.CRAWL_GAP_MS || 72);              // ms between Sleeper calls across all workers: 72 ms ≈ 830/min (Sleeper: under ~1,000/min; 90 ms ran with 0 pushback Nov 30–Dec 8); grows if Sleeper pushes back
const DEADLINE = Date.now() + +(process.env.CRAWL_MINUTES || 40) * 60e3; // stop starting new calls after this; the rest waits for the next run
const late = () => Date.now() > DEADLINE;
const read = (f, d) => readJSON(OUT, f, d);

const st = await getJSON("/v1/state/nfl"); const season = st.season, week = Math.max(1, Math.min(18, st.week || 1));
const state = read("crawl-state.json", { season, users: {}, leagues: {} });
if (state.season !== season) { state.season = season; state.leagues = {}; }
const db = read("trades-db.json", { season, leagues: {}, trades: [] });
if (db.season !== season) { db.season = season; db.leagues = {}; db.trades = []; }
const seen = new Set(db.trades.map(t => t.id)), newIds = new Set();
// stay under Sleeper's ~1,000 calls/minute: one call every GAP_MS across all workers. Failed calls are counted
// (by status) for the log; a 429 or 5xx slows the rest of the run by 25%, up to 400 ms between calls.
let calls = 0, nextAt = 0, failed = 0; const failBy = {};
const get = async p => {
  const wait = Math.max(0, nextAt - Date.now()); nextAt = Math.max(Date.now(), nextAt) + GAP_MS; if (wait) await new Promise(r => setTimeout(r, wait)); calls++;
  try { return await getJSON(p); }
  catch (e) {
    failed++; const code = (/^(\d{3}) for/.exec(e.message || "") || [, "network"])[1]; failBy[code] = (failBy[code] || 0) + 1;
    if (code === "429" || code[0] === "5") GAP_MS = Math.min(400, Math.round(GAP_MS * 1.25));
    throw e;
  }
};

// 1) seed users and their leagues
for (const name of SEEDS) {
  try { const u = await get(`/v1/user/${encodeURIComponent(name)}`); if (u && u.user_id) state.users[u.user_id] ||= { at: 0, seed: true }; } catch (e) { console.log("seed", name, e.message); }
}
const shapeOf = l => { const rp = l.roster_positions || [], sc = l.scoring_settings || {};
  return { type: (l.settings || {}).type || 0, teams: l.total_rosters, qbs: rp.includes("SUPER_FLEX") || rp.filter(p => p === "QB").length > 1 ? 2 : 1, ppr: sc.rec || 0, tep: sc.bonus_rec_te || 0, passTd: sc.pass_td || 4,
    st: rp.filter(p => !["BN", "IR", "TAXI"].includes(p)).length || null }; };   // st: starters (trade database filter); older leagues don't have it
// 2) look up leagues for users not crawled yet this season (seeds first)
const todo = Object.entries(state.users).filter(([, u]) => !u.at || u.season !== season).sort((a, b) => (b[1].seed ? 1 : 0) - (a[1].seed ? 1 : 0)).slice(0, NEW_USERS);
await pool(todo, 8, async ([uid, u]) => {
  if (late()) return;
  const ls = await get(`/v1/user/${uid}/leagues/nfl/${season}`);
  for (const l of ls || []) if (l.status !== "pre_draft" && !state.leagues[l.league_id]) state.leagues[l.league_id] = { shape: shapeOf(l), weeks: {}, mates: false };
  u.at = Date.now(); u.season = season;
});
// 3) league-mates of known leagues become future users to crawl
const needMates = Object.entries(state.leagues).filter(([, l]) => !l.mates).slice(0, +(process.env.CRAWL_MATES || 800));
await pool(needMates, 8, async ([lid, l]) => {
  if (late()) return;
  const us = await get(`/v1/league/${lid}/users`);
  for (const u of us || []) if (u.user_id && !state.users[u.user_id]) state.users[u.user_id] = { at: 0 };
  l.mates = true;
});
// 4) trades: every week once, then keep refreshing the last two weeks.
// Dec 8: the line used to put every unscanned league first, and new leagues kept arriving from the user walk, so leagues
// already scanned were almost never re-read: their new trades waited weeks. Now the calls are shared: CRAWL_REFRESH_SHARE
// (half) re-reads the current and last week of scanned leagues, stalest first, with leagues that traded in the last
// 21 days counting as 3× as stale and redraft leagues as ¼; the rest discovers and backfills new leagues (dynasty, then
// keeper, then redraft). Either side's spare room goes to the other.
const jobs = [], foundBy = {}, readBy = {}, OLDEST = Date.now() - KEEP_DAYS * 864e5;   // trades older than the working file keeps aren't collected again
const REFRESH_SHARE = +(process.env.CRAWL_REFRESH_SHARE ?? 0.5), NOW = Date.now();
const scanned = l => Object.keys(l.weeks).length > 0;
const stale = l => (NOW - (l.ref || 0)) * (l.lastTrade > NOW - 21 * 864e5 ? 3 : 1) * (((l.shape || {}).type || 0) ? 1 : 0.25);
const fresh = [], back = [];
for (const e of Object.entries(state.leagues)) (scanned(e[1]) ? fresh : back).push(e);
back.sort((a, b) => ((b[1].shape || {}).type || 0) - ((a[1].shape || {}).type || 0));
fresh.sort((a, b) => stale(b[1]) - stale(a[1]));
const rJobs = [], bJobs = [];
for (const [lid, l] of fresh.slice(0, MAX_LEAGUES)) for (let w = 1; w <= week; w++) if (!l.weeks[w] || w >= week - 1) rJobs.push({ lid, w });
for (const [lid] of back.slice(0, MAX_LEAGUES)) for (let w = 1; w <= week; w++) bJobs.push({ lid, w });
for (let r = 0, b = 0; r < rJobs.length || b < bJobs.length;) {   // interleave by share
  if (r < rJobs.length && (b >= bJobs.length || r <= REFRESH_SHARE * (r + b))) jobs.push(rJobs[r++]); else jobs.push(bJobs[b++]);
}
let refreshCalls = 0;
await pool(jobs, 10, async j => {
  if (late()) return;               // unfinished leagues keep their place in line for the next run
  const arr = await get(`/v1/league/${j.lid}/transactions/${j.w}`);
  if (scanned(state.leagues[j.lid]) && j.w >= week - 1) refreshCalls++;
  for (const t of arr || []) {
    if (t.type === "trade" && t.status === "complete") { const ts = t.status_updated || t.created || 0; if (ts > (state.leagues[j.lid].lastTrade || 0)) state.leagues[j.lid].lastTrade = ts; }
    if (t.type !== "trade" || t.status !== "complete" || seen.has(t.transaction_id)) continue;
    if ((t.status_updated || t.created || Date.now()) < OLDEST) continue;
    seen.add(t.transaction_id); newIds.add(t.transaction_id);
    const ty = (state.leagues[j.lid].shape || {}).type || 0; foundBy[ty] = (foundBy[ty] || 0) + 1;
    db.trades.push({ lid: j.lid, id: t.transaction_id, type: "trade", ts: t.status_updated || t.created || Date.now(), rids: t.roster_ids || [], adds: t.adds || {},
      picks: (t.draft_picks || []).map(p => ({ season: +p.season, round: p.round, orig: p.roster_id, to: p.owner_id, from: p.previous_owner_id })),
      ...((t.waiver_budget || []).length ? { faab: t.waiver_budget.map(b => ({ to: b.receiver, from: b.sender, amt: b.amount })) } : {}) });   // FAAB dollars in the trade (Dec 8)
  }
  state.leagues[j.lid].weeks[j.w] = 1;
  if (j.w === week) { state.leagues[j.lid].ref = Date.now(); const ty = (state.leagues[j.lid].shape || {}).type || 0; readBy[ty] = (readBy[ty] || 0) + 1; }
  db.leagues[j.lid] = state.leagues[j.lid].shape;
});
// 5) who owns each roster, so trades can be tied to people across leagues (refreshed every two weeks)
const market = read("market.json", { tx: [] });
const tradeLids = new Set(db.trades.map(t => t.lid).concat(market.tx.filter(t => t.type === "trade").map(t => t.lid)));
const OWNER_CALLS = +(process.env.CRAWL_OWNERS || 2500);
const needOwn = [...tradeLids].filter(lid => { const l = state.leagues[lid] ||= { shape: db.leagues[lid] || {}, weeks: {}, mates: true }; return !l.own || Date.now() - (l.ownAt || 0) > 14 * 864e5; }).slice(0, OWNER_CALLS);
await pool(needOwn, 10, async lid => {
  if (Date.now() > DEADLINE + 6 * 60e3) return; // owners get a few extra minutes; leftovers wait for the next run
  const rs = await get(`/v1/league/${lid}/rosters`); const own = {};
  for (const r of rs || []) if (r.owner_id) own[r.roster_id] = r.owner_id;
  state.leagues[lid].own = own; state.leagues[lid].ownAt = Date.now();
  // standing from the same call (0 = last place, 1 = first; wins, then points): the trade database's projected pick slots
  const st = (rs || []).map(r => { const s = r.settings || {}; return { rid: r.roster_id, w: (s.wins || 0) + (s.ties || 0) / 2, pf: (s.fpts || 0) + (s.fpts_decimal || 0) / 100 }; })
    .sort((a, b) => a.w - b.w || a.pf - b.pf);
  if (st.length > 1 && st.some(x => x.w || x.pf)) { const rk = {}; st.forEach((x, i) => { rk[x.rid] = +(i / (st.length - 1)).toFixed(3); }); state.leagues[lid].rank = rk; }
});
db.owners = {}; db.ranks = {}; for (const lid of tradeLids) if (state.leagues[lid]) { if (state.leagues[lid].own) db.owners[lid] = state.leagues[lid].own; if (state.leagues[lid].rank) db.ranks[lid] = state.leagues[lid].rank; }

// 5b) cleaning: discard extreme-volume accounts (clean.mjs); their trades leave the database
const seeds = new Set(Object.entries(state.users).filter(([, u]) => u.seed).map(([id]) => id));
// owner-approved accounts (CLEAN_ALLOW: usernames or user ids, comma separated): never excluded
const allow = new Set();
for (const x of (process.env.CLEAN_ALLOW || "").split(/[\s,]+/).map(s => s.trim()).filter(Boolean)) {
  if (/^\d{6,}$/.test(x)) { allow.add(x); continue; }
  try { const u = await get(`/v1/user/${encodeURIComponent(x)}`); if (u && u.user_id) allow.add(String(u.user_id)); else console.log(`approved account "${x}": no such Sleeper user`); } catch (e) { console.log(`approved account "${x}":`, e.message); }
}
const prevEx = read("excluded.json", {}), ex = decide(market.tx.concat(db.trades), db.owners, seeds, prevEx, allow);
// accounts back in (approved, or no longer matching the rules): their trades were removed while they were excluded, so
// their leagues are read again from week 1 (they go to the backfill half of the crawl)
{ const back = Object.keys(prevEx.users || {}).filter(u => !ex.users[u]); let lids = 0;
  if (back.length) { const b = new Set(back); for (const l of Object.values(state.leagues)) if (l.own && Object.values(l.own).some(u => b.has(u))) { l.weeks = {}; lids++; }
    console.log(`cleaning: ${back.length} account(s) back in; ${lids} of their leagues queued to be read again`); } }
// opt-outs (privacy policy): Sleeper user ids in the private ffu_optout table leave the database like excluded accounts,
// but without a profile row. Add one in Supabase → Table editor → ffu_optout.
if (dbOn) { try { const r = await rest("ffu_optout?select=user_id"); if (r.ok) for (const { user_id } of await r.json()) if (user_id) ex.users[String(user_id)] = { trades: 0, leagues: 0, optout: true, at: new Date().toISOString().slice(0, 10), why: "asked to be left out" }; } catch {} }
fs.writeFileSync(path.join(OUT, "excluded.json"), JSON.stringify(ex));
const isOut = t => (t.rids || []).some(r => ex.users[((db.owners[t.lid] || {})[r])]);
const before = db.trades.length; db.trades = db.trades.filter(t => !isOut(t));
const newlyOut = Object.keys(ex.users).filter(u => !(prevEx.users || {})[u]);
console.log(`cleaning: ${ex.stats.excluded} accounts excluded (rule v2: ${ex.rule.maxTrades}+ trades, ${ex.rule.perLeague}+ per league, or ${ex.rule.samePartner}+ with one partner; ${newlyOut.length} new, ${ex.stats.released} back in), ${ex.stats.optedOut} opted out, ${before - db.trades.length} of their trades removed; ${ex.stats.capped} accounts capped at ${ex.cap} trades; would catch: ${JSON.stringify(ex.stats.dist)}`);
if (dbOn) { try { console.log("archive:", (await recycle(db)).note); } catch (e) { console.log("archive: FAILED, every trade kept:", e.message); } }
db.built = Date.now();
writeGz(OUT, "trades-db.json", db);
writeGz(OUT, "crawl-state.json", state);

// 6) the FFU database: leagues and trades into Supabase (everything once, then what's new or changed)
await safely("database", async () => {
  const full = !state.dbSync, since = state.dbSync || 0;
  const lgRows = Object.entries(state.leagues).filter(([lid, l]) => tradeLids.has(lid) && (full || (l.ownAt || 0) > since || (l.ref || 0) > since))
    .map(([lid, l]) => ({ league_id: lid, season: +season, type: l.shape.type ?? null, teams: l.shape.teams ?? null, qbs: l.shape.qbs ?? null, ppr: l.shape.ppr ?? null, tep: l.shape.tep ?? null, pass_td: l.shape.passTd ?? null,
      owners: l.own || null, owners_at: l.ownAt ? new Date(l.ownAt).toISOString() : null, updated_at: new Date().toISOString() }));
  // only trades inside the database's window (db-trim.mjs); older ones live in the store files only
  const keepFrom = tradeCutoff();
  const trRows = db.trades.filter(t => t.ts >= keepFrom && (full || newIds.has(t.id) || (state.leagues[t.lid] && (state.leagues[t.lid].ownAt || 0) > since)))
    .map(t => { const own = (state.leagues[t.lid] || {}).own || {}; return { id: t.id, league_id: t.lid, season: +season, ts: new Date(t.ts).toISOString(), rids: t.rids, owners: t.rids.map(r => own[r] || null), adds: t.adds, picks: t.picks }; });
  const a = await upsert("ffu_leagues", lgRows, { onConflict: "league_id" }), b = await upsert("ffu_trades", trRows, { onConflict: "id" });
  // anything already stored from an account excluded since: delete it (owners overlap the excluded list)
  const purge = full ? [] : newlyOut; for (let i = 0; i < purge.length; i += 50) await remove("ffu_trades", `owners=ov.{${purge.slice(i, i + 50).join(",")}}`);
  state.dbSync = Date.now(); writeGz(OUT, "crawl-state.json", state);
  return `${a} leagues, ${b} trades upserted${full ? " (first full load)" : ""}${purge.length ? `; trades of ${purge.length} newly excluded accounts deleted` : ""}`;
});
// 7) keep the database inside the free tier: newest trades only (the store files keep everything)
await safely("database trim", () => trim());
const users = Object.keys(state.users).length, crawled = Object.values(state.users).filter(u => u.at).length;
const kinds = o => ["dynasty", "keeper", "redraft"].map((k, i) => `${k} ${o[[2, 1, 0][i]] || 0}`).join(", ");
console.log(`crawl: leagues read this run (${kinds(readBy)}); ${refreshCalls} refresh calls of ${jobs.length ? Math.round(REFRESH_SHARE * 100) : 0}% share; new trades (${kinds(foundBy)}); failed calls ${failed}${failed ? ` ${JSON.stringify(failBy)}` : ""}; final gap ${GAP_MS} ms`);
console.log(`crawl: ${calls} API calls${late() ? " (time budget reached)" : ""}; ${Object.keys(state.leagues).length} leagues known; ${crawled}/${users} users crawled; trades-db ${db.trades.length} trades from ${Object.keys(db.leagues).length} leagues; owners for ${Object.keys(db.owners).length} leagues`);
