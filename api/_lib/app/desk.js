// /api/app/desk: the owner's Rankings Desk (admin.html). Same sign-in rule as the Studio (STUDIO_ADMINS).
// GET                                  the board, the draft, what's live, the change log and past versions
// POST {op:"save", rev, draft}         save the draft (rev guards against two open tabs overwriting each other)
// POST {op:"publish", rev, note?}      check the draft, sign new calls with today's values, make it live
// POST {op:"revert", v}                make an earlier version the draft again (nothing changes for users until publish)
// The rules are in /rankings-math.js. Files live in the private store under rankings/, outside the store's manifest
// (like history/ and backups/), so the nightly pull and push never touch them:
//   draft.json · live.json (full state) · public.json (what the app downloads) · log.json (closed calls, version list) · v/<n>.json
const R = require("../../../rankings-math.js");
const { send, readBody, storeJSON, storePut } = require("../ffu.js");
const { who } = require("./studio.js");
const NO = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Access-Control-Allow-Origin": "https://fantasyfootballuniverse.com", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST" };
const EMPTY = { calls: [], dials: { sf: {}, oneqb: {} }, tiers: { sf: {}, oneqb: {} }, reviewed: {} };
// a file that isn't there yet is its empty value; any other read error stops the request, so a bad read is never saved over good data
const file = (n, d) => storeJSON(`rankings/${n}`, 0, { strict: true }).catch(e => { if (e.status === 404) return d; throw e; });

async function board() {
  const get = (n, need) => storeJSON(n, 10 * 60e3).catch(e => { if (need) throw e; return null; });
  const [values, inhouse, signals, dp, names, news] = await Promise.all([get("ffu-values.json", true), get("inhouse.json", true), get("market-signals.json"), get("dp.json"), get("tradedb/names.json"), get("desk-news.json")]);
  return { ...R.buildBoard({ values, inhouse, signals, dp, names, news }), day: values.day };
}
// keep only known fields, in range: nothing else from the browser reaches the store
function clean(d, B) {
  d = d && typeof d === "object" ? d : {}; const num = Number.isFinite, str = (s, n) => String(s || "").trim().slice(0, n), seen = new Set();
  const stamp = x => ({ ...(R.isDay(x.at) ? { at: x.at } : {}) });
  const pair = o => { const r = {}; for (const sh of R.SHAPES) if (o && num(o[sh]) && o[sh] > 0) r[sh] = o[sh]; return r; };
  const calls = (Array.isArray(d.calls) ? d.calls : []).filter(c => c && B.rows[c.id] && num(c.f) && c.f > 0 && !seen.has(c.id) && seen.add(c.id)).slice(0, 400).map(c => ({ id: String(c.id),
    f: Math.round(c.f * 1e4) / 1e4, scope: ["all", "sf", "oneqb"].includes(c.scope) ? c.scope : "all", why: str(c.why, R.RULES.maxWhy), basis: R.BASIS[c.basis] ? c.basis : "", review: R.isDay(c.review) ? c.review : "", ...stamp(c), from: pair(c.from), mid: pair(c.mid),
    ...(str(c.note, R.RULES.maxNote) ? { note: str(c.note, R.RULES.maxNote) } : {}), ...(c.mine === true ? { mine: true } : {}), ...(R.BY[c.by] ? { by: c.by } : {}) }));   // private: the note, whether the owner wrote it himself, and what the size was based on
  const dials = {}, tiers = {};
  for (const sh of R.SHAPES) { dials[sh] = {}; tiers[sh] = {};
    for (const p of R.POS) { const x = ((d.dials || {})[sh] || {})[p]; if (x && num(x.f) && Math.abs(x.f - 1) >= .002) dials[sh][p] = { f: Math.round(x.f * 1000) / 1000, why: str(x.why, R.RULES.maxWhy), basis: R.BASIS[x.basis] ? x.basis : "", review: R.isDay(x.review) ? x.review : "", ...stamp(x) }; }
    for (const p of ["ALL", "QB", "RB", "WR", "TE"]) { const t = ((d.tiers || {})[sh] || {})[p]; if (!t || !Array.isArray(t.floors)) continue;
      const f = [...new Set(t.floors.filter(x => num(x) && x > 0).map(Math.round))].sort((a, b) => b - a).slice(0, R.RULES.tierMax - 1); if (f.length) tiers[sh][p] = { floors: f, mid: num(t.mid) && t.mid > 0 ? t.mid : B.mid[sh] }; } }
  const reviewed = {}; for (const [id, x] of Object.entries(d.reviewed || {}).slice(0, 1000)) if (B.rows[id] && x && R.isDay(x.day)) reviewed[id] = { day: x.day, b: num(x.b) ? x.b : null };
  return { calls, dials, tiers, reviewed };
}
const same = (a, b) => a && b && Math.abs(a.f - b.f) < .00005 && (a.scope || "all") === (b.scope || "all");

module.exports = async (req, res) => {
  const out = (st, body) => send(res, st, body, NO);
  if (req.method === "OPTIONS") return out(204, {});
  try {
    const me = await who(req);
    if (me === null) return out(401, { error: "Sign in with your FFU account." });
    if (me === false) return out(403, { error: "This account can't open the Rankings Desk." });
    if (!["GET", "POST"].includes(req.method)) return out(405, { error: "GET or POST" });
    const today = R.dayOf(Date.now());
    const [B, live, log, draft0] = await Promise.all([board(), file("live.json", { v: 0, ...EMPTY }), file("log.json", { closed: [], versions: [] }), file("draft.json", null)]);
    const draft = draft0 || { rev: 0, ...EMPTY, calls: live.calls, dials: live.dials, tiers: live.tiers };
    if (req.method === "GET") return out(200, { me, today, board: B, draft, live, log, score: R.scorecard(live, log.closed, B, today), calibration: await storeJSON("calibration.json", 10 * 60e3).catch(() => null) });

    const b = await readBody(req);
    if (b.op === "revert") {
      if (!Number.isInteger(b.v) || b.v < 1) return out(400, { error: "Bad version." });
      const old = await file(`v/${b.v}.json`, null); if (!old) return out(404, { error: "That version isn't in the store." });
      const next = { rev: draft.rev + 1, ...clean({ ...old, reviewed: draft.reviewed }, B) };
      await storePut("rankings/draft.json", next); return out(200, { ok: true, draft: next });
    }
    if (!["save", "publish"].includes(b.op)) return out(400, { error: "Unknown op." });
    if (b.rev !== draft.rev) return out(409, { error: "The draft changed in another tab. Reload to see it." });
    if (b.op === "save") { const next = { rev: draft.rev + 1, ...clean(b.draft, B) }; await storePut("rankings/draft.json", next); return out(200, { ok: true, rev: next.rev }); }

    const D = clean(draft, B), bad = R.problems(D, today);
    if (bad.length) return out(422, { error: `${bad.length} thing${bad.length === 1 ? "" : "s"} to fix before publishing.`, problems: bad });
    // a new or resized call is signed with today's base, the mark it is graded against; a renewed one keeps its first mark
    const was = Object.fromEntries((live.calls || []).map(c => [c.id, c]));
    for (const c of D.calls) { const o = was[c.id]; if (same(o, c)) { c.at = o.at; c.from = o.from; c.mid = o.mid; } else { c.at = today; c.from = { ...B.rows[c.id].b }; c.mid = { ...B.mid }; } }
    for (const sh of R.SHAPES) for (const [p, d] of Object.entries(D.dials[sh])) { const o = ((live.dials || {})[sh] || {})[p]; d.at = same(o, d) ? o.at : today; }
    const v = (live.v || 0) + 1, at = new Date().toISOString(), now = Object.fromEntries(D.calls.map(c => [c.id, c]));
    const closed = (live.calls || []).filter(c => !same(c, now[c.id])).map(c => ({ ...c, closed: today, name: (B.rows[c.id] || {}).name || c.id, how: now[c.id] ? "resized" : "removed", grade: R.grade(c, B, today) }));
    const next = { v, at, by: me, calls: D.calls, dials: D.dials, tiers: D.tiers };
    const added = D.calls.filter(c => !was[c.id]).length, changed = closed.filter(c => c.how === "resized").length, removed = closed.length - changed;
    const L = { closed: closed.concat(log.closed || []).slice(0, 2000), versions: [{ v, at, by: me, note: String(b.note || "").trim().slice(0, 240), calls: D.calls.length, added, changed, removed }].concat(log.versions || []).slice(0, 500) };
    // the numbered copy goes first and the app's file last: a failure part-way leaves users on the previous version
    await storePut(`rankings/v/${v}.json`, next); await storePut("rankings/live.json", next); await storePut("rankings/log.json", L);
    await storePut("rankings/public.json", R.publicFeed(next, B, today));
    const nd = { rev: draft.rev + 1, ...D }; await storePut("rankings/draft.json", nd);
    return out(200, { ok: true, v, draft: nd, live: next, log: L, score: R.scorecard(next, L.closed, B, today) });
  } catch (e) { return out(e.status || 500, { error: e.status ? e.message : "Something went wrong." }); }
};
module.exports.clean = clean;
