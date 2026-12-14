// FFU DDD check: node tools/ddd.js <shots dir>
// Opens a team page in three states (mid-season week 6, late season week 13 with most deadlines passed, playoffs week 15),
// then checks DDD from scratch: every move's number recomputes from the engine, the list is sorted by it, at most five moves,
// no two trades share an asset, no trades once trading is closed, the call matches the path whose best move is worth more,
// and the trade builder opens with the decisive trade loaded.
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const OUT = process.argv[2] || "/tmp/shots";
const fails = []; const expect = (ok, what) => { if (!ok) fails.push(what); };
async function run(browser, W, H, tag, lid){
  delete require.cache[require.resolve("./mock.js")];
  const { route, serveLocal } = require("./mock.js");
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 600 ? 2 : 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  page.on("pageerror", e => errs.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await ctx.route("**/*", async r => { const url = r.request().url();
    if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
    const data = route(url); if (data) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) });
    if (url.includes("fonts.g")) return r.abort();
    return r.fulfill({ status: 404, body: "null", headers: { "access-control-allow-origin": "*" } }); });
  await page.goto("http://localhost:8765/index.html");
  await page.waitForTimeout(1200);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForFunction(() => typeof S !== "undefined" && S.results && S.results.length > 0 && currentView() === "home" && !S.loading, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.evaluate(id => go("team", {lid: id}), lid);
  await page.waitForSelector("#ddd", { timeout: 30000 });
  // wait until DDD has finished scoring (sims, Playoff Prep's sim, waivers)
  await page.waitForFunction(() => DDD.last && !DDD.last.wait.length && S.wv, null, { timeout: 120000 }).catch(() => {});
  await page.waitForFunction(() => !S.warping, null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => { render(); window.scrollTo(0, 0); }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${tag}.png` });
  await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
  const R = await page.evaluate(id => {
    const x = teamList().find(z => z.id === id), R = dddBuild(x), call = dddCall(R, x), r = x.r, m = r.match, eps = 1e-9;
    const wv = R.wv, moves = R.moves.map(mv => {
      let re = null;
      if (mv.kind === "trade") re = mv.ev.eq.total*mv.ev.acc;
      if (mv.kind === "lineup") re = (dddWp(m.meOpt, m.opp) - dddWp(m.me, m.opp))*wv.v;
      return {kind: mv.kind, what: mv.what, fact: mv.fact, e: mv.e, re, keys: mv.keys || null, partner: mv.ev ? mv.ev.them.bp.name : null,
        mutual: mv.ev ? mutualCheck(mv.ev) : null, themU: mv.ev && mv.ev.eqTh ? mv.ev.eqTh.u : null};
    });
    const shown = [...document.querySelectorAll("#ddd .dddmv")].map(li => li.innerText.replace(/\s+/g, " ").slice(0, 200));
    return {tw: R.tw.open, why: R.tw.why || "", path: R.path || null, eb: R.eb, es: R.es, wv: wv && {v: wv.v, src: wv.src}, call, moves, shown,
      text: document.querySelector("#ddd").innerText.replace(/\s+/g, " ").slice(0, 400)};
  }, lid);
  console.log(tag, JSON.stringify(R, null, 1));
  const M = R.moves;
  expect(M.length <= 5, tag + ": at most five moves");
  expect(R.shown.length === M.length, tag + ": every move is on screen");
  expect(M.every((mv, i) => i === 0 || M[i - 1].e >= mv.e - 1e-12 || M[i - 1].crit), tag + ": sorted by expected title equity");
  expect(M.every(mv => mv.re == null || Math.abs(mv.re - mv.e) < 1e-9), tag + ": every number recomputes");
  const keys = M.filter(mv => mv.keys).flatMap(mv => mv.keys);
  expect(new Set(keys).size === keys.length, tag + ": no two trades share an asset");
  expect(R.tw || !M.some(mv => mv.kind === "trade" || mv.kind === "shop"), tag + ": no trades once trading is closed");
  expect(M.filter(mv => mv.kind === "trade").every(mv => mv.mutual == null && mv.themU >= -0.004), tag + ": every trade passes the mutual-benefit check");
  if (R.path === "sell") expect(R.es > R.eb, tag + ": sell call has the bigger best move");
  if (R.path === "buy") expect(R.eb >= R.es, tag + ": buy call has the bigger best move");
  expect(R.call && R.call.word && R.call.line, tag + ": a call is made");
  // the decisive trade opens in the builder
  const t0 = await page.$("#ddd .dddmv [data-edbuild]");
  if (t0 && M.some(mv => mv.kind === "trade")) { await t0.click(); await page.waitForTimeout(1800);
    const tb = await page.evaluate(() => ({lid: TR.lid, give: TR.give.map(a => a.name), get: TR.get.map(a => a.name)}));
    console.log(tag, "builder:", JSON.stringify(tb));
    expect(tb.lid === lid && tb.give.length && (tb.get.length || M[0].kind === "shop"), tag + ": trade builder loaded"); }
  console.log(errs.length ? errs.join("\n") : `${tag}: no errors`); if (errs.length) fails.push(tag + " page errors");
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  delete process.env.MOCK_LATE; delete process.env.MOCK_PO;
  await run(browser, 1440, 900, "ddd-mid-desk", "900000");
  await run(browser, 390, 844, "ddd-mid-phone", "900003");
  process.env.MOCK_LATE = "1";
  await run(browser, 1440, 900, "ddd-late-open", "900001");
  await run(browser, 390, 844, "ddd-late-closed", "900000");
  process.env.MOCK_PO = "1";
  await run(browser, 1440, 900, "ddd-playoffs", "900000");
  await browser.close();
  console.log(fails.length ? "FAIL\n" + fails.join("\n") : "ALL OK");
  process.exit(fails.length ? 1 : 0);
})();
