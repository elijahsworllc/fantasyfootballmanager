// GET /api/app/rookies: the next rookie class (grades, college numbers, news), refreshed nightly by backend/rookies.mjs
const { appEndpoint, storeJSON } = require("../ffu.js");
module.exports = appEndpoint(async (req, out) => out(200, await storeJSON("rookies.json"), { "Cache-Control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" }));
