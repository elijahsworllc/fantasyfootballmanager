// /api/app/<name>: one function for every private app endpoint, so the deployment stays within the
// Hobby plan's 12-function limit. Each handler lives in api/_lib/app/ (underscore folders don't deploy).
const H = {
  dp: require("../_lib/app/dp.js"),            // GET  expert second-opinion values
  index: require("../_lib/app/index.js"),      // GET  FFU Index value maps
  inhouse: require("../_lib/app/inhouse.js"),  // GET  in-house value factors
  managers: require("../_lib/app/managers.js"),// POST league-mate trade profiles
  market: require("../_lib/app/market.js"),    // GET  nightly transaction cache
  proj: require("../_lib/app/proj.js"),        // GET  market projections for a week (private store)
  pulse: require("../_lib/app/pulse.js"),      // GET  trades in the last 24 hours, 7-day trade counts
  rookies: require("../_lib/app/rookies.js"),  // GET  the next rookie class for Off Season
  scout: require("../_lib/app/scout.js"),      // GET  one manager for the Leaguemate Report (profile + latest trades)
  signals: require("../_lib/app/signals.js"),  // GET  market signals per player (Index trend, recent trade comps)
  tradedb: require("../_lib/app/tradedb.js"),  // GET  the public trade database page (counts, most traded, one asset's trades)
  flags: require("../_lib/app/flags.js"),      // POST self-check flags for the weekly audit
  report: require("../_lib/app/report.js"),    // GET  the weekly audit as a page (owner link from the phone alert)
  waitlist: require("../_lib/app/waitlist.js"),// POST join the launch waitlist
  studio: require("../_lib/app/studio.js"),    // GET/POST the outreach Studio (owner only)
  desk: require("../_lib/app/desk.js"),        // GET/POST the Rankings Desk (owner only)
  ranks: require("../_lib/app/ranks.js"),      // GET  the FFU calls and tier floors in force
  go: require("../_lib/app/go.js"),            // GET  /discord invite and the Bluesky domain-handle DID
  ref: require("../_lib/app/ref.js"),          // POST count a visit from a tagged social link
  rules: require("../_lib/app/rules.js")       // GET/POST a league's shared rule book (/rules/<id>)
};
module.exports = (req, res) => {
  const h = H[String((req.query || {}).name || "")];
  if (h) return h(req, res);
  res.statusCode = 404; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ error: "Not found" }));
};
