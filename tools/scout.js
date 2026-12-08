// Leaguemate Report check: node tools/scout.js <shots dir>
// Signs in with the mock, opens the report from the URL (?go=scout&u=rival), checks the compiled numbers against the
// mock's known answers, then the search box, an unknown username, the Managers link and the ask bar. Desktop + phone.
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots";
const fails = [];
const expect = (ok, what) => { if (!ok) fails.push(what); };
async function run(browser, W, H, tag){
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 600 ? 2 : 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  page.on("pageerror", e => errs.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await ctx.route("**/*", async r => { const url = r.request().url();
    if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
    const data = route(url); if (data) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) });
    if (url.includes("fonts.g")) return r.abort();
    return r.fulfill({ status: 404, body: "null", headers: { "access-control-allow-origin": "*" } }); });
  await page.goto("http://localhost:8765/index.html?go=scout&u=rival");
  await page.waitForTimeout(1200);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForSelector(".schero", { timeout: 40000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${tag}-1.png` });
  await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
  const R = await page.evaluate(() => { const R = SC.R; return { name: R.user.name, joined: new Date(R.joined).toISOString().slice(0, 7), first: R.firstSeason, now: R.now, career: R.career, titles: R.titles, po: R.playoffs,
    score: R.score.v, tier: R.tier.name, badges: R.badges.map(b => b.t), angles: R.angles.map(a => a.t.replace(/<[^>]+>/g, "")), checks: R.checks.map(c => (c.ok ? "ok " : "NO ") + c.label + ": " + c.detail),
    trades: R.trades.map(t => `${t.id} ${t.lg} got ${t.got.map(x => x.nm || "pick").join("+")} gave ${t.gave.map(x => x.nm || "pick").join("+")} edge ${t.edge == null ? "-" : Math.round(t.edge * 100)}`),
    sat: R.saturation.slice(0, 3).map(s => `${s.nm} ${s.n}/${s.of}`), eff: R.eff, act: R.activity, seasons: R.bySeason.map(s => `${s.season} ${s.w}-${s.l} t${s.titles}`), calls: R.calls }; });
  console.log(tag, JSON.stringify(R, null, 1));
  // known answers from tools/mock.js: 2024 + 2025 have 3 finished leagues each; one confirmed title (Dynasty Den 2025)
  expect(R.joined === "2023-08", "joined date from the id");
  expect(R.titles.n === 1 && R.titles.of === 6, "titles 1 of 6");
  expect(R.career.n === 9, "9 league-seasons (3 now + 6 past)");
  // the mock's current season has random records that don't balance: the check must catch exactly those 3 leagues
  expect(R.checks.filter(c => !c.startsWith("ok")).length === 1 && R.checks.some(c => c.startsWith("NO Leagues balance: 6 of 9")), "checks pass, and the balance check flags the 3 unbalanced mock leagues");
  expect(R.trades.some(t => t.startsWith("db-1")) && R.trades.some(t => t.startsWith("db-2")), "database trades merged");
  expect(R.seasons.length === 3, "three seasons charted");
  // second open is instant (device cache) and the search box works
  const t0 = Date.now(); await page.fill("#scq", "rival"); await page.click(".scsearch .pri"); await page.waitForSelector(".schero"); const dt = Date.now() - t0;
  console.log(tag, "cached reopen ms:", dt); expect(dt < 2500, "cached reopen fast");
  await page.fill("#scq", "nobody_here"); await page.click(".scsearch .pri"); await page.waitForSelector(".err", { timeout: 10000 });
  console.log(tag, "unknown:", await page.textContent(".err"));
  await page.screenshot({ path: `${OUT}/${tag}-err.png` });
  // Managers → Full report
  await page.evaluate(() => go("managers")); await page.waitForSelector(".ccmgr", { timeout: 30000 }); await page.waitForTimeout(600);
  const minis = await page.$$eval(".scmini", els => els.length); console.log(tag, "Full report links on Managers:", minis); expect(minis > 0, "Managers links");
  if (minis) { await page.click(".scmini"); await page.waitForSelector(".schero", { timeout: 30000 }); await page.waitForTimeout(800); console.log(tag, "from Managers:", await page.textContent(".scid .t b")); await page.screenshot({ path: `${OUT}/${tag}-mgr.png` }); }
  const asks = await page.evaluate(() => ["scout rival", "who is rival", "is this guy a shark"].map(q => q + " → " + interpret(q).list[0].label));
  console.log(tag, "ask bar:", asks.join(" | "));
  // empty state
  await page.evaluate(() => { SC.R = null; SC.err = null; SC.q = ""; go("scout"); }); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${tag}-empty.png` });
  console.log(errs.length ? errs.join("\n") : `${tag}: no errors`); if (errs.length) fails.push(tag + " page errors");
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  await run(browser, 1440, 900, "sc-desk");
  await run(browser, 390, 844, "sc-phone");
  await browser.close();
  console.log(fails.length ? "FAIL: " + fails.join("; ") : "ALL PASS");
  process.exit(fails.length ? 1 : 0);
})();
