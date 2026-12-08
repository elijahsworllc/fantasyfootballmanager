// Sends the owner private links to back-end pages, to the phone (ntfy), the same way the weekly audit does.
//   node backend/owner-links.mjs excluded     → the excluded-accounts review page (/api/app/report?k=excluded)
// The token is an HMAC of today's date with the server secret (api/_lib/ffu.js ownerToken), so the link only opens with
// the secret, and nothing is printed in the (public) Actions log.
import crypto from "node:crypto";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "", TOPIC = process.env.NTFY_TOPIC || "";
const APP_URL = (process.env.APP_URL || "https://fantasyfootballuniverse.com/").replace(/\/$/, "");
const what = process.argv[2] || "excluded";
if (!KEY || !TOPIC) { console.log("owner-links: needs SUPABASE_SECRET_KEY and NTFY_TOPIC"); process.exit(1); }
const day = new Date().toISOString().slice(0, 10);
const tok = crypto.createHmac("sha256", process.env.AUDIT_SECRET || KEY).update("ffu-audit:" + day).digest("hex").slice(0, 40);
const PAGES = { excluded: { title: "FFU excluded accounts", msg: "Accounts left out of the trade database for extreme trade volume. Tick the real managers and copy the approval list.", q: "k=excluded" } };
const p = PAGES[what]; if (!p) { console.log("owner-links: unknown page", what); process.exit(1); }
const link = `${APP_URL}/api/app/report?${p.q}&d=${day}&t=${tok}`;
const r = await fetch("https://ntfy.sh/", { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ topic: TOPIC, title: p.title, message: p.msg, priority: 3, tags: ["lock"], click: link, actions: [{ action: "view", label: "Open", url: link }] }) });
console.log(`owner-links: ${what} link sent (ntfy ${r.status})`);
