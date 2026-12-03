/* Sleeper moves test: Finish in Sleeper (no setup), the check FFU runs when you come back from Sleeper,
   and the optional one-tap setup: a fake sleeper.com (sign-in in its storage, a /graphql that answers "me"),
   the helper bookmarklet run on it, the hand-off back (postMessage + ack, the Sleeper tab closes), then the paste path. */
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots";
const TOK = "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjoiMTIzNDU2Nzg5In0.c2lnbmF0dXJlLXRlc3Qtb25seQ";
(async () => {
  const browser = await chromium.launch(); const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  let UID = null, SET = null;   // SET: {lid, rid, starters} makes Sleeper's matchups show that lineup
  await ctx.route("**/*", async r => {
    const req = r.request(), url = new URL(req.url());
    if(url.hostname === "sleeper.com"){
      if(url.pathname === "/graphql"){ const ok = req.headers()["authorization"] === TOK;
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ok ? { data: { me: { user_id: UID, username: "jahswor", display_name: "jahswor" } } } : { data: { me: null }, errors: [{ message: "unauthorized" }] }) }); }
      return r.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>Sleeper</title><body style="background:#1b1f2e;color:#fff;font:16px system-ui;padding:40px">Leagues<script>localStorage.setItem("analytics","eyJhbGciOiJub25lIn0.eyJmb28iOiJiYXJiYXoifQ.YWJjZGVmZ2hpams"); localStorage.setItem("persist:auth", JSON.stringify({token:"${TOK}"}));</script>` });
    }
    if(url.hostname === "localhost" && url.pathname === "/api/sleeper"){
      const b = JSON.parse(req.postData() || "{}"), tk = req.headers()["x-sleeper-token"];
      if(b.op === "me") return r.fulfill({ status: tk === TOK ? 200 : 401, contentType: "application/json", headers: {"access-control-allow-origin":"*"}, body: JSON.stringify(tk === TOK ? { data: { me: { user_id: UID, username: "jahswor", display_name: "jahswor" } } } : { error: "Sleeper signed you out", code: "unauthorized" }) });
      return r.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "Unable to confirm human. Please use captcha." }) });
    }
    if(url.hostname === "localhost" && !url.pathname.startsWith("/api/")) return serveLocal(r);
    let data = route(req.url());
    if(SET && data && url.pathname.includes(`/league/${SET.lid}/matchups/`)) data = data.map(m => m.roster_id === SET.rid ? Object.assign({}, m, {starters: SET.starters}) : m);
    if(data) return r.fulfill({ status: 200, contentType: "application/json", headers: {"access-control-allow-origin":"*"}, body: JSON.stringify(data) });
    return r.fulfill({ status: 404, body: "" });
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => errs.push("pageerror: " + e.message));
  await page.goto("http://localhost:8765/index.html?home=classic"); await page.waitForTimeout(1200);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForSelector("#lgbox", { timeout: 25000 }); await page.waitForTimeout(1500);
  UID = await page.evaluate(() => String(S.userId));
  // 0) Finish in Sleeper: no setup, the exact changes and a link into Sleeper
  const L = await page.evaluate(() => { const r = S.results.find(x => x.league && x.roster && x.moves && movesFor(x).length && !isDone(x.league.league_id)); return r && {lid: r.league.league_id, rid: r.roster.roster_id, opt: r.opt.slice()}; });
  if(!L) errs.push("no league with lineup moves in the mock");
  await page.evaluate(lid => { const b = document.createElement("button"); b.dataset.slplineup = lid; b.id = "tstLineup"; document.body.appendChild(b); b.click(); }, L.lid); await page.waitForTimeout(500);
  const fin = await page.evaluate(() => ({ sheet: SLP.sheet, text: (document.querySelector(".slpcard") || {}).textContent || "", link: (document.querySelector("[data-slpfin]") || {}).href || "" }));
  if(fin.sheet !== "finish" || !/Finish in Sleeper/.test(fin.text) || !/sleeper\.com\/(leagues|channels)\//.test(fin.link)) errs.push("finish sheet: " + JSON.stringify(fin).slice(0, 200));
  if(/password/i.test(fin.text)) errs.push("finish sheet mentions a password");
  await page.screenshot({ path: `${OUT}/c00-finish.png` });
  // coming back from Sleeper: not changed yet → asks; changed → marked done with no question
  await page.evaluate(lid => { BACK.lid = lid; BACK.ts = Date.now(); document.dispatchEvent(new Event("visibilitychange")); }, L.lid); await page.waitForTimeout(800);
  const notYet = await page.evaluate(lid => ({ done: isDone(lid), bar: !!(document.getElementById("backbar") && !document.getElementById("backbar").hidden) }), L.lid);
  if(notYet.done || !notYet.bar) errs.push("return without changes: " + JSON.stringify(notYet));
  SET = { lid: L.lid, rid: L.rid, starters: L.opt };
  await page.evaluate(lid => { BACK.lid = lid; BACK.ts = Date.now(); document.dispatchEvent(new Event("visibilitychange")); }, L.lid); await page.waitForTimeout(800);
  const yes = await page.evaluate(lid => ({ done: isDone(lid), toast: (document.querySelector(".toast") || {}).textContent || "" }), L.lid);
  if(!yes.done) errs.push("return with changes was not marked done: " + JSON.stringify(yes));
  await page.evaluate(lid => { store.set(doneKey(lid), false); }, L.lid); SET = null;
  // from Finish in Sleeper to one-tap setup
  await page.evaluate(lid => document.getElementById("tstLineup").click(), L.lid); await page.waitForTimeout(300);
  await page.click(".slpcard [data-slpconnect]"); await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/c01-connect-sheet.png`, fullPage: false });
  const cs = await page.evaluate(() => ({ sheet: SLP.sheet, steps: document.querySelectorAll(".slpcard .slpsteps > li").length, pw: !!document.getElementById("slpPw"), back: !!document.querySelector("[data-slpback]") }));
  if(cs.sheet !== "connect" || cs.steps !== 3 || cs.pw || !cs.back) errs.push("connect sheet: " + JSON.stringify(cs));
  // 1) the hand-off by postMessage: open sleeper.com from the sheet, run the helper there
  const href = await page.evaluate(() => slpHelperHref());
  const code = decodeURIComponent(href.replace(/^javascript:/, ""));
  const [pop] = await Promise.all([ctx.waitForEvent("page"), page.click("[data-slpopen]")]);
  await pop.waitForLoadState(); await pop.evaluate(code); await pop.waitForTimeout(700);
  await pop.screenshot({ path: `${OUT}/c02-helper-found.png` });
  const popText = await pop.evaluate(() => (document.getElementById("ffu-connect") || {}).textContent || "");
  if(!/Connected as @jahswor/.test(popText)) errs.push("helper text: " + popText.slice(0, 120));
  await page.waitForTimeout(1500);
  if(!pop.isClosed()) errs.push("the Sleeper tab did not close after connecting");
  const st1 = await page.evaluate(() => ({ on: slpOn(), sheet: SLP.sheet, plan: (SLP.plan || []).length }));
  if(!st1.on || st1.sheet !== "plan" || !st1.plan) errs.push("hand-off did not connect and continue to the move: " + JSON.stringify(st1));
  await page.screenshot({ path: `${OUT}/c03-connected.png` });
  // 2) the paste path: disconnect, paste the code the helper showed
  await page.evaluate(() => { SLP.clear(); SLP.plan = null; openSlp("connect"); }); await page.waitForTimeout(400);
  await page.click("#slpCodeForm").catch(() => {}); await page.evaluate(() => document.querySelectorAll(".slpcard details").forEach(d => d.open = true));
  await page.fill("#slpCode", "nonsense"); await page.click("#slpCodeForm button"); await page.waitForTimeout(300);
  const bad = await page.evaluate(() => (document.querySelector(".slpcard .acmsg.err") || {}).textContent || "");
  if(!/doesn't look like/.test(bad)) errs.push("bad code message: " + bad);
  const shown = "ffu1." + TOK;
  await page.fill("#slpCode", shown); await page.click("#slpCodeForm button"); await page.waitForTimeout(1000);
  if(!(await page.evaluate(() => slpOn()))) errs.push("paste path did not connect");
  // 3) helper on a page with no sign-in
  const pop2 = await ctx.newPage(); await pop2.goto("https://sleeper.com/leagues"); await pop2.evaluate(() => localStorage.clear()); await pop2.evaluate(code); await pop2.waitForTimeout(1200);
  const none = await pop2.evaluate(() => (document.getElementById("ffu-connect") || {}).textContent || "");
  if(!/Couldn.t find a Sleeper sign-in/.test(none)) errs.push("no-sign-in text: " + none.slice(0, 120));
  await pop2.screenshot({ path: `${OUT}/c04-helper-none.png` });
  // phone: Finish in Sleeper leads, setup tucked away
  const phone = await browser.newContext({ ...require("/opt/npm-tools/node_modules/playwright").devices["iPhone 13"] });
  await phone.route("**/*", async r => { const u = new URL(r.request().url()); if(u.hostname === "localhost" && !u.pathname.startsWith("/api/")) return serveLocal(r); const data = route(r.request().url()); return data ? r.fulfill({ status: 200, contentType: "application/json", headers: {"access-control-allow-origin":"*"}, body: JSON.stringify(data) }) : r.fulfill({ status: 404, body: "" }); });
  const pp = await phone.newPage(); pp.on("pageerror", e => errs.push("phone pageerror: " + e.message));
  await pp.goto("http://localhost:8765/index.html?home=classic"); await pp.waitForTimeout(1000);
  await pp.fill("#uname", "jahswor"); await pp.click("#connectBtn"); await pp.waitForSelector("#lgbox", { timeout: 25000 }); await pp.waitForTimeout(1200);
  await pp.evaluate(lid => { const b = document.createElement("button"); b.dataset.slplineup = lid; document.body.appendChild(b); b.click(); }, L.lid); await pp.waitForTimeout(500);
  await pp.screenshot({ path: `${OUT}/c05-phone-finish.png` });
  await pp.click(".slpcard [data-slpconnect]"); await pp.waitForTimeout(400);
  await pp.screenshot({ path: `${OUT}/c06-phone-connect.png` });
  const ph = await pp.evaluate(() => ({ lead: !!document.querySelector(".slpphone"), openSteps: [...document.querySelectorAll(".slpcard .slpsteps")].filter(o => !o.closest("details:not([open])")).length }));
  if(!ph.lead || ph.openSteps) errs.push("phone connect sheet: " + JSON.stringify(ph));
  console.log(errs.length ? "ERRORS\n" + errs.join("\n") : "NO ERRORS");
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
