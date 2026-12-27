// Outreach agent check: node tools/outreach.mjs <shots dir>
// 1. captions: links, limits, hashtags; 2. live formats on a fake trade-database file; 3. the publisher against a fake
// database and fake platforms (dry run + one live platform + a failing one); 4. the Studio page with a mocked API.
// Needs outreach/.preview from `node outreach/generate.mjs --preview` for the Studio's pictures.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const OUT = process.argv[2] || "/tmp/shots"; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };

// ---------- 1. captions
Object.assign(process.env, { SUPABASE_SECRET_KEY: "sb_secret_test", BLUESKY_HANDLE: "h", BLUESKY_APP_PASSWORD: "p", BUFFER_API_KEY: "k", THREADS_USER_ID: "1", THREADS_TOKEN: "t", NTFY_TOPIC: "test" });
const U = await import("../outreach/lib/util.mjs");
const post = { key: "launch-hello", platforms: ["x", "instagram", "bluesky"], captions: { default: "Hello {link}", instagram: "Hi there" } };
ok(U.caption(post, "x") === "Hello https://fantasyfootballuniverse.com/?ref=x&c=launch-hello", "X caption gets its tagged link");
ok(/Hi there\n\nLink in bio\.\n\n#fantasyfootball/.test(U.caption(post, "instagram")), "Instagram: override, 'Link in bio', hashtags");
ok(U.captionLength("a https://example.com/very/long/link/that/is/long", "x") === 25, "X counts a link as 23");
ok(U.captionProblems({ ...post, platforms: ["tiktok"], media: [] }).some(p => /video/.test(p)), "TikTok without a video is flagged");
ok(U.captionProblems({ platforms: ["x"], captions: { default: "x".repeat(300) } }).length === 1, "an over-long X caption is flagged");
const t = U.nyTime(new Date("2026-12-18T15:00:00Z"), "12:30"); ok(t.toISOString() === "2026-12-18T17:30:00.000Z", "12:30 New York in December is 17:30 UTC");
ok(U.nyTime(new Date("2026-07-01T15:00:00Z"), "12:30").toISOString() === "2026-07-01T16:30:00.000Z", "and 16:30 UTC in July");
ok(U.weekKey(new Date("2026-12-18T15:00:00Z")) === "2026-W51", "week key");

// ---------- 2. live formats
const meta = { built: Date.now(), counts: { all: 312480, d7: 4810 }, names: {}, movers: { sf: { up: [], down: [] } }, most: { sf: [] } };
for (let i = 0; i < 8; i++) { meta.names[String(100 + i)] = [`Player ${i}`, "WR", "BUF", 24]; meta.movers.sf.up.push([String(100 + i), .2 - i * .02]); meta.movers.sf.down.push([String(100 + i), -.2 + i * .02]); meta.most.sf.push([String(100 + i), 120 - i * 10, 90]); }
const L = await import("../outreach/lib/live.mjs");
const mv = L.LIVE["value-movers"](meta, 0, "Jan 6"); ok(!mv.skip && /Rising: Player 0 \+20%/.test(mv.captions.default) && /\(Jan 6\)/.test(mv.captions.default), "value movers caption");
const mt = L.LIVE["most-traded"](meta, 0, "Jan 6"); ok(!mt.skip && /1\. Player 0 \(120\)/.test(mt.captions.default) && /4,810/.test(mt.captions.default), "most traded caption");
ok(!/\{\w+\}/.test(Object.values(mv.captions).join(" ").replace(/\{link[^}]*\}/g, "")), "no unfilled slots in live captions");
ok(U.caption({ key: "value-movers:2027-W02", captions: { default: "See {link:/database?tab=values}" } }, "x") === "See https://fantasyfootballuniverse.com/database?tab=values&ref=x&c=value-movers", "{link:/page} keeps the ref tag");
ok(U.caption({ key: "a", captions: { default: "See {link:/database}" } }, "instagram").startsWith("See link in bio"), "Instagram says 'link in bio'");
ok(L.LIVE["db-milestone"](meta, 300000).skip, "no milestone twice"); ok(L.LIVE["db-milestone"](meta, 250000).milestone === 300000, "milestone at 300,000");
ok(L.LIVE["value-movers"]({ ...meta, built: Date.now() - 5 * 864e5 }).skip, "stale data skips the week");
for (const p of [mv, mt]) ok(U.captionProblems({ platforms: ["x", "threads", "bluesky", "instagram"], captions: p.captions, media: [{ type: "image" }] }).length === 0, `${p.title}: fits every platform`);

// ---------- 3. the publisher on a fake database and fake platforms
const db = { posts: [], settings: { kill_switch: false } }, calls = [];
const now = Date.now();
db.posts.push({ id: "00000000-0000-0000-0000-000000000001", key: "a", kind: "library", status: "approved", title: "Due now", platforms: ["bluesky", "x", "reddit", "threads"],
  captions: { default: "Due {link}" }, media: [{ type: "image", url: "https://cdn.test/a.jpg", w: 1080, h: 1350 }], scheduled_at: new Date(now - 60e3).toISOString(), results: {}, meta: {} });
db.posts.push({ id: "00000000-0000-0000-0000-000000000002", key: "b", kind: "library", status: "approved", title: "Tomorrow", platforms: ["x", "bluesky"],
  captions: { default: "Later" }, media: [{ type: "image", url: "https://cdn.test/b.jpg" }], scheduled_at: new Date(now + 24 * 3600e3).toISOString(), results: {}, meta: {} });
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  url = String(url); calls.push(`${init.method || "GET"} ${url.split("?")[0]}`);
  const J = (b, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { "content-type": "application/json" } });
  if (url.includes("/rest/v1/ffu_outreach_settings")) {
    if ((init.method || "GET") === "GET") { const k = decodeURIComponent(url.match(/key=eq\.([^&]+)/)[1]); return J(k in db.settings ? [{ value: db.settings[k] }] : []); }
    const b = JSON.parse(init.body); db.settings[b.key] = b.value; return new Response(null, { status: 201 }); }
  if (url.includes("/rest/v1/ffu_posts") && (init.method || "GET") === "GET") return J(db.posts.filter(p => p.status === "approved" && Date.parse(p.scheduled_at) <= now + 48 * 3600e3));
  if (url.includes("/rest/v1/ffu_posts") && init.method === "PATCH") { const id = url.match(/id=eq\.([^&]+)/)[1]; Object.assign(db.posts.find(p => p.id === id), JSON.parse(init.body)); return new Response(null, { status: 204 }); }
  if (url.includes("createSession")) return J({ accessJwt: "j", did: "did:plc:test", handle: "fantasyfootballuniverse.com" });
  if (url.startsWith("https://cdn.test/")) return new Response(new Uint8Array([1, 2, 3]));
  if (url.includes("uploadBlob")) return J({ blob: { ref: "x" } });
  if (url.includes("createRecord")) { db.lastBsky = JSON.parse(init.body); return J({ uri: "at://did:plc:test/app.bsky.feed.post/abc" }); }
  if (url.includes("api.buffer.com")) { const b = JSON.parse(init.body);
    if (/organizations/.test(b.query)) return J({ data: { account: { organizations: [{ id: "o1" }] } } });
    if (/channels/.test(b.query)) return J({ data: { channels: [{ id: "c1", service: "twitter", name: "FFUniverseHQ" }] } });
    db.buffer = (db.buffer || []).concat(b.variables.input); return J({ data: { createPost: { post: { id: "bp" + db.buffer.length } } } }); }
  if (url.includes("graph.threads.net")) return J({ error: { message: "Invalid OAuth access token", code: 190 } }, 400);
  if (url.includes("ntfy.sh")) { (db.ntfy ||= []).push(JSON.parse(init.body).message); return J({}); }
  return J({ error: "unexpected " + url }, 500);
};
const run = async () => { process.argv = ["node", "publish.mjs"]; const m = "../outreach/publish.mjs?" + Math.random(); await import(m); await new Promise(r => setTimeout(r, 300)); };
for (let i = 0; i < 3; i++) await run();   // threads fails three times, then gives up
const a = db.posts[0], b = db.posts[1];
ok(a.results.bluesky.status === "posted" && /bsky\.app\/profile/.test(a.results.bluesky.url), "Bluesky posted with a link to the post");
ok(db.lastBsky.record.facets[0].features[0].uri === "https://fantasyfootballuniverse.com/?ref=bsky&c=a", "Bluesky link is clickable (facet)");
ok(a.results.x.status === "queued", "X handed to Buffer");
ok(a.results.reddit.status === "manual" && /Due/.test(a.results.reddit.text), "Reddit left for posting by hand");
ok(a.results.threads.status === "failed" && a.results.threads.tries === 3, "Threads gave up after 3 failures");
ok(a.status === "posted-with-errors", "post status after a failure: " + a.status);
ok(b.results.x && b.results.x.status === "queued" && !b.results.bluesky, "tomorrow's post: X queued in Buffer early, Bluesky waits");
ok(db.buffer.length === 2 && db.buffer[1].dueAt === b.scheduled_at && db.buffer[0].mode === "customScheduled", "Buffer gets the exact time");
ok(db.ntfy.filter(m => /token looks expired/.test(m)).length === 1, "one phone alert about the expired token");
ok(db.ntfy.some(m => /Threads|threads failed/.test(m)), "phone alert when a platform gives up");
ok(db.settings.status.platforms.instagram === "dry" && db.settings.status.platforms.bluesky === "live", "connection status saved for the Studio");
db.settings.kill_switch = true; b.scheduled_at = new Date(now - 1000).toISOString(); await run();
ok(!b.results.bluesky, "kill switch: nothing sent");
globalThis.fetch = realFetch;

// ---------- 4. the Studio page
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
const { serveLocal } = require("./mock.js");
const P = "/outreach/.preview/";
const state = { me: "fantasyfootballuniversellc@gmail.com",
  posts: [
    { id: "11111111-1111-1111-1111-111111111111", key: "launch-hello", kind: "library", status: "pending", title: "Launch: every Sleeper league, one screen", platforms: ["x", "threads", "bluesky", "instagram", "facebook", "tiktok", "youtube", "discord"],
      captions: JSON.parse(fs.readFileSync("outreach/library.json", "utf8")).items[0].captions, media: [{ type: "video", url: P + "launch-hello.mp4", cover: P + "launch-hello-cover.jpg" }], meta: { why: "Launch post: pin it on X, Threads and Bluesky." }, scheduled_at: null, results: {} },
    { id: "22222222-2222-2222-2222-222222222222", key: "value-movers:2026-W52", template_id: "value-movers", kind: "live", status: "pending", title: "Value movers", platforms: ["x", "threads", "bluesky", "instagram", "facebook", "discord"],
      captions: { default: mv.captions.default + " and a lot more words to push it past the X limit so the warning shows. ".repeat(2) }, media: [{ type: "image", url: P + "playoffs-title-odds.jpg" }], meta: { why: "Approve this format in Templates and future weeks post by themselves." }, scheduled_at: "2026-12-22T15:00:00Z", results: {} },
    { id: "33333333-3333-3333-3333-333333333333", key: "startsit", kind: "library", status: "approved", title: "Start/sit across every league", platforms: ["x", "bluesky"], captions: { default: "x" }, media: [{ type: "image", url: P + "startsit.jpg" }], scheduled_at: "2026-12-19T17:30:00Z", results: {} },
    { id: "44444444-4444-4444-4444-444444444444", key: "weather", kind: "library", status: "posted-with-errors", title: "Game-day weather", platforms: ["bluesky", "threads", "reddit"], captions: { default: "x" }, media: [{ type: "image", url: P + "weather.jpg" }], scheduled_at: "2026-12-17T17:30:00Z",
      results: { bluesky: { status: "posted", url: "https://bsky.app/profile/x/post/1" }, threads: { status: "failed", error: "Invalid OAuth access token" }, reddit: { status: "manual", text: "Title: hello" } } }],
  templates: JSON.parse(fs.readFileSync("outreach/templates.json", "utf8")).templates.map((t, i) => ({ id: t.id, name: t.name, approved: i === 0, auto_post: true, paused: false, spec: t })),
  settings: { kill_switch: false, cadence: { library: { days: [0, 1, 2, 3, 4, 5, 6], time: "12:30" }, review_every_weeks: 2 }, status: { at: new Date().toISOString(), platforms: { x: "live", bluesky: "live", instagram: "dry", reddit: "manual" } },
    review: { built: new Date().toISOString(), weeks: 2, per: { bluesky: { posted: 5 }, x: { queued: 5 } }, visits: { bsky: { visit: 41, connect: 9 }, x: { visit: 120, connect: 14 } }, bsky: [{ title: "Value movers", likes: 32, reposts: 6, replies: 4 }], failures: [{ title: "Game-day weather", platform: "threads", error: "Invalid OAuth access token" }] } } };
const posted = [];
const browser = await chromium.launch();
for (const [W, H, tag] of [[1280, 900, "desk"], [390, 844, "phone"]]) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 600 ? 2 : 1 }); const page = await ctx.newPage(), errs = [];
  page.on("pageerror", e => errs.push(e.message));
  await ctx.addInitScript(() => localStorage.setItem("cc:auth", JSON.stringify({ access_token: "t", refresh_token: "r", expires_at: Math.floor(Date.now() / 1000) + 3600 })));
  await ctx.route("**/*", async r => { const u = new URL(r.request().url());
    if (u.pathname === "/api/app/studio") { if (r.request().method() === "POST") posted.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(r.request().method() === "POST" ? { ok: true } : state) }); }
    if (u.hostname === "localhost") return serveLocal(r);
    return r.fulfill({ status: 404, body: "" }); });
  await page.goto("http://localhost:8765/studio.html"); await page.waitForSelector(".post"); await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/studio-${tag}-review.png`, fullPage: true });
  ok(await page.locator(".ptabs .over").count() > 0, `${tag}: over-long X caption shows red`);
  await page.click(".post >> nth=0 >> [data-cap=x]"); await page.waitForTimeout(200);
  ok(/ref=x&c=launch-hello/.test(await page.locator(".post >> nth=0 >> .preview").textContent()), `${tag}: X preview shows the tagged link`);
  await page.click(".post >> nth=0 >> [data-do=approve]"); await page.waitForTimeout(400);
  ok(posted.some(p => p.op === "approve" && p.id.startsWith("1111")), `${tag}: approve sends`);
  for (const tb of ["calendar", "templates", "results", "settings"]) { await page.click(`[data-tab=${tb}]`); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/studio-${tag}-${tb}.png`, fullPage: true }); }
  ok(errs.length === 0, `${tag}: no page errors ${errs.join(" | ")}`);
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
