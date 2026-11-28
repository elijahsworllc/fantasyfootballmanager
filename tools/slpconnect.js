/* FFU Connect test: a fake sleeper.com (sign-in in its storage, a /graphql that answers "me"),
   the helper bookmarklet run on it, and the hand-off back to the Command Center (postMessage, then the paste path). */
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots";
const TOK = "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjoiMTIzNDU2Nzg5In0.c2lnbmF0dXJlLXRlc3Qtb25seQ";
(async () => {
  const browser = await chromium.launch(); const errs = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  let UID = null;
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
    if(url.hostname === "localhost" && !url.pathname.startsWith("/api/")) return r.continue();
    const data = route(req.url());
    if(data) return r.fulfill({ status: 200, contentType: "application/json", headers: {"access-control-allow-origin":"*"}, body: JSON.stringify(data) });
    return r.fulfill({ status: 404, body: "" });
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => errs.push("pageerror: " + e.message));
  await page.goto("http://localhost:8765/index.html?home=classic"); await page.waitForTimeout(1200);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForSelector(".teamrow-list", { timeout: 25000 }); await page.waitForTimeout(1500);
  UID = await page.evaluate(() => String(S.userId));
  await page.evaluate(() => openSlp("connect")); await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/c01-connect-sheet.png`, fullPage: false });
  // password path explains the human check
  await page.click("#slpPwAlt > summary"); await page.fill("#slpWho", "jahswor"); await page.fill("#slpPw", "x"); await page.click("#slpForm button[type=submit]");
  await page.waitForTimeout(800);
  const pwMsg = await page.evaluate(() => (document.querySelector(".slpcard .acmsg.err") || {}).textContent || "");
  if(!/human check/.test(pwMsg)) errs.push("password path message: " + pwMsg);
  // 1) the hand-off by postMessage: open sleeper.com from the sheet, run the helper there
  const href = await page.evaluate(() => slpHelperHref());
  const code = decodeURIComponent(href.replace(/^javascript:/, ""));
  const [pop] = await Promise.all([ctx.waitForEvent("page"), page.click("[data-slpopen]")]);
  await pop.waitForLoadState(); await pop.evaluate(code); await pop.waitForTimeout(1500);
  await pop.screenshot({ path: `${OUT}/c02-helper-found.png` });
  const popText = await pop.evaluate(() => (document.getElementById("ffu-connect") || {}).textContent || "");
  if(!/Found @jahswor/.test(popText)) errs.push("helper text: " + popText.slice(0, 120));
  await page.waitForTimeout(800);
  const st1 = await page.evaluate(() => ({ on: slpOn(), sheet: SLP.sheet }));
  if(!st1.on || st1.sheet) errs.push("postMessage hand-off did not connect: " + JSON.stringify(st1));
  await page.screenshot({ path: `${OUT}/c03-connected.png` });
  // 2) the paste path: disconnect, paste the code the helper showed
  await page.evaluate(() => { SLP.clear(); openSlp("connect"); }); await page.waitForTimeout(400);
  await page.fill("#slpCode", "nonsense"); await page.click("#slpCodeForm button"); await page.waitForTimeout(300);
  const bad = await page.evaluate(() => (document.querySelector(".slpcard .acmsg.err") || {}).textContent || "");
  if(!/doesn't look like/.test(bad)) errs.push("bad code message: " + bad);
  const shown = await pop.evaluate(() => document.getElementById("ffu-code").value);
  await page.fill("#slpCode", shown); await page.click("#slpCodeForm button"); await page.waitForTimeout(1000);
  if(!(await page.evaluate(() => slpOn()))) errs.push("paste path did not connect");
  // 3) helper on a page with no sign-in
  const pop2 = await ctx.newPage(); await pop2.goto("https://sleeper.com/leagues"); await pop2.evaluate(() => localStorage.clear()); await pop2.evaluate(code); await pop2.waitForTimeout(1200);
  const none = await pop2.evaluate(() => (document.getElementById("ffu-connect") || {}).textContent || "");
  if(!/Couldn.t find a Sleeper sign-in/.test(none)) errs.push("no-sign-in text: " + none.slice(0, 120));
  await pop2.screenshot({ path: `${OUT}/c04-helper-none.png` });
  console.log(errs.length ? "ERRORS\n" + errs.join("\n") : "NO ERRORS");
  await browser.close(); process.exit(errs.length ? 1 : 0);
})();
