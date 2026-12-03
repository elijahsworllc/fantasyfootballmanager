// /api/push?op=…  Game-day alerts as phone notifications (Web Push to the installed app).
//   key          GET   the public key the browser subscribes with
//   subscribe    POST  {sub, user_id, username}  save this device (a re-subscribe updates it)
//   unsubscribe  POST  {endpoint}                forget this device
//   test         POST  {endpoint}                send a test notification to this device
//   run          POST  (Supabase pg_cron, every 3 minutes, x-cron-secret)  check and send
// What "run" sends, only inside game windows (from 4 hours before a kickoff until it starts):
//   - a starter newly ruled Out / Doubtful / IR (or similar) whose game hasn't started: right away;
//   - about 2 hours before each kickoff slot: one heads-up listing that slot's questionable or out starters.
// Each device's first check only records the current tags, so turning alerts on never floods anyone.
// Stored per device (private table push_subs, service key only): the browser subscription, the Sleeper user
// id and username, the last tags seen, what was sent, and a short-lived copy of the user's starters.
const { sb, cfgGet, vapid, sendPush } = require("./_lib/push.js");
const SLP = "https://api.sleeper.app";
const ORIGINS = new Set(["https://fantasyfootballuniverse.com", "https://www.fantasyfootballuniverse.com", "https://elijahsworllc.github.io", "http://localhost:8765"]);
const BAD = new Set(["Out", "Doubtful", "IR", "PUP", "Sus", "NA", "DNR", "COV"]);
const ESPN_FIX = { WSH: "WAS", JAC: "JAX", LA: "LAR" };

function send(res, status, body, origin) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (origin && ORIGINS.has(origin)) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); res.setHeader("Access-Control-Allow-Headers", "content-type"); }
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = []; for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { return {}; }
}
const getJSON = async (url, tries = 2) => { for (let i = 0; ; i++) { try { const r = await fetch(url, { headers: { "user-agent": "ffu-alerts" } }); if (!r.ok) throw new Error(`${r.status} ${url}`); return await r.json(); } catch (e) { if (i >= tries) throw e; await new Promise(z => setTimeout(z, 400 * (i + 1))); } } };
async function pool(items, n, fn) { const out = new Array(items.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch (e) { out[k] = null; } } })); return out; }
const validSub = s => s && typeof s.endpoint === "string" && /^https:\/\//.test(s.endpoint) && s.keys && typeof s.keys.p256dh === "string" && typeof s.keys.auth === "string" && s.endpoint.length < 1000;
const nyTime = ts => new Date(ts).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
const nyDay = ts => new Date(ts).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" });

module.exports = async (req, res) => {
  const origin = req.headers.origin || "";
  const op = String((req.query && req.query.op) || new URL(req.url, "http://x").searchParams.get("op") || "");
  if (req.method === "OPTIONS") return send(res, 204, {}, origin);
  try {
    if (op === "key") { const V = await vapid(); return send(res, 200, { key: V.pub }, origin); }
    if (op === "run") {
      const secret = await cfgGet("cron_secret");
      if (!secret || req.headers["x-cron-secret"] !== secret) return send(res, 401, { error: "Not allowed." });
      return send(res, 200, await run());
    }
    if (req.method !== "POST") return send(res, 405, { error: "POST only" }, origin);
    if (origin && !ORIGINS.has(origin)) return send(res, 403, { error: "Not allowed." }, origin);
    const b = await readBody(req);
    if (op === "subscribe") {
      if (!validSub(b.sub) || !/^\d{1,24}$/.test(String(b.user_id || ""))) return send(res, 400, { error: "Missing subscription or Sleeper user." }, origin);
      await sb("push_subs", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal",
        body: { endpoint: b.sub.endpoint, sub: { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, sleeper_user_id: String(b.user_id), username: String(b.username || "").slice(0, 40), last: null, rosters: null, rosters_at: null, fails: 0, updated_at: new Date().toISOString() } });
      return send(res, 200, { ok: true }, origin);
    }
    if (op === "unsubscribe") { if (typeof b.endpoint !== "string") return send(res, 400, { error: "Missing endpoint." }, origin); await sb(`push_subs?endpoint=eq.${encodeURIComponent(b.endpoint)}`, { method: "DELETE", prefer: "return=minimal" }); return send(res, 200, { ok: true }, origin); }
    if (op === "test") {
      const rows = typeof b.endpoint === "string" ? await sb(`push_subs?endpoint=eq.${encodeURIComponent(b.endpoint)}&select=sub`) : [];
      if (!rows || !rows[0]) return send(res, 404, { error: "This device isn't signed up for alerts yet." }, origin);
      const st = await sendPush(rows[0].sub, { title: "FFU alerts are on", body: "You'll hear from us when one of your starters is ruled out, and before each kickoff window.", url: "/?go=injuries", tag: "ffu-test" }, { ttl: 600 });
      return send(res, st >= 200 && st < 300 ? 200 : 502, { ok: st >= 200 && st < 300, status: st }, origin);
    }
    return send(res, 400, { error: "Unknown op." }, origin);
  } catch (e) { return send(res, 500, { error: "Something went wrong.", detail: String(e.message || e).slice(0, 200) }, origin); }
};

/* ---------- the scheduled check ---------- */
async function kickoffs() {
  const j = await getJSON("https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard");
  const byTeam = {};
  for (const ev of j.events || []) { const comp = ev.competitions && ev.competitions[0]; if (!comp) continue; const ts = Date.parse(ev.date);
    for (const c of comp.competitors || []) { const a = c.team && c.team.abbreviation; if (a) byTeam[ESPN_FIX[a] || a] = ts; } }
  return byTeam;
}
async function starters(userId, st, get = getJSON) {
  const lgs = (await get(`${SLP}/v1/user/${userId}/leagues/nfl/${st.season}`)) || [];
  const live = lgs.filter(l => l.status === "in_season" && !(l.settings && l.settings.best_ball));
  const out = await pool(live, 8, async l => {
    const rs = await get(`${SLP}/v1/league/${l.league_id}/rosters`);
    const me = (rs || []).find(r => r.owner_id === userId || (r.co_owners || []).includes(userId));
    return me ? { lid: l.league_id, name: l.name, starters: (me.starters || []).filter(p => p && p !== "0") } : null;
  });
  return { week: st.week, season: st.season, leagues: out.filter(Boolean) };
}
async function run() {
  const now = Date.now(), byTeam = await kickoffs();
  const ahead = Object.values(byTeam).filter(ts => ts > now && ts - now < 4 * 36e5);
  if (!ahead.length) return { ok: true, window: false };
  const subs = (await sb("push_subs?select=endpoint,sub,sleeper_user_id,last,sent,rosters,rosters_at,fails")) || [];
  if (!subs.length) return { ok: true, window: true, subs: 0 };
  // one read of Sleeper's injury tags for everyone
  const st = await getJSON(`${SLP}/v1/state/nfl`);
  const pos = ["QB", "RB", "WR", "TE", "K", "DEF"].map(p => "position%5B%5D=" + p).join("&");
  const proj = await getJSON(`${SLP}/projections/nfl/${st.season}/${st.week}?season_type=regular&${pos}`);
  const P = {}; for (const e of proj || []) if (e.player) P[e.player_id] = { st: e.player.injury_status || null, part: e.player.injury_body_part || "", team: e.player.team || e.team, name: e.player.first_name ? `${e.player.first_name} ${e.player.last_name}` : e.player_id, pos: e.player.position };
  const slots = [...new Set(ahead)].filter(ts => ts - now <= 125 * 6e4 && ts - now > 95 * 6e4);
  let sent = 0, gone = 0;
  // the starters cache: users are refreshed in batches so one run stays well inside the time limit (and Sleeper's
  // rate limit). Stalest first, so with more than a batch of devices nobody's starters go stale for good.
  // League rosters are read once per run and shared by every device in that league (league-mates who all use FFU
  // cost one read, not one each). The budget is Sleeper calls, not devices, to stay well under Sleeper's
  // ~1,000 calls a minute: a fixed 25 devices a run meant a new device could wait hours for its first check.
  let refreshed = 0, calls = 0;
  const BUDGET = 400, t0 = Date.now(), seen = new Map();
  const get = url => { if (!seen.has(url)) { calls++; seen.set(url, getJSON(url).catch(e => { seen.delete(url); throw e; })); } return seen.get(url); };
  const age = s => s.rosters && s.rosters_at ? now - Date.parse(s.rosters_at) : Infinity;
  subs.sort((a, b) => age(b) - age(a));
  await pool(subs, 4, async s => {
    let R = s.rosters;
    if ((!R || age(s) > 20 * 6e4) && calls < BUDGET && Date.now() - t0 < 30e3) { refreshed++; try { R = await starters(s.sleeper_user_id, st, get); } catch (e) { if (!R) return; } }
    if (!R) return;
    const where = {}; for (const l of R.leagues) for (const p of l.starters) (where[p] ||= []).push(l.name);
    const tags = {}; for (const p of Object.keys(where)) if (P[p] && P[p].st) tags[p] = P[p].st;
    const msgs = [], sent0 = JSON.stringify(s.sent || {}), S = { ...(s.sent || {}) };
    if (s.last) {
      const news = Object.keys(where).filter(p => P[p] && BAD.has(P[p].st) && !BAD.has(s.last[p] || "") && !(byTeam[P[p].team] && byTeam[P[p].team] <= now));
      if (news.length === 1) { const x = P[news[0]], n = where[news[0]].length;
        msgs.push({ title: `${x.name} is ${x.st.toUpperCase()}`, body: `${[x.pos, x.team].filter(Boolean).join(" · ")}${x.part ? ` (${x.part})` : ""}. Starting in ${n} of your lineup${n > 1 ? "s" : ""}. Tap to swap him out.`, url: "/?go=injuries", tag: `ffu-inj-${news[0]}` }); }
      else if (news.length > 1) msgs.push({ title: `${news.length} of your starters were just ruled out`, body: news.slice(0, 4).map(p => `${P[p].name} (${P[p].st}) in ${where[p].length}`).join(", ") + ". Tap to fix your lineups.", url: "/?go=injuries", tag: "ffu-inj-many" });
    }
    for (const ts of slots) {
      const k = `dg:${ts}`; if (S[k]) continue;
      const inSlot = Object.keys(where).filter(p => P[p] && P[p].st && byTeam[P[p].team] === ts);
      S[k] = 1; if (!inSlot.length) continue;
      const q = inSlot.filter(p => !BAD.has(P[p].st)), o = inSlot.filter(p => BAD.has(P[p].st));
      msgs.push({ title: `${nyDay(ts)} ${nyTime(ts)} games: ${inSlot.length} starter${inSlot.length > 1 ? "s" : ""} to watch`,
        body: [o.length ? `Out: ${o.map(p => P[p].name).join(", ")}` : "", q.length ? `Questionable: ${q.slice(0, 4).map(p => `${P[p].name} (in ${where[p].length} lineup${where[p].length > 1 ? "s" : ""})`).join(", ")}` : ""].filter(Boolean).join(". ") + `. Inactives about ${nyTime(ts - 90 * 6e4)} ET.`,
        url: "/?go=injuries", tag: `ffu-dg-${ts}` });
    }
    let fails = s.fails || 0, dead = false;
    for (const m of msgs) { const code = await sendPush(s.sub, m).catch(() => 0); if (code >= 200 && code < 300){ sent++; fails = 0; } else if (code === 404 || code === 410) { dead = true; break; } else fails++; }
    if (dead || fails >= 10) { gone++; await sb(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE", prefer: "return=minimal" }); return; }
    for (const k of Object.keys(S)) if (k.startsWith("dg:") && +k.slice(3) < now - 2 * 864e5) delete S[k];
    // nothing new for this device: skip the write (every device was rewritten every 3 minutes of a game window)
    if (R === s.rosters && fails === (s.fails || 0) && JSON.stringify(tags) === JSON.stringify(s.last || null) && JSON.stringify(S) === sent0) return;
    const patch = { last: tags, sent: S, fails, updated_at: new Date().toISOString() };
    if (R !== s.rosters) { patch.rosters = R; patch.rosters_at = new Date().toISOString(); }
    await sb(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "PATCH", body: patch, prefer: "return=minimal" });
  });
  return { ok: true, window: true, subs: subs.length, sent, gone, refreshed, sleeperCalls: calls };
}
