// Trade database entry points in the app (Dec 19): Home go-to tile, phone menu, desktop rail, Trades card,
// Trade check and Compare links, footer, sign-in screen. Network mocked like tools/run.js.
// node tools/dblinks.js <shots dir>
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { route, serveLocal } = require("./mock.js");
const OUT = process.argv[2] || "/tmp/shots";
(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const run = async (tag, viewport) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    await ctx.route("**/*", async r => {
      const url = r.request().url();
      if (url.startsWith("http://localhost") && !new URL(url).pathname.startsWith("/api/")) return serveLocal(r);
      const data = route(url);
      if (data) return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(data) });
      return r.fulfill({ status: 404, body: "", headers: { "access-control-allow-origin": "*" } });
    });
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(`${tag} pageerror: ${e.message}`));
    const opened = []; await page.exposeFunction("__opened", u => opened.push(u));
    await page.addInitScript(() => { window.open = (u) => { window.__opened(u); return {}; }; });
    await page.goto("http://localhost:8765/index.html");
    await page.waitForSelector("#uname");
    const cta = await page.locator(".dbcta").getAttribute("href").catch(() => null);
    console.log(tag, "sign-in screen link:", cta);
    await page.screenshot({ path: `${OUT}/${tag}-0-connect.png` });
    await page.fill("#uname", "jahswor"); await page.click("#connectBtn");
    await page.waitForSelector("#lgbox", { timeout: 30000 }); await page.waitForTimeout(9000);
    const tiles = await page.$$eval(".gotools .gt", b => b.map(x => x.querySelector("b").textContent + (x.dataset.href ? "→" + x.dataset.href : "")));
    console.log(tag, "home tiles:", tiles.join(" | "));
    await page.evaluate(() => document.querySelector(".gotools").scrollIntoView({ block: "center" }));
    await page.screenshot({ path: `${OUT}/${tag}-1-home.png` });
    await page.click('.gotools .gt[data-href]'); await page.waitForTimeout(200);
    console.log(tag, "tile opens:", opened.splice(0).join(","));
    console.log(tag, "footer link:", await page.locator('.ffoot a[href="/database"]').count());
    const rail = await page.locator('.nvi[data-href="/database"]').count();
    console.log(tag, "rail items:", rail);
    if (viewport.width < 800) {
      await page.evaluate(() => { const b = document.querySelector('[data-menu], #menuBtn, .menubtn, [aria-label="Menu"]'); if (b) b.click(); });
      await page.waitForTimeout(700);
      const inMenu = await page.locator('#mpanel [data-href="/database"]').count();
      console.log(tag, "menu items:", inMenu);
      await page.screenshot({ path: `${OUT}/${tag}-2-menu.png` });
      await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    }
    await page.evaluate(() => { const b = document.querySelector('[data-go="trades"]'); if (b) b.click(); }); await page.waitForTimeout(1200);
    console.log(tag, "Trades card:", await page.locator('.optcta[href="/database"]').count());
    await page.evaluate(() => { const b = document.querySelector('[data-opentool="compare"]'); if (b) b.click(); }); await page.waitForTimeout(800);
    await browser.contexts(); await ctx.close();
  };
  await run("desk", { width: 1440, height: 900 });
  await run("phone", { width: 390, height: 844 });
  console.log(errs.length ? "ERRORS\n" + errs.join("\n") : "no errors");
  await browser.close();
})();
