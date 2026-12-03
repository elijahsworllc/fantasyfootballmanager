// GET /api/app/proj?season=2026&week=14: market projections for one week (backend/market-proj.mjs).
// Built hourly by the price recorder into the private store (history/proj/, backend/history.mjs) and served here,
// cached at the edge. Only the derived projections leave the store, never the raw price history.
const { appEndpoint, storeJSON } = require("../ffu.js");
module.exports = appEndpoint(async (req, out) => {
  const q = req.query || {}, season = String(q.season || ""), week = String(q.week || "");
  // ?card=1: the running scorecard (market vs Sleeper vs what happened)
  const file = q.card ? "scorecard.json" : /^20\d\d$/.test(season) && /^([1-9]|1\d|2[0-2])$/.test(week) ? `${season}-w${week}.json` : null;
  if (!file) return out(400, { error: "season and week required" });
  let data;
  try { data = await storeJSON(`history/proj/${file}`, 5 * 60e3); }
  catch (e) { if (e.status === 404) return out(200, null, { "Cache-Control": "public, max-age=120, s-maxage=300" }); throw e; }
  out(200, data, { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" });
});
