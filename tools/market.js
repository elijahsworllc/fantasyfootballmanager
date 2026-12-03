// Market Watch + market projections (src/ui21.js) against the mock league data, with a fake /api/app/proj week.
// Run: python3 -m http.server 8765 (repo root), then: node tools/market.js [/tmp/shots-market]
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots-market";
// market lines for the first 120 mock players: Sleeper's stats moved up or down, with a 10th–90th range
function proj(){
  const players = {}, teams = {};
  route("https://api.sleeper.app/projections/nfl/2026/6?season_type=regular").forEach((e, i) => {
    const s = e.stats || {}, pos = e.player.position; if(!["QB","RB","WR","TE"].includes(pos) || i >= 120) return;
    const f = [1.45, 0.6, 1.1, 0.95, 1.3, 0.75][i % 6], st = {}, q = {};
    for(const k of ["pass_yd","pass_td","rush_yd","rush_att","rec","rec_yd"]) if(s[k]){ st[k] = +(s[k]*f).toFixed(2); q[k] = [+(st[k]*.4).toFixed(1), +(st[k]*.95).toFixed(1), +(st[k]*1.7).toFixed(1)]; }
    st.td = pos === "QB" ? 0.2 : 0.35 * f; q.td = [0, 0, 1];
    if(st.rec_yd) st.bonus_rec_yd_100 = +(0.05 * f).toFixed(3);
    players[e.player_id] = {stats: st, q, kick: Date.now() + 3*864e5, game: `${e.player.team}@XXX`, n: 24, src: i % 2 ? ["kalshi","polymarket"] : ["kalshi"]};
  });
  teams.BUF = {pts: 26.5, win: 0.71, kick: Date.now() + 3*864e5, game: "NYJ@BUF"}; teams.NYJ = {pts: 18.0, win: 0.29, kick: Date.now() + 3*864e5, game: "NYJ@BUF"};
  return {built: new Date().toISOString(), season: 2026, week: 6, players, teams};
}
(async () => {
  const browser = await chromium.launch();
  const errs = [], results = [];
  for (const vp of [{ width: 390, height: 844, name: "phone" }, { width: 1400, height: 900, name: "desktop" }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(`${vp.name} pageerror: ${e.message}`));
    let projCalls = 0;
    await ctx.route("**/*", async r => {
      const url = r.request().url();
      if (url.includes("/api/app/proj?card=1")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ weeks: [12, 13], players: 64, scorings: { ppr: { n: 64, maeSleeper: 6.1, maeMarket: 5.4, marketCloser: 0.59, orderSleeper: 0.63, orderMarket: 0.68 } } }) });
      if (url.includes("/api/app/proj")) { projCalls++; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(proj()) }); }
      if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
      const data = route(url);
      if (data) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) });
      return r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
    });
    await page.goto("http://localhost:8765/index.html?home=classic");
    await page.waitForTimeout(1500);
    await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
    await page.waitForSelector("#lgbox", { timeout: 20000 }); await page.waitForTimeout(1500);
    // market numbers reach pinfo(): Sleeper vs market for a rostered player, scoring unchanged until the switch
    const before = await page.evaluate(() => { const x = S.raw.find(r => r && r.mine && r.lg.status === "in_season"); const pid = x.mine.players.find(id => { const f = pinfo(id, x.lg); return f && f.mk; }); const f = pinfo(pid, x.lg); return { pid, lg: x.lg.league_id, sl: f.sl, mk: f.mk && f.mk.raw, raw: f.raw, useM: f.useM, src: MKT_SRC.get() }; });
    results.push(`${vp.name}: proj calls ${projCalls}; player ${before.pid}: Sleeper ${before.sl.toFixed(2)}, market ${before.mk && before.mk.toFixed(2)}, scored ${before.raw.toFixed(2)} (useM ${before.useM}, setting ${before.src})`);
    if (!before.mk) errs.push(`${vp.name}: no market projection on a rostered player`);
    if (before.useM || Math.abs(before.raw - before.sl) > 1e-9) errs.push(`${vp.name}: lineups used market numbers before the switch`);
    await page.evaluate(() => go("odds")); await page.waitForTimeout(900);
    const page1 = await page.evaluate(() => ({ card: (document.querySelector(".mkcard b") || {}).textContent, h1: (document.querySelector(".h1") || {}).textContent, rows: document.querySelectorAll(".mkrow").length, up: [...document.querySelectorAll(".wxlist h2")].map(h => h.textContent), cards: document.querySelectorAll(".lvgrid .wxcard").length }));
    results.push(`${vp.name}: card "${page1.card}"; page "${page1.h1}", ${page1.rows} player rows, sections ${JSON.stringify(page1.up)}, ${page1.cards} game card(s)`);
    if (page1.h1 !== "Market Watch" || !page1.rows) errs.push(`${vp.name}: Market Watch didn't render rows`);
    await page.screenshot({ path: `${OUT}/${vp.name}-market.png`, fullPage: true });
    // switch lineups to market projections: the same player's scored number changes to the market's
    await page.click('[data-mktsrc="market"]'); await page.waitForTimeout(600);
    const after = await page.evaluate(b => { const x = S.raw.find(r => r && r.lg && r.lg.league_id === b.lg); const f = pinfo(b.pid, x.lg); return { raw: f.raw, useM: f.useM, src: MKT_SRC.get(), on: !!document.querySelector('[data-mktsrc="market"].on') }; }, before);
    results.push(`${vp.name}: after switch: scored ${after.raw.toFixed(2)} (useM ${after.useM}, setting ${after.src}, button on ${after.on})`);
    if (!after.useM || Math.abs(after.raw - before.mk) > 1e-9 || !after.on) errs.push(`${vp.name}: switch to market didn't take effect`);
    await page.screenshot({ path: `${OUT}/${vp.name}-market-on.png` });
    await page.click('[data-mktsrc="sleeper"]'); await page.waitForTimeout(300);
    // ⌘K finds it, and the rail lists it on desktop
    const found = await page.evaluate(() => { const I = interpret("what are the betting odds for my players"); const list = Array.isArray(I) ? I : (I && (I.items || I.results || I.top)) || []; return { labels: list.slice(0, 3).map(x => x.label), keys: I && !Array.isArray(I) ? Object.keys(I).slice(0, 8) : null, raw: JSON.stringify(I).slice(0, 200) }; });
    results.push(`${vp.name}: ask bar "what are the betting odds for my players" → ${found.labels.length ? found.labels.join(" | ") : found.raw}`);
    if (!JSON.stringify(found).includes("Market Watch")) errs.push(`${vp.name}: ask bar doesn't offer Market Watch`);
    if (vp.name === "desktop") { await page.evaluate(() => go("weather")); await page.waitForTimeout(500);
      const rail = await page.evaluate(() => [...document.querySelectorAll(".nvg.open .nvi .cl, .cci .cl")].map(s => s.textContent.trim()));
      results.push(`desktop: rail on Weather Watch (open stage): ${rail.join(", ")}`); if (!rail.includes("Market Watch")) errs.push("desktop: Market Watch missing from the rail on Weather Watch"); }
    await ctx.close();
  }
  await browser.close();
  console.log(results.join("\n"));
  console.log(errs.length ? "PROBLEMS:\n" + errs.join("\n") : "market test: all checks passed");
  process.exit(errs.length ? 1 : 0);
})();
