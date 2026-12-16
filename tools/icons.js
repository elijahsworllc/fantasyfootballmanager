// FFU icons (Dec 16): the refined Orbit badge (FFU2.badge in tools/brand-badge.js) on every icon.
// Run:  node tools/icons.js  -> apple-touch-icon.png, icon-192/512.png, brand/app-icon-1024.png, favicon-16/32/48.png, favicon.ico, favicon.svg.
// og-image.jpg (1200x630 social card) is the approved product card from the Dec 12 icon thread, kept as a file.
const fs = require("fs"), path = require("path"), out = f => path.join(__dirname, "..", f);
let chromium; try{ ({ chromium } = require("playwright")); }catch(e){ ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
const ico = pngs => { const head = Buffer.alloc(6 + 16*pngs.length); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length; pngs.forEach(([n, buf], i) => { const e = 6 + 16*i; head.writeUInt8(n >= 256 ? 0 : n, e); head.writeUInt8(n >= 256 ? 0 : n, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12); off += buf.length; });
  return Buffer.concat([head, ...pngs.map(p => p[1])]); };
(async () => { const b = await chromium.launch(), p = await b.newPage();
  await p.setContent("<!doctype html><body></body>"); await p.addScriptTag({ path: out("tools/brand-badge.js") });
  const draw = n => p.evaluate(n => { const cv = document.createElement("canvas"); cv.width = cv.height = n; FFU2.badge(cv.getContext("2d"), n, { bg: n > 48 }); return cv.toDataURL("image/png"); }, n)
    .then(d => Buffer.from(d.split(",")[1], "base64"));
  for(const [f, n] of [["brand/app-icon-1024.png", 1024], ["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]]) fs.writeFileSync(out(f), await draw(n));
  const pngs = []; for(const n of [16, 32, 48]){ const buf = await draw(n); fs.writeFileSync(out(`favicon-${n}.png`), buf); pngs.push([n, buf]); }
  fs.writeFileSync(out("favicon.ico"), ico(pngs));
  fs.writeFileSync(out("favicon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="48" height="48" viewBox="0 0 48 48"><image width="48" height="48" xlink:href="data:image/png;base64,${pngs[2][1].toString("base64")}"/></svg>\n`);
  await b.close(); console.log("icons: wrote app icons, favicons, favicon.ico and favicon.svg"); })();
