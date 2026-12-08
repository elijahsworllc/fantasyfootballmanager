// GET /api/app/scout?u=<sleeperUserId>: one manager's FFU-database view for the Leaguemate Report.
// profile: the nightly trade profile (each trade priced on its own day); trades: their latest 25 trades in every league
// we've crawled, with the format of each league so the app can price them. Opted-out accounts get {optout:true} only.
// Three small reads per cache miss; the edge keeps each answer 30 minutes.
// A table that doesn't exist yet (Supabase answers 404) is skipped and named in `missing`, so one absent table can't take
// the whole lookup down. ffu_optout missing means nobody can have opted out yet; any other error on it still fails closed.
const { appEndpoint, sb, storeJSON } = require("../ffu.js");
const CACHE = { "Cache-Control": "public, max-age=600, s-maxage=1800, stale-while-revalidate=21600" };
module.exports = appEndpoint(async (req, out) => {
  const u = String((req.query || {}).u || "");
  if (!/^\d{5,25}$/.test(u)) return out(400, { error: "u=<Sleeper user id> required" });
  const missing = [];
  const read = (table, q, empty) => sb(`/rest/v1/${table}?${q}`).catch(e => { if (/database 404/.test(e.message || "")) { missing.push(table); return empty; } throw e; });
  const [opt] = await read("ffu_optout", `select=user_id&user_id=eq.${u}`, []);
  if (opt) return out(200, { optout: true }, CACHE);
  const [[m], rows, meta] = await Promise.all([
    read("ffu_managers", `select=season,trades,profile,updated_at&user_id=eq.${u}`, []),
    read("ffu_trades", `select=id,league_id,season,ts,rids,owners,adds,picks&owners=cs.%7B${u}%7D&order=ts.desc&limit=25`, []),
    storeJSON("managers-meta.json").catch(() => ({}))
  ]);
  const p = (m && m.profile) || {}, excluded = p.excluded ? [p.excluded.trades, p.excluded.leagues] : null;
  const profile = m && !p.excluded ? { n: m.trades, trades: m.trades, season: m.season, lastDay: p.lastDay, leagues: p.leagues, partners: p.partners, pricing: p.pricing ?? null,
    pricedN: p.pricedN || 0, buy: p.buy || null, sell: p.sell || null, buyPricing: p.buyPricing || null, updated: m.updated_at } : null;
  const trades = excluded ? [] : (rows || []).filter(t => Array.isArray(t.rids) && t.rids.length === 2);
  const lids = [...new Set(trades.map(t => t.league_id))], leagues = {};
  if (lids.length) for (const l of await read("ffu_leagues", `select=league_id,type,teams,qbs,ppr,tep&league_id=in.(${lids.map(encodeURIComponent).join(",")})`, [])) leagues[l.league_id] = { type: l.type, teams: l.teams, qbs: l.qbs, ppr: l.ppr, tep: l.tep };
  out(200, { optout: false, profile, excluded, cats: meta.cats || ["QB", "RB", "WR", "TE", "Picks"], trades, leagues, built: meta.built || null, ...(missing.length ? { missing } : {}) }, CACHE);
});
