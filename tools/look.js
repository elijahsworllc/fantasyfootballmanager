// Screenshot helper: connects with mocked data and saves the home screen (and optionally the rail).
// node tools/look.js <outdir> <width> <height> <tag>   env: HOVER=1 to open the rail, EVAL="js" to print a value
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots"; const W = +(process.argv[3] || 1440), H = +(process.argv[4] || 900); const tag = process.argv[5] || "d";
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); const errs = [];
  page.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text()); });
  page.on("pageerror", e => errs.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  await ctx.route("**/*", async r => { const url = r.request().url();
    if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
    const data = route(url); if (data) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) });
    if (url.includes("fonts.g")) return r.abort();
    return r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } }); });
  await page.goto("http://localhost:8765/index.html" + (process.env.Q || ""));
  await page.waitForTimeout(1500);
  await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
  await page.waitForTimeout(+(process.env.WAIT || 9000));
  if (process.env.PRE) { await page.evaluate(process.env.PRE); await page.waitForTimeout(+(process.env.PREWAIT || 1500)); }
  await page.screenshot({ path: `${OUT}/${tag}-home.png` });
  await page.screenshot({ path: `${OUT}/${tag}-home-full.png`, fullPage: true });
  if (process.env.HOVER) { await page.hover("#ccrail"); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${tag}-rail.png` }); }
  if (process.env.EVAL) { const r = await page.evaluate(process.env.EVAL); console.log(JSON.stringify(r).slice(0, 4000)); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/${tag}-after.png` }); }
  console.log(errs.join("\n")); await browser.close();
})();
