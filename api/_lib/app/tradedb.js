// GET /api/app/tradedb?f=values     every player's and pick's FFU value per format: the FFU Index with the FFU rankings' calls
// GET /api/app/tradedb              the trade database page's front matter: counts, most traded, movers, names
// GET /api/app/tradedb?a=<asset>    one asset's trades (90 days, newest first, up to 400) and its summary per shape
// Asset: a Sleeper player id, a team defense ("KC"), or a pick "K2027-1". Files come from backend/tradedb.mjs;
// one 64th of the database is read per cache miss and the edge keeps each answer 30 minutes.
// No league ids, trade ids or user ids are in the files.
const { appEndpoint, storeJSON } = require("../ffu.js");
const { withCalls } = require("../../../rankings-math.js");
const SHARDS = 64;
const shardOf = key => { let h = 0x811c9dc5; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h % SHARDS; };   // same as backend/tradedb.mjs
const OK = /^(\d{1,9}|[A-Z]{2,3}|K20\d\d-[1-7])$/;
const CACHE = { "Cache-Control": "public, max-age=300, s-maxage=1800, stale-while-revalidate=86400" };
module.exports = appEndpoint(async (req, out) => {
  if ((req.query || {}).f === "values") {
    const [v, feed] = await Promise.all([storeJSON("tradedb/values.json", 10 * 60e3).catch(() => null), storeJSON("rankings/public.json", 60e3).catch(() => null)]);
    if (!v) return out(200, null, { "Cache-Control": "no-store" });
    // positions are only needed when a whole position has a call
    const pos = feed && ["sf", "oneqb"].some(s => Object.keys((feed[s] || {}).pos || {}).length) ? ((await storeJSON("tradedb/names.json").catch(() => null)) || {}).p || {} : {};
    const posOf = id => (pos[id] || [])[1];
    return out(200, feed ? { ...v, calls: feed.v, sf: withCalls(v.sf, "sf", feed, posOf), oneqb: withCalls(v.oneqb, "oneqb", feed, posOf) } : v, { "Cache-Control": "public, max-age=120, s-maxage=300, stale-while-revalidate=300" });
  }
  const a = String((req.query || {}).a || "");
  if (!a) { const m = await storeJSON("tradedb/meta.json", 10 * 60e3).catch(() => null); return out(200, m, m ? CACHE : { "Cache-Control": "no-store" }); }   // not built yet: don't let the edge keep "null"
  if (!OK.test(a)) return out(400, { error: "Bad asset." });
  const s = await storeJSON(`tradedb/s/${String(shardOf(a)).padStart(2, "0")}.json.gz`, 10 * 60e3).catch(() => null);
  const e = s && s.a[a];
  out(200, { built: s ? s.built : null, a, s: e ? e.s : null, t: e ? e.t.map(i => s.t[i]) : [] }, s ? CACHE : { "Cache-Control": "no-store" });
});
module.exports.shardOf = shardOf;
