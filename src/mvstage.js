// The calibration stage (Trade Database, My values): each matchup is two worlds in space with the FFU ball between them. Pull the ball to the
// side you want (further = surer) or tap a world. The ring around the ball is the market, and every answer bends it into the manager's own shape:
// outside the ring they pay more than market, inside less. One thing to do at every moment, and the gold button is always the next step.
"use strict";
const MX = {open: false, mode: "ask", cur: {}, pull: 0, drag: null, bx: 0, by: 0, t: 0, last: 0, boom: 0, take: null, inT: 0, worlds: {}, raf: 0, lt: 1.7, big: 0};
const MX_CALM = matchMedia("(prefers-reduced-motion: reduce)");
const MX_SPOKES = ["QB", "young", "WR", "PK", "TE", "vet", "RB"], MX_LBL = {QB: "QB", RB: "RB", WR: "WR", TE: "TE", PK: "Picks", young: "Youth", vet: "Vets"};
const MX_TEAM = {ARI:"97233F FFB612",ATL:"A71930 C9CED3",BAL:"4B33A8 D0B240",BUF:"1F57C3 E3314B",CAR:"0085CA BFC6CB",CHI:"1D3A75 E2632B",CIN:"FB4F14 2A1A12",CLE:"6B3E1E FF5A1F",DAL:"1F4A9C B0B7BC",DEN:"FB4F14 1B3A78",DET:"0F7FC4 B0B7BC",GB:"2C6B4F FFB612",HOU:"12365C D3303F",IND:"1C55A5 DCE6F2",JAX:"0A8A9C D7A22A",KC:"E31837 FFB81C",LAC:"1A8AD6 FFC20E",LAR:"2050C8 FFA300",LV:"6E767D D5DADD",MIA:"0A9AA4 FC6A21",MIN:"5B36A8 FFC62F",NE:"1E4478 D0303F",NO:"C9B184 4A3F2A",NYG:"2348A8 D0303F",NYJ:"1F7A56 E8F0EC",PHI:"0B6A70 A9B4B9",PIT:"FFB612 3A3A3E",SEA:"1F4E86 69BE28",SF:"B5121B C9A468",TB:"C8202E 6E625A",TEN:"4B92DB D0303F",WAS:"7A2331 FFB612"};

/* ---------- where the manager stands right now (live from the first answer, before the switch unlocks) ---------- */
const mxLean = k => { k = baseKey(k); if(mvS.n[k] != null) return mvS.n[k]; const B = mvBoard(); return B ? FFUCal.lean(B, k) : 0; };
const mxMine = k => { const v = vTr(k); return v ? v * Math.exp(mxLean(k)) : 0; };
const mxTraits = () => { const B = mvBoard(); return B && mvAnswers() ? FFUCal.traits(B) : {}; };
function mxType(t){   // a name for how they see the market, from their strongest lean
  const N = {young: ["Youth Hunter", "Veteran Collector"], vet: ["Veteran Collector", "Youth Hunter"], QB: ["Quarterback Hoarder", "Quarterback Skeptic"], RB: ["Backfield Believer", "Backfield Skeptic"], WR: ["Receiver Collector", "Receiver Skeptic"], TE: ["Tight End Truther", "Tight End Skeptic"], PK: ["Pick Collector", "Proven Player Buyer"]};
  const r = Object.entries(t).filter(([k]) => N[k]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; return !r || Math.abs(r[1]) < .025 ? "Market Mind" : N[r[0]][r[1] > 0 ? 0 : 1];
}

/* ---------- drawing ---------- */
const mxRGB = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), mxMix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), mxCss = (c, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
function mxWorld(k){   // one player's world: their team's colors in slow weather bands. The same player always gets the same world
  if(MX.worlds[k]) return MX.worlds[k]; const n = T.meta.names[k], pk = k[0] === "K", [c1, c2] = (MX_TEAM[n && n[2]] || "5A66B8 B9A6FF").split(" ").map(mxRGB);
  if(pk) return MX.worlds[k] = {pk, c: [255, 210, 77]};
  const W = 256, H = 128, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), im = g.createImageData(W, H), s = mvHash("w" + k) * 40, f = 3 + Math.floor(mvHash("f" + k) * 4), dk = mxMix(c1, [6, 8, 26], .55), TAU = 6.28318;
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const u = x / W * TAU, v = y / H; const w = .5 * Math.sin(u * 2 + s + v * 9) + .3 * Math.sin(u * 5 - s + v * 17) + .2 * Math.sin(u * 9 + s * 2 - v * 31);
    const b = Math.sin(v * f * TAU + w * 1.5 + s), e = Math.sin(v * f * 2.7 * TAU + w * 2.6 - s); let c = b > 0 ? mxMix(c1, c2, Math.pow(b, 3) * .62) : mxMix(c1, dk, -b * .8); c = mxMix(c, [255, 255, 255], Math.max(0, e) * .07);
    const o = (y * W + x) * 4; im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); return MX.worlds[k] = {tex: cv, c: mxMix(c1, [255, 255, 255], .25), sp: 5 + mvHash("s" + k) * 4};
}
function mxDrawWorld(c, k, x, y, r, a, hot){
  const w = mxWorld(k); if(a <= .01 || r < 2) return; c.save(); c.globalAlpha = a;
  let g = c.createRadialGradient(x, y, r * .8, x, y, r * (1.45 + hot * .35)); g.addColorStop(0, mxCss(w.c, .34 + hot * .4)); g.addColorStop(1, mxCss(w.c, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 1.9, 0, 7); c.fill();
  if(w.pk){ g = c.createRadialGradient(x, y, 0, x, y, r * .95); g.addColorStop(0, "#fff"); g.addColorStop(.3, "#FFE9A8"); g.addColorStop(.62, "rgba(255,190,60,.55)"); g.addColorStop(1, "rgba(255,170,40,0)"); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = "rgba(255,240,200,.75)"; c.lineWidth = 1.4; for(let i = 0; i < 4; i++){ const q = MX.t * .06 + i * Math.PI / 4, l = r * (i % 2 ? .8 : 1.3); c.beginPath(); c.moveTo(x - Math.cos(q) * l, y - Math.sin(q) * l); c.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); c.stroke(); } c.restore(); return; }
  c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); const W = r * 4, off = (MX.t * w.sp) % W; c.translate(x, y); c.rotate(-.28); c.drawImage(w.tex, -r * 1.2 - off, -r * 1.05, W, r * 2.1); c.drawImage(w.tex, -r * 1.2 - off + W, -r * 1.05, W, r * 2.1); c.restore();
  g = c.createRadialGradient(x - r * .45, y - r * .5, r * .1, x - r * .1, y - r * .1, r * 1.25); g.addColorStop(0, "rgba(255,255,255,.28)"); g.addColorStop(.35, "rgba(255,255,255,0)"); g.addColorStop(.72, "rgba(4,5,18,.5)"); g.addColorStop(1, "rgba(4,5,18,.93)"); c.fillStyle = g; c.beginPath(); c.arc(x, y, r + .5, 0, 7); c.fill(); c.restore();
}
const mxRad = (v, R) => R * (1 + Math.max(-.46, Math.min(.5, v * 2.7)));
function mxShape(cur, th){ const n = MX_SPOKES.length, p = (((th + Math.PI / 2) / 6.283185) % 1 + 1) % 1 * n, i = Math.floor(p) % n, f = (1 - Math.cos((p - Math.floor(p)) * Math.PI)) / 2; return (cur[MX_SPOKES[i]] || 0) * (1 - f) + (cur[MX_SPOKES[(i + 1) % n]] || 0) * f; }
function mxRing(c, x, y, R, cur, o = {}){   // the market ring, and the shape their answers have bent it into
  const N = 140, pt = i => { const th = i / N * 6.283185 - Math.PI / 2, r = mxRad(mxShape(cur, th), R); return [x + Math.cos(th) * r, y + Math.sin(th) * r]; }, path = () => { c.beginPath(); for(let i = 0; i <= N; i++) c.lineTo(...pt(i)); c.closePath(); };
  c.save(); path(); c.save(); c.clip(); c.beginPath(); c.rect(x - R * 2, y - R * 2, R * 4, R * 4); c.moveTo(x + R, y); c.arc(x, y, R, 0, 7); c.fillStyle = "rgba(75,227,160,.3)"; c.fill("evenodd"); c.restore();
  c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip(); c.beginPath(); c.rect(x - R * 2, y - R * 2, R * 4, R * 4); for(let i = N; i >= 0; i--) i === N ? c.moveTo(...pt(i)) : c.lineTo(...pt(i)); c.closePath(); c.fillStyle = "rgba(255,92,120,.3)"; c.fill("evenodd"); c.restore();
  c.setLineDash([2, 5]); c.lineWidth = 1.3; c.strokeStyle = "rgba(201,208,240,.6)"; c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke(); c.setLineDash([]);
  c.shadowColor = "#FFD24D"; c.shadowBlur = o.glow || 10; c.lineWidth = o.w || 2; c.strokeStyle = "#FFD97A"; path(); c.stroke(); c.shadowBlur = 0;
  for(let i = 0; i < 9; i++){ const q = (i / 9 + MX.t * .012) % 1 * N, [a, b] = pt(q); c.fillStyle = `rgba(255,244,214,${.35 + .5 * Math.abs(Math.sin(i * 2.1 + MX.t))})`; c.beginPath(); c.arc(a, b, 1.7, 0, 7); c.fill(); }
  if(o.labels){ c.font = `600 ${o.fs || 12}px Inter,system-ui,sans-serif`; c.textBaseline = "middle"; MX_SPOKES.forEach((k, i) => { const v = cur[k] || 0; if(!o.all && Math.abs(v) < .015) return; const th = i / MX_SPOKES.length * 6.283185 - Math.PI / 2; let r = Math.max(R, mxRad(v, R)) + (o.pad || 12), cx = Math.cos(th), X = x + cx * r; const Y = y + Math.sin(th) * (r + 2);
    c.textAlign = cx > .3 ? "left" : cx < -.3 ? "right" : "center"; const s = mvPct(Math.exp(v) - 1); c.fillStyle = Math.abs(v) < .005 ? "#9AA3C7" : v > 0 ? "#6FF0B6" : "#FF8BA0"; const w = `${MX_LBL[k]}${s === "even" ? "" : " " + s}`, tw = c.measureText(w).width; if(cx > .3) X = Math.min(X, x * 2 - tw - 8); else if(cx < -.3) X = Math.max(X, tw + 8); c.fillText(w, X, Y); }); }
  c.restore();
}

/* ---------- the stage ---------- */
function mxGeo(){
  const W = MX.W, H = MX.H, v = W < 820, top = MX.safe + 62, bot = v ? 188 : 200, h = H - top - bot;
  if(v){ const row = h * .285, r = Math.min(54, row * .36, W * .145); return {v, top, row, A: {x: W * .2, y: top + row * .5, r}, B: {x: W * .8, y: top + h - row * .5, r}, C: {x: W / 2, y: top + h / 2, R: Math.min(82, h * .43 * .36)}}; }
  const dx = Math.min(410, W * .33), r = Math.min(104, h * .24), y = top + h * .42; return {v, top, A: {x: W / 2 - dx, y, r}, B: {x: W / 2 + dx, y, r}, C: {x: W / 2, y: top + h * .46, R: Math.min(124, h * .27)}};
}
const mxSpots = (L, p, v, s) => L.length === 1 ? [[p.x, p.y, p.r]] : v ? [[p.x - p.r * .42, p.y - p.r * .5, p.r * .74], [p.x + p.r * .5, p.y + p.r * .6, p.r * .68]] : [[p.x - p.r * .66, p.y - p.r * .22, p.r * .76], [p.x + p.r * .72, p.y + p.r * .3, p.r * .68]];
const mxEase = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
function mxPaint(){
  const cv = $("mxcv"); if(!cv) return; const c = cv.getContext("2d"), G = MX.G, q = MX.q, calm = MX_CALM.matches; c.setTransform(MX.d, 0, 0, MX.d, 0, 0); c.clearRect(0, 0, MX.W, MX.H);
  const tr = MX.target, k = calm ? 1 : .07; for(const s of MX_SPOKES) MX.cur[s] = (MX.cur[s] || 0) + ((tr[s] || 0) - (MX.cur[s] || 0)) * k;
  const big = MX.mode === "end" ? 1 : 0; MX.big += (big - MX.big) * (calm ? 1 : .06);
  if(q && MX.mode !== "end"){ const age = calm ? 1 : (MX.t - MX.inT) / .7, e = mxEase(age);
    for(const s of ["a", "b"]){ const p = s === "a" ? G.A : G.B, pull = s === "a" ? Math.max(0, -MX.pull) : Math.max(0, MX.pull), rest = s === "a" ? Math.max(0, MX.pull) : Math.max(0, -MX.pull), won = MX.take === s, lost = MX.take && MX.take !== "even" && !won;
      const dx = (s === "a" ? -1 : 1) * (1 - e) * (G.v ? MX.W * .5 : 320), al = e * (lost ? .22 : 1 - rest * .55);
      if(!MX.take){ const g = c.createLinearGradient(MX.bx, MX.by, p.x + dx, p.y); g.addColorStop(0, `rgba(255,217,122,${.12 + pull * .75})`); g.addColorStop(1, "rgba(255,217,122,0)"); c.strokeStyle = g; c.lineWidth = 1 + pull * 4; c.beginPath(); c.moveTo(MX.bx, MX.by); c.lineTo(p.x + dx, p.y); c.stroke(); }
      const L = q[s]; mxSpots(L, p, G.v, s).forEach(([x, y, r], i) => mxDrawWorld(c, L[i], x + dx, y + (calm ? 0 : Math.sin(MX.t * .7 + i * 2 + (s === "a" ? 0 : 3)) * 2.5), r * (1 + pull * .14 + (won ? .1 : 0)), al, pull + (won ? .8 : 0)));
      if(won && MX.boom < 1){ const z = mxEase(MX.boom); c.strokeStyle = `rgba(255,226,150,${(1 - z) * .9})`; c.lineWidth = 3 * (1 - z) + .5; for(const m of [1, 1.5]){ c.beginPath(); c.arc(p.x, p.y, p.r * (.9 + z * 1.6 * m), 0, 7); c.stroke(); } } } }
  const C = G.C, b = MX.big, R = C.R * (1 - b) + Math.min(MX.W * .25, MX.H * .2, 190) * b, y = C.y * (1 - b) + (MX.safe + MX.H * .36) * b;
  mxRing(c, C.x, y, R, MX.cur, {labels: true, all: b > .6, fs: b > .6 ? 14 : 12, pad: b > .6 ? 18 : 11, w: 2 + b, glow: 10 + b * 10});
}
function mxBall(dt){
  const el = $("mxball"); if(!el) return; const G = MX.G, end = MX.mode === "end"; let tx = G.C.x, ty = G.C.y, k = .16;
  if(MX.drag){ tx = MX.drag.x; ty = MX.drag.y; k = .55; } else if(MX.take && MX.take !== "even" && MX.mode === "won"){ const p = MX.take === "a" ? G.A : G.B; tx = p.x; ty = p.y; k = .17; }
  else if(end) ty = MX.safe + MX.H * .36;
  else if(MX.mode === "ask" && !mvS.a.length && !MX_CALM.matches){ const z = MX.t - MX.inT; if(z > 1.4){ const s = Math.sin((z - 1.4) * 1.5) * 15; G.v ? ty += s : tx += s; } }   // first time: it sways between the two, so it reads as something you can pull
  if(MX_CALM.matches) k = 1; MX.bx += (tx - MX.bx) * k; MX.by += (ty - MX.by) * k;
  if(MX.drag){ const d = G.v ? (MX.by - G.C.y) / (G.B.y - G.C.y) : (MX.bx - G.C.x) / (G.B.x - G.C.x); MX.pull = Math.max(-1, Math.min(1, d)); } else MX.pull += (0 - MX.pull) * .2;
  const into = MX.mode === "won" && MX.take !== "even" ? Math.min(1, MX.boom * 1.6) : 0; el.style.transform = `translate(${MX.bx}px,${MX.by}px) translate(-50%,-50%) scale(${(1 - into * .9).toFixed(3)})`; el.style.opacity = (1 - into).toFixed(2);
  MX.lt += dt; if(into < 1 && MX.t - (MX.ld || 0) > .045){ MX.ld = MX.t; const cv = el.firstElementChild, s = cv.clientWidth, d = Math.min(2, devicePixelRatio || 1); if(cv.width !== Math.round(s * d)) cv.width = cv.height = Math.round(s * d); const c = cv.getContext("2d"); c.setTransform(d, 0, 0, d, 0, 0); if(typeof ffuLogo === "function") ffuLogo(c, s, MX.lt, {live: !MX_CALM.matches, dpr: d}); }
}
function mxLoop(now){
  if(!MX.open) return; MX.raf = requestAnimationFrame(mxLoop); if(document.hidden) return; const dt = Math.min(.05, MX.last ? (now - MX.last) / 1000 : .016); MX.last = now; MX.t += dt; if(MX.take) MX.boom = Math.min(1, MX.boom + dt * 1.5); mxBall(dt); mxPaint();
}
function mxSize(){ const el = $("mx"); if(!el) return; MX.W = el.clientWidth; MX.H = el.clientHeight; MX.safe = parseFloat(getComputedStyle(el).paddingTop) || 0; MX.d = Math.min(2, devicePixelRatio || 1); const cv = $("mxcv"); cv.width = MX.W * MX.d; cv.height = MX.H * MX.d; MX.G = mxGeo(); mxPlace(); }

/* ---------- the words on top ---------- */
const mxWho = L => L.map(nameOf).join(" + "), mxShort = L => L.length > 1 ? "the pair" : nameOf(L[0]);
function mxPlace(){
  const G = MX.G, q = MX.q; if(!q || !G) return;
  for(const s of ["a", "b"]){ const el = $("mx" + s), p = s === "a" ? G.A : G.B; if(!el) continue; const st = el.style;
    if(G.v){ st.left = "0"; st.width = "100%"; st.top = (p.y - G.row / 2) + "px"; st.height = G.row + "px"; } else { st.left = (p.x - 190) + "px"; st.width = "380px"; st.top = (p.y - p.r * 1.5) + "px"; st.height = (p.r * 1.5 + p.r * 1.5 + 120) + "px"; st.paddingTop = p.r * 2.85 + "px"; } }
}
function mxSide(L, s){ return `<button type="button" class="mxs ${s}${L.length > 1 ? " two" : ""}" id="mx${s}" data-mxt="${s}">${L.map(k => { const n = T.meta.names[k]; return `<span><b>${esc(nameOf(k))}</b><small>${tag(k)}${k[0] === "K" ? "Draft pick" : esc([n && n[2], n && n[3] ? "age " + n[3] : ""].filter(Boolean).join(" · "))}</small></span>`; }).join("")}</button>`; }
function mxTop(){ const start = MV.goal - MV.set, i = Math.max(0, mvAnswers() - start); return `<div class="mxprog" role="progressbar" aria-label="Matchups" aria-valuemin="0" aria-valuemax="${MV.set}" aria-valuenow="${i}">${Array.from({length: MV.set}, (_, j) => `<i class="${j < i ? "on" : j === i ? "now" : ""}"></i>`).join("")}</div><button type="button" class="mxx" data-mxt="close" aria-label="Close">×</button>`; }
function mxAsk(){
  MX.q = MV.q || mvNext(); if(!MX.q) return mxFinish(); MX.mode = "ask"; MX.take = null; MX.boom = 0; MX.pull = 0; MX.drag = null; MX.inT = MX.t; MX.target = mxTraits();
  $("mxtop").innerHTML = mxTop(); $("mxsides").innerHTML = mxSide(MX.q.a, "a") + mxSide(MX.q.b, "b"); mxPlace(); $("mx").dataset.mode = "ask";
  $("mxzone").innerHTML = `<p class="mxhint" id="mxhint">${mvS.a.length ? "Which side do you want?" : "Pull the ball to the side you want"}</p><p class="mxsub" id="mxsub">${mvS.a.length ? "Pull further when you're sure" : "Or just tap a player"}</p><div class="mxalt"><button type="button" data-mxt="even">Too close to call</button><button type="button" data-mxt="skip">Skip</button>${mvS.a.length ? `<button type="button" data-mxt="undo">Undo</button>` : ""}</div>`;
}
function mxCommit(r, strong){
  if(MX.mode !== "ask") return; const q = MX.q, p = {}; for(const k of q.a.concat(q.b)) p[k] = vTr(k);
  const win = r === "b" ? q.b : q.a, was = mvSide(win, mxMine), before = mxTraits();
  const rec = {a: q.a, b: q.b, r, p, t: Date.now()}; if(strong) rec.s = 1; mvS.a.push(rec); mvSave(); MV.q = null; if(r === "skip") return mxAsk();
  MX.mode = "won"; MX.take = r; MX.boom = 0; MX.drag = null; $("mx").dataset.mode = "won"; $("mx" + (r === "b" ? "b" : "a")).classList.toggle("won", r !== "even"); if(navigator.vibrate) try{ navigator.vibrate(strong ? 22 : 10); }catch(e){}
  const now = mxTraits(); MX.target = now; $("mxtop").innerHTML = mxTop();
  const g = mvGap(mvSide(q.a, vTr), mvSide(q.b, vTr)), lead = g >= 0 ? q.a : q.b, m = Math.round(Math.abs(g) * 100), agree = (g >= 0) === (r === "a"), tight = m < 3;
  const head = r === "even" ? (tight ? "The market can't split them either" : `The market can. It has ${mxShort(lead)} ${m}% higher`) : tight ? "A true coin flip" : agree ? "The market is with you" : "You're going against the market";
  const sub = r === "even" ? "" : tight ? "The market has these two even." : `It has ${mxShort(lead)} ${m}% higher.`;
  const mv = Object.keys(MX_LBL).map(k => [k, (now[k] || 0) - (before[k] || 0)]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0], lab = Object.fromEntries(MV_TRAITS), pc = mvPct(Math.exp(now[mv[0]] || 0) - 1);
  const mine = mvSide(win, mxMine), mk = mvSide(win, vTr), left = MV.goal - mvAnswers();
  $("mxzone").innerHTML = `<p class="mxhint ${r !== "even" && !tight ? agree ? "ok" : "no" : ""}">${esc(head)}</p>${sub ? `<p class="mxsub">${esc(sub)}</p>` : ""}
    <div class="mxnums">${r === "even" ? "" : `<span><small>${win.length > 1 ? "You on the pair" : "You on " + esc(nameOf(win[0]).split(" ").slice(1).join(" ") || nameOf(win[0]))}</small><b id="mxn">${Math.round(was).toLocaleString()}</b></span><span><small>Market</small><b class="q">${Math.round(mk).toLocaleString()}</b></span>`}<span><small>${lab[mv[0]]}</small><b class="${pc === "even" ? "q" : pc[0] === "+" ? "fvup" : "fvdn"}">${pc}</b></span></div>
    <button type="button" class="mxnext" data-mxt="next" id="mxnext"><span>${left > 0 ? "Next matchup" : "Reveal my style"}</span></button>`;
  if(r !== "even") mxCount($("mxn"), was, mine); const btn = $("mxnext"); if(btn) btn.focus({preventScroll: true});
}
function mxCount(el, a, b){ if(!el) return; if(MX_CALM.matches){ el.textContent = Math.round(b).toLocaleString(); return; } const t0 = performance.now(), f = n => { const k = Math.max(0, Math.min(1, (n - t0 - 250) / 700)); el.textContent = Math.round(a + (b - a) * mxEase(k)).toLocaleString(); if(k < 1 && el.isConnected) requestAnimationFrame(f); }; requestAnimationFrame(f); }
function mxNext(){ if(!MX.open) return; if(MX.mode === "end") return mxClose(true); if(MX.mode !== "won") return; mvAnswers() >= MV.goal ? mxFinish() : mxAsk(); }
function mxFinish(){
  MX.mode = "end"; MX.take = null; MX.q = null; MX.target = mxTraits(); $("mx").dataset.mode = "end"; $("mxsides").innerHTML = ""; T.px = "mine"; store.set("px", "mine"); MV.view = "out";
  const c = mvCalls(); $("mxzone").innerHTML = `<small class="mxk">Your style</small><h2 class="mxname">${esc(mxType(MX.target))}</h2><p class="mxsub">${mvTakeaway(MX.target)}. You went with the market on ${c.agree} of ${c.n}.</p><button type="button" class="mxnext" data-mxt="next" id="mxnext"><span>Show my next move</span></button>`; $("mxnext").focus({preventScroll: true});
}
function mxOpen(){
  if(MX.open || !mvBoard()) return; const el = document.createElement("div"); el.id = "mx"; el.className = "mx"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Set my values");
  el.innerHTML = `<canvas id="mxcv" aria-hidden="true"></canvas><div class="mxtop" id="mxtop"></div><div id="mxsides"></div><button type="button" class="mxball" id="mxball" aria-label="Pull toward a side. Arrow keys choose, down is too close to call"><canvas aria-hidden="true"></canvas></button><div class="mxzone" id="mxzone" aria-live="polite"></div>`;
  document.body.appendChild(el); document.documentElement.classList.add("mxlock"); MX.open = true; MX.last = 0; MX.big = 0; MX.cur = Object.assign({}, mxTraits()); MX.target = MX.cur; mxSize(); MX.bx = MX.G.C.x; MX.by = MX.G.C.y; mxAsk(); MX.raf = requestAnimationFrame(mxLoop); $("mxball").focus({preventScroll: true});
}
function mxClose(go){ cancelAnimationFrame(MX.raf); MX.open = false; const el = $("mx"); if(el) el.remove(); document.documentElement.classList.remove("mxlock"); MV.view = mvReady() ? "out" : "ask"; renderMine(); renderPx(); mvTop(); const b = document.querySelector("#mineMain .go"); if(b) b.focus({preventScroll: true}); }
function mxAct(a){
  if(a === "close") return mxClose(); if(a === "next") return mxNext();
  if(MX.mode !== "ask") return;
  if(a === "undo"){ const x = mvS.a.pop(); mvSave(); MV.board = null; MV.q = x ? {a: x.a, b: x.b} : null; if(MV.goal - MV.set > mvAnswers()) MV.goal = Math.max(MV.set, MV.goal - MV.set); return mxAsk(); }
  mxCommit(a);
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-mxt]"); if(b) return mxAct(b.dataset.mxt); if(e.target.closest && e.target.closest("[data-mxopen]")) mxOpen(); });
document.addEventListener("pointerdown", e => { if(!MX.open) return; if(MX.mode === "ask" && e.target.closest("#mxball")){ e.preventDefault(); $("mxball").setPointerCapture(e.pointerId); MX.drag = {x: e.clientX, y: e.clientY}; } });
document.addEventListener("pointermove", e => { if(!MX.drag) return; MX.drag.x = e.clientX; MX.drag.y = e.clientY; const p = MX.pull, h = $("mxhint"), s = $("mxsub"), L = p < 0 ? MX.q.a : MX.q.b, a = Math.abs(p); if(!h) return;
  h.textContent = a < .3 ? "Which side do you want?" : mxWho(L); s.textContent = a < .3 ? "Pull further when you're sure" : a < .78 ? "Let go to take this side" : "No doubt about it"; });
const mxDrop = () => { if(!MX.drag) return; const p = MX.pull, a = Math.abs(p); MX.drag = null; if(MX.mode !== "ask") return; if(a >= .3) mxCommit(p < 0 ? "a" : "b", a >= .78); else { $("mxhint").textContent = "Which side do you want?"; $("mxsub").textContent = "Pull further when you're sure"; } };
document.addEventListener("pointerup", mxDrop); document.addEventListener("pointercancel", () => { MX.drag = null; });
document.addEventListener("keydown", e => { if(!MX.open) return; if(e.key === "Escape") return mxClose(); if(e.key === "Tab"){ const f = [...$("mx").querySelectorAll("button")], i = f.indexOf(document.activeElement); if(e.shiftKey ? i <= 0 : i === f.length - 1){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } return; }
  const r = {ArrowLeft: "a", ArrowUp: "a", ArrowRight: "b", ArrowDown: MX.G.v ? "b" : "even"}[e.key]; if(r && MX.mode === "ask"){ e.preventDefault(); mxCommit(r); } else if(e.key === "ArrowRight" && MX.mode === "won"){ e.preventDefault(); mxNext(); } });
addEventListener("resize", () => { if(MX.open) mxSize(); });

/* ---------- the same ring on the page: the market before the first matchup, their shape after ---------- */
let mxPageRaf = 0;
function mxPage(){
  cancelAnimationFrame(mxPageRaf); const cv = $("mvring"); if(!cv) return; const tr = mxTraits(); let last = 0;
  const draw = now => { if(!cv.isConnected || MX.open) return; if(!MX_CALM.matches) mxPageRaf = requestAnimationFrame(draw); if(document.hidden || T.tab !== "mine" || now - last < 33) return; const r = cv.getBoundingClientRect(); if(last && (r.bottom < 0 || r.top > innerHeight)) return; MX.t += last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if(cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)){ cv.width = W * d; cv.height = H * d; } const c = cv.getContext("2d"); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    const ready = mvAnswers() > 0, demo = {}; if(!ready) MX_SPOKES.forEach((s, i) => demo[s] = MX_CALM.matches ? 0 : .07 * Math.sin(MX.t * .8 + i * 1.9) * Math.min(1, MX.t / 2)); mxRing(c, W / 2, H / 2, Math.min(W * .25, H * .31), ready ? tr : demo, {labels: ready, all: true, fs: 13, pad: 16, w: 2.5, glow: 14}); };
  draw(performance.now());
}
