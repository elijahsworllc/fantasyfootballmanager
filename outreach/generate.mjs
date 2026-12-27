// The outreach agent's daily planner (outreach-daily.yml, started by the job clock):
//  1. keeps the Studio's templates and launch library in step with templates.json and library.json
//  2. films the app and renders the media for any post that doesn't have it yet
//  3. fills the live formats (value movers, most traded, milestones) for their next slot
//  4. gives approved library posts the next free slots
//  5. tells the owner's phone when new posts are waiting for review
// Run locally without the database to see every format: node outreach/generate.mjs --preview  (writes outreach/.preview/)
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { BRAND, DIR, LIBRARY, TEMPLATES, STUDIO_URL, sb, hasDB, getSetting, setSetting, patchPost, upload, nyTime, nyDow, weekKey, notify, captionProblems } from "./lib/util.mjs";
import { renderCard, renderVideo, closeBrowser } from "./lib/render.mjs";
import { scene, shot } from "./lib/capture.mjs";
import { LIVE, loadMeta, shortDate } from "./lib/live.mjs";

const PREVIEW = process.argv.includes("--preview");
const NOW = new Date();
const RUN = NOW.toISOString().slice(0, 16).replace(/[-:T]/g, "");
const OUTDIR = path.join(DIR, PREVIEW ? ".preview" : ".render/out"); fs.mkdirSync(OUTDIR, { recursive: true });

// ---------- media for one post spec: { card, ...data } or { video: scene, headline, sub }
async function makeMedia(key, spec) {
  const safe = key.replace(/[^a-z0-9-]/gi, "-");
  if (spec.video) {
    const clip = scene(spec.video), out = path.join(OUTDIR, `${safe}.mp4`);
    const v = await renderVideo({ clip, headline: spec.headline, sub: spec.sub }, out);
    return [{ type: "video", file: v.video, coverFile: v.cover, w: 1080, h: 1920, seconds: v.seconds, alt: spec.alt || spec.headline.replace("|", " ") }];
  }
  const data = { ...spec };
  if (spec.scene) { data.shot = shot(spec.scene, spec.shot || "1"); data.real = scene(spec.scene).live; }
  const out = path.join(OUTDIR, `${safe}.jpg`);
  await renderCard(spec.card, data, out);
  return [{ type: "image", file: out, w: 1080, h: 1350, alt: spec.alt || String(spec.headline || "").replace("|", " ") }];
}
async function publishMedia(key, media) {
  const safe = key.replace(/[^a-z0-9-]/gi, "-"), out = [];
  for (const m of media) {
    const ext = m.type === "video" ? "mp4" : "jpg", base = `${safe}-${RUN}`;
    const url = await upload(m.file, `${base}.${ext}`);
    const cover = m.coverFile ? await upload(m.coverFile, `${base}-cover.jpg`) : undefined;
    out.push({ type: m.type, url, ...(cover ? { cover } : {}), w: m.w, h: m.h, alt: m.alt, ...(m.seconds ? { seconds: m.seconds } : {}) });
  }
  return out;
}

// next time a template's weekday/time comes round, at least 2 hours from now (New York time)
function nextSlot(day, time) {
  for (let k = 0; k < 8; k++) { const t = nyTime(NOW, time, k); if (nyDow(t) === day && t - NOW > 2 * 3600e3) return t; }
  return null;
}

async function preview() {
  console.log("preview: rendering every library post and live format into outreach/.preview/");
  for (const it of LIBRARY.items) { try { await makeMedia(it.id, it.media); console.log("  ok", it.id); } catch (e) { console.log("  FAILED", it.id, e.message); } }
  let meta = null; try { meta = await loadMeta(); } catch (e) { console.log("  live formats: no data here (" + e.message + ")"); }
  if (meta) for (const t of TEMPLATES.templates) { const r = LIVE[t.id](meta, 0, shortDate(NOW)); if (r.skip) { console.log("  skip", t.id, r.skip); continue; }
    await renderCard(r.card, r.data, path.join(OUTDIR, `${t.id}.jpg`)); console.log("  ok", t.id, "\n" + r.captions.default); }
  for (const [n, w, h, safe] of [["x", 1500, 500], ["youtube", 2560, 1440, [1546, 423]], ["facebook", 1640, 624, [1240, 624]], ["discord", 960, 540], ["linkedin", 1128, 191]])
    await renderCard("banner", safe ? { safe } : {}, path.join(OUTDIR, `banner-${n}.jpg`), [w, h]);
}

async function main() {
  if (PREVIEW) { await preview(); return closeBrowser(); }
  if (!hasDB()) { console.log("generate: SUPABASE_SECRET_KEY missing"); process.exit(1); }
  const made = [];

  // 1. templates and library into the Studio (approvals live in the database and are never overwritten here)
  const tplRows = await sb("/rest/v1/ffu_post_templates?select=id,approved,auto_post,paused");
  for (const t of TEMPLATES.templates) {
    const spec = { day: t.day, time: t.time, platforms: t.platforms, card: t.card, captions: t.captions, rules: t.rules };
    if (tplRows.some(r => r.id === t.id)) await sb(`/rest/v1/ffu_post_templates?id=eq.${t.id}`, { method: "PATCH", prefer: "return=minimal", body: { name: t.name, spec, updated_at: NOW.toISOString() } });
    else await sb("/rest/v1/ffu_post_templates", { method: "POST", prefer: "return=minimal", body: { id: t.id, name: t.name, kind: "live", spec } });
  }
  const rows = await sb("/rest/v1/ffu_posts?select=id,key,status,meta&key=not.is.null&limit=5000");
  const have = new Set(rows.map(r => r.key));
  const hash = it => createHash("sha1").update(JSON.stringify(it)).digest("hex").slice(0, 12);
  const libMeta = it => ({ order: it.order, spec: it.media, youtube_title: it.youtube_title, why: it.why, not_before: it.not_before, src: hash(it) });
  for (const it of LIBRARY.items) {
    const row = rows.find(r => r.key === it.id);
    if (!row) {
      await sb("/rest/v1/ffu_posts", { method: "POST", prefer: "return=minimal", body: { key: it.id, kind: "library", status: "pending", title: it.title,
        platforms: it.platforms, captions: it.captions, media: [], meta: libMeta(it) } });
      made.push(it.title);
    } else if (row.status === "pending" && (row.meta || {}).src !== hash(it)) {
      // library.json changed and the post is still waiting for review: take the new text (and new media if its spec changed)
      const specChanged = JSON.stringify((row.meta || {}).spec) !== JSON.stringify(it.media);
      await patchPost(row.id, { title: it.title, platforms: it.platforms, captions: it.captions, meta: libMeta(it), ...(specChanged ? { media: [] } : {}) });
      console.log(`library: refreshed ${it.id}${specChanged ? " (new media)" : ""}`);
    }
  }

  // 2. media for posts still without it (library posts and anything added in the Studio with a spec)
  const bare = await sb("/rest/v1/ffu_posts?select=id,key,meta,media&status=in.(pending,approved)&media=eq.%5B%5D&limit=40");
  for (const p of bare) {
    const spec = p.meta && p.meta.spec; if (!spec) continue;
    try { const media = await publishMedia(p.key || p.id, await makeMedia(p.key || p.id, spec)); await patchPost(p.id, { media }); console.log("media:", p.key); }
    catch (e) { console.log("media FAILED", p.key, e.message); await patchPost(p.id, { meta: { ...p.meta, media_error: e.message.slice(0, 300) } }); }
  }

  // 3. live formats
  const tpls = await sb("/rest/v1/ffu_post_templates?select=id,approved,auto_post,paused");
  let meta = null; try { meta = await loadMeta(); } catch (e) { console.log("live: trade database unavailable:", e.message); }
  if (meta) for (const t of TEMPLATES.templates) {
    const row = tpls.find(r => r.id === t.id) || {}; if (row.paused) continue;
    let slot, key, last = 0;
    if (t.id === "db-milestone") {
      last = await getSetting("milestone_last", null);
      const cur = Math.floor(((meta.counts || {}).all || 0) / 50000) * 50000;
      if (last === null) { await setSetting("milestone_last", cur); continue; }   // first run: start counting from today's total
      slot = nyTime(NOW, t.time, nyTime(NOW, t.time) - NOW > 2 * 3600e3 ? 0 : 1); key = `${t.id}:${cur}`;
    } else { slot = nextSlot(t.day, t.time); if (!slot || slot - NOW > 36 * 3600e3) continue; key = `${t.id}:${weekKey(slot)}`; }
    if (have.has(key)) continue;
    const r = LIVE[t.id](meta, last, shortDate(slot));
    if (r.skip) { console.log(`live ${t.id}: skipped (${r.skip})`); continue; }
    const tmp = path.join(OUTDIR, `${key.replace(/[^a-z0-9-]/gi, "-")}.jpg`); await renderCard(r.card, r.data, tmp);
    const media = await publishMedia(key, [{ type: "image", file: tmp, w: 1080, h: 1350, alt: r.title }]);
    const auto = row.approved && row.auto_post;
    const post = { key, template_id: t.id, kind: "live", status: auto ? "approved" : "pending", title: r.title, platforms: t.platforms, captions: r.captions, media,
      scheduled_at: slot.toISOString(), meta: { data_built: meta.built, ...(auto ? {} : { why: "Approve this format in Templates and future weeks post by themselves." }) } };
    const problems = captionProblems(post);
    if (problems.length) { post.status = "pending"; post.meta.problems = problems; }
    await sb("/rest/v1/ffu_posts", { method: "POST", prefer: "return=minimal", body: post });
    if (r.milestone) await setSetting("milestone_last", r.milestone);
    console.log(`live ${t.id}: ${post.status} for ${slot.toISOString()}`); if (post.status === "pending") made.push(r.title);
  }

  // 4. approved library posts without a time get the next free library slots
  const cad = await getSetting("cadence", { library: { days: [0, 1, 2, 3, 4, 5, 6], time: "12:30" } });
  const queue = (await sb("/rest/v1/ffu_posts?select=id,meta&status=eq.approved&scheduled_at=is.null&kind=neq.live")).sort((a, b) => ((a.meta || {}).order ?? 999) - ((b.meta || {}).order ?? 999));
  if (queue.length) {
    const taken = new Set((await sb(`/rest/v1/ffu_posts?select=scheduled_at&kind=neq.live&scheduled_at=gte.${NOW.toISOString()}&status=in.(approved,posted,posted-with-errors)`))
      .map(r => new Date(r.scheduled_at).toISOString().slice(0, 10)));
    let k = 0;
    for (const p of queue) {
      // in-season posts wait for their date (meta.not_before); they keep their place in line for later
      const nb = (p.meta || {}).not_before ? Date.parse((p.meta || {}).not_before + "T12:00:00Z") : 0;
      if (nb && nb - NOW > 120 * 864e5) { console.log(`held ${p.id} until ${(p.meta || {}).not_before}`); continue; }
      let t, j = k; do { t = nyTime(NOW, cad.library.time, j++); } while (j < 130 && (t - NOW < 3600e3 || t < nb || !cad.library.days.includes(nyDow(t)) || taken.has(t.toISOString().slice(0, 10))));
      if (!nb) k = j;
      taken.add(t.toISOString().slice(0, 10)); await patchPost(p.id, { scheduled_at: t.toISOString() });
      console.log(`scheduled ${p.id} for ${t.toISOString()}`);
    }
  }

  // 5. the owner's phone
  if (made.length) {
    const pending = (await sb("/rest/v1/ffu_posts?select=id&status=eq.pending")).length;
    await notify("FFU Studio: posts to review", `${made.length} new: ${made.slice(0, 4).join(", ")}${made.length > 4 ? "…" : ""}\n${pending} waiting in total.`, { click: STUDIO_URL });
  }
  await closeBrowser();
}
main().catch(async e => { console.error(e); await closeBrowser(); process.exit(1); });
