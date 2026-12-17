/* FFU logo (approved Dec 17, 2026, "round 4b"): a star-cluster football with FFU set on its curve, inside a star ball,
   with a pink to cyan dotted orbit and a pink misty star cluster. One source for the in-app marks (ask bar, dock, header,
   toolbar) and every icon (node tools/icons.js). Under 34px it becomes a bright ball with a lace mark, since letters can't hold. */
const STAR6 = (() => {
  const TAU = Math.PI*2, B = .6, prof = u => B*Math.pow(Math.max(0, 1 - u*u), .72);
  let maskC = null;
  function textMask(){ if(maskC) return maskC; const W = 900, H = 300, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.font = 'italic 900 270px "Barlow Condensed", Impact, sans-serif'; g.textBaseline = "alphabetic";
    // ink-measured spacing: equal visible gaps between letters (italic overhang included)
    const ink = ch => { const t = document.createElement("canvas"); t.width = 400; t.height = H; const q = t.getContext("2d"); q.font = g.font; q.fillStyle = "#fff"; q.fillText(ch, 100, H*.86); const dd = q.getImageData(0, 0, 400, H).data; let a = 400, b = 0; for(let y = 0; y < H; y += 2) for(let xx = 0; xx < 400; xx++) if(dd[(y*400 + xx)*4 + 3] > 60){ a = Math.min(a, xx); b = Math.max(b, xx); } return [a - 100, b - 100]; };
    const letters = ["F", "F", "U"], ex = letters.map(ink), gap = 34, total = ex.reduce((s2, e) => s2 + e[1] - e[0], 0) + gap*2;
    let x = (W - total)/2; letters.forEach((ch, i) => { g.fillText(ch, x - ex[i][0], H*.86); x += ex[i][1] - ex[i][0] + gap; });
    const d = g.getImageData(0, 0, W, H).data; let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for(let y = 0; y < H; y++) for(let xx = 0; xx < W; xx++) if(d[(y*W + xx)*4 + 3] > 60){ x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return maskC = { at: (fx, fy) => { const X = Math.round(x0 + fx*(x1 - x0)), Y = Math.round(y0 + fy*(y1 - y0)); return X < 0 || Y < 0 || X >= W || Y >= H ? 0 : d[(Y*W + X)*4 + 3]/255; } }; }
  // points in (u along the ball, th around it: 0 = top edge, PI/2 = facing you, PI = bottom edge)
  const LET0 = { u0: -.56, u1: .56, t0: 1.12, t1: 2.18 }; let LET = LET0, LACE = { u0: -.28, u1: .28, t: .74 };
  let pts = null, LG = null; const LETS = { u0: -.6, u1: .6, t0: 1.04, t1: 2.26 };
  function build(){ if(pts) return pts; pts = []; const m = textMask(); let sd = 11; const sr = () => (sd = (sd*16807) % 2147483647)/2147483647;
    // leather: dim stars over the visible half, a little denser toward the edges so the silhouette forms by itself
    for(let i = 0; i < 2600; i++){ const u = sr()*2 - 1, th = -0.15 + sr()*(Math.PI + .3); if(sr() > Math.pow(prof(u)/B, .5)) continue;
      const inL = u > LET.u0 - .04 && u < LET.u1 + .04 && th > LET.t0 - .05 && th < LET.t1 + .05 && m.at((u - LET.u0)/(LET.u1 - LET.u0), (th - LET.t0)/(LET.t1 - LET.t0)) > .3;
      if(inL) continue; pts.push({u, th, k: 0, s: .55 + sr()*.5}); }
    // FFU: dense bright stars filling the letters
    for(let i = 0; i < 7500; i++){ const fx = sr(), fy = sr(); if(m.at(fx, fy) < .6) continue; const big = sr() < .007; pts.push({u: LET.u0 + fx*(LET.u1 - LET.u0), th: LET.t0 + fy*(LET.t1 - LET.t0), k: big ? 4 : 1, s: big ? 2 : .6 + sr()*.7}); }
    // a dense grid version of the letters for small sizes, drawn solid with a dark edge
    LG = []; for(let gy = 0; gy < 150; gy++) for(let gx = 0; gx < 430; gx++){ const fx = (gx + .5)/430, fy = (gy + .5)/150; if(m.at(fx, fy) < .5) continue; LG.push({u: LETS.u0 + fx*(LETS.u1 - LETS.u0), th: LETS.t0 + fy*(LETS.t1 - LETS.t0)}); }
    // laces: a seam of stars along the top with crossing stitches, in the slot above the letters
    for(let i = 0; i < 70; i++){ const u = LACE.u0 + i/69*(LACE.u1 - LACE.u0); pts.push({u, th: LACE.t + (sr() - .5)*.03, k: 2, s: 1}); }
    for(let j = 0; j < 7; j++){ const u = LACE.u0 + .03 + j/6*(LACE.u1 - LACE.u0 - .06); for(let i = 0; i < 12; i++) pts.push({u: u + (sr() - .5)*.01, th: LACE.t - .14 + i/11*.28, k: 2, s: .95}); }
    // rim: a fine line of stars along the silhouette (top and bottom edges and the tips)
    for(let i = 0; i < 420; i++){ const u = -1 + i/419*2, w = Math.pow(1 - u*u, .5); for(const th of [0, Math.PI]) if(sr() < .8) pts.push({u: u + (sr() - .5)*.01, th: th + (th ? -1 : 1)*sr()*.09, k: 3, s: .6 + .7*w*sr()}); }
    return pts; }
  function draw(c, cx, cy, HL, rot, S, o = {}){
    if(S < 34){ // tab and toolbar sizes: the same ball as one bright shape with a lace mark, since letters can't hold at 16px
      c.save(); c.translate(cx, cy); c.rotate(rot); c.beginPath();
      for(let i = 0; i <= 40; i++){ const u = -1 + i/20; c.lineTo(u*HL, -prof(u)*HL); } for(let i = 0; i <= 40; i++){ const u = 1 - i/20; c.lineTo(u*HL, prof(u)*HL); } c.closePath();
      const g = c.createRadialGradient(-HL*.3, -HL*.2, 0, 0, 0, HL); g.addColorStop(0, "#ffffff"); g.addColorStop(.6, "#e4ddff"); g.addColorStop(1, "#9d86ff"); c.fillStyle = g; c.shadowColor = "rgba(190,170,255,.9)"; c.shadowBlur = HL*.3; c.fill(); c.shadowBlur = 0;
      c.strokeStyle = "#3b25b8"; c.lineCap = "round"; c.lineWidth = Math.max(.9, HL*.11); c.beginPath(); c.moveTo(-HL*.32, -HL*.12); c.lineTo(HL*.32, -HL*.12); c.stroke();
      c.lineWidth = Math.max(.7, HL*.08); for(const k of [-.2, 0, .2]){ c.beginPath(); c.moveTo(HL*k, -HL*.26); c.lineTo(HL*k, HL*.02); c.stroke(); } c.restore(); return; }
    const smallL = S < 200 || o.crisp, bigC = o.crisp && S >= 200, P = build(), ca = Math.cos(rot), sa = Math.sin(rot), dot = Math.max(.45, S/(S >= 100 ? 300 : 175)), out = [];
    for(const p of P){ if(smallL && (p.k === 1 || p.k === 4)) continue; const pr = prof(p.u), y = Math.cos(p.th)*pr, z = Math.sin(p.th)*pr; if(z < -.02) continue;
      // light from the top left, toward the viewer
      const nl = Math.hypot(1, 1), lum = Math.max(0, (Math.cos(p.th)*.55 + Math.sin(p.th)*.75 - p.u*.25));
      const X = p.u*HL, Y = -y*HL, sx = cx + X*ca - Y*sa, sy = cy + X*sa + Y*ca;
      let col, al, sz;
      if(p.k === 1){ col = lum > .55 ? "#FFFFFF" : "#E9E4FF"; al = .9; sz = 1.05; }
      else if(p.k === 4){ col = "#FFFFFF"; al = 1; sz = 1.2; }
      else if(p.k === 2){ col = "#FFFFFF"; al = 1; sz = 1.05; }
      else if(p.k === 3){ col = "#D6F8FF"; al = .95; sz = .9; }
      else { if(smallL && p.u > LETS.u0 - .05 && p.u < LETS.u1 + .05 && p.th > LETS.t0 - .08 && p.th < LETS.t1 + .08) continue; col = lum > .7 ? "#B7A3FF" : lum > .4 ? "#8A6CFF" : "#5B3FE0"; al = .22 + .38*lum; sz = .8; }
      out.push([z, sx, sy, al, col, dot*sz*p.s*(.85 + .3*z/B)]); }
    // a soft body under the stars keeps the ball solid against the shell, without an outline
    c.save(); c.translate(cx, cy); c.rotate(rot); c.beginPath();
    for(let i = 0; i <= 60; i++){ const u = -1 + i/30; c.lineTo(u*HL, -prof(u)*HL); } for(let i = 0; i <= 60; i++){ const u = 1 - i/30; c.lineTo(u*HL, prof(u)*HL); } c.closePath();
    const g = c.createRadialGradient(-HL*.2, -HL*.15, 0, 0, 0, HL); g.addColorStop(0, "rgba(48,30,150,.92)"); g.addColorStop(1, "rgba(14,8,52,.95)"); c.fillStyle = g; c.shadowColor = "rgba(150,120,255,.6)"; c.shadowBlur = HL*.25; c.fill(); c.restore();
    out.sort((a, b) => a[0] - b[0]);
    const proj = p => { const pr = prof(p.u), y = Math.cos(p.th)*pr, X = p.u*HL, Y = -y*HL; return [cx + X*ca - Y*sa, cy + X*sa + Y*ca, Math.sin(p.th)*pr]; };
    for(const q of out){ c.globalAlpha = q[3]; c.fillStyle = q[4]; c.beginPath(); c.arc(q[1], q[2], q[5], 0, TAU); c.fill(); }
    if(smallL){ // crisp letters: rasterized straight onto the ball's curve, so corners stay sharp
      const m = textMask(), dpr = o.dpr || 1, x0 = Math.floor(cx - HL*1.1), y0 = Math.floor(cy - HL*1.1), W = Math.ceil(HL*2.2), H = W, cv = document.createElement("canvas");
      cv.width = Math.ceil(W*dpr); cv.height = Math.ceil(H*dpr); const g = cv.getContext("2d"), id = g.createImageData(cv.width, cv.height), dd = id.data;
      const SS = 2;   // 2x2 supersampling for clean edges
      for(let py = 0; py < cv.height; py++) for(let px = 0; px < cv.width; px++){ let acc = 0;
        for(let sy = 0; sy < SS; sy++) for(let sx = 0; sx < SS; sx++){ const X0 = x0 + (px + (sx + .5)/SS)/dpr - cx, Y0 = y0 + (py + (sy + .5)/SS)/dpr - cy;
          const X = X0*ca + Y0*sa, Y = -X0*sa + Y0*ca, u = X/HL; if(u <= LETS.u0 || u >= LETS.u1) continue; const pr = prof(u); if(pr <= 0) continue;
          const ct = -Y/(pr*HL); if(ct < -1 || ct > 1) continue; const th = Math.acos(ct); if(th < LETS.t0 || th > LETS.t1) continue;
          acc += m.at((u - LETS.u0)/(LETS.u1 - LETS.u0), (th - LETS.t0)/(LETS.t1 - LETS.t0)); }
        const a = acc/(SS*SS); if(a <= 0) continue; const i = (py*cv.width + px)*4, tt = py/cv.height; dd[i] = 255 - 40*tt; dd[i + 1] = 255 - 52*tt; dd[i + 2] = 255; dd[i + 3] = a*255; }
      g.putImageData(id, 0, 0);
      if(S >= 120){ // star texture inside the letters, and a few sparkles
        g.globalCompositeOperation = "source-atop"; let s2 = 7; const r2 = () => (s2 = (s2*16807) % 2147483647)/2147483647;
        for(let i = 0; i < (S >= 400 ? 900 : 200); i++){ g.globalAlpha = .06 + r2()*.12; g.fillStyle = r2() < .5 ? "#7a64ff" : "#a896ff"; g.beginPath(); g.arc(r2()*cv.width, r2()*cv.height, (.5 + r2()*1.2)*S/512*dpr, 0, TAU); g.fill(); }
        g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
      const lr = Math.max(.5, HL*.018);
      c.save(); c.shadowColor = "rgba(8,4,36,.95)"; c.shadowBlur = lr*2.4; c.shadowOffsetX = lr*.3; c.shadowOffsetY = lr*.7; c.drawImage(cv, x0, y0, W, H); c.restore();
      c.drawImage(cv, x0, y0, W, H);
      c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = .35; c.shadowColor = "rgba(200,180,255,.9)"; c.shadowBlur = lr*3; c.drawImage(cv, x0, y0, W, H); c.restore();
      if(S >= 120){ c.save(); c.globalCompositeOperation = "lighter"; let s3 = 13; const r3 = () => (s3 = (s3*16807) % 2147483647)/2147483647;
        for(let i = 0; i < 0; i++){ const fx = r3(), fy = r3(); if(m.at(fx, fy) < .7){ i--; if(r3() < .02) break; continue; } const [x, y] = proj({u: LETS.u0 + fx*(LETS.u1 - LETS.u0), th: LETS.t0 + fy*(LETS.t1 - LETS.t0)});
          const gg = c.createRadialGradient(x, y, 0, x, y, lr*3.2); gg.addColorStop(0, "rgba(255,255,255,.7)"); gg.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gg; c.beginPath(); c.arc(x, y, lr*3.2, 0, TAU); c.fill(); }
        c.restore(); } }
    if(S >= 100 && !smallL) for(const q of out) if(q[5] > dot*1.9){ const g2 = c.createRadialGradient(q[1], q[2], 0, q[1], q[2], q[5]*2.6); g2.addColorStop(0, "rgba(220,235,255,.35)"); g2.addColorStop(1, "rgba(220,235,255,0)"); c.globalAlpha = 1; c.fillStyle = g2; c.beginPath(); c.arc(q[1], q[2], q[5]*2.6, 0, TAU); c.fill(); }
    c.globalAlpha = 1; }
  return { draw, reset(){ maskC = null; pts = null; } };
})();

function ffuLogoPaint(c, S, t, o = {}){
  // o.only paints one layer (under, ringB, ball, ringF, over) so ffuLogo can cache the parts that never move
  const L = k => !o.only || o.only === k;
  const TAU = Math.PI*2, cx = S/2, cy = S/2, tiny = S < 34, small = S < 64, big = S >= 160;
  const r = S*(o.icon ? .29 : .3), px = S/512;   // px: one "pixel" at the 512 design size
  let sd = 17; const sr = () => (sd = (sd*16807) % 2147483647)/2147483647;
  const glowDot = (x, y, core, halo, col, a = 1) => { const g = c.createRadialGradient(x, y, 0, x, y, halo); g.addColorStop(0, col.replace("A", .55*a)); g.addColorStop(1, col.replace("A", 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, halo, 0, TAU); c.fill();
    c.globalAlpha = a; c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, core, 0, TAU); c.fill(); c.globalAlpha = 1; };
  if(!o.only) c.clearRect(0, 0, S, S);
  // 4. background: deep space, soft nebula, stars scattered at random with a few bright ones
  if(o.icon && L("under")){ let g = c.createRadialGradient(S*.5, S*.45, 0, S*.5, S*.5, S*.75); g.addColorStop(0, "#1c1150"); g.addColorStop(.55, "#0b0828"); g.addColorStop(1, "#030309"); c.fillStyle = g; c.fillRect(0, 0, S, S);
    c.globalCompositeOperation = "lighter";
    for(const [x, y, rr, col] of [[.2, .22, .42, "rgba(214,84,200,.10)"], [.84, .78, .45, "rgba(60,170,240,.08)"], [.78, .2, .32, "rgba(120,80,255,.10)"], [.18, .85, .3, "rgba(150,70,230,.07)"]]){
      g = c.createRadialGradient(S*x, S*y, 0, S*x, S*y, S*rr); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); }
    if(S >= 120){ sd = 5;
      for(let i = 0; i < 220; i++){ const x = sr()*S, y = sr()*S, m = Math.pow(sr(), 3); c.globalAlpha = .25 + .6*sr(); c.fillStyle = sr() < .15 ? "#ffd6f2" : sr() < .3 ? "#cfe6ff" : "#ffffff"; c.beginPath(); c.arc(x, y, px*(.35 + m*1.1), 0, TAU); c.fill(); }
      c.globalAlpha = 1; for(let i = 0; i < 7; i++){ const x = sr()*S, y = sr()*S; if(Math.hypot(x - cx, y - cy) < r*1.7) continue; glowDot(x, y, px*.9, px*6, "rgba(190,215,255,A)", .9); }
      for(const [x, y, k] of [[.14, .2, 1], [.86, .3, .7], [.8, .86, .8]]){ const X = S*x, Y = S*y, L = px*14*k; c.fillStyle = "rgba(255,255,255,.9)";   // two four-point sparkles
        c.beginPath(); for(let i = 0; i < 4; i++){ const a = i*TAU/4; c.lineTo(X + Math.cos(a)*L, Y + Math.sin(a)*L); c.lineTo(X + Math.cos(a + TAU/8)*L*.12, Y + Math.sin(a + TAU/8)*L*.12); } c.fill(); glowDot(X, Y, px*1.2, px*9*k, "rgba(200,220,255,A)", 1); } }
    c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; }
  // halo around the ball
  let g; if(L("under")){ g = c.createRadialGradient(cx, cy, r*.6, cx, cy, r*2); g.addColorStop(0, "rgba(130,95,255,.5)"); g.addColorStop(.45, "rgba(200,90,220,.12)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); }
  // 3. pink misty star cluster on its own orbit (a different tilt from the cyan ring)
  const mistT = .42, mrx = r*1.42, mry = r*.5;
  const mist = front => { if(tiny) return; c.save(); c.translate(cx, cy); c.rotate(mistT); c.globalCompositeOperation = "lighter"; sd = front ? 31 : 29;
    const n = small ? 60 : 260;
    for(let i = 0; i < n; i++){ const a = sr()*TAU, s = Math.sin(a); if(front ? s < .15 : s >= .15) continue; const spread = (sr() - .5)*.36, x = Math.cos(a)*mrx*(1 + spread*.5), y = s*mry*(1 + spread) + (sr() - .5)*r*.12;
      const pink = sr() < .6, R = r*(small ? .16 : .1)*(.5 + sr()); const gg = c.createRadialGradient(x, y, 0, x, y, R); const al = (front ? .07 : .11)*(small ? 1.3 : 1);
      gg.addColorStop(0, pink ? `rgba(255,110,210,${al})` : `rgba(160,110,255,${al})`); gg.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = gg; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
      if(!small && sr() < .45){ c.globalAlpha = (front ? .5 : .75)*sr(); c.fillStyle = sr() < .5 ? "#ffd1f1" : "#ffffff"; c.beginPath(); c.arc(x + (sr() - .5)*R, y + (sr() - .5)*R*.6, px*(.5 + sr()*.9), 0, TAU); c.fill(); c.globalAlpha = 1; } }
    c.restore(); c.globalCompositeOperation = "source-over"; };
  // 1. cyan orbit: dots graded cyan to violet to pink, sized by depth, glowing in front, with a bright comet head
  const ringT = -.28, rx = r*1.52, ry = r*.46, ringRot = o.live ? t*.6 : 0;
  const ringCol = a => { const u = (Math.cos(a) + 1)/2; const A = [95, 233, 255], B = [150, 140, 255], C = [255, 140, 220]; const m = (p, q, k) => p.map((v, i) => Math.round(v + (q[i] - v)*k));
    return u < .5 ? m(C, B, u*2) : m(B, A, (u - .5)*2); };
  const ring = front => { c.save(); c.translate(cx, cy); c.rotate(ringT);
    if(tiny){ c.lineCap = "round"; c.lineWidth = Math.max(1.1, S/13); for(let i = 0; i < 48; i++){ const a0 = i/48*TAU, s = Math.sin(a0 + TAU/96); if(front ? s < 0 : s >= 0) continue; const [R, G, B] = ringCol(a0); c.strokeStyle = `rgb(${R},${G},${B})`; c.globalAlpha = front ? 1 : .45;
      c.beginPath(); c.moveTo(Math.cos(a0)*rx, Math.sin(a0)*ry); c.lineTo(Math.cos(a0 + TAU/46)*rx, Math.sin(a0 + TAU/46)*ry); c.stroke(); } c.restore(); c.globalAlpha = 1; return; }
    const n = small ? 30 : big ? 84 : 48, d0 = S*(small ? .021 : big ? .0105 : .016);
    for(let i = 0; i < n; i++){ const a = i/n*TAU + ringRot, s = Math.sin(a); if(front ? s < 0 : s >= 0) continue; const depth = (s + 1)/2, x = Math.cos(a)*rx, y = s*ry, [R, G, B] = ringCol(a), d = d0*(.55 + .65*depth);
      if(front && !small){ c.globalCompositeOperation = "lighter"; const gg = c.createRadialGradient(x, y, 0, x, y, d*3); gg.addColorStop(0, `rgba(${R},${G},${B},.35)`); gg.addColorStop(1, `rgba(${R},${G},${B},0)`); c.fillStyle = gg; c.beginPath(); c.arc(x, y, d*3, 0, TAU); c.fill(); c.globalCompositeOperation = "source-over"; }
      c.globalAlpha = front ? .95 : .3 + .25*depth; c.fillStyle = `rgb(${R},${G},${B})`; c.beginPath(); c.arc(x, y, d, 0, TAU); c.fill();
      if(front && !small){ c.globalAlpha = .9; c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x - d*.25, y - d*.3, d*.38, 0, TAU); c.fill(); } }
    if(front && !small){ // comet head with a short fading trail
      const ah = 2.15 + ringRot; for(let k = 0; k < 7; k++){ const a = ah + k*.05, x = Math.cos(a)*rx, y = Math.sin(a)*ry; c.globalAlpha = .5*(1 - k/7); c.fillStyle = "#c8fbff"; c.beginPath(); c.arc(x, y, d0*(1.1 - k*.1), 0, TAU); c.fill(); }
      c.globalAlpha = 1; const x = Math.cos(ah)*rx, y = Math.sin(ah)*ry; glowDot(x, y, d0*.85, d0*5, "rgba(170,245,255,A)", 1); }
    c.restore(); c.globalAlpha = 1; };
  if(L("under")) mist(false); if(L("ringB")) ring(false);
  if(L("ball")){
  // 2. the ball: a star-ball body with an inner glow and a crisp rim of stars instead of a thick glass ring
  g = c.createRadialGradient(cx - r*.3, cy - r*.35, r*.05, cx, cy, r); g.addColorStop(0, "#261c7c"); g.addColorStop(.6, "#0f0a3a"); g.addColorStop(.88, "#1d1468"); g.addColorStop(1, "#4b38c8");
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
  g = c.createRadialGradient(cx, cy, r*.62, cx, cy, r); g.addColorStop(0, "rgba(150,120,255,0)"); g.addColorStop(1, "rgba(170,140,255,.3)"); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
  const rimStars = front => { if(tiny) return; sd = front ? 41 : 43; const n = small ? 70 : big ? 520 : 200;
    for(let i = 0; i < n; i++){ const a = sr()*TAU, rr = r*(1 - Math.pow(sr(), 2.2)*.14), lit = .5 + .5*Math.cos(a + 2.3); if(front ? lit < .2 : lit >= .2) continue;
      c.globalAlpha = .35 + .65*lit*(1 - (r - rr)/(r*.14)*.6); c.fillStyle = lit > .7 ? "#ffffff" : lit > .4 ? "#e1d8ff" : "#a996ff"; c.beginPath(); c.arc(cx + Math.cos(a)*rr, cy + Math.sin(a)*rr, px*(small ? 1.3 : .55 + .75*sr()*lit), 0, TAU); c.fill(); }
    c.globalAlpha = 1; };
  rimStars(false);
  c.save(); c.beginPath(); c.arc(cx, cy, r*1.08, 0, TAU); c.clip(); STAR6.draw(c, cx, cy - r*.07, r*.84, -.3, S, { crisp: true, dpr: o.dpr || 1 }); c.restore();
  rimStars(true);
  // a hairline of light on the rim, brightest at the top left, plus one sharp highlight
  g = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(.5, "rgba(170,150,255,.35)"); g.addColorStop(1, "rgba(120,230,255,.7)");
  c.strokeStyle = g; c.lineWidth = Math.max(.7, px*(small ? 2 : 1.1)); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
  if(!tiny){ c.save(); c.globalCompositeOperation = "lighter"; c.beginPath(); c.arc(cx, cy, r*.93, Math.PI*1.1, Math.PI*1.42); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = px*(small ? 3 : 2.2); c.lineCap = "round"; c.stroke();
    glowDot(cx - r*.55, cy - r*.62, px*(small ? 1.2 : 1.6), px*(small ? 5 : 9), "rgba(255,255,255,A)", .9); c.restore(); }
  }
  if(L("ringF")) ring(true); if(L("over")) mist(true);
}

// live marks: the ball and mist never move, so they're painted once per size and only the orbit is drawn each frame
const FFULOGO = { cache: new Map() };
function ffuLogo(c, S, t, o = {}){
  if(!o.live) return ffuLogoPaint(c, S, t, o);
  const d = o.dpr || 1, key = S + "|" + d; let L = FFULOGO.cache.get(key);
  if(!L){ const mk = only => { const cv = document.createElement("canvas"); cv.width = cv.height = Math.round(S*d); const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); ffuLogoPaint(g, S, 0, {...o, only}); return cv; };
    L = { under: mk("under"), ball: mk("ball"), over: mk("over") }; FFULOGO.cache.set(key, L); }
  c.clearRect(0, 0, S, S); c.drawImage(L.under, 0, 0, S, S); ffuLogoPaint(c, S, t, {...o, only: "ringB"}); c.drawImage(L.ball, 0, 0, S, S); ffuLogoPaint(c, S, t, {...o, only: "ringF"});
  c.save(); c.globalCompositeOperation = "lighter"; c.drawImage(L.over, 0, 0, S, S); c.restore(); }
// FFU is set in Barlow Condensed: once it loads, rebuild the letters and repaint any mark drawn with the fallback font
if(document.fonts && document.fonts.load) document.fonts.load('italic 900 40px "Barlow Condensed"').then(() => { STAR6.reset(); FFULOGO.cache.clear();
  if(typeof MARKS !== "undefined") MARKS.list.forEach(m => { m.drawn = false; }); }).catch(() => {});
