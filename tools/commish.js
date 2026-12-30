// Commissioner screen test (Dec 29): mocked data where you run two leagues (NONE=1: none), every tool, date and message.
// Serve the repo root on :8765 first. node tools/commish.js [outdir] [width]
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const { commishMsg } = require("../api/push.js");
const OUT = process.argv[2] || "/tmp/shots", W = +(process.argv[3] || 1280), NONE = !!process.env.NONE;
require("node:fs").mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: 900 }, serviceWorkers: "block" }), p = await ctx.newPage(), errs = []; let bad = 0, runs = 0;
  const ck = (n, v) => { console.log((v ? "ok    " : "FAIL  ") + n); if (!v) bad++; }, click = s => p.locator(s + ":visible").first().click(), cur = f => p.evaluate(`(${f})(COM.L.find(m => m.id === COM.lid))`);
  p.on("pageerror", e => errs.push(e.message)); p.setDefaultTimeout(8000);
  const own = new Set();
  await ctx.route("**/*", async r => { const url = r.request().url(), u = new URL(url);
    if (url.startsWith("http://localhost") && !u.pathname.startsWith("/api/")) return serveLocal(r);
    let data = route(url); const m = u.pathname.match(/^\/v1\/league\/(\d+)\/users$/);
    if (m && data && !NONE) { if (own.size < 2) own.add(m[1]); if (own.has(m[1])) { runs++; data = data.map(x => x.display_name === "jahswor" ? { ...x, is_owner: true } : x); } }
    return data ? r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) }) : r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }); });
  await p.addInitScript(() => localStorage.setItem("cc:username", '"jahswor"'));
  await p.goto("http://localhost:8765/index.html?go=commish"); await p.waitForSelector(".cmshell", { timeout: 40000 }); await p.waitForTimeout(1500);
  if (NONE) {
    ck("no leagues: the page offers a new one", await p.evaluate(() => !!document.querySelector(".cmnone") && !document.querySelector(".cmbar") && !cmOn()));
    await p.screenshot({ path: `${OUT}/commish-none.png` });
  } else {
    const n = await p.evaluate(() => COM.L.length);
    ck("lists the leagues you run", n === 2 && await p.evaluate(() => cmOn()));
    for (const t of ["check", "dues", "messages", "managers", "rules", "settings"]) { await click(`[data-cmtab="${t}"]`); const x = await p.innerText(".cmwork"); ck(`${t} opens`, x.length > 60 && !/undefined|NaN|\[object/.test(x)); await p.screenshot({ path: `${OUT}/commish-${t}.png` }); }
    await click('[data-cmtab="messages"]'); const y = await p.evaluate(() => COM.Y);
    await p.fill('.cmwork [data-cmf="due"]', `${y}-04-01`); await p.keyboard.press("Tab"); await p.waitForTimeout(300);
    ck("a dues date writes three reminders", await cur("m => cmMsgs(m).filter(z => z.g === 'due').length") === 3);
    ck("reminders never tag you", !(await cur("m => cmMsgs(m).map(z => z.x).join()")).includes("@jahswor"));
    await click('[data-cmtab="dues"]'); await p.locator("[data-cmpaid]:visible").first().click(); await p.waitForTimeout(150); ck("a payment counts", await cur("m => cmDues(m).n") === 1);
    await click('[data-cmtab="rules"]'); await click('[data-cmopen="veto"]'); await click('[data-cmrule="veto"][data-i="1"]'); ck("a house rule changes", /league vote/.test(await cur("m => cmText(m)")));
    await click('[data-cmall]'); ck("rules copy to the other league", await p.evaluate(() => COM.L.every(m => cmHouse(m).find(r => r.k === "veto").i === 1)));
    ck("last year's choices carry over", await p.evaluate(() => { const m = COM.L[0], k = "com:" + m.id, n = { ...m, id: "999", pid: m.id }; COM.Y++; const c = cmGet("com", n), ok = c.rules.veto === 1 && !c.msg && !c.tick; COM.Y--; return ok; }));
    ck("synced with your account", await p.evaluate(() => Object.keys(localSyncData()).some(k => k.startsWith("com:"))));
    ck("account sync is not the alerts check", await p.evaluate(() => /user_state/.test(String(pushState)) && /pushManager/.test(String(alertState))));
  }
  ck("fits the screen", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const i = [{ d: "2027-03-02", t: "Dues are open", n: "A" }, { d: "2027-03-02", t: "Dues are open", n: "B" }];
  ck("one alert a day", /A, B/.test(commishMsg({ i }, "2027-03-02").body) && commishMsg({ i, on: "2027-03-02" }, "2027-03-02") === null && commishMsg({ i }, "2027-03-03") === null);
  ck("no page errors", !errs.length); if (errs.length) console.log(errs.join("\n"));
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
