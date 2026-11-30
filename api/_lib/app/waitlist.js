// POST /api/app/waitlist {email, sleeper?, platforms?[], ref?}: join the launch waitlist (waitlist.html).
// Stored in the private waitlist table (backend/supabase-ffu.sql). Signing up twice just updates the entry.
const crypto = require("node:crypto");
const { appEndpoint, sb, readBody } = require("../ffu.js");
const PLATFORMS = ["sleeper", "espn", "yahoo", "mfl", "fleaflicker", "fantrax", "nfl", "other"];
const clean = (v, n) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
module.exports = appEndpoint(async (req, out) => {
  const b = await readBody(req);
  if (b.website) return out(200, { ok: true }, { "Cache-Control": "no-store" });   // honeypot: bots fill it, people never see it
  const email = clean(b.email, 120).toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return out(400, { error: "Enter a real email address." }, { "Cache-Control": "no-store" });
  const sleeper = clean(b.sleeper, 40).replace(/[^A-Za-z0-9_.-]/g, "") || null;
  const platforms = [...new Set((Array.isArray(b.platforms) ? b.platforms : []).map(p => String(p).toLowerCase()).filter(p => PLATFORMS.includes(p)))];
  const ip = crypto.createHash("sha256").update(String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() + "|ffu").digest("hex").slice(0, 16);
  const today = new Date().toISOString().slice(0, 10);
  const recent = await sb(`/rest/v1/waitlist?select=email&ip_hash=eq.${ip}&created_at=gte.${today}`);
  if (recent.length >= 5 && !recent.some(r => r.email === email)) return out(429, { error: "Too many sign-ups from here today. Try again tomorrow." }, { "Cache-Control": "no-store" });
  await sb("/rest/v1/waitlist?on_conflict=email", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal",
    body: { email, sleeper, platforms, ref: clean(b.ref, 40) || null, ip_hash: ip, updated_at: new Date().toISOString() } });
  return out(200, { ok: true }, { "Cache-Control": "no-store" });
}, { methods: ["POST"] });
