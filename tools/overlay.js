// Game-day scoreboard (overlay.html) and its buttons on Live.   node tools/overlay.js <shots dir>
// Network mocked. Checks: numbers match the Live screen, delay hides then shows, league switch, username form,
// FFU's own clock when ESPN is down, a scoring play flashes, TV fits without scrolling, the pop-out window, spoiler hush.
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const fs = require("fs"), OUT = process.argv[2] || "/tmp/shots"; fs.mkdirSync(OUT, { recursive: true });
global.MOCK_LIVE = true; process.env.MOCK_LATE = "1";
const { route, serveLocal } = require("./mock.js");
const ME = "1064668485038567424", B = "http://localhost:8765/";
const fails = []; let n = 0; const ok = (c, w) => { n++; if(!c) fails.push(w); console.log((c ? "ok   " : "FAIL ") + w); };
(async () => {
  const browser = await chromium.launch(); const memo = {}; let espn = true;
  const ctxFor = async (o) => { const c = await browser.newContext(o);
    await c.route("**/*", r => { const url = r.request().url(), u = new URL(url);
      if(u.hostname === "localhost" && !u.pathname.startsWith("/api/")) return serveLocal(r);
      if(u.hostname.includes("espn") && !espn) return r.fulfill({ status: 503, body: "" });
      const live = /matchups/.test(url), d = live ? route(url) : (memo[url] ??= route(url));
      let body = d; if(/\/schedule\//.test(url) && d){ const sb = {}; for(const e of route("https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?week=13").events) for(const t of e.competitions[0].competitors) sb[t.team.abbreviation === "WSH" ? "WAS" : t.team.abbreviation] = e.competitions[0].status.type.state;
        body = d.map(g => g.week === 13 ? { ...g, status: { pre: "pre_game", in: "in_game", post: "complete" }[sb[g.home]] } : g); }
      return r.fulfill({ status: d ? 200 : 404, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) }); });
    return c; };
  const errs = [], watch = p => p.on("pageerror", e => errs.push(e.message));

  // the app's Live screen
  const c1 = await ctxFor({ viewport: { width: 1440, height: 900 } }), app = await c1.newPage(); watch(app);
  await app.goto(B + "index.html?go=live"); await app.waitForTimeout(800); await app.fill("#uname", "jahswor"); await app.click("#connectBtn");
  await app.waitForSelector(".lvcard", { timeout: 60000 }); await app.waitForTimeout(3000);
  const rows = await app.evaluate(() => LIVE.data.rows.map(r => ({ lid: r.lid, pts: r.me.pts, fin: r.me.fin, of: r.opp && r.opp.fin, win: r.win, left: r.left })));
  await app.waitForTimeout(9000); await app.screenshot({ path: OUT + "/live.png" });
  ok(await app.locator(".ovlcard [data-ovl]").count() === 1 && await app.locator(".lvcard [data-ovl]").count() === rows.length, "Live has the scoreboard card and a button on every matchup");

  // same numbers
  const p = await c1.newPage(); watch(p); await p.setViewportSize({ width: 380, height: 580 });
  let same = true; for(const r of rows){ await p.goto(`${B}overlay.html?u=${ME}&l=${r.lid}&pop=1&d=0`); await p.waitForSelector(".score");
    const v = await p.evaluate(() => ({ pts: D.view.A.pts, fin: D.view.A.fin, of: D.view.B && D.view.B.fin, win: D.view.win }));
    if([["pts", .01], ["fin", .01], ["of", .01], ["win", .001]].some(([k, t]) => Math.abs((v[k] ?? 0) - (r[k] ?? 0)) > t)){ same = false; console.log(r, v); } }
  ok(same, `points, projected finals and win chance match Live in all ${rows.length} leagues`);
  await p.screenshot({ path: OUT + "/pop.png" });
  await p.click('[data-tab="opp"]'); ok(await p.locator(".side:visible").count() === 1 && await p.getAttribute('[data-tab="opp"]', "aria-pressed") === "true", "opponent tab"); await p.click('[data-tab="me"]');
  await p.selectOption("#lgsel", rows[1].lid); await p.waitForFunction(id => CFG.l === id && document.querySelector(".score"), rows[1].lid); ok(true, "switch league");
  ok(await p.evaluate(() => JSON.parse(localStorage["ffu-overlay"]).l) === rows[1].lid, "league remembered");

  // scoring play
  // (the mock scores through the first starter, so use a league where that slot is filled)
  for(const r of rows){ await p.goto(`${B}overlay.html?u=${ME}&l=${r.lid}&pop=1&d=0`); await p.waitForSelector(".score"); if(await p.evaluate(() => !D.view.A.rows[0].pid.startsWith("slot"))) break; }
  global.MOCK_BUMP = 6; await p.evaluate(() => poll()); await p.waitForSelector(".r.up"); ok(/\+6\.0/.test(await p.textContent(".r.up .d")), "a scoring play flashes +6.0"); await p.screenshot({ path: OUT + "/pop-score.png" }); global.MOCK_BUMP = 0;

  // delay
  await p.goto(`${B}overlay.html?u=${ME}&l=${rows[0].lid}&pop=1&d=5`); await p.waitForSelector("#syncn");
  ok(await p.locator(".score").count() === 0, "with a delay, no score shows at first"); await p.screenshot({ path: OUT + "/pop-sync.png" });
  const before = await p.evaluate(() => D.buf[0].mu.find(m => m.roster_id === D.names.mine).points);
  await p.waitForTimeout(2500); global.MOCK_BUMP = 7; await p.evaluate(() => poll()); await p.waitForSelector(".score", { timeout: 9000 });
  const early = await p.evaluate(() => D.view.A.pts); await p.waitForFunction(b => D.view.A.pts > b + 6, before, { timeout: 9000 });
  ok(Math.abs(early - before) < .01, "the older score shows first, the new one only once it's 5 seconds old"); global.MOCK_BUMP = 0;
  await p.click("#dp"); ok(await p.textContent("#dl") === "10s delay" && await p.locator("#syncn,.score").count() > 0, "delay buttons");
  await p.setViewportSize({ width: 380, height: 180 }); await p.goto(`${B}overlay.html?u=${ME}&l=${rows[0].lid}&pop=1&d=0`); await p.waitForSelector(".score"); await p.screenshot({ path: OUT + "/pop-mini.png" });
  ok(await p.evaluate(() => { const b = document.querySelector(".meter").getBoundingClientRect(); return b.bottom <= innerHeight && !document.querySelector(".lines").getClientRects().length; }), "tiny window: score only, all visible");

  // FFU's own clock
  espn = false; await p.goto(`${B}overlay.html?u=${ME}&l=${rows[0].lid}&d=0`); await p.waitForSelector(".score");
  const own = await p.evaluate(() => ({ src: D.view.games.src, any: D.view.games.any, t: document.querySelector(".cred").textContent, at: [0, 90, 180, 400].map(m => +ownLeft(m).toFixed(1)) }));
  ok(own.src === "own" && own.any && /estimated/.test(own.t), "ESPN down: FFU's own clock takes over and says so"); ok(own.at.join() === [60, 30.1, 2.2, 1].join() || (console.log(own.at), false), "own clock curve"); espn = true;

  // TV sizes, no scrolling, nothing cut
  for(const [w, h] of [[1920, 1080], [1280, 720], [960, 540]]){ await p.setViewportSize({ width: w, height: h }); await p.goto(`${B}overlay.html?u=${ME}&l=${rows[0].lid}&d=0`); await p.waitForSelector(".score"); await p.waitForTimeout(300);
    const fit = await p.evaluate(() => { const l = document.querySelector(".lines"), f = document.querySelector(".foot").getBoundingClientRect(); return { over: l.scrollHeight - l.clientHeight, sides: [...document.querySelectorAll(".side")].filter(s => s.getClientRects().length).length, foot: innerHeight - f.bottom, wide: document.documentElement.scrollWidth - innerWidth }; });
    ok(fit.over <= 1 && fit.sides === 2 && fit.foot >= -1 && fit.wide <= 0, `TV ${w}×${h}: both lineups fit (${JSON.stringify(fit)})`); await p.screenshot({ path: `${OUT}/tv-${w}.png` }); }
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200); await p.screenshot({ path: OUT + "/phone.png" });

  // fresh device
  const c2 = await ctxFor({ viewport: { width: 1280, height: 720 } }), q = await c2.newPage(); watch(q); await q.goto(B + "overlay.html"); await q.waitForSelector("#un"); await q.screenshot({ path: OUT + "/ask.png" });
  await q.fill("#un", "nobody1"); await q.keyboard.press("Enter"); await q.waitForSelector("text=no user called"); await q.fill("#un", "jahswor"); await q.keyboard.press("Enter"); await q.waitForSelector(".score"); ok(true, "username form: wrong name explained, right name works");

  // the pop-out
  const pip = await app.evaluate(() => ovlPip()); console.log("Document PiP in this browser:", pip);
  const popP = c1.waitForEvent("page", { timeout: 8000 }).catch(() => null); await app.click(".ovlcard [data-ovl]"); const pop = await popP; await app.waitForTimeout(3500);
  const st = await app.evaluate(() => { const w = OVL.win, f = w && w.document.querySelector("iframe"); return { open: !!w, frame: !!f, score: !!(f ? f.contentDocument : w && w.document)?.querySelector(".score") }; });
  ok(st.open && st.score, `pop-out opens with the matchup (${JSON.stringify(st)}, page event ${!!pop})`);
  ok(await app.evaluate(() => { localStorage["ffu-overlay"] = JSON.stringify({ ...JSON.parse(localStorage["ffu-overlay"]), d: 30 }); const a = ovlHush(); OVL.win.close(); return a; }), "scoring pop-ups stay quiet with a delay set");
  await app.waitForTimeout(500); ok(!(await app.evaluate(() => ovlHush())), "and come back when the scoreboard closes");
  ok(!errs.length, "no page errors " + errs.slice(0, 3).join(" | "));
  await browser.close(); console.log(`${n - fails.length}/${n} passed`); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
