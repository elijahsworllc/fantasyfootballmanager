// GET /api/app/ranks: the FFU calls in force (backend: the Rankings Desk, /admin): a factor per player or position,
// the reason shown to users, and tier floors. Published files only; the draft never leaves the desk.
// Short cache, so a publish reaches everyone within about five minutes. Nothing published yet = null = no change.
const { appEndpoint, storeJSON } = require("../ffu.js");
module.exports = appEndpoint(async (req, out) => {
  const x = await storeJSON("rankings/public.json", 60e3).catch(e => { if (e.status === 404) return null; throw e; });
  out(200, x, { "Cache-Control": "public, max-age=120, s-maxage=180, stale-while-revalidate=60" });
});
