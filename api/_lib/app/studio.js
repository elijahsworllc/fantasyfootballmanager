// /api/app/studio: the outreach agent's review desk (studio.html). Owner only: the caller's FFU sign-in token must
// belong to an email in STUDIO_ADMINS (Vercel env, comma-separated; default the FFU business Gmail).
// GET  ?op=state                                   posts (60 days back, everything ahead), templates, settings
// POST {op:"approve", id, scheduled_at?}           approve a post (no time = the next free slot)
// POST {op:"reject", id, notes?}                   reject it (the notes guide the next drafts)
// POST {op:"save", id, title?, captions?, platforms?, scheduled_at?, notes?}
// POST {op:"unapprove", id}                        back to review
// POST {op:"done_by_hand", id, platform, url?}     a Reddit (or any) post made by hand
// POST {op:"template", id, approved?, auto_post?, paused?}
// POST {op:"setting", key, value}                  kill_switch, cadence, discord_invite, atproto_did
const { sb, send, readBody } = require("../ffu.js");
const SB_URL = process.env.SUPABASE_URL || "https://uxqevvuqibqvypwpccjz.supabase.co";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const ADMINS = String(process.env.STUDIO_ADMINS || "fantasyfootballuniversellc@gmail.com").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
const PLATFORMS = ["x", "threads", "bluesky", "instagram", "facebook", "tiktok", "youtube", "discord", "reddit"];
const SETTINGS = ["kill_switch", "cadence", "discord_invite", "atproto_did"];
const okId = s => /^[0-9a-f-]{36}$/.test(String(s || ""));
const iso = v => { if (v === null) return null; const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : undefined; };
const NO = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

async function who(req) {
  const tok = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!tok || !KEY) return null;
  const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${tok}` } });
  if (!r.ok) return null;
  const u = await r.json(), email = String(u.email || "").toLowerCase();
  return ADMINS.includes(email) ? email : false;
}
const patch = (id, body) => sb(`/rest/v1/ffu_posts?id=eq.${id}`, { method: "PATCH", body, prefer: "return=minimal" });

module.exports = async (req, res) => {
  const out = (st, body) => send(res, st, body, { ...NO, "Access-Control-Allow-Origin": "https://fantasyfootballuniverse.com", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST" });
  if (req.method === "OPTIONS") return out(204, {});
  try {
    if (!KEY) return out(503, { error: "not configured" });
    const me = await who(req);
    if (me === null) return out(401, { error: "Sign in with your FFU account." });
    if (me === false) return out(403, { error: "This account can't open the Studio." });
    if (req.method === "GET") {
      const since = new Date(Date.now() - 60 * 864e5).toISOString();
      const [posts, templates, settings] = await Promise.all([
        sb(`/rest/v1/ffu_posts?select=*&or=(scheduled_at.gte.${since},scheduled_at.is.null,status.eq.pending)&order=scheduled_at.asc.nullsfirst&limit=400`),
        sb("/rest/v1/ffu_post_templates?select=*&order=id"),
        sb("/rest/v1/ffu_outreach_settings?select=key,value,updated_at")]);
      return out(200, { me, posts, templates, settings: Object.fromEntries(settings.map(s => [s.key, s.value])), settingsAt: Object.fromEntries(settings.map(s => [s.key, s.updated_at])) });
    }
    if (req.method !== "POST") return out(405, { error: "GET or POST" });
    const b = await readBody(req), now = new Date().toISOString();
    if (["approve", "reject", "save", "unapprove", "done_by_hand"].includes(b.op) && !okId(b.id)) return out(400, { error: "Bad post id." });
    if (b.op === "approve") { const t = b.scheduled_at === undefined ? undefined : iso(b.scheduled_at);
      await patch(b.id, { status: "approved", reviewed_at: now, ...(t !== undefined ? { scheduled_at: t } : {}) }); return out(200, { ok: true }); }
    if (b.op === "reject") { await patch(b.id, { status: "rejected", reviewed_at: now, notes: String(b.notes || "").slice(0, 2000) || null }); return out(200, { ok: true }); }
    if (b.op === "unapprove") { await patch(b.id, { status: "pending" }); return out(200, { ok: true }); }
    if (b.op === "save") {
      const body = {};
      if (typeof b.title === "string") body.title = b.title.slice(0, 120);
      if (b.captions && typeof b.captions === "object") body.captions = Object.fromEntries(Object.entries(b.captions).filter(([k, v]) => (k === "default" || PLATFORMS.includes(k)) && typeof v === "string").map(([k, v]) => [k, v.slice(0, 5000)]));
      if (Array.isArray(b.platforms)) body.platforms = [...new Set(b.platforms.filter(p => PLATFORMS.includes(p)))];
      if (b.scheduled_at !== undefined) { const t = iso(b.scheduled_at); if (t !== undefined) body.scheduled_at = t; }
      if (typeof b.notes === "string") body.notes = b.notes.slice(0, 2000);
      await patch(b.id, body); return out(200, { ok: true });
    }
    if (b.op === "done_by_hand") {
      if (!PLATFORMS.includes(b.platform)) return out(400, { error: "Bad platform." });
      const [p] = await sb(`/rest/v1/ffu_posts?id=eq.${b.id}&select=results`);
      const results = { ...((p && p.results) || {}), [b.platform]: { status: "posted", at: now, url: String(b.url || "").slice(0, 300) || null, by_hand: true } };
      await patch(b.id, { results }); return out(200, { ok: true });
    }
    if (b.op === "template") {
      if (!/^[a-z0-9-]{1,40}$/.test(String(b.id || ""))) return out(400, { error: "Bad template id." });
      const body = { updated_at: now }; for (const k of ["approved", "auto_post", "paused"]) if (typeof b[k] === "boolean") body[k] = b[k];
      await sb(`/rest/v1/ffu_post_templates?id=eq.${b.id}`, { method: "PATCH", body, prefer: "return=minimal" });
      // approving a format approves its waiting live posts too
      if (b.approved === true) await sb(`/rest/v1/ffu_posts?template_id=eq.${b.id}&status=eq.pending&scheduled_at=gt.${now}`, { method: "PATCH", body: { status: "approved", reviewed_at: now }, prefer: "return=minimal" });
      return out(200, { ok: true });
    }
    if (b.op === "setting") {
      if (!SETTINGS.includes(b.key)) return out(400, { error: "Bad setting." });
      let v = b.value;
      if (b.key === "kill_switch") v = v === true;
      if (b.key === "discord_invite" && !/^https:\/\/(discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]{2,40}$/.test(String(v))) return out(400, { error: "Paste a discord.gg invite link." });
      if (b.key === "atproto_did" && !/^did:plc:[a-z0-9]{10,40}$/.test(String(v))) return out(400, { error: "Paste the DID from Bluesky (did:plc:…)." });
      if (b.key === "cadence" && (typeof v !== "object" || !v || !v.library || !/^\d{2}:\d{2}$/.test(v.library.time || ""))) return out(400, { error: "Bad cadence." });
      await sb("/rest/v1/ffu_outreach_settings?on_conflict=key", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: { key: b.key, value: v, updated_at: now } });
      return out(200, { ok: true });
    }
    return out(400, { error: "Unknown op." });
  } catch (e) { return out(e.status || 500, { error: e.status ? e.message : "Something went wrong.", detail: e.detail }); }
};
module.exports.who = who;   // the same owner check for the Rankings Desk (desk.js)
