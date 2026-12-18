// Playoff Prep walk-through: every control, before and during the playoffs, desktop and phone.
//   node tools/powalk.js <shots dir>
// Regular season (week 13 of 14) and playoffs (week 16, post_season, semifinals). Each run opens Playoff Prep from Home
// (and once straight from a ?go=playoffs link), then checks: the board (tiles filter, collapse/expand, a row opens its
// league), prev/next and arrow keys, each tab, waiver Claim → Finish in Sleeper, Build offer → trade builder, a player
// row → Player check, schedule edge tabs, and no page errors. Fails list at the end.
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const OUT = process.argv[2] || "/tmp/shots";
const fails = []; const expect = (ok, what) => { if (!ok) fails.push(what); return ok; };
async function run(browser, mode, W, H){
  const tag = `${mode}-${W < 600 ? "phone" : "desk"}`;
  process.env.MOCK_LATE = "1"; if (mode === "po") process.env.MOCK_PO = "1"; else delete process.env.MOCK_PO;
  delete require.cache[require.resolve("./mock.js")]; const { route, serveLocal } = require("./mock.js");
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 600 ? 2 : 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", e => errs.push(e.message));
  await ctx.route("**/*", async r => { const url = r.request().url();
    if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
    const d = route(url); if (d) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(d) });
    return r.fulfill({ status: 404, body: "null", headers: { "access-control-allow-origin": "*" } }); });
  // a direct ?go=playoffs open must show the page (not sit behind the arrival animation)
  await page.goto("http://localhost:8765/index.html?go=playoffs"); await page.waitForTimeout(1000);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForSelector(".pohero", { timeout: 40000 });
  const seen = await page.waitForFunction(() => { const s = document.querySelector(".poshell"); return s && +getComputedStyle(s).opacity > .9; }, null, { timeout: 12000 }).then(() => true, () => false);
  expect(seen, `${tag}: page visible within 12s of opening a ?go=playoffs link`);
  await page.waitForFunction(() => poLeagues().every(y => PO.L[y.lg.league_id]), null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const vis = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
  // board: tiles, filter, collapse, a row opens its league
  const tiles = await page.$$eval(".pbt", b => b.map(x => x.dataset.pobf));
  expect(tiles.includes("all") && tiles.includes("attn"), `${tag}: board tiles`);
  expect(mode === "po" ? tiles.includes("title") && tiles.includes("knocked") : tiles.includes("in") && tiles.includes("alive"), `${tag}: ${mode} tiers on the tiles (${tiles})`);
  const firstTier = mode === "po" ? "title" : "in";
  await page.click(`.pbt[data-pobf="${firstTier}"]`); await page.waitForTimeout(400);
  const only = await page.$$eval(".pbrow", r => r.map(x => [...x.classList].find(c => c.startsWith("t-"))));
  expect(only.length && only.every(c => c === "t-" + firstTier), `${tag}: tile filter shows only that tier (${only})`);
  await page.click(`.pbt[data-pobf="all"]`); await page.waitForTimeout(300);
  await page.click('[data-pobmin="1"]'); await page.waitForTimeout(300);
  expect(await vis(".poboard.min") && await vis(".postrip"), `${tag}: collapse shows tiles + strip`);
  await page.click('[data-pobmin="0"]'); await page.waitForTimeout(300);
  expect(!(await vis(".poboard.min")), `${tag}: expand again`);
  const rows = await page.$$eval(".pbrow[data-polg]", r => r.map(x => x.dataset.polg));
  await page.click(`.pbrow[data-polg="${rows[1]}"]`); await page.waitForTimeout(600);
  expect(await page.evaluate(() => PO.lid) === rows[1], `${tag}: tapping a board row opens that league`);
  // prev/next and keys follow the board order
  const ord = await page.evaluate(() => poOrdered().map(y => y.lg.league_id));
  await page.click('.phtop [aria-label="Next league"]'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => PO.lid) === ord[(ord.indexOf(rows[1]) + 1) % ord.length], `${tag}: next league follows the board order`);
  await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(400);
  expect(await page.evaluate(() => PO.lid) === rows[1], `${tag}: ← goes back`);
  // the hero says the right things
  const hero = await page.$eval(".pohero", e => e.innerText.replace(/\s+/g, " "));
  if (mode === "po") { await page.evaluate(() => poPick(poOrdered()[0].lg.league_id)); await page.waitForTimeout(500);
    const h = await page.$eval(".pohero", e => e.innerText.replace(/\s+/g, " "));
    expect(/Alive for the title/.test(h) && /Title odds/i.test(h) && /(Semifinal|Final|Bye)/.test(h), `${tag}: playoff hero (${h.slice(0, 160)})`); }
  else expect(/Seed now/i.test(hero) && /(Clinched|In the hunt|Eliminated)/.test(hero), `${tag}: season hero (${hero.slice(0, 120)})`);
  // tabs (phone shows one pane at a time; desktop shows all)
  for (const t of ["roster", "trades", "race"]) { const b = await page.$(`[data-potab="${t}"]`); if (!b || !(await b.isVisible())) continue; await b.click(); await page.waitForTimeout(500);
    expect(await page.evaluate(x => PO.tab === x, t), `${tag}: tab ${t}`); }
  expect(await vis(".porace"), `${tag}: race pane`);
  if (mode === "po") expect(/(Semifinal|Championship|Final)/.test(await page.$eval(".porace", e => e.innerText)), `${tag}: live playoff race shows the round`);
  const rb = await page.$('[data-potab="roster"]'); if (rb && await rb.isVisible()) { await rb.click(); await page.waitForTimeout(500); }
  // waivers: Claim opens Finish in Sleeper
  await page.waitForFunction(() => POW.res[PO.lid], null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(600);
  const claim = await page.$(".pwsec .slpclaim");
  if (expect(!!claim, `${tag}: a waiver Claim button`)) { await claim.scrollIntoViewIfNeeded(); await claim.click(); await page.waitForTimeout(700);
    const sh = await page.evaluate(() => ({ sheet: SLP.sheet, text: ((document.querySelector(".slpcard") || {}).textContent || "").slice(0, 80) }));
    expect(sh.sheet === "finish" || /Sleeper/.test(sh.text), `${tag}: Claim opens Finish in Sleeper (${JSON.stringify(sh)})`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    expect(await page.evaluate(() => !SLP.sheet), `${tag}: Escape closes the Sleeper sheet`); }
  // a player row opens Player check
  const prow = await page.$(".poroster [data-pcpick-open]");
  if (expect(!!prow, `${tag}: roster rows`)) { await prow.scrollIntoViewIfNeeded(); await prow.click(); await page.waitForTimeout(700);
    expect(await page.evaluate(() => !!document.querySelector('#sheet[data-who="pc"][data-open="1"]')), `${tag}: player row opens Player check`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    expect(await page.evaluate(() => !document.querySelector('#sheet[data-open="1"]')), `${tag}: Escape closes Player check`); }
  // schedule edge tabs
  const se = await page.$$('[data-powtab]');
  if (se.length) { const last = se[se.length - 1]; await last.scrollIntoViewIfNeeded(); await last.click(); await page.waitForTimeout(400);
    expect(await page.evaluate(() => POW.tab) === await last.getAttribute("data-powtab"), `${tag}: schedule edge tab`); }
  // key targets → Build offer opens the trade builder (only while trades are open: the season run)
  if (mode === "late") { await page.evaluate(() => { const y = poLeagues().find(z => tradeWin(z.lg).open && PO.L[z.lg.league_id] && PO.L[z.lg.league_id].status[PO.L[z.lg.league_id].me] !== "out"); if(y) poPick(y.lg.league_id); });
    await page.waitForTimeout(1500);
    const bo = await page.$(".pwsec [data-edbuild]");
    if (expect(!!bo, `${tag}: Build offer on a key target`)) { await bo.scrollIntoViewIfNeeded(); await bo.click(); await page.waitForTimeout(1200);
      expect(await page.evaluate(() => typeof TR !== "undefined" && TR.get && TR.get.length > 0), `${tag}: trade builder opened with the target`); } }
  await page.screenshot({ path: `${OUT}/walk-${tag}.png` });
  expect(!errs.length, `${tag}: page errors: ${errs.slice(0, 3).join(" | ")}`);
  console.log(`${tag}: done`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  for (const mode of ["late", "po"]) for (const [W, H] of [[1440, 900], [390, 844]]) await run(browser, mode, W, H);
  await browser.close();
  console.log(fails.length ? "FAIL:\n- " + fails.join("\n- ") : "ALL PASS");
})();
