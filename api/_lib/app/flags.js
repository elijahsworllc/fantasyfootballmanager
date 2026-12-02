// POST /api/app/flags: the engine log (src/signals.js), back end only. Self-check flags, the first moves shown
// ("rec-buy" / "rec-sell") and the market labels earned ("label"). No names or user ids: league id, roster ids,
// player ids and the numbers behind each call. One row per day, league, kind and player. Graded nightly by
// backend/engine-outcomes.mjs, reported weekly by backend/audit.mjs.
const { appEndpoint, readBody, sb, okId } = require("../ffu.js");
const KINDS = new Set(["direction", "dip", "run", "cheap", "rich", "injured", "value", "close", "rec-buy", "rec-sell", "label"]);
const small = (o, max = 400) => { if (o == null || typeof o !== "object") return null; const s = JSON.stringify(o); return s.length <= max ? o : null; };
const num = (v, lo, hi) => Number.isFinite(+v) && +v >= lo && +v <= hi ? Math.round(+v) : null;
module.exports = appEndpoint(async (req, out) => {
  const b = await readBody(req);
  if (!okId(b.lid) || !Array.isArray(b.flags)) return out(400, { error: "lid and flags required" });
  const day = new Date().toISOString().slice(0, 10), shape = b.shape === "sf" ? "sf" : "oneqb";
  const rows = b.flags.slice(0, 12).filter(f => f && KINDS.has(f.k) && (f.pid == null || okId(f.pid))).map(f => ({
    day, lid: String(b.lid), k: f.k, pid: f.pid ? String(f.pid) : "", season: num(b.season, 2000, 2100), week: num(b.week, 0, 25),
    shape, league_type: num(b.type, 0, 3), team: small(b.team), x: small(f.x, f.k.startsWith("rec-") ? 2000 : 400), v: String(b.v || "").slice(0, 12) }));
  if (!rows.length) return out(400, { error: "no valid flags" });
  try { await sb("/rest/v1/ffu_flags?on_conflict=day,lid,k,pid", { method: "POST", body: rows, prefer: "resolution=ignore-duplicates,return=minimal" }); }
  catch (e) { return out(503, { error: "flag log unavailable" }); }   // table not created yet: the app carries on
  out(202, { ok: true, n: rows.length });
}, { methods: ["POST"] });
