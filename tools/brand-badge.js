// FFU brand art (Dec 12-16): FFU2.badge is the Orbit badge used for the app icon, favicons and social card lockup. Run tools/icons.js.
window.FFU2 = (() => {
const TAU = Math.PI*2;
let seed = 7; const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
const fib = n => { const P = []; for(let i = 0; i < n; i++){ const y = 1 - 2*(i + .5)/n, r = Math.sqrt(1 - y*y), a = i*2.399963; P.push([Math.cos(a)*r, y, Math.sin(a)*r]); } return P; };
const SHELL = fib(900);

function bg(c, S, round){
  const g = c.createRadialGradient(S*.5, S*.46, 0, S*.5, S*.5, S*.75); g.addColorStop(0, "#24145e"); g.addColorStop(.55, "#0d0a2c"); g.addColorStop(1, "#04050e");
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  if(S >= 120){ seed = 11; for(let i = 0; i < 70; i++){ const x = rnd()*S, y = rnd()*S, r = (rnd() < .1 ? 1.6 : .8)*S/512; c.globalAlpha = .25 + rnd()*.6; c.fillStyle = "#dfe8ff"; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } c.globalAlpha = 1; }
}
function football(c, x, y, L, rot, o = {}){
  const H = L*.6;
  c.save(); c.translate(x, y); c.rotate(rot);
  const path = () => { c.beginPath(); c.moveTo(-L, 0); c.bezierCurveTo(-L*.55, -H*1.3, L*.55, -H*1.3, L, 0); c.bezierCurveTo(L*.55, H*1.3, -L*.55, H*1.3, -L, 0); c.closePath(); };
  // glow
  c.shadowColor = o.glow || "rgba(170,150,255,.9)"; c.shadowBlur = L*.55; path();
  const g = c.createRadialGradient(-L*.3, -H*.55, L*.05, 0, 0, L*1.05);
  g.addColorStop(0, "#ffffff"); g.addColorStop(o.small ? .6 : .35, "#e6ecff"); g.addColorStop(o.small ? .9 : .72, "#b3a5ff"); g.addColorStop(1, o.small ? "#7a63ff" : "#4b33c9");
  c.fillStyle = g; c.fill(); c.shadowBlur = 0;
  // star-dot texture ties it to the live particle ball
  if(L > 60){ c.save(); path(); c.clip(); seed = 5; c.fillStyle = "#ffffff";
    for(let i = 0; i < 260; i++){ const px = (rnd()*2 - 1)*L, py = (rnd()*2 - 1)*H; c.globalAlpha = .18 + rnd()*.35; c.fillRect(px, py, L/90, L/90); } c.restore(); c.globalAlpha = 1; }
  // rim
  path(); c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = Math.max(1, L*.035); c.stroke();
  // end stripes
  if(o.stripes !== false && L > 20){ c.save(); path(); c.clip(); c.strokeStyle = "rgba(60,40,170,.55)"; c.lineWidth = L*.07;
    for(const s of [-1, 1]){ c.beginPath(); c.ellipse(s*L*.62, 0, L*.08, H*1.1, 0, 0, TAU); c.stroke(); } c.restore(); }
  // laces
  const lw = Math.max(1, L*(o.small ? .1 : .06)); c.strokeStyle = o.lace || "#2a1a86"; c.lineCap = "round"; c.lineWidth = lw;
  c.beginPath(); c.moveTo(-L*.36, -H*.42); c.quadraticCurveTo(0, -H*.62, L*.36, -H*.42); c.stroke();
  if(L > 14){ c.lineWidth = lw*.8; for(let i = -2; i <= 2; i++){ const xx = i*L*.15, yy = -H*.42 - (1 - Math.pow(i/3, 2))*H*.13; c.beginPath(); c.moveTo(xx, yy - H*.17); c.lineTo(xx, yy + H*.15); c.stroke(); } }
  c.restore();
}
function ring(c, cx, cy, rx, ry, rot, w, front, alpha = 1){
  c.save(); c.translate(cx, cy); c.rotate(rot);
  const g = c.createLinearGradient(-rx, 0, rx, 0); g.addColorStop(0, "#47c8ff"); g.addColorStop(.5, "#7ff2ff"); g.addColorStop(1, "#b59bff");
  c.strokeStyle = g; c.lineWidth = w; c.lineCap = "round"; c.globalAlpha = alpha;
  c.shadowColor = "rgba(95,230,240,.8)"; c.shadowBlur = front ? w*1.6 : 0;
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke();
  c.restore(); c.globalAlpha = 1;
}
function sphere(c, cx, cy, r, S, dots = true){
  let g = c.createRadialGradient(cx, cy, 0, cx, cy, r*1.6); g.addColorStop(0, "rgba(130,100,255,.55)"); g.addColorStop(.6, "rgba(90,60,230,.22)"); g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g; c.fillRect(cx - r*1.6, cy - r*1.6, r*3.2, r*3.2);
  g = c.createRadialGradient(cx - r*.3, cy - r*.35, r*.05, cx, cy, r); g.addColorStop(0, "#5a3fd8"); g.addColorStop(.7, "#2a1a8a"); g.addColorStop(1, "#160d52");
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
  if(dots && S >= 120){ const tilt = .35, ct = Math.cos(tilt), st = Math.sin(tilt), d = Math.max(.8, S/420);
    for(const [x, y, z] of SHELL){ const y2 = y*ct - z*st, z2 = y*st + z*ct; const lum = .5 + .5*(-x*.4 - y2*.5 + z2*.6);
      c.globalAlpha = z2 > 0 ? .25 + .6*lum : .12; c.fillStyle = lum > .7 ? "#efeaff" : "#b8a6ff"; c.beginPath(); c.arc(cx + x*r*.97, cy + y2*r*.97, d*(z2 > 0 ? 1 : .7), 0, TAU); c.fill(); }
    c.globalAlpha = 1; }
  c.strokeStyle = "rgba(210,200,255,.7)"; c.lineWidth = Math.max(1, S/150); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
}

// B: Orbit badge. Bright football in the violet star ball, bold cyan orbit, reads at every size
function orbit(c, S, o = {}){
  c.clearRect(0, 0, S, S);
  const fav = S <= 48;
  if(o.bg !== false) bg(c, S);
  else if(fav){ c.fillStyle = "#0b0a26"; c.beginPath(); c.arc(S/2, S/2, S/2, 0, TAU); c.fill(); }
  const cx = S/2, cy = S/2, r = S*(fav ? .34 : .29), rot = .5;
  ring(c, cx, cy, S*(fav ? .47 : .43), S*(fav ? .15 : .12), rot, Math.max(1.4, S*(fav ? .075 : .03)), false, fav ? .6 : .55);
  sphere(c, cx, cy, r, S);
  football(c, cx, cy, r*(fav ? .98 : .8), -.42, { stripes: false, small: fav });
  ring(c, cx, cy, S*(fav ? .47 : .43), S*(fav ? .15 : .12), rot, Math.max(1.4, S*(fav ? .075 : .03)), true);
  if(S >= 120){ c.fillStyle = "#ffffff"; c.shadowColor = "#7ff2ff"; c.shadowBlur = S*.03; const a = 2.2, rx = S*.43, ry = S*.12;
    c.beginPath(); c.arc(cx + Math.cos(a)*rx*Math.cos(rot) - Math.sin(a)*ry*Math.sin(rot), cy + Math.cos(a)*rx*Math.sin(rot) + Math.sin(a)*ry*Math.cos(rot), S*.014, 0, TAU); c.fill(); c.shadowBlur = 0; }
}

// C: FFU monogram. Heavy italic letters with the orbit swinging through and the ball as the planet
function monogram(c, S, o = {}){
  c.clearRect(0, 0, S, S); if(o.bg !== false) bg(c, S);
  if(S <= 48) return orbit(c, S, o);    // letters can't hold at favicon size, so small sizes use the badge
  const cx = S/2, cy = S*.56;
  ring(c, cx, cy, S*.46, S*.15, -.22, S*.028, false, .5);
  c.save(); c.font = `italic 900 ${S*.44}px "Barlow Condensed", Impact, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  const g = c.createLinearGradient(0, cy - S*.2, 0, cy + S*.2); g.addColorStop(0, "#ffffff"); g.addColorStop(.55, "#dfe6ff"); g.addColorStop(1, "#9d8bff");
  c.shadowColor = "rgba(120,90,255,.8)"; c.shadowBlur = S*.04; c.fillStyle = g; c.fillText("FFU", cx, cy + S*.02);
  c.shadowBlur = 0; c.lineWidth = S*.006; c.strokeStyle = "rgba(127,242,255,.7)"; c.strokeText("FFU", cx, cy + S*.02); c.restore();
  ring(c, cx, cy, S*.46, S*.15, -.22, S*.028, true);
  football(c, S*.73, S*.25, S*.12, -.5, { stripes: false });
}

// A: the live hero ball itself (captured from Home), cropped onto the icon tile
function hero(c, S, img, o = {}){
  c.clearRect(0, 0, S, S); if(o.bg !== false) bg(c, S);
  if(S <= 48) return orbit(c, S, o);
  const k = S/img.width*1.22; c.drawImage(img, S/2 - img.width*k/2, S/2 - img.height*k/2 + S*.01, img.width*k, img.height*k);
}
return { orbit, monogram, hero, football, ring, sphere, bg };
})();

// B v2 (Dec 12 pm): refined Orbit badge
FFU2.badge = (() => {
const TAU = Math.PI*2; let seed = 3; const rnd = () => (seed = (seed*16807) % 2147483647) / 2147483647;
const SH = (() => { const P = [], n = 1400; for(let i = 0; i < n; i++){ const y = 1 - 2*(i + .5)/n, r = Math.sqrt(1 - y*y), a = i*2.399963; P.push([Math.cos(a)*r, y, Math.sin(a)*r]); } return P; })();
function backdrop(c, S){
  let g = c.createRadialGradient(S*.5, S*.47, 0, S*.5, S*.5, S*.78); g.addColorStop(0, "#2c1877"); g.addColorStop(.45, "#140c40"); g.addColorStop(1, "#04040d");
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  for(const [x, y, r, col] of [[.22, .2, .38, "rgba(200,90,220,.16)"], [.82, .82, .4, "rgba(60,190,240,.12)"], [.8, .18, .3, "rgba(120,90,255,.14)"]]){
    g = c.createRadialGradient(S*x, S*y, 0, S*x, S*y, S*r); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); }
  seed = 3; for(let i = 0; i < 90; i++){ const x = rnd()*S, y = rnd()*S, big = rnd() < .08; c.globalAlpha = .2 + rnd()*.6; c.fillStyle = rnd() < .2 ? "#ffd9f4" : "#e3ecff";
    c.beginPath(); c.arc(x, y, (big ? 1.8 : .9)*S/512, 0, TAU); c.fill(); } c.globalAlpha = 1;
}
function ringSeg(c, cx, cy, rx, ry, rot, w, part, S){
  const N = 220, cr = Math.cos(rot), sr = Math.sin(rot), P = a => { const x = Math.cos(a)*rx, y = Math.sin(a)*ry; return [cx + x*cr - y*sr, cy + x*sr + y*cr]; };
  c.lineCap = "round";
  for(let i = 0; i < N; i++){ const a0 = i/N*TAU, a1 = (i + 1.15)/N*TAU, s = Math.sin((a0 + a1)/2), front = s > 0;
    if(part === "back" && front || part === "front" && !front) continue;
    const t = (Math.cos((a0 + a1)/2) + 1)/2, depth = (s + 1)/2;
    const col = `rgb(${Math.round(70 + 120*(1 - t))},${Math.round(215 + 30*depth - 50*(1 - t))},255)`;
    c.strokeStyle = col; c.globalAlpha = .45 + .55*depth; c.lineWidth = w*(.62 + .5*depth);
    const [x0, y0] = P(a0), [x1, y1] = P(a1); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  c.globalAlpha = 1;
}
function ball(c, x, y, L, rot, small){
  const H = L*.64; c.save(); c.translate(x, y); c.rotate(rot);
  const T = L*.035, path = () => { c.beginPath(); c.moveTo(-L, -T); c.bezierCurveTo(-L*.62, -H*1.3, L*.62, -H*1.3, L, -T); c.quadraticCurveTo(L*1.02, 0, L, T); c.bezierCurveTo(L*.62, H*1.3, -L*.62, H*1.3, -L, T); c.quadraticCurveTo(-L*1.02, 0, -L, -T); c.closePath(); };
  // shadow inside the sphere and a halo
  c.save(); c.translate(L*.08, H*.35); c.scale(1, .5); let g = c.createRadialGradient(0, 0, 0, 0, 0, L*1.1); g.addColorStop(0, "rgba(10,5,40,.7)"); g.addColorStop(1, "rgba(10,5,40,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, L*1.1, 0, TAU); c.fill(); c.restore();
  c.shadowColor = "rgba(190,175,255,.95)"; c.shadowBlur = L*(small ? .25 : .5); path();
  g = c.createRadialGradient(-L*.28, -H*.6, L*.02, L*.1, H*.2, L*1.15);
  g.addColorStop(0, "#ffffff"); g.addColorStop(small ? .55 : .32, "#eef1ff"); g.addColorStop(small ? .85 : .66, "#b9adff"); g.addColorStop(1, small ? "#7c63ff" : "#4a31c4");
  c.fillStyle = g; c.fill(); c.shadowBlur = 0;
  if(!small){
    c.save(); path(); c.clip();
    // panel seams follow the ball's curve, tip to tip
    // star dust in the leather, a nod to the particle ball
    seed = 9; c.fillStyle = "#fff"; for(let i = 0; i < 320; i++){ c.globalAlpha = .12 + rnd()*.3; const r = L/120 + rnd()*L/140; c.beginPath(); c.arc((rnd()*2 - 1)*L, (rnd()*2 - 1)*H, r, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    // specular streak
    c.save(); c.translate(-L*.3, -H*.55); c.rotate(-.08); c.scale(1, .28); g = c.createRadialGradient(0, 0, 0, 0, 0, L*.45); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, L*.45, 0, TAU); c.fill(); c.restore();
    c.restore();
  }
  path(); c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = Math.max(1, L*(small ? .05 : .022)); c.stroke();
  // laces: a raised strip with stitches, slightly above the centre line
  const ly = -H*.2, lx = L*.42, curve = -H*.09;
  const lw = Math.max(1, L*(small ? .11 : .055));
  c.strokeStyle = "#2a1888"; c.lineCap = "round";
  if(!small){ c.save(); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = lw*1.9; c.beginPath(); c.moveTo(-lx, ly); c.quadraticCurveTo(0, ly + curve*2, lx, ly); c.stroke(); c.restore(); c.strokeStyle = "#2a1888"; }
  c.lineWidth = lw; c.beginPath(); c.moveTo(-lx, ly); c.quadraticCurveTo(0, ly + curve*2, lx, ly); c.stroke();
  const n = small ? 3 : 7;
  for(let i = 0; i < n; i++){ const u = n === 1 ? 0 : -1 + 2*i/(n - 1), xx = u*lx*.82, yy = ly + curve*(1 - u*u*.67)*1.33, h = H*(small ? .26 : .2);
    c.lineWidth = lw*(small ? .9 : .78); c.beginPath(); c.moveTo(xx - h*.12, yy - h); c.lineTo(xx + h*.12, yy + h*.85); c.stroke(); }
  c.restore();
}
return function(c, S, o = {}){
  const small = S <= 48; c.clearRect(0, 0, S, S);
  if(o.bg !== false) backdrop(c, S);
  else { const g = c.createRadialGradient(S*.5, S*.45, 0, S*.5, S*.5, S*.5); g.addColorStop(0, "#2a1872"); g.addColorStop(1, "#08071c"); c.fillStyle = g; c.beginPath(); c.arc(S/2, S/2, S/2, 0, TAU); c.fill(); }
  const cx = S/2, cy = S*.5, r = S*(small ? .33 : .295), rot = .4, rx = S*(small ? .47 : .455), ry = S*(small ? .15 : .14), w = S*(small ? .07 : .027);
  // outer glow
  let g = c.createRadialGradient(cx, cy, r*.6, cx, cy, r*1.7); g.addColorStop(0, "rgba(140,105,255,.5)"); g.addColorStop(1, "rgba(140,105,255,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S);
  ringSeg(c, cx, cy, rx, ry, rot, w, "back", S);
  // sphere: dark core, bright rim, like the live star ball
  g = c.createRadialGradient(cx - r*.2, cy - r*.25, r*.1, cx, cy, r); g.addColorStop(0, "#2a1a80"); g.addColorStop(.75, "#3a25b0"); g.addColorStop(1, "#7a5cff");
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
  if(!small){ const ct = Math.cos(.3), st = Math.sin(.3), d = S/520;
    for(const [x, y, z] of SH){ const y2 = y*ct - z*st, z2 = y*st + z*ct, rim = 1 - Math.abs(z2);
      if(z2 < -.2) continue; const lit = .5 + .5*(-x*.5 - y2*.6);
      c.globalAlpha = Math.min(1, .1 + rim*rim*.85 + lit*.15); c.fillStyle = rim > .75 ? "#f1ecff" : "#b9a8ff";
      c.beginPath(); c.arc(cx + x*r*.985, cy + y2*r*.985, d*(.7 + rim*.8), 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    // soft sheen top left
    c.save(); c.translate(cx - r*.45, cy - r*.5); c.rotate(-.7); c.scale(1, .45); g = c.createRadialGradient(0, 0, 0, 0, 0, r*.5); g.addColorStop(0, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r*.5, 0, TAU); c.fill(); c.restore();
  }
  g = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, "rgba(235,228,255,.95)"); g.addColorStop(1, "rgba(150,120,255,.5)");
  c.strokeStyle = g; c.lineWidth = Math.max(1, S*(small ? .03 : .007)); c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
  ball(c, cx - S*.005, cy - S*(small ? 0 : .025), r*(small ? .92 : .76), -.38, small);
  c.save(); c.shadowColor = "rgba(110,235,255,.9)"; c.shadowBlur = w*1.1; ringSeg(c, cx, cy, rx, ry, rot, w, "front", S); c.restore();
  if(!small){ // two satellites riding the orbit
    for(const [a, k] of [[2.35, 1], [5.6, .55]]){ const x = Math.cos(a)*rx, y = Math.sin(a)*ry, px = cx + x*Math.cos(rot) - y*Math.sin(rot), py = cy + x*Math.sin(rot) + y*Math.cos(rot);
      g = c.createRadialGradient(px, py, 0, px, py, S*.045*k); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.25, "rgba(160,240,255,.8)"); g.addColorStop(1, "rgba(160,240,255,0)");
      c.fillStyle = g; c.beginPath(); c.arc(px, py, S*.045*k, 0, TAU); c.fill(); } }
};
})();
