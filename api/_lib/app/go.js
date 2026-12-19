// GET /api/app/go?to=discord   302 to the Discord invite saved in the Studio (fantasyfootballuniverse.com/discord)
// GET /api/app/go?to=atproto   the Bluesky DID as text/plain (/.well-known/atproto-did), so the domain can be the handle
// Both values are set in the Studio's Settings tab, so neither needs a redeploy or a DNS change.
const { sb, configured } = require("../ffu.js");
const SITE = "https://fantasyfootballuniverse.com/";
module.exports = async (req, res) => {
  const to = String((req.query || {}).to || "");
  let v = null;
  try { if (configured() && ["discord", "atproto"].includes(to)) { const [r] = await sb(`/rest/v1/ffu_outreach_settings?key=eq.${to === "discord" ? "discord_invite" : "atproto_did"}&select=value`); v = r && r.value; } } catch (_) {}
  if (to === "atproto") {
    res.statusCode = v ? 200 : 404; res.setHeader("Content-Type", "text/plain; charset=utf-8"); res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
    return res.end(v ? String(v) : "not set");
  }
  res.statusCode = 302; res.setHeader("Location", v && to === "discord" ? String(v) : SITE + "?ref=" + encodeURIComponent(to || "go"));
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300"); res.end();
};
