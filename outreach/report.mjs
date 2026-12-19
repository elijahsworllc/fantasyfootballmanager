// Review pack for the weekly/bi-weekly review session (outreach-report.yml, Mondays; the Studio's Review tab shows it).
// What went out, what failed, which platforms send visitors who load their leagues, Bluesky engagement, and what's next.
import { sb, hasDB, getSetting, setSetting, notify, STUDIO_URL, weekKey } from "./lib/util.mjs";

const NOW = Date.now(), DAY = 864e5;
async function main() {
  if (!hasDB()) { console.log("report: SUPABASE_SECRET_KEY missing"); process.exit(1); }
  const cad = await getSetting("cadence", {}), every = (cad && cad.review_every_weeks) || 2;
  const force = process.argv.includes("--force");
  const wk = +weekKey(new Date()).split("-W")[1];
  if (!force && wk % every !== 0) { console.log(`report: review every ${every} weeks; not this week (week ${wk})`); return; }
  const span = every * 7 * DAY, since = new Date(NOW - span).toISOString(), until = new Date(NOW + span).toISOString();

  const sent = await sb(`/rest/v1/ffu_posts?select=id,title,kind,template_id,status,platforms,results,scheduled_at,posted_at&scheduled_at=gte.${since}&scheduled_at=lte.${new Date(NOW).toISOString()}&order=scheduled_at.desc`);
  const next = await sb(`/rest/v1/ffu_posts?select=id,title,kind,status,scheduled_at&status=eq.approved&scheduled_at=gt.${new Date(NOW).toISOString()}&scheduled_at=lte.${until}&order=scheduled_at.asc`);
  const pending = await sb("/rest/v1/ffu_posts?select=id,title,kind,created_at&status=eq.pending&order=created_at.asc");
  const refs = await sb(`/rest/v1/ffu_ref_hits?select=ref,kind,n&day=gte.${since.slice(0, 10)}`);

  const per = {};
  for (const p of sent) for (const [pl, r] of Object.entries(p.results || {})) { const e = per[pl] ||= { posted: 0, queued: 0, dry: 0, failed: 0, skipped: 0, manual: 0 }; if (r.status in e) e[r.status]++; }
  const visits = {};
  for (const r of refs) { const e = visits[r.ref] ||= { visit: 0, connect: 0 }; e[r.kind] = (e[r.kind] || 0) + r.n; }

  // Bluesky engagement is public: likes, reposts and replies per post
  const uris = sent.flatMap(p => (p.results && p.results.bluesky && p.results.bluesky.id) ? [[p.title, p.results.bluesky.id]] : []);
  const bsky = [];
  for (let i = 0; i < uris.length; i += 25) {
    const q = uris.slice(i, i + 25).map(([, u]) => "uris=" + encodeURIComponent(u)).join("&");
    try { const r = await (await fetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?${q}`)).json();
      for (const p of r.posts || []) bsky.push({ title: (uris.find(([, u]) => u === p.uri) || [])[0], likes: p.likeCount, reposts: p.repostCount, replies: p.replyCount }); } catch {}
  }

  const failures = sent.flatMap(p => Object.entries(p.results || {}).filter(([, r]) => r.status === "failed").map(([pl, r]) => ({ title: p.title, platform: pl, error: r.error })));
  const review = { built: new Date(NOW).toISOString(), weeks: every, sent: sent.length, per, visits, bsky: bsky.sort((a, b) => (b.likes + b.reposts) - (a.likes + a.reposts)),
    failures, next: next.map(p => ({ title: p.title, at: p.scheduled_at, kind: p.kind })), pending: pending.map(p => ({ title: p.title, kind: p.kind })) };
  await setSetting("review", review);

  const top = Object.entries(visits).sort((a, b) => b[1].connect - a[1].connect || b[1].visit - a[1].visit)[0];
  const msg = [`${sent.length} posts in the last ${every} weeks${failures.length ? `, ${failures.length} failed` : ""}.`,
    top ? `Best source: ${top[0]} (${top[1].visit} visits, ${top[1].connect} loaded leagues).` : "No tagged visits yet.",
    `${next.length} scheduled next, ${pending.length} waiting for review.`].join("\n");
  console.log(msg);
  await notify("FFU outreach review is ready", msg, { click: STUDIO_URL + "#review", tags: ["bar_chart"] });
}
main().catch(e => { console.error(e); process.exit(1); });
