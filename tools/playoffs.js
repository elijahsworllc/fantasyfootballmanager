// Playoff Prep check (late-season mock): node tools/playoffs.js <shots dir>
// Sets MOCK_LATE itself (week 13 of 14, a median league and a division league), opens the screen on a desktop and a phone,
// cycles leagues, and checks the tiers and the roster render without errors.
process.env.MOCK_LATE = "1";
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots";
async function run(browser, W, H, tag){
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 600 ? 2 : 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  page.on("pageerror", e => errs.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await ctx.route("**/*", async r => { const url = r.request().url();
    if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
    const data = route(url); if (data) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) });
    if (url.includes("fonts.g")) return r.abort();
    return r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }); });
  await page.goto("http://localhost:8765/index.html?go=playoffs");
  await page.waitForTimeout(1200);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForSelector(".pohero", { timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${tag}-1.png` });
  await page.screenshot({ path: `${OUT}/${tag}-1full.png`, fullPage: true });
  const info = await page.evaluate(() => Object.values(PO.L).map(D => D.err ? {err: D.err} : ({lg: D.lg.name, exact: D.R.exact, me: D.status[D.me], tiers: D.status.join(","), po: D.sim.map(s => Math.round(s.po*100)).join(",")})));
  console.log(tag, JSON.stringify(info, null, 0));
  // playoff waiver targets: wait for them, report what they found
  await page.waitForFunction(() => typeof POW !== "undefined" && POW.res[PO.lid], null, { timeout: 60000 }).catch(() => {});
  const wv = await page.evaluate(() => { const r = POW.res[PO.lid]; if(!r) return "no waiver result"; if(r.err || r.none) return r;
    return {drop: r.drop && pname(r.drop.id), faab: r.faab, weeks: r.weeks.map(x => x.w + ":" + x.k.toFixed(2)).join(","), list: r.list.map(c => `${pname(c.id)} ${c.p.position} +${c.per.toFixed(1)}/wk bid ${c.bid} | ${c.tags.map(t => t.t).join("; ")}`)}; });
  console.log(tag, "waivers:", JSON.stringify(wv, null, 1));
  await page.screenshot({ path: `${OUT}/${tag}-waivers.png`, fullPage: true });
  // the board and key targets
  const bd = await page.evaluate(() => ({tiles: [...document.querySelectorAll(".pbt")].map(b => b.textContent.replace(/\s+/g, " ").trim()), secs: [...document.querySelectorAll(".pbsh")].map(b => b.textContent.replace(/\s+/g, " ").trim()),
    rows: [...document.querySelectorAll(".pbrow")].map(b => b.querySelector(".pbn b").textContent + " | " + b.querySelector(".pbp").textContent + " | " + [...b.querySelectorAll(".pbf i")].map(i => i.textContent).join("; ")),
    targets: [...document.querySelectorAll(".pwsec")].filter(s => /Key playoff targets/.test(s.textContent)).map(s => [...s.querySelectorAll(".pwrow .pn b")].map(b => b.textContent.trim()).join(", "))}));
  console.log(tag, "board:", JSON.stringify(bd, null, 1));
  // key targets in a league still open to trades
  const open = await page.evaluate(() => { const y = poLeagues().find(z => tradeWin(z.lg).open && PO.L[z.lg.league_id] && !["out"].includes(PO.L[z.lg.league_id].status[PO.L[z.lg.league_id].me])); if(y) poPick(y.lg.league_id); return y && y.lg.name; });
  await page.waitForTimeout(2500);
  const kt = await page.evaluate(() => [...document.querySelectorAll(".pwsec")].filter(s => /Key playoff targets/.test(s.textContent)).map(s => [...s.querySelectorAll(".pwrow")].map(r => r.querySelector(".pn b").textContent.trim() + " | " + r.querySelector(".pwval").textContent.trim() + " | " + [...r.querySelectorAll(".pwt")].map(t => t.textContent).join("; "))));
  console.log(tag, "key targets in", open, JSON.stringify(kt, null, 1));
  if (tag === "po-desk") { const el = page.locator(".pwsec", { hasText: "Key playoff targets" }); if (await el.count()) await el.first().screenshot({ path: `${OUT}/${tag}-targets.png` }); }
  const asks = await page.evaluate(() => ["have I clinched", "what do I need to make the playoffs", "who has a bye"].map(q => q + " → " + interpret(q).list[0].label));
  console.log(tag, "ask bar:", asks.join(" | "));
  for (const k of [1, 2]) { await page.locator(".pbrow").nth(k).click(); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/${tag}-lg${k + 1}.png`, fullPage: W < 600 }); }
  if (W < 1100) { await page.click('[data-potab="roster"]'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${tag}-roster.png`, fullPage: true }); }
  const tiers = await page.$$eval(".ptierh", els => els.map(e => e.textContent.trim()));
  console.log(tag, "tiers:", tiers.join(" | "));
  console.log(errs.length ? errs.join("\n") : `${tag}: no errors`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  await run(browser, 1440, 900, "po-desk");
  await run(browser, 390, 844, "po-phone");
  await browser.close();
})();
