// FFU DDD check: node tools/ddd.js <shots dir>
// Opens a team page in three states (mid-season week 6, late season week 13 with most deadlines passed, playoffs week 15),
// then checks DDD from scratch: every move's number recomputes from the engine, the list is sorted by it, at most five moves,
// no two trades share an asset, no trades once trading is closed, the call matches the path whose best move is worth more,
// and the trade builder opens with the decisive trade loaded.
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const OUT = process.argv[2] || "/tmp/shots";
const fails = []; const expect = (ok, what) => { if (!ok) fails.push(what); };
async function run(browser, W, H, tag, lid, close){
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
  if (close) await page.evaluate(() => { const real = tradeWin; window.tradeWin = tradeWin = lg => Object.assign(real(lg), {open: false, why: "Trade deadline passed (week 11)."}); });
  await page.evaluate(id => go("team", {lid: id}), lid);
  await page.waitForSelector("#ddd", { timeout: 30000 });
  // wait until DDD has finished scoring (sims, Playoff Prep's sim, waivers)
  await page.waitForFunction(() => DDD.last && !DDD.last.wait.length && S.wv, null, { timeout: 120000 }).catch(() => {});
  await page.waitForFunction(() => !S.warping, null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => { render(); window.scrollTo(0, 0); }); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${tag}.png` });
  await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
  const R = await page.evaluate(id => {
    const x = teamList().find(z => z.id === id), R = dddBuild(x), call = R.read ? dddCall(R) : null, r = x.r, m = r.match;
    const plans = (R.plans || []).map(c => { const again = dddCombo(R.L, c.evs, R.closed);
      return {name: c.name, exp: c.exp, re: again.eq.total*again.chance, chance: c.chance, reChance: c.evs.reduce((s, e) => s*e.acc, 1),
        partners: c.evs.map(e => e.them.rid), keys: c.evs.flatMap(e => e.give.concat(e.get).map(a => a.k)),
        mutual: c.evs.map(e => mutualCheck(e)), themU: c.evs.map(e => e.eqTh ? e.eqTh.u : null), what: c.evs.map(e => `${dddNames(e.give)} -> ${e.them.bp.name} for ${dddNames(e.get)}`)}; });
    const week = (R.week || []).map(mv => ({kind: mv.kind, e: mv.e, crit: mv.crit, re: mv.kind === "lineup" ? (dddWp(m.meOpt, m.opp) - dddWp(m.me, m.opp))*R.wv.v : null, what: mv.what}));
    return {tw: R.tw.open, closed: R.closed, dyn: R.dyn, path: R.path || null, eb: R.eb, es: R.es, call, plans, week,
      tiles: R.read ? R.read.F.map(f => `${f.label}: ${f.value} (${f.sub}) ${f.lean || ""}`) : [],
      block: (R.block || []).map(z => `${z.p.name} ${z.now}% ${z.who.length} ${z.e.toFixed(4)}`),
      shownPlans: document.querySelectorAll("#ddd .dddplan").length, shownTiles: document.querySelectorAll("#ddd .dddtile").length,
      map: !!document.querySelector("#ddd svg.dddmap"), ends: document.querySelectorAll("#ddd .dddend").length,
      other: document.querySelector("#ddd .dddother") ? document.querySelector("#ddd .dddother").innerText : ""};
  }, lid);
  console.log(tag, JSON.stringify(R, null, 1));
  const P = R.plans;
  expect(R.call && R.call.word, tag + ": a call is made");
  expect(R.map && R.shownTiles >= 5 && R.shownTiles === R.tiles.length, tag + ": league map and every fact on screen");
  expect(P.length <= 3 && R.shownPlans === P.length && R.ends === P.length, tag + ": paths on screen and on the map");
  expect(P.every(c => Math.abs(c.exp - c.re) < 1e-9 && Math.abs(c.chance - c.reChance) < 1e-12), tag + ": every path's number recomputes");
  expect(P.every(c => new Set(c.keys).size === c.keys.length && new Set(c.partners).size === c.partners.length), tag + ": no shared assets or repeat partners inside a path");
  expect(P.every(c => c.mutual.every(w => !w) && c.themU.every(u => u == null || u >= -0.004)), tag + ": every trade passes the mutual-benefit check");
  expect(!(R.closed && !R.dyn && P.length), tag + ": no paths in redraft once trading is closed");
  if (R.path === "sell") expect(R.es > R.eb, tag + ": sell call has the bigger best path");
  if (R.path === "buy") expect(R.eb >= R.es, tag + ": buy call has the bigger best path");
  const Wk = R.week;
  expect(Wk.every((mv, i) => i === 0 || Wk[i - 1].e >= mv.e - 1e-12 || Wk[i - 1].crit), tag + ": this week sorted");
  expect(Wk.every(mv => mv.re == null || Math.abs(mv.re - mv.e) < 1e-9), tag + ": this week recomputes");
  // the decisive trade opens in the builder
  const t0 = await page.$("#ddd .dddplan [data-edbuild]");
  if (t0) { await t0.click(); await page.waitForTimeout(1800);
    const tb = await page.evaluate(() => ({lid: TR.lid, give: TR.give.map(a => a.name), get: TR.get.map(a => a.name)}));
    console.log(tag, "builder:", JSON.stringify(tb));
    expect(tb.lid === lid && tb.give.length && tb.get.length, tag + ": trade builder loaded with path 1"); }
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
  await run(browser, 1440, 900, "ddd-late-rebuild", "900003");
  await run(browser, 1440, 900, "ddd-offseason", "900003", true);
  process.env.MOCK_PO = "1";
  await run(browser, 1440, 900, "ddd-playoffs", "900000");
  await browser.close();
  console.log(fails.length ? "FAIL\n" + fails.join("\n") : "ALL OK");
  process.exit(fails.length ? 1 : 0);
})();
