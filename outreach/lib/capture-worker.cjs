// One capture of the app with the test mocks (sample leagues, no real accounts): screenshots and/or a screen recording.
// Run by outreach/lib/capture.mjs, one process per capture, because tools/mock.js reads its MOCK_* settings at load.
// Usage: node capture-worker.cjs '<recipe json>' <out dir>
// Recipe: { id, viewport:[w,h], scale, record:bool, url, steps:[...] }
// Steps: {goto}, {connect:"username"}, {waitFor:sel}, {wait:ms}, {click:sel}, {go:view}, {eval:js}, {scroll:[y, ms]},
//        {type:[sel, text, msPerKey]}, {mark:true} (the recording starts here), {shot:name}, {hideIntro:true}
const fs = require("fs"), path = require("path");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
const { route, serveLocal } = require("../../tools/mock.js");
const R = JSON.parse(process.argv[2]), OUT = process.argv[3];
// marketing captures swap the mock's plain names for the funny ones in outreach/sample-names.json
const NM = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "sample-names.json"), "utf8"));
const SWAP = { ...NM.leagues, ...NM.teams, ...NM.people };
const swapStr = v => { if (SWAP[v] !== undefined) return SWAP[v];
  let m = /^(.*) (\d{4})$/.exec(v); if (m && NM.leagues[m[1]]) return `${NM.leagues[m[1]]} ${m[2]}`;   // past seasons: "Dynasty Den 2025"
  m = /^Mgr (\d+)$/.exec(v); if (m && NM.usernames[+m[1]]) return NM.usernames[+m[1]];
  return v; };
const funny = d => typeof d === "string" ? swapStr(d) : Array.isArray(d) ? d.map(funny) : d && typeof d === "object" ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, funny(v)])) : d;
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch();
  const [w, h] = R.viewport || [390, 844], scale = R.scale || 3;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: w < 600, hasTouch: w < 600,
    reducedMotion: "no-preference" });
  const page = await ctx.newPage(), t0 = Date.now(), out = { id: R.id, live: !!R.live_api, shots: [], errors: [] };
  // recordings: Chrome's screencast at full device resolution (Playwright's own recorder is viewport-size only),
  // every frame kept with its time, then trimmed to the part after {mark} and written as an ffmpeg concat list
  const frames = []; let cdp = null, mark = null;
  if (R.record) {
    cdp = await ctx.newCDPSession(page); fs.mkdirSync(path.join(OUT, R.id), { recursive: true });
    cdp.on("Page.screencastFrame", f => { const file = path.join(OUT, R.id, `f${String(frames.length).padStart(5, "0")}.jpg`);
      fs.writeFileSync(file, Buffer.from(f.data, "base64")); frames.push({ file, ts: f.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: w * scale, maxHeight: h * scale, everyNthFrame: 1 });
  }
  page.on("pageerror", e => out.errors.push(e.message.slice(0, 200)));
  await ctx.route("**/*", async r => {
    const url = r.request().url();
    if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
    // live_api scenes show the real public trade database (no league names or usernames in it)
    if (R.live_api && url.startsWith("http://localhost") && new URL(url).pathname.startsWith("/api/app/tradedb")) {
      try { const resp = await r.fetch({ url: url.replace(/^http:\/\/localhost:8765/, "https://fantasyfootballuniverse.com"), headers: { ...r.request().headers(), origin: "https://fantasyfootballuniverse.com" } }); return r.fulfill({ response: resp }); }
      catch (e) { out.errors.push("live trade database unreachable: " + e.message.split("\n")[0]); return r.fulfill({ status: 404, body: "" }); }
    }
    const data = R.plain ? route(url) : funny(route(url));
    if (data) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) });
    // the app's Google Fonts come from the vendored copies, so captures look the same here and in GitHub Actions
    if (/fonts\.googleapis\.com\/css/.test(url)) return r.fulfill({ status: 200, contentType: "text/css",
      body: fs.readFileSync(path.join(__dirname, "..", "fonts", "fonts.css"), "utf8").replace(/url\('/g, "url('http://localhost:8765/outreach/fonts/") });
    if (/fonts\.gstatic\.com/.test(url)) return r.abort();
    return r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
  });
  for (const s of R.steps || []) {
    try {
      if (s.goto) await page.goto("http://localhost:8765/" + s.goto.replace(/^\//, ""));
      else if (s.connect) { await page.waitForSelector("#uname", { timeout: 15000 }); await page.fill("#uname", R.plain ? s.connect : NM.demo_username); await page.click("#connectBtn"); }
      else if (s.waitFor) await page.waitForSelector(s.waitFor, { timeout: s.timeout || 40000 });
      else if (s.wait) await page.waitForTimeout(s.wait);
      else if (s.click) await page.click(s.click, { timeout: 8000 });
      else if (s.go) await page.evaluate(v => go(v), s.go);
      else if (s.eval) await page.evaluate(s.eval);
      else if (s.scroll) await page.evaluate(([y, ms]) => new Promise(done => { const el = document.scrollingElement, y0 = el.scrollTop, t = performance.now();
        const f = now => { const k = Math.min(1, (now - t) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; el.scrollTop = y0 + (y - y0) * e; k < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); }), s.scroll);
      else if (s.type) { await page.click(s.type[0]); await page.type(s.type[0], s.type[0] === "#uname" && !R.plain ? NM.demo_username : s.type[1], { delay: s.type[2] || 90 }); }
      else if (s.mark) mark = Date.now() / 1000;
      else if (s.shot) { const f = path.join(OUT, `${R.id}-${s.shot}.png`); await page.screenshot({ path: f, fullPage: !!s.full }); out.shots.push(f); }
    } catch (e) { out.errors.push(`step ${JSON.stringify(s).slice(0, 60)}: ${e.message.split("\n")[0]}`); }
  }
  out.end = (Date.now() - t0) / 1000;
  if (cdp) {
    const stop = Date.now() / 1000; await cdp.send("Page.stopScreencast").catch(() => {});
    const from = mark || frames[0].ts, keep = frames.filter((f, i) => f.ts >= from || (frames[i + 1] && frames[i + 1].ts > from));
    const lines = ["ffconcat version 1.0"];
    keep.forEach((f, i) => { const t1 = keep[i + 1] ? keep[i + 1].ts : stop, t = Math.max(f.ts, from); lines.push(`file '${f.file}'`, `duration ${Math.max(.001, t1 - t).toFixed(3)}`); });
    lines.push(`file '${keep[keep.length - 1].file}'`);
    out.video = path.join(OUT, R.id, "clip.ffconcat"); fs.writeFileSync(out.video, lines.join("\n") + "\n");
    out.start = 0; out.end = stop - from; out.frames = keep.length;
  }
  await ctx.close(); await browser.close();
  process.stdout.write("\nCAPTURE " + JSON.stringify(out) + "\n");
})().catch(e => { console.error(e); process.exit(1); });
