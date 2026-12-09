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
p{color:#B4BCD6}td.id{color:#6F7896;font-size:12px}td.why{white-space:normal;min-width:220px;color:#B4BCD6}button{font:inherit;padding:10px 14px;border-radius:10px;border:1px solid #46E6F5;background:transparent;color:#46E6F5;cursor:pointer}code{color:#9FF3FA}input[type=checkbox]{width:18px;height:18px}</style></head><body><main>${body}</main></body></html>`;
// ?k=excluded: the accounts the cleaning rules left out for extreme trade volume (backend/clean.mjs), for the owner to
// review. Usernames are looked up from Sleeper in the browser. Approving = adding usernames to the CLEAN_ALLOW variable.
function excludedPage(ex) {
  const rows = Object.entries(ex.users || {}).filter(([, e]) => !e.optout).map(([id, e]) => ({ id, ...e, cur: e.now ?? e.trades, lg: e.nowLeagues ?? e.leagues }))
    .sort((a, b) => b.cur - a.cur);
  const ok = Object.entries(ex.allowed || {}).map(([id, e]) => ({ id, ...e }));
  const r = ex.rule || {}, st = ex.stats || {};
  const tr = (x, i) => `<tr><td><input type="checkbox" data-id="${esc(x.id)}" aria-label="Approve ${esc(x.id)}"></td><td>${i + 1}</td><td class="u" data-u="${esc(x.id)}">…</td><td>${(x.cur || 0).toLocaleString("en-US")}</td><td>${(x.lg || 0).toLocaleString("en-US")}</td><td>${x.lg ? (x.cur / x.lg).toFixed(1) : "–"}</td><td>${esc(x.at || "")}</td><td class="why">${esc(x.why || "")}</td><td class="id">${esc(x.id)}</td></tr>`;
  return `<h1>Excluded for extreme trade volume</h1>
<p>${rows.length} accounts left out of the trade database, values and manager profiles${st.accounts ? ` (of ${st.accounts.toLocaleString("en-US")} accounts with trades this season)` : ""}. ${r.version === 2 ? `Busy managers aren't excluded for volume. An account is left out only for patterns that distort the market: <b>${(r.maxTrades || 1000).toLocaleString("en-US")}+ trades</b> this season, <b>${r.perLeague || 20}+ trades per league</b> it traded in (with ${r.minTrades || 150}+ trades), or <b>${r.samePartner || 30}+ trades with the same manager</b> in one league. The reason is in each row.` : `Rule: at least ${r.minTrades || 150} trades this season and more than ${r.zMax || 4} robust standard deviations above the typical manager; threshold <b>${(r.threshold || 0).toLocaleString("en-US")} trades</b>.`} Opted-out accounts aren't listed.${st.released ? ` ${st.released} account${st.released === 1 ? " was" : "s were"} let back in on the last run.` : ""} ${st.capped ? `${st.capped.toLocaleString("en-US")} other heavy traders stay in but count at most like a ${ex.cap}-trade manager.` : ""}</p>
<p><b>To approve:</b> tick the accounts you know are real managers and tap <b>Copy approved list</b>, then paste it in GitHub → the repo → Settings → Secrets and variables → Actions → Variables → <code>CLEAN_ALLOW</code> (or send the usernames to Claude). The next crawl puts them back and re-reads their leagues. Approved accounts are still capped like other heavy traders.</p>
<p><button id="copy" type="button">Copy approved list</button> <span id="copied"></span></p>
<div class="tw"><table><tr><th></th><th>#</th><th>Sleeper username</th><th>Trades</th><th>Leagues</th><th>Per league</th><th>Excluded</th><th>Why</th><th>User id</th></tr>${rows.map(tr).join("")}</table></div>
${ok.length ? `<h2>Approved (${ok.length})</h2><div class="tw"><table><tr><th>Sleeper username</th><th>Trades</th><th>Leagues</th><th>Approved</th><th>User id</th></tr>${ok.map(x => `<tr><td class="u" data-u="${esc(x.id)}">…</td><td>${(x.trades || 0).toLocaleString("en-US")}</td><td>${x.leagues || 0}</td><td>${esc(x.approved || "")}</td><td class="id">${esc(x.id)}</td></tr>`).join("")}</table></div>` : ""}
<p>Updated ${esc(new Date(ex.built || Date.now()).toISOString().slice(0, 16).replace("T", " "))} UTC (every crawl).</p>
<script>
const names = {}, cells = [...document.querySelectorAll(".u")], ids = [...new Set(cells.map(c => c.dataset.u))];
let i = 0; const next = async () => { while (i < ids.length) { const id = ids[i++];
  try { const u = await (await fetch("https://api.sleeper.app/v1/user/" + id)).json(); names[id] = u && u.username ? u.username + (u.display_name && u.display_name.toLowerCase() !== u.username ? " (" + u.display_name + ")" : "") : "(no profile)"; } catch (e) { names[id] = "(lookup failed)"; }
  for (const c of cells) if (c.dataset.u === id) c.textContent = names[id]; } };
for (let k = 0; k < 6; k++) next();
const approved = ${JSON.stringify(ok.map(x => x.id))};
document.getElementById("copy").onclick = async () => {
  const pick = [...document.querySelectorAll("input[data-id]:checked")].map(b => { const n = names[b.dataset.id]; return n && !n.startsWith("(") ? n.split(" (")[0] : b.dataset.id; });
  const list = [...new Set(approved.map(id => (names[id] || "").split(" (")[0] || id).concat(pick))].filter(Boolean).join(",");
  try { await navigator.clipboard.writeText(list); document.getElementById("copied").textContent = "Copied: " + list; } catch (e) { document.getElementById("copied").textContent = list; }
};
</script>`;
}
module.exports = async (req, res) => {
  const q = req.query || {}, d = String(q.d || ""), t = String(q.t || "");
  const send = (st, html) => { res.statusCode = st; res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("Cache-Control", "private, no-store"); res.setHeader("X-Robots-Tag", "noindex, nofollow"); res.end(html); };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || t.length !== 40) return send(404, page("Not found", "<h1>Not found</h1>"));
  const want = Buffer.from(ownerToken(d)), got = Buffer.from(t);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return send(404, page("Not found", "<h1>Not found</h1>"));
  if (q.k === "excluded") { const ex = await storeJSON("excluded.json", 60e3).catch(() => null);
    return ex ? send(200, page("FFU excluded accounts", excludedPage(ex))) : send(404, page("Not available", "<h1>The excluded list isn't in the store yet</h1>")); }
  const r = await storeJSON(`audits/${d}.json`, 5 * 60e3).catch(() => null);
  if (!r) return send(404, page("No report", "<h1>No report for that day</h1>"));
  send(200, page(`FFU audit ${d}`, md2html(r.md)));
};
