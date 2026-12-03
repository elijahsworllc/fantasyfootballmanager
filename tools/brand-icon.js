// FFU Home Screen icon (chosen Nov 30, 2026): the mark in black and graphite on white, with a few black star twinkles.
// Run:  node tools/brand-icon.js  -> apple-touch-icon.png (iPhone), icon-192.png / icon-512.png (Android, install),
//       brand/app-icon-white-1024.png and brand/app-icon-white.svg. (tools/brand.js makes the in-app symbols and logo SVGs.)
const fs = require("fs");
const { F, L, PR, ROT } = require("./brand.js");
const band = (ryo, ryi) => `M${60-L} 60 A${L} ${ryo} 0 0 0 ${60+L} 60 A${L} ${ryi} 0 0 1 ${60-L} 60 Z`;
const GAP = 3.2, BAND = band(19, 11), lace = `M47 41.5 H73 M51 37.5 V45.5 M56.3 37 V45.8 M63.7 37 V45.8 M69 37.5 V45.5`;
const spark = (x, y, k, o, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})" opacity="${o}"><path d="M0 -${k} C${k*.1} -${k*.25}, ${k*.25} -${k*.1}, ${k} 0 C${k*.25} ${k*.1}, ${k*.1} ${k*.25}, 0 ${k} C-${k*.1} ${k*.25}, -${k*.25} ${k*.1}, -${k} 0 C-${k*.25} -${k*.1}, -${k*.1} -${k*.25}, 0 -${k} Z" fill="#0B0B0E"/></g>`;
const dot = (x, y, r, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#0B0B0E" opacity="${o}"/>`;
const twinkles = spark(96, 20, 3.4, .92) + spark(21, 28, 2.1, .7) + spark(102, 92, 1.8, .6, 12) + spark(16, 99, 2.6, .8) + spark(62, 108, 1.3, .5)
  + dot(84, 13, .55, .6) + dot(30, 15, .45, .45) + dot(109, 58, .5, .5) + dot(11, 66, .45, .45) + dot(79, 106, .5, .5) + dot(40, 110, .4, .4) + dot(107, 33, .4, .45) + dot(12, 44, .35, .4);
const svg = (size, bg = true) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120">
<defs>
  <clipPath id="cF"><path d="${F}"/></clipPath>
  <mask id="mP" maskUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="160"><rect x="-20" y="-20" width="160" height="160" fill="#fff"/><path d="${BAND}" fill="#000" stroke="#000" stroke-width="${GAP*2}" stroke-linejoin="round"/><path d="${lace}" stroke="#000" stroke-width="2.8"/></mask>
  <mask id="mW" maskUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="160"><rect x="-20" y="-20" width="160" height="160" fill="#fff"/><circle cx="60" cy="60" r="${PR+GAP}" fill="#000"/></mask>
  <radialGradient id="pl" cx="36%" cy="26%" r="82%"><stop offset="0" stop-color="#6E727B"/><stop offset=".3" stop-color="#3A3D44"/><stop offset=".7" stop-color="#18191D"/><stop offset="1" stop-color="#050506"/></radialGradient>
  <linearGradient id="rg" gradientUnits="userSpaceOnUse" x1="10" y1="60" x2="110" y2="60"><stop offset="0" stop-color="#1A1B1F"/><stop offset=".5" stop-color="#55595F"/><stop offset="1" stop-color="#141518"/></linearGradient>
  <radialGradient id="bg" cx="46%" cy="42%" r="80%"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#ECEDEF"/></radialGradient>
</defs>
${bg ? `<rect width="120" height="120" fill="url(#bg)"/>` : ""}${twinkles}
<g transform="translate(6 6) scale(.9)"><g transform="rotate(${ROT} 60 60)"><g clip-path="url(#cF)">
  <g mask="url(#mP)"><circle cx="60" cy="60" r="${PR}" fill="url(#pl)"/></g>
  <g mask="url(#mW)"><path d="${F}" fill="url(#rg)"/></g>
  <path d="${BAND}" fill="url(#rg)"/>
</g></g></g></svg>`;
const path = require("path"), out = f => path.join(__dirname, "..", f);
fs.writeFileSync(out("brand/app-icon-white.svg"), svg(1024));
let chromium; try{ ({ chromium } = require("playwright")); }catch(e){ ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
(async () => { const b = await chromium.launch(), p = await b.newPage();
  for(const [f, n, bg] of [["brand/app-icon-white-1024.png", 1024, true], ["apple-touch-icon.png", 180, true], ["icon-192.png", 192, true], ["icon-512.png", 512, true]]){
    await p.setViewportSize({ width: n, height: n }); await p.setContent(`<!doctype html><body style="margin:0;background:transparent">${svg(n, bg)}</body>`); await p.waitForTimeout(200);
    await p.screenshot({ path: out(f), omitBackground: !bg, clip: { x: 0, y: 0, width: n, height: n } }); }
  await b.close(); console.log("brand-icon: wrote apple-touch-icon.png, icon-192.png, icon-512.png, brand/app-icon-white-1024.png and .svg"); })();
