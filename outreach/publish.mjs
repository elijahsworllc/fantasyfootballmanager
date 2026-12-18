// The outreach agent's publisher (outreach-publish.yml, started by the job clock every 15 minutes).
// Sends approved posts when their time comes. X, TikTok and YouTube go to Buffer up to 48 hours early, with their
// exact time. Platforms without keys run dry: the Studio shows what would have gone out. The kill switch stops everything.
// node outreach/publish.mjs           one pass
// node outreach/publish.mjs --check   test every connected platform's login (posts nothing)
import { sb, hasDB, getSetting, setSetting, patchPost, caption, captionProblems, notify, STUDIO_URL } from "./lib/util.mjs";
import { send, configured, VIA_BUFFER, bufferChannels } from "./lib/adapters.mjs";

const NOW = Date.now();
const ALL = ["x", "threads", "bluesky", "instagram", "facebook", "tiktok", "youtube", "discord", "reddit"];
const DONE = new Set(["posted", "queued", "dry", "manual", "skipped", "failed"]);
const LATE_MS = { live: 12 * 3600e3, library: 24 * 3600e3, manual: 24 * 3600e3 };

async function check() {
  for (const p of ALL) console.log(`${p.padEnd(10)} ${configured(p) ? "keys set" : p === "reddit" ? "posted by hand" : "dry run (no keys)"}`);
  if (configured("x") || configured("tiktok") || configured("youtube")) {
    try { const ch = await bufferChannels(); console.log("Buffer channels:", ch.map(c => `${c.service} (${c.name})`).join(", ") || "none"); }
    catch (e) { console.log("Buffer:", e.message); }
  }
}

async function main() {
  if (process.argv.includes("--check")) return check();
  if (!hasDB()) { console.log("publish: SUPABASE_SECRET_KEY missing"); process.exit(1); }
  const status = { at: new Date(NOW).toISOString(), platforms: Object.fromEntries(ALL.map(p => [p, p === "reddit" ? "manual" : configured(p) ? "live" : "dry"])) };
  if (await getSetting("kill_switch", false) === true) { console.log("publish: kill switch is on, nothing sent"); status.killed = true; return setSetting("status", status); }

  const horizon = new Date(NOW + 48 * 3600e3).toISOString();
  const posts = await sb(`/rest/v1/ffu_posts?select=*&status=eq.approved&scheduled_at=lte.${horizon}&order=scheduled_at.asc&limit=50`);
  const alerts = [];
  for (const post of posts) {
    const due = Date.parse(post.scheduled_at), results = { ...(post.results || {}) };
    const problems = captionProblems(post);
    if (problems.length) { await patchPost(post.id, { status: "pending", meta: { ...post.meta, problems } }); alerts.push(`${post.title}: back to review (${problems[0]})`); continue; }
    for (const p of post.platforms) {
      const prev = results[p] || {}; if (DONE.has(prev.status)) continue;
      const early = VIA_BUFFER.has(p) && configured(p);         // Buffer holds it until its time
      if (!early && due > NOW) continue;
      if (!early && NOW - due > (LATE_MS[post.kind] || LATE_MS.library)) { results[p] = { status: "skipped", at: new Date().toISOString(), error: "more than a day late" }; continue; }
      const text = caption(post, p);
      if (p === "reddit") { results[p] = { status: "manual", at: new Date().toISOString(), text }; continue; }
      if (!configured(p)) { results[p] = { status: "dry", at: new Date().toISOString(), text }; continue; }
      try {
        const dueAt = new Date(Math.max(due, Date.now() + 3 * 60e3)).toISOString();
        const r = await send(p, { platform: p, text, media: post.media || [], post, dueAt });
        results[p] = { status: r.queued ? "queued" : "posted", at: new Date().toISOString(), id: r.id, url: r.url, ...(r.queued ? { due: dueAt } : {}) };
        console.log(`${post.title} → ${p}: ${results[p].status}${r.url ? " " + r.url : ""}`);
      } catch (e) {
        const tries = (prev.tries || 0) + 1, msg = e.message.slice(0, 400);
        results[p] = { status: tries >= 3 ? "failed" : "retry", tries, at: new Date().toISOString(), error: msg };
        console.log(`${post.title} → ${p}: ${msg}`);
        if (tries >= 3) alerts.push(`${post.title} → ${p} failed: ${msg.slice(0, 120)}`);
        if (tries === 1 && /OAuthException|code\W+190|expired/i.test(msg)) alerts.push(`${p}: the access token looks expired. Make a new one and update the GitHub secret.`);
      }
    }
    const st = post.platforms.map(p => (results[p] || {}).status);
    const settled = st.every(s => DONE.has(s));
    const real = st.some(s => s === "posted" || s === "queued");
    // still approved until every platform is settled; then posted / posted-with-errors / failed / dry-run / skipped
    const next = !settled ? "approved" : real ? (st.some(s => s === "failed") ? "posted-with-errors" : "posted")
      : st.every(s => s === "failed") ? "failed" : st.some(s => s === "dry" || s === "manual") ? "dry-run" : "skipped";
    await patchPost(post.id, { results, status: next, ...(real && !post.posted_at ? { posted_at: new Date().toISOString() } : {}) });
  }
  await setSetting("status", status);
  if (alerts.length) await notify("FFU outreach needs a look", alerts.join("\n"), { click: STUDIO_URL, priority: 4, tags: ["warning"] });
}
main().catch(e => { console.error(e); process.exit(1); });
