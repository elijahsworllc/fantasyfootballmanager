// GET /api/app/index: the calibrated FFU values (backend/calibrate.mjs) for the Trade Optimizer, on the same scale as
// every other screen. Until the first night they exist, the raw FFU Index.
// Only the value maps are sent; the scorecard stays private.
const { appEndpoint, storeJSON } = require("../ffu.js");
module.exports = appEndpoint(async (req, out) => {
  const x = await storeJSON("ffu-cal.json").catch(e => { if (e.status === 404) return storeJSON("ffu-index.json"); throw e; });
  out(200, x ? { built: x.built, sf: x.sf || {}, oneqb: x.oneqb || {} } : null, { "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" });
});
