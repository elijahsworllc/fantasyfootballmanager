// GET /api/app/signals: market signals per player for the app's labels and offer checks (backend/market-signals.mjs).
// Only the per-player rows are sent; the outlier lists stay private for the weekly audit.
const { appEndpoint, storeJSON } = require("../ffu.js");
module.exports = appEndpoint(async (req, out) => {
  const x = await storeJSON("market-signals.json").catch(() => null);
  out(200, x ? { built: x.built, cols: ["idx", "idxTrend", "n30", "comps", "compsN", "vsMkt"], sf: x.sf || {}, oneqb: x.oneqb || {} } : null, { "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" });
});
