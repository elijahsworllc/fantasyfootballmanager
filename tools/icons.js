// FFU favicons and social card, drawn by the same ffuMarkDraw() the site uses for its small crystal ball mark (src/orb.js).
// Run:  node tools/icons.js  -> favicon-16/32/48.png, favicon.ico (16+32+48), favicon.svg (wraps the 48px PNG for pages that ask for SVG),
//       og-image.jpg (1200x630 social card). App icons (apple-touch-icon, icon-192/512) were drawn from the same mark on Dec 5.
const fs = require("fs"), path = require("path"), out = f => path.join(__dirname, "..", f);
let chromium; try{ ({ chromium } = require("playwright")); }catch(e){ ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
const orb = fs.readFileSync(out("src/orb.js"), "utf8");
const mark = orb.slice(0, orb.indexOf("const ORB2_VIS"));   // constants + ffuMarkDraw, nothing that touches the page
const lib = `<script>const reduceMotion = () => true;\n${mark}\n</script>`;

// one PNG per size, packed into an .ico (PNG-in-ICO works in every current browser and in Google's favicon fetcher)
const ico = pngs => { const head = Buffer.alloc(6 + 16*pngs.length); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length; pngs.forEach(([n, buf], i) => { const e = 6 + 16*i; head.writeUInt8(n >= 256 ? 0 : n, e); head.writeUInt8(n >= 256 ? 0 : n, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12); off += buf.length; });
  return Buffer.concat([head, ...pngs.map(p => p[1])]); };

const og = `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,800;1,900&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#04060f}
.bg{position:absolute;inset:0;background:url(${JSON.stringify("file://" + out("sky-4k.jpg"))}) 58% 46%/1500px auto no-repeat;opacity:.9}
.bg:after{content:"";position:absolute;inset:0;background:radial-gradient(500px 400px at 274px 315px,rgba(92,70,230,.28),transparent 70%),linear-gradient(90deg,rgba(4,6,15,.1),rgba(4,6,15,.55) 60%,rgba(4,6,15,.75))}
canvas{position:absolute;left:14px;top:55px;width:520px;height:520px}
.t{position:absolute;left:575px;top:150px;width:580px;font-family:"IBM Plex Sans",sans-serif;color:#E9EEFA}
.wm{font:italic 900 78px/0.9 "Barlow Condensed",Impact,sans-serif;letter-spacing:.5px;text-transform:uppercase;margin:0}
.wm b{display:block;font-weight:900;background:linear-gradient(90deg,#7FE6F2,#9C86FF 70%,#C59BFF);-webkit-background-clip:text;color:transparent}
.h{font-size:34px;font-weight:600;line-height:1.2;margin:34px 0 0;letter-spacing:-.2px}
.s{font-size:22px;font-weight:400;line-height:1.4;color:#AEB7CC;margin:14px 0 0}
.u{position:absolute;right:46px;bottom:34px;font:500 22px "IBM Plex Sans",sans-serif;color:#7FE6F2;letter-spacing:.2px}
</style></head><body><div class="bg"></div><canvas id="c" width="1120" height="1120"></canvas>
<div class="t"><p class="wm">Fantasy Football<b>Universe</b></p><p class="h">Every Sleeper league on one screen.</p>
<p class="s">Fix lineups before kickoff, find fair trades and get injury alerts on your phone.</p></div>
<div class="u">fantasyfootballuniverse.com</div>${lib}
<script>ffuMarkDraw(document.getElementById("c").getContext("2d"), 1120, 0, {});</script></body></html>`;

(async () => { const b = await chromium.launch(), p = await b.newPage();
  await p.setContent(`<!doctype html><body>${lib}</body>`);
  const pngs = [];
  for(const n of [16, 32, 48]){
    const data = await p.evaluate(n => { const cv = document.createElement("canvas"); cv.width = cv.height = n; ffuMarkDraw(cv.getContext("2d"), n, 0, {}); return cv.toDataURL("image/png"); }, n);
    const buf = Buffer.from(data.split(",")[1], "base64"); fs.writeFileSync(out(`favicon-${n}.png`), buf); pngs.push([n, buf]);
  }
  fs.writeFileSync(out("favicon.ico"), ico(pngs));
  fs.writeFileSync(out("favicon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="48" height="48" viewBox="0 0 48 48"><image width="48" height="48" xlink:href="data:image/png;base64,${pngs[2][1].toString("base64")}"/></svg>\n`);
  const tmp = out("tools/.og.html"); fs.writeFileSync(tmp, og);
  await p.setViewportSize({ width: 1200, height: 630 }); await p.goto("file://" + tmp, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: out("og-image.jpg"), type: "jpeg", quality: 88 }); fs.unlinkSync(tmp);
  await b.close(); console.log("icons: wrote favicon-16/32/48.png, favicon.ico, favicon.svg, og-image.jpg"); })();
