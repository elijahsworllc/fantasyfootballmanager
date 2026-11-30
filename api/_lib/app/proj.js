// GET /api/app/proj?season=2026&week=14: market projections for one week (backend/market-proj.mjs).
// Built hourly by the price recorder into the public `history` branch; served here so the app has one origin
// and the edge caches it. Prices are public data, so nothing private passes through.
const { appEndpoint } = require("../ffu.js");
const REPO = process.env.HISTORY_REPO || "elijahsworllc/fantasyfootballmanager";
module.exports = appEndpoint(async (req, out) => {
  const q = req.query || {}, season = String(q.season || ""), week = String(q.week || "");
  // ?card=1: the running scorecard (market vs Sleeper vs what happened)
  const file = q.card ? "scorecard.json" : /^20\d\d$/.test(season) && /^([1-9]|1\d|2[0-2])$/.test(week) ? `${season}-w${week}.json` : null;
  if (!file) return out(400, { error: "season and week required" });
  const r = await fetch(`https://raw.githubusercontent.com/${REPO}/history/proj/${file}`, { headers: { "user-agent": "ffu-app" } });
  if (r.status === 404) return out(200, null, { "Cache-Control": "public, max-age=120, s-maxage=300" });
  if (!r.ok) return out(502, { error: "projections unavailable" });
  out(200, await r.json(), { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" });
});
