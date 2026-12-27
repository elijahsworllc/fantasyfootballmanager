// Branded media: picture cards (4:5, 1080x1350) and vertical videos (9:16, 1080x1920) from app captures.
// Every color, font and logo comes from outreach/brand.json, so a new brand package restyles everything at once.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { BRAND, DIR, ROOT, fmt } from "./util.mjs";

const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
const TMP = path.join(DIR, ".render"); fs.mkdirSync(TMP, { recursive: true });
const C = BRAND.colors, F = BRAND.fonts;
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fileUrl = p => "file://" + path.resolve(ROOT, p);

let browser = null;
export async function openBrowser() { if (!browser) browser = await chromium.launch(); return browser; }
export async function closeBrowser() { if (browser) await browser.close(); browser = null; }

// ---------- the shared frame: sky, logo + wordmark, headline, footer
const css = (W, H) => `
@import url('${fileUrl("outreach/fonts/fonts.css")}');
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:transparent}
.cv{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${C.bg};color:${C.ink};font-family:'${F.body}',sans-serif}
.sky{position:absolute;inset:0;background:url('${fileUrl(BRAND.background)}') center/cover;opacity:.9}
.shade{position:absolute;inset:0;background:radial-gradient(120% 70% at 20% 0%,rgba(7,10,26,.15),rgba(7,10,26,.55) 60%,rgba(7,10,26,.92))}
.top{position:absolute;left:64px;top:56px;display:flex;align-items:center;gap:20px}
.top img{width:84px;height:84px;border-radius:20px;box-shadow:0 6px 30px rgba(70,230,245,.25)}
.wm{font-family:'${F.headline}';font-style:italic;font-weight:900;font-size:50px;line-height:1;letter-spacing:.8px;text-transform:uppercase;white-space:nowrap}
.wm b{font-weight:900;background:${BRAND.gradient};-webkit-background-clip:text;background-clip:text;color:transparent}
.hl{font-family:'${F.headline}';font-style:italic;font-weight:900;text-transform:uppercase;line-height:.9;letter-spacing:.5px}
.hl .g{background:${BRAND.gradient};-webkit-background-clip:text;background-clip:text;color:transparent;padding-right:12px}
.sub{margin-top:26px;font-size:34px;line-height:1.3;color:${C.muted};font-weight:500}
.band{position:absolute;left:0;right:0;bottom:0;height:230px;background:linear-gradient(180deg,rgba(7,10,26,0),rgba(7,10,26,.92) 38%,${C.bg})}
.foot{position:absolute;left:64px;right:64px;bottom:52px;display:flex;justify-content:space-between;align-items:flex-end;font-size:28px}
.foot .site{font-weight:700;color:${C.ink};letter-spacing:.3px}
.foot .cta{color:${C.cyan};font-weight:600}
.chip{display:inline-block;font-family:'${F.mono}';font-size:20px;letter-spacing:2px;text-transform:uppercase;color:${C.dim};border:1px solid ${C.line};border-radius:999px;padding:8px 16px;background:rgba(7,10,26,.6)}
.panel{position:absolute;left:64px;right:64px;background:${C.panel};border:1px solid ${C.line};border-radius:28px;backdrop-filter:blur(6px)}
.phone{position:absolute;border-radius:64px;background:#0b0f22;border:16px solid #1b2140;box-shadow:0 0 0 2px #2c3563,0 30px 80px rgba(0,0,0,.6),0 0 120px rgba(155,123,255,.25);overflow:hidden}
.phone img{display:block;width:100%}
`;
const frame = (W, H, inner, { headline, sub, hlTop = 200, hlSize = 112, maxBottom, foot = true, chip } = {}) => {
  const lines = String(headline || "").split("|");
  const hl = headline ? `<div class="hl" style="font-size:${hlSize}px">${lines.map((l, i) => i === lines.length - 1 && lines.length > 1 ? `<span class="g">${esc(l)}</span>` : esc(l)).join("<br>")}</div>` : "";
  // the headline and line under it sit in one column; if they'd run into the content below, the type steps down
  const fit = maxBottom ? `<script>(function(){const st=document.querySelector('.stack'),h=st&&st.querySelector('.hl');if(!h)return;let f=${hlSize};
    const go=()=>{while(st.getBoundingClientRect().bottom>${maxBottom}&&f>60){f-=4;h.style.fontSize=f+'px';const s=st.querySelector('.sub');if(s&&f<84)s.style.fontSize='28px';}};
    document.fonts.ready.then(go);go();})()</script>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css(W, H)}</style></head><body><div class="cv">
<div class="sky"></div><div class="shade"></div>
<div class="top"><img src="${fileUrl(BRAND.logo)}"><div class="wm">Fantasy Football <b>Universe</b></div></div>
${inner}
${headline || sub ? `<div class="stack" style="position:absolute;left:64px;right:64px;top:${hlTop}px">${hl}${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</div>` : ""}
${!foot && chip ? `<span class="chip" style="position:absolute;right:64px;top:84px">${esc(chip)}</span>` : ""}
${foot ? `<div class="band"></div><div class="foot"><div><div class="site">${esc(BRAND.site)}</div><div class="cta">${esc(BRAND.proof || BRAND.cta)}</div></div>${chip ? `<span class="chip">${esc(chip)}</span>` : ""}</div>` : ""}
</div>${fit}</body></html>`;
};

// ---------- card kinds
const pct = x => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`;
const row = (rank, name, meta, val, color) => `<div style="display:flex;align-items:center;gap:18px;padding:16px 26px;border-top:1px solid ${C.line}">
  <span style="font-family:'${F.mono}';color:${C.dim};font-size:24px;width:34px">${rank}</span>
  <span style="flex:1;min-width:0"><b style="font-size:31px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block">${esc(name)}</b><span style="font-size:22px;color:${C.dim}">${esc(meta)}</span></span>
  <b style="font-family:'${F.headline}';font-style:italic;font-weight:800;font-size:44px;color:${color}">${esc(val)}</b></div>`;
const KINDS = {
  // a tool shown on a phone, with a headline: d = { headline, sub, shot, crop (px from the top of the screenshot) }
  feature: (W, H, d) => frame(W, H, `<div class="phone" style="left:${(W - 660) / 2}px;top:${d.sub ? 560 : 500}px;width:660px;height:${H}px">
      <img src="${fileUrl(d.shot)}" style="margin-top:-${d.crop || 0}px"></div>`,
    { headline: d.headline, sub: d.sub, hlTop: 190, hlSize: d.hlSize || 104, maxBottom: (d.sub ? 560 : 500) - 30, chip: d.real ? null : "Sample league" }),
  // value movers: d = { up:[{name,pos,team,trend}], down:[...], trades, built }
  movers: (W, H, d) => frame(W, H, `<div class="panel" style="top:490px;padding:10px 0 6px">
      <div style="padding:12px 26px 10px;font-family:'${F.mono}';font-size:22px;letter-spacing:2px;color:${C.up}">▲ RISING</div>
      ${d.up.slice(0, 3).map((p, i) => row(i + 1, p.name, `${p.pos || ""} ${p.team || ""}`.trim(), pct(p.trend), C.up)).join("")}
      <div style="padding:22px 26px 10px;font-family:'${F.mono}';font-size:22px;letter-spacing:2px;color:${C.down};border-top:1px solid ${C.line}">▼ FALLING</div>
      ${d.down.slice(0, 3).map((p, i) => row(i + 1, p.name, `${p.pos || ""} ${p.team || ""}`.trim(), pct(p.trend), C.down)).join("")}</div>`,
    { headline: "Value|movers", sub: `Superflex dynasty · 30-day change · FFU Index from ${fmt(d.trades)} real trades`, hlTop: 180, hlSize: 104, maxBottom: 465 }),
  // most traded: d = { top:[{name,pos,team,n,prev}], d7 }
  "most-traded": (W, H, d) => { const max = Math.max(...d.top.map(p => p.n));
    return frame(W, H, `<div class="panel" style="top:470px;padding:8px 0">
      ${d.top.slice(0, 7).map((p, i) => `<div style="display:flex;align-items:center;gap:18px;padding:13px 26px;${i ? `border-top:1px solid ${C.line}` : ""}">
        <span style="font-family:'${F.mono}';color:${C.dim};font-size:24px;width:34px">${i + 1}</span>
        <span style="width:330px"><b style="font-size:30px;font-weight:600;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</b><span style="font-size:22px;color:${C.dim}">${esc(`${p.pos || ""} ${p.team || ""}`.trim())}</span></span>
        <span style="flex:1;height:18px;border-radius:9px;background:rgba(120,140,220,.12)"><span style="display:block;height:100%;width:${Math.round(p.n / max * 100)}%;border-radius:9px;background:${BRAND.gradient}"></span></span>
        <b style="font-family:'${F.headline}';font-style:italic;font-weight:800;font-size:40px;width:90px;text-align:right">${p.n}</b></div>`).join("")}</div>`,
    { headline: "Most traded|this week", sub: `Dynasty trades in the FFU database, last 7 days (${fmt(d.d7)} trades)`, hlTop: 170, hlSize: 100, maxBottom: 455 }); },
  // milestone: d = { n, line }
  milestone: (W, H, d) => frame(W, H, `<div style="position:absolute;left:64px;right:64px;top:430px">
      <div style="font-family:'${F.headline}';font-style:italic;font-weight:900;font-size:230px;line-height:.9;background:${BRAND.gradient};-webkit-background-clip:text;background-clip:text;color:transparent">${fmt(d.n)}</div>
      <div style="font-family:'${F.headline}';font-style:italic;font-weight:900;font-size:96px;text-transform:uppercase;line-height:.95;margin-top:18px">Real fantasy<br>trades</div>
      <div style="font-size:36px;color:${C.muted};margin-top:36px;line-height:1.35">${esc(d.line || "Every FFU value is built on trades like these, then sharpened by FFU rankings.")}</div></div>`, {}),
  // text: a headline with a few short lines (tips, explainers): d = { headline, points:[...] }
  text: (W, H, d) => frame(W, H, `<div class="panel" style="top:${d.top || 560}px;padding:30px 40px">
      ${d.points.map((t, i) => `<div style="display:flex;gap:22px;padding:18px 0;${i ? `border-top:1px solid ${C.line}` : ""}"><b style="font-family:'${F.headline}';font-style:italic;font-weight:900;font-size:52px;color:${C.cyan};width:44px">${i + 1}</b><span style="font-size:34px;line-height:1.32">${esc(t)}</span></div>`).join("")}</div>`,
    { headline: d.headline, sub: d.sub, hlTop: 190, hlSize: d.hlSize || 104, maxBottom: (d.top || 560) - 30 }),
  // banners for the profiles: d = { w, h, line }
  // d.safe = [w, h]: the part every device shows (YouTube 1546x423 in the middle of 2560x1440); text and logo stay inside it
  banner: (W0, H0, d) => { const lines = String(d.headline || BRAND.tagline).split("|");
    const [W, H] = d.safe || [W0, H0], ox = Math.round((W0 - W) / 2), oy = Math.round((H0 - H) / 2);
    return `<!doctype html><html><head><meta charset="utf-8"><style>${css(W0, H0)}</style></head><body><div class="cv">
<div class="sky"></div><div class="shade" style="background:linear-gradient(90deg,rgba(7,10,26,.88),rgba(7,10,26,.35))"></div>
<div style="position:absolute;left:${ox}px;top:${oy}px;width:${W}px;height:${H}px">
<div id="col" style="position:absolute;left:${Math.round(W * .055)}px;top:50%;transform:translateY(-50%);width:${Math.round(W * .66)}px">
<div class="wm" style="font-size:${Math.round(H * .085)}px">Fantasy Football <b>Universe</b></div>
<div class="hl" style="font-size:${Math.round(H * .13)}px;margin-top:${Math.round(H * .045)}px">${lines.map((l, i) => i === lines.length - 1 && lines.length > 1 ? `<span class="g">${esc(l)}</span>` : esc(l)).join("<br>")}</div>
<div style="font-size:${Math.round(H * .062)}px;color:${C.muted};margin-top:${Math.round(H * .045)}px">${esc(d.line || BRAND.proof)}</div></div>
<img src="${fileUrl(BRAND.logo)}" style="position:absolute;right:${Math.round(W * .05)}px;top:50%;transform:translateY(-50%);height:${Math.round(Math.min(H * .62, W * .2))}px;border-radius:${Math.round(H * .1)}px"></div></div>
<script>(function(){const c=document.getElementById('col');let k=1;const els=[...c.children].map(e=>[e,parseFloat(e.style.fontSize)]);
const fit=()=>{while((c.scrollHeight>${Math.round(H * .88)}||c.scrollWidth>c.clientWidth+1)&&k>.4){k-=.04;els.forEach(([e,f])=>e.style.fontSize=(f*k)+'px');}};document.fonts.ready.then(fit);fit();})()</script></body></html>`; },
};

async function shoot(html, out, W, H, { type = "jpeg", transparent = false } = {}) {
  const f = path.join(TMP, `${path.basename(out)}.html`); fs.writeFileSync(f, html);
  const b = await openBrowser(), page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto("file://" + f); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(150);
  if (type === "png") await page.screenshot({ path: out, type: "png", omitBackground: transparent });
  else { // Bluesky takes images up to ~1 MB: step the quality down until it fits
    for (const q of [90, 84, 78, 70]) { await page.screenshot({ path: out, type: "jpeg", quality: q }); if (fs.statSync(out).size < 950e3) break; } }
  await page.close(); return out;
}
export async function renderCard(kind, data, out, [W, H] = [1080, 1350]) {
  if (!KINDS[kind]) throw new Error(`unknown card ${kind}`);
  return shoot(KINDS[kind](W, H, data), out, W, H);
}

// ---------- vertical video: a screen recording inside a phone, under a headline. clip = { video, start, end }
export async function renderVideo({ clip, headline, sub, maxSeconds = 28 }, out) {
  const chip = clip.live ? null : "Sample league";
  const W = 1080, H = 1920, PW = 700, PX = (W - PW) / 2, PY = sub ? 660 : 580, R = 36, B = 16;
  const bg = path.join(TMP, path.basename(out, ".mp4") + "-bg.png"), fg = path.join(TMP, path.basename(out, ".mp4") + "-fg.png");
  await shoot(frame(W, H, "", { headline, sub, hlTop: 200, hlSize: 108, maxBottom: PY - 40, foot: false, chip }), bg, W, H, { type: "png" });
  // the bezel: a ring whose inside corners cover the video's square corners
  await shoot(`<!doctype html><html><head><style>html,body{margin:0;background:transparent;width:${W}px;height:${H}px;overflow:hidden}</style></head><body>
    <svg width="${W}" height="${H}" style="position:absolute;left:0;top:0;filter:drop-shadow(0 0 40px rgba(155,123,255,.35))"><defs><mask id="m"><rect width="${W}" height="${H}" fill="#fff"/><rect x="${PX}" y="${PY}" width="${PW}" height="${H}" rx="${R}" fill="#000"/></mask></defs>
      <rect x="${PX - B}" y="${PY - B}" width="${PW + 2 * B}" height="${H}" rx="${R + B}" fill="#1b2140" mask="url(#m)"/></svg></body></html>`, fg, W, H, { type: "png", transparent: true });
  const start = Math.max(0, clip.start || 0), dur = Math.min(maxSeconds, Math.max(3, (clip.end || start + 20) - start - .3));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-loop", "1", "-i", bg, ...(clip.video.endsWith(".ffconcat") ? ["-f", "concat", "-safe", "0"] : []), "-ss", String(start), "-t", String(dur), "-i", clip.video, "-loop", "1", "-i", fg,
    "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
    "-filter_complex", `[1:v]fps=30,scale=${PW}:-2:flags=lanczos,setsar=1[v];[0:v][v]overlay=${PX}:${PY}:shortest=1[a];[a][2:v]overlay=0:0:shortest=1,format=yuv420p[o]`,
    "-map", "[o]", "-map", "3:a", "-t", String(dur), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-r", "30", "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", out]);
  const cover = out.replace(/\.mp4$/, "-cover.jpg");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(Math.min(2, dur / 2)), "-i", out, "-frames:v", "1", "-q:v", "3", "-vf", "scale=1080:1920", cover]);
  return { video: out, cover, seconds: Math.round(dur) };
}
