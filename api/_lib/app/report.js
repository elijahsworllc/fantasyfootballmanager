// GET /api/app/report?d=YYYY-MM-DD&t=<token>: the weekly audit as a plain page, for the owner only. The link comes in
// the phone alert from backend/audit.mjs; the token is an HMAC of the day with the server secret. Nothing in the app
// links here, and search engines are told to stay out.
const crypto = require("node:crypto");
const { storeJSON, ownerToken } = require("../ffu.js");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function md2html(md) {
  const out = [], L = String(md || "").split("\n"); let i = 0;
  const inl = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|\s)_(.+?)_(\s|$)/g, "$1<i>$2</i>$3");
  while (i < L.length) {
    const l = L[i];
    if (/^#{1,3} /.test(l)) { const n = l.match(/^#+/)[0].length; out.push(`<h${n}>${inl(l.replace(/^#+ /, ""))}</h${n}>`); i++; continue; }
    if (l.startsWith("|")) { const rows = []; while (i < L.length && L[i].startsWith("|")) { if (!/^\|[-| ]+\|$/.test(L[i])) rows.push(L[i].slice(1, -1).split(" | ").map(c => c.trim())); i++; }
      out.push(`<div class="tw"><table>${rows.map((r, k) => `<tr>${r.map(c => k ? `<td>${inl(c)}</td>` : `<th>${inl(c)}</th>`).join("")}</tr>`).join("")}</table></div>`); continue; }
    if (l.startsWith("- ")) { const it = []; while (i < L.length && L[i].startsWith("- ")) it.push(L[i++].slice(2)); out.push(`<ul>${it.map(x => `<li>${inl(x)}</li>`).join("")}</ul>`); continue; }
    if (l.trim()) out.push(`<p>${inl(l)}</p>`);
    i++;
  }
  return out.join("\n");
}
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title>
<style>body{margin:0;padding:20px 16px 48px;background:#070A1A;color:#DCE2F4;font:15px/1.55 -apple-system,system-ui,Inter,sans-serif}main{max-width:820px;margin:0 auto}
h1{font-size:22px;line-height:1.25;color:#fff}h2{font-size:17px;margin:28px 0 8px;color:#46E6F5}h3{font-size:15px;margin:18px 0 6px;color:#fff}
ul{padding-left:20px}li{margin:4px 0}.tw{overflow-x:auto}table{border-collapse:collapse;font-size:13px;min-width:100%}th,td{padding:6px 8px;border-bottom:1px solid #1E2540;text-align:left;white-space:nowrap}th{color:#8A93B2;font-weight:600}
p{color:#B4BCD6}</style></head><body><main>${body}</main></body></html>`;
module.exports = async (req, res) => {
  const q = req.query || {}, d = String(q.d || ""), t = String(q.t || "");
  const send = (st, html) => { res.statusCode = st; res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("Cache-Control", "private, no-store"); res.setHeader("X-Robots-Tag", "noindex, nofollow"); res.end(html); };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || t.length !== 40) return send(404, page("Not found", "<h1>Not found</h1>"));
  const want = Buffer.from(ownerToken(d)), got = Buffer.from(t);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return send(404, page("Not found", "<h1>Not found</h1>"));
  const r = await storeJSON(`audits/${d}.json`, 5 * 60e3).catch(() => null);
  if (!r) return send(404, page("No report", "<h1>No report for that day</h1>"));
  send(200, page(`FFU audit ${d}`, md2html(r.md)));
};
