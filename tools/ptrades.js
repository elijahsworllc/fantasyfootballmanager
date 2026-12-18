// Playoff trades check (late-season mock): node tools/ptrades.js <shots dir>
// Week 13 of 14: "Devy Dreamers" (contending) and "Dynasty Degenerates 12T" (eliminated) have no trade deadline; the rest are closed. Opens Playoff Prep → Playoff trades,
// checks the closed state and its "still open" chips, then the open league: offers, their math and the target list.
process.env.MOCK_LATE = "1";
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots";
const fails = []; const expect = (ok, what) => { if (!ok) fails.push(what); };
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
  await page.goto("http://localhost:8765/index.html?go=playoffs");
  await page.waitForTimeout(1200);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForSelector(".pohero", { timeout: 30000 });
  await page.evaluate(() => { PO.lid = "900000"; PO.tab = "trades"; render(); });
  await page.waitForSelector(".ptclosed, .pthead", { timeout: 60000 });
  // the "still open to trades" list fills in as each league's race is worked out in the background
  await page.waitForFunction(() => document.querySelector(".ptopen") || poLeagues().every(y => PO.L[y.lg.league_id]), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(500);
  const closed = await page.$eval(".ptpane", el => el.innerText.replace(/\s+/g, " ").slice(0, 220));
  console.log(tag, "league 1:", closed);
  expect(/Trading is closed/.test(closed) && /Devy Dreamers/.test(closed) && !/Dynasty Degenerates/.test(closed), "closed state with the open league named");
  await page.screenshot({ path: `${OUT}/${tag}-closed.png` });
  await page.click('.ptopen [data-polg="900001"]');
  await page.waitForSelector(".pthead", { timeout: 90000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${tag}-1.png` });
  await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
  const R = await page.evaluate(() => { const r = PT.res["900001"]; if(!r || r.err) return {err: r && r.err};
    const L = r.L, D = PO.L["900001"];
    // recompute every offer's gain from scratch, and check fairness bounds
    const chk = r.offers.map(o => { const out = new Set(o.give.concat(o.drop ? [o.drop] : []).filter(a => a.pos !== "PICK").map(a => a.id));
      const after = ptPP(L, L.me.ids.filter(id => !out.has(id)).concat(o.get.map(a => a.id)), r.weeks, {});
      return {get: o.get.map(optName).join("+"), give: o.give.map(optName).join("+"), gain: +o.gain.toFixed(2), re: +(after - r.base).toFixed(2), r: +o.r.toFixed(3), acc: +o.acc.toFixed(2), st: o.st, title: o.ev && o.ev.me ? [o.ev.me.t0, o.ev.me.t1].map(x => +x.toFixed(3)) : null}; });
    return {weeks: r.weeks, base: +r.base.toFixed(2), me: D.status[D.me], offers: chk, tested: r.tested, targets: r.targets.map(x => `${optName(x.a)} +${x.gain.toFixed(1)} (${x.st})`)}; });
  console.log(tag, JSON.stringify(R, null, 1));
  expect(!R.err, "no error");
  expect(R.weeks && R.weeks.length >= 1 && R.weeks.every(w => w >= 15), "only playoff weeks counted");
  expect(R.offers && R.offers.length > 0, "offers found");
  expect((R.offers || []).every(o => Math.abs(o.gain - o.re) < .01), "offer gains recompute exactly");
  expect((R.offers || []).every(o => o.r >= .92 && o.r <= 1.10), "offers fair to the partner");
  expect((R.offers || []).every(o => o.gain >= 1), "every offer adds at least a point a week");
  // the builder opens with the trade loaded
  if (R.offers && R.offers.length) { await page.click(".ptoff [data-edbuild]"); await page.waitForTimeout(1500);
    const tb = await page.evaluate(() => ({lid: TR.lid, give: TR.give.map(a => a.name), get: TR.get.map(a => a.name)})); console.log(tag, "builder:", JSON.stringify(tb));
    expect(tb.lid === "900001" && tb.give.length && tb.get.length, "trade builder loaded"); }
  console.log(errs.length ? errs.join("\n") : `${tag}: no errors`); if (errs.length) fails.push(tag + " page errors");
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  await run(browser, 1440, 900, "pt-desk");
  await run(browser, 390, 844, "pt-phone");
  await browser.close();
  console.log(fails.length ? "FAIL: " + fails.join("; ") : "ALL PASS");
  process.exit(fails.length ? 1 : 0);
})();
