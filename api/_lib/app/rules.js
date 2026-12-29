// /api/app/rules: league rule books shared from the Commissioner section (src/commish.js), shown at /rules/<name>-<id> (rules.html).
//   GET  ?id=<id>                                  the page, for anyone with the link
//   POST {op:"share", lid, page}                   put it up, or update it (FFU sign-in token required)
//   POST {op:"stop", lid}                          take it down
// The id is made from the FFU account and the Sleeper league, so a page keeps its link for good and only the account that
// shared it can change it. Kept in the private store as rules/<id>.json. Plain text only: rules.html never renders it as HTML.
const crypto = require("node:crypto");
const { appEndpoint, readBody, storeJSON, storePut } = require("../ffu.js");
const SB_URL = process.env.SUPABASE_URL || "https://uxqevvuqibqvypwpccjz.supabase.co";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const NO = { "Cache-Control": "no-store" };
const idFor = (uid, lid) => BigInt("0x" + crypto.createHmac("sha256", KEY).update(`ffu-rules:${uid}:${lid}`).digest("hex").slice(0, 26)).toString(36).padStart(16, "0").slice(-16);
const text = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, n);
const pairs = (v, max, a, b) => (Array.isArray(v) ? v : []).slice(0, max).map(r => Array.isArray(r) ? [text(r[0], a), text(r[1], b)] : ["", ""]).filter(r => r[0] && r[1]);
function clean(p) {
  p = p && typeof p === "object" ? p : {};
  const year = Math.round(+p.year), av = String(p.av || "");
  return { league: text(p.league, 80), year: year >= 2020 && year <= 2100 ? year : new Date().getFullYear(), av: /^https:\/\/sleepercdn\.com\/avatars\/thumbs\/[A-Za-z0-9]+$/.test(av) ? av : "",
    dates: pairs(p.dates, 6, 40, 10).filter(r => /^\d{4}-\d\d-\d\d$/.test(r[1])), house: pairs(p.house, 60, 80, 1500), sleeper: pairs(p.sleeper, 12, 40, 600) };
}
async function account(req) {
  const tok = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${tok}` } });
  if (!r.ok) return null;
  const u = await r.json(); return u && u.id ? String(u.id) : null;
}
module.exports = appEndpoint(async (req, out) => {
  if (req.method === "GET") {
    const id = String((req.query || {}).id || "");
    if (!/^[a-z0-9]{16}$/.test(id)) return out(404, { error: "Not found" }, NO);
    let p; try { p = await storeJSON(`rules/${id}.json`, 20e3); } catch (e) { if (e.status === 404) return out(404, { error: "Not found" }, NO); throw e; }
    if (!p || p.off) return out(404, { error: "Not found" }, NO);
    return out(200, p, NO);
  }
  const b = await readBody(req), lid = String(b.lid || "");
  if (!/^\d{6,24}$/.test(lid)) return out(400, { error: "Which league?" }, NO);
  const uid = await account(req); if (!uid) return out(401, { error: "Sign in to FFU to share a page." }, NO);
  const id = idFor(uid, lid);
  if (b.op === "stop") { await storePut(`rules/${id}.json`, { off: true, at: new Date().toISOString() }); return out(200, { ok: true, id }, NO); }
  if (b.op !== "share") return out(400, { error: "Unknown op." }, NO);
  const page = clean(b.page); if (!page.league || !page.house.length) return out(400, { error: "The rule book is empty." }, NO);
  const lg = await fetch(`https://api.sleeper.app/v1/league/${lid}`).then(r => r.ok ? r.json() : null).catch(() => undefined);   // only for leagues that exist
  if (lg === null) return out(400, { error: "Sleeper doesn't have this league." }, NO);
  await storePut(`rules/${id}.json`, { ...page, at: new Date().toISOString() });
  return out(200, { ok: true, id }, NO);
}, { methods: ["GET", "POST"] });
