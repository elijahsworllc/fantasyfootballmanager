// Data Center check: node tools/datacenter.js <shots dir>
// Playoff mock (MOCK_LATE + MOCK_PO: week 16, semifinals). Opens ?go=datacenter on a desktop and a phone, reports every edge and
// every checked-and-cut situation, checks the numbers are sane, and screenshots the page. Also checks the pure math on a
// hand-built case: a Questionable starter on Sunday night whose bench pivots all play at 1:00.
process.env.MOCK_LATE = "1"; process.env.MOCK_PO = "1";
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
  await page.goto("http://localhost:8765/index.html?go=datacenter");
  await page.waitForTimeout(1200);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForSelector(".dchero", { timeout: 30000 });
  await page.waitForTimeout(6000);   // kickoffs, transactions and the playoff brackets land
  const info = await page.evaluate(() => { const A = dcAll();
    return {n: A.n, live: A.live, skip: A.skip.length, edges: A.E.map(e => ({kind: e.kind, lg: dcName(e.lid), gain: +(e.gain*100).toFixed(2), who: e.kind === "late" ? `${e.f.full} (${e.f.status}, ${kickLabel(e.kf)}) → ${e.fa.f.full} ${kickLabel(e.fa.k)}${e.late ? " late bench " + e.late.full : ""}` : `${e.who} → take ${e.top.f.full} ${e.top.f.eff.toFixed(1)} (next ${e.nextV.toFixed(1)}), act p ${e.act.p} n ${e.act.n}`,
      drop: e.drop ? (e.drop.open ? "open spot" : e.drop.f.full) : null, title: e.title})), checked: A.C.slice(0, 12).map(c => dcName(c.lid) + ": " + c.t)}; });
  console.log(tag, JSON.stringify(info, null, 1));
  const bad = info.edges.filter(e => !(e.gain >= 0.5 && e.gain < 60));
  if (bad.length) errs.push("edge gains out of range: " + JSON.stringify(bad));
  // the math on a fixed case
  const m = await page.evaluate(() => { const p = 1 - FACTOR.Questionable, base = 4 - 12;
    const g = p*(dcWin(base + 11) - dcWin(base + 0)); return {p, g: +(g*100).toFixed(2), even: +(dcWin(0)*100).toFixed(1)}; });
  console.log(tag, "math:", JSON.stringify(m));
  if (m.even !== 50) errs.push("dcWin(0) should be 50%");
  if (!(m.g > 1 && m.g < 5)) errs.push("fixed-case gain looks wrong: " + m.g);
  await page.screenshot({ path: `${OUT}/${tag}.png` });
  await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
  const cards = await page.$$eval(".dccard h3", els => els.map(e => e.textContent));
  console.log(tag, "cards:", cards.join(" | "));
  // forced late swap: make one of my WR starters Questionable on Monday night, move my bench WRs to the earliest Sunday game,
  // and put one unrostered WR on Monday night too. The page should find exactly that pivot.
  const forced = await page.evaluate(() => {
    const K = S.kick[S.week]; if(!K || !K.ok) return {err: "no kickoffs"};
    const mon = K.games[K.games.length - 1], sun = K.games.find(g => ET(g.ts).getDay() === 0 && g.ts > Date.now());
    const alive = z => { const y = S.raw.find(q => q.lg.league_id === z.league.league_id), m = y && poMine(y); return !(m && m.s === "knocked"); };
    const r = S.results.find(z => z.match && z.slots && z.sev !== "off" && alive(z)), x = r && S.raw.find(y => y.lg.league_id === r.league.league_id);
    if(!r || !mon || !sun) return {err: "no league or games"};
    const P = id => S.proj[id].player, wrSlot = r.slots.findIndex(s => s === "WR"), wr = r.current[wrSlot];
    if(!wr || wr === "0") return {err: "no WR starter"};
    P(wr).team = mon.teams[0]; P(wr).injury_status = "Questionable";
    const starters = new Set(r.current); (x.mine.players || []).filter(p => !starters.has(p) && ["WR","RB","TE"].includes(P(p) && P(p).position)).forEach(p => { P(p).team = sun.teams[0]; P(p).injury_status = null; const st = S.proj[p].stats || {}; for(const k in st) st[k] *= .3; });
    const rost = new Set(x.rosters.flatMap(q => q.players || [])), fa = Object.keys(S.proj).find(id => P(id) && P(id).position === "WR" && !rost.has(id) && S.proj[id].stats && S.proj[id].stats.pts_ppr > 9);
    P(fa).team = mon.teams[1]; P(fa).injury_status = null;
    runAnalysis(); render();
    const A = dcAll(), e = A.E.find(z => z.kind === "late" && z.f.pid === wr);
    return e ? {ok: true, lg: dcName(e.lid), who: e.f.full, fa: e.fa.f.full, faIsMine: e.fa.id === fa, gain: +(e.gain*100).toFixed(2), news: dcTime(e.news), late: e.late && e.late.full, early: e.early.map(g => g.full)} : {err: "late swap not found", checked: A.C.filter(c => c.lid === r.league.league_id).map(c => c.t)};
  });
  console.log(tag, "forced late swap:", JSON.stringify(forced));
  if (!forced.ok) errs.push("forced late swap: " + JSON.stringify(forced));
  await page.waitForTimeout(500);
  const card = page.locator(".dccard", { hasText: "pivot locks before the news" }).first();
  if (await card.count()) await card.screenshot({ path: `${OUT}/${tag}-late.png` }); else errs.push("late-swap card not rendered");
  // reachable from the ask bar and the jump list
  const asks = await page.evaluate(() => ["data center", "any late swap edges", "scoring edges"].map(q => q + " → " + interpret(q).list[0].label));
  console.log(tag, "ask bar:", asks.join(" | "));
  console.log(errs.length ? errs.join("\n") : `${tag}: no errors`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  await run(browser, 1440, 900, "dc-desk");
  await run(browser, 390, 844, "dc-phone");
  await browser.close();
})();
