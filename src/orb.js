/* ---------- the FFU crystal ball, v2 (Dec 2026 brand) ----------
   The Ask-screen ball with the login screen's glass shell and a star-particle football (laces + FFU) in its core.
   One engine for every big ball (login, loading, Ask) and a drawn small mark for the header, ask bar, dock, toasts,
   pull-to-refresh and the app icons. The previous ball shows only for a visit opened with ?orb=classic. (Dec 11: it used to be
   remembered on the device, which left an old browser on the classic ball with no football; that saved choice is cleared.)
   Runs before ORB.init(), so it only swaps ORB's particles and frame. */
const ORB_CLASSIC = (() => { try{ localStorage.removeItem("ffuOrb"); return new URLSearchParams(location.search).get("orb") === "classic"; }catch(e){ return false; } })();
const ORB2_TAU = Math.PI*2;
const ORB2_LUM = Array.from({length: 12}, (_, i) => { const lum = i/11, m = .25 + .75*lum, spec = Math.pow(lum, 10);
  return `rgb(${Math.round(70 + 70*m + 110*spec)},${Math.round(60 + 110*m + 110*spec)},${Math.min(255, Math.round(200 + 55*m))})`; });
function orb2Build(size){
  const N = Math.round(Math.max(1000, Math.min(2600, size*5.2))), P = [], pick = a => a[Math.floor(Math.random()*a.length)];
  const add = o => { const a = Math.random()*ORB2_TAU, r = 1.6 + Math.random()*1.8; o.sx = Math.cos(a)*r; o.sy = -1.4 + Math.random()*2.8; o.sz = Math.sin(a)*r; o.ph = Math.random()*ORB2_TAU; o.tw = .6 + Math.random()*.9; o.ox = o.oy = o.vx = o.vy = 0; o.q = Math.random(); P.push(o); return o; };
  const ns = Math.max(1100, Math.round(N*.62));
  for(let i = 0; i < ns; i++){ const y = 1 - 2*(i+.5)/ns, r = Math.sqrt(1-y*y), th = i*2.399963;
    add({k:0, x:Math.cos(th)*r, y, z:Math.sin(th)*r, d:(y+1)*.25 + Math.random()*.12, c: y > .35 ? "#8FEAF5" : y < -.35 ? "#7B5CFF" : "#B9A6FF", s:1.5, al:.95}); }
  for(let i = 0, n = Math.round(N*.36); i < n; i++){ const r0 = .08 + .74*Math.sqrt(Math.random()); if(r0 < .26 && Math.random() < .5) continue; const arm = Math.floor(Math.random()*3);
    const o = add({k:1, r0, a0: arm*ORB2_TAU/3 + r0*3.2 + (Math.random()-.5)*.7, w:.55/(.25+r0), y0:(Math.random()-.5)*.5*(1-r0*.7), d:.2 + Math.random()*.35, c: Math.random() < .06 ? "#FFFFFF" : pick(["#F2A9E8","#B9A6FF","#7B5CFF","#E07BFF"]), s:1.8, al:.75});
    // Home hero palette (Dec 11): mostly violet and lavender, some blue, a little soft pink, and now and then an orange-red glimmer
    const hr = Math.random(); o.hc = hr < .36 ? "#B9A6FF" : hr < .56 ? "#8D7BFF" : hr < .7 ? "#7FA2FF" : hr < .8 ? "#9CCBFF" : hr < .9 ? "#E7B6EE" : hr < .975 ? "#F4F1FF" : (o.gl = 1, hr < .9875 ? "#FFB07A" : "#FF8A6E"); }
  for(let i = 0, n = Math.round(N*.1); i < n; i++) add({k:2, r0:1.42 + (Math.random()-.5)*.05, a0:i/n*ORB2_TAU, d:.45 + Math.random()*.25, c:"#3CC4D6", s:1.3, al:.85});
  for(let i = 0, n = Math.round(N*.05); i < n; i++){ const a0 = i/n*ORB2_TAU; if(Math.floor(a0/ORB2_TAU*28) % 2) continue; add({k:3, r0:1.62, a0, d:.55 + Math.random()*.15, c:"#7FDCE8", s:1.2, al:.7}); }
  const lv = [[-1.1,.52],[-1.2,.68],[-1.32,.6]];
  for(let i = 0, n = Math.round(N*.05); i < n; i++){ const l = lv[i%3], a = Math.random()*ORB2_TAU; add({k:4, x:Math.cos(a)*l[1], y:l[0], z:Math.sin(a)*l[1], d:Math.random()*.1, c:"#5A7CFF", s:1.3, al:.75}); }
  for(let i = 0, n = Math.round(N*.05); i < n; i++){ const a = Math.random()*ORB2_TAU, r = 1.15 + Math.random()*.95; add({k:5, x:Math.cos(a)*r, y0:Math.random()*3.2, z:Math.sin(a)*r, d:.4 + Math.random()*.3, c:"#C9D2DB", s:1.1, al:.35}); }
  // Home hero only (Dec 11): a few small satellites, each on its own slow orbit
  [[1.5, .38, 0, .95, .32], [1.68, -.55, 2.1, .6, .22], [1.84, .9, 4.2, .41, .3], [1.58, -.16, 1.1, .3, .18]].forEach(([r0, inc, a0, w, ecc]) => add({k:8, r0, inc, a0, w, ecc, d:.7, c:"#E6F7FF", s:3.2, al:1}));
  // football: pointed spheroid of star particles, laces raised on top, a stripe near each tip, FFU on the far side
  const A = .48, B = A*.56, prof = u => B*Math.pow(Math.max(0, 1 - u*u), .8), H2 = Math.PI/2, H6 = Math.PI*1.5, cnt = Math.round(N*.3);
  const fb = (u, phi, kind, lift) => { const r = prof(u)*(lift || 1), x = u*A, y = Math.cos(phi)*r, z = Math.sin(phi)*r;
    const dr = -B*.8*Math.pow(Math.max(.0001, 1 - u*u), -.2)*2*u/A, nl = Math.hypot(-dr, 1) || 1;
    add({k:6, x, y, z, nx:(-dr)/nl, ny:Math.cos(phi)/nl, nz:Math.sin(phi)/nl, kind, d:.3 + Math.random()*.3, s: kind === 1 ? 1.75 : kind === 3 ? 1.25 : 1.6, al:1, c: kind === 3 ? "rgb(228,250,255)" : kind ? "rgb(244,246,255)" : null}); };
  let made = 0; while(made < cnt){ const u = Math.random()*2 - 1; if(Math.random() > prof(u)/B) continue; const phi = Math.random()*ORB2_TAU;
    if(Math.abs(Math.abs(u) - .66) < .035) continue;
    if(Math.abs(u) < .28 && Math.abs(phi - H2) < .24) continue;
    if(Math.abs(u) < .42 && Math.abs(phi - H6) < .42) continue;
    fb(u, phi, 0); made++; }
  for(const su of [-.66, .66]) for(let i = 0; i < 26; i++) fb(su + (Math.random() - .5)*.03, i/26*ORB2_TAU, 2);
  for(let i = 0; i < 40; i++) fb(-.24 + i/39*.48, H2, 1, 1.05);
  for(let j = 0; j < 8; j++){ const u = -.21 + j*.06; for(let i = 0; i < 6; i++) fb(u, H2 - .17 + i/5*.34, 1, 1.07); }
  // FFU letters: a fixed set of particles placed from the brand typeface. Placed first with a system italic,
  // then moved (not re-added) onto Barlow Condensed once it loads, so nothing pops in
  const LET = [], NL = 460;
  for(let i = 0; i < NL; i++){ fb(0, H6, 3, 1.04); LET.push(P[P.length - 1]); }
  const placeLetters = font => { try{
    const W = 150, Hh = 50, cv = document.createElement("canvas"); cv.width = W; cv.height = Hh; const g = cv.getContext("2d", {willReadFrequently: true});
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = font; g.fillText("FFU", W/2, Hh/2 + 2);
    const d = g.getImageData(0, 0, W, Hh).data, pts = [];
    for(let y = 0; y < Hh; y++) for(let x = 0; x < W; x++) if(d[(y*W + x)*4 + 3] > 150) pts.push([x, y]);
    if(pts.length < 50) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    LET.forEach((p, i) => { const [x, y] = pts[Math.floor(i/NL*pts.length)], u = ((x - x0)/(x1 - x0) - .5)*.64, phi = H6 + ((y - y0)/(y1 - y0) - .5)*.62;
      const r = prof(u)*1.04, dr = -B*.8*Math.pow(Math.max(.0001, 1 - u*u), -.2)*2*u/A, nl = Math.hypot(-dr, 1) || 1;
      p.x = u*A; p.y = Math.cos(phi)*r; p.z = Math.sin(phi)*r; p.nx = -dr/nl; p.ny = Math.cos(phi)/nl; p.nz = Math.sin(phi)/nl; });
  }catch(e){} };
  placeLetters('italic 900 40px Impact, "Arial Black", sans-serif');
  if(document.fonts && document.fonts.load) document.fonts.load('italic 900 40px "Barlow Condensed"').then(() => placeLetters('italic 900 44px "Barlow Condensed", Impact, sans-serif'), () => {});
  return P;
}
const ORB2_GALmk = n => Array.from({length: n}, (_, i) => { const r0 = .12 + .8*Math.sqrt(Math.random()), arm = i % 3; return {r0, a0: arm*ORB2_TAU/3 + r0*3.2 + (Math.random()-.5)*.6, c: ["#F2A9E8","#B9A6FF","#7B5CFF","#E07BFF"][i % 4], w: .5/(.25 + r0)}; });
const ORB2_GAL = ORB2_GALmk(140), ORB2_GALD = ORB2_GALmk(800);
const ORB2_FBPmk = (N, D) => { const P = [], B = .56, prof = u => B*Math.pow(Math.max(0, 1 - u*u), .8);
  const add = (u, phi, k, lift) => { const rr = prof(u)*(lift || 1), dr = -B*.8*Math.pow(Math.max(.0001, 1 - u*u), -.2)*2*u, nl = Math.hypot(-dr, 1) || 1;
    P.push({x:u, y:Math.cos(phi)*rr, z:Math.sin(phi)*rr, nx:-dr/nl, ny:Math.cos(phi)/nl, nz:Math.sin(phi)/nl, k}); };
  let sd = 7; const sr = () => (sd = (sd*16807) % 2147483647)/2147483647;   // seeded, so the logo looks the same everywhere
  for(let made = 0; made < N;){ const u = sr()*1.96 - .98; if(sr() > prof(u)/B) continue; const phi = sr()*ORB2_TAU; if(Math.abs(u) < .3 && Math.abs(phi - Math.PI/2) < .28) continue; add(u, phi, 0); made++; }
  const ns = 14*D; for(const su of [-.62, .62]) for(let j = 0; j < ns; j++) add(su, j/ns*ORB2_TAU, 2);
  for(let i = 0, n = 7*D; i < n; i++) add(-.24 + i*.48/(n - 1), Math.PI/2, 1, 1.06);
  for(let j = 0; j < 4; j++) for(let i = 0; i < 2*D; i++) add(-.18 + j*.12, Math.PI/2 - .17 + i*.34/Math.max(1, 2*D - 1), 1, 1.08);
  return P; };
// small screens get a few big dots; icons and other big renders get many fine ones
const ORB2_FBP = ORB2_FBPmk(190, 1), ORB2_FBPD = ORB2_FBPmk(1300, 3);
// pace: ORB2_CALM scales time for the big ball, ORB2_SPIN its turn; orb2Kep gives an orbit an eccentric pace (quick near one end, slow at the other)
// Home hero (Dec 20 pm, user: "slowed by like 40%… replicate that space floating orbit feel"). What the user had been seeing was
// the ball stuck in its "thinking" pace (fixed in ui.js render): time at 1.0× and spin at 3× .22. The hero now runs at 60% of
// that: time .6×, spin .4 (≈ .11 rad/s), no thinking glow. A tap or spin still quickens it the same way.
const ORB2_CALM = .42, ORB2_SPIN = .45, ORB2_HCALM = .6, ORB2_HSPIN = .4, orb2Kep = (m, e) => m + e*Math.sin(m);
function ffuMarkDraw(c, S, t, o){
  const cx = S/2, cy = S*(o.icon ? .5 : .5), r = S*(o.icon ? .25 : .31), tiny = S < 24, small = S < 40;
  c.clearRect(0, 0, S, S);
  if(o.icon){ const bg = c.createLinearGradient(0, 0, S, S); bg.addColorStop(0, "#120d36"); bg.addColorStop(1, "#04060f"); c.fillStyle = bg; c.fillRect(0, 0, S, S);
    for(let i = 0; i < 40; i++){ c.globalAlpha = .3 + .5*((i*37) % 10)/10; c.fillStyle = "#cfe3ff"; c.fillRect(((i*97) % 100)/100*S, ((i*53) % 100)/100*S, S/180, S/180); } c.globalAlpha = 1; }
  // halo
  let g = c.createRadialGradient(cx, cy, r*.2, cx, cy, r*1.9); g.addColorStop(0, "rgba(123,92,255,.45)"); g.addColorStop(.5, "rgba(60,196,214,.12)"); g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  const ringT = -.28, rx = r*1.5, ry = r*.42, ringRot = o.live && !reduceMotion() ? t*.6 : 0;
  const ring = front => { c.save(); c.translate(cx, cy); c.rotate(ringT); c.strokeStyle = "#5FD6E6"; c.lineCap = "round";
    if(tiny){ c.lineWidth = Math.max(1, S/14); c.globalAlpha = front ? .95 : .4; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : ORB2_TAU); c.stroke(); }
    else { const big = S >= 100, n = small ? 26 : big ? 72 : 40, dot = big ? S/80 : Math.max(1, S/40); c.fillStyle = "#7FE6F2";
      for(let i = 0; i < n; i++){ const a = i/n*ORB2_TAU + ringRot, s = Math.sin(a); if(front ? s < 0 : s >= 0) continue; c.globalAlpha = front ? .95 : .35; c.beginPath(); c.arc(Math.cos(a)*rx, s*ry, dot*(front ? 1 : .8), 0, ORB2_TAU); c.fill(); } }
    c.restore(); c.globalAlpha = 1; };
  ring(false);
  // glass body
  g = c.createRadialGradient(cx - r*.35, cy - r*.4, r*.1, cx, cy, r); g.addColorStop(0, "#3a2f8f"); g.addColorStop(.6, "#1a1458"); g.addColorStop(1, "#0a0a2a");
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, ORB2_TAU); c.fill();
  // galaxy (back half), football of star dots, galaxy (front half): the football sits inside the swirl, not on top of it
  const gt = o.live && !reduceMotion() ? t : 0, gdot = Math.max(.7, S >= 100 ? S/150 : S/64);
  const galaxy = front => { if(tiny) return; c.save(); c.beginPath(); c.arc(cx, cy, r*.97, 0, ORB2_TAU); c.clip(); c.globalCompositeOperation = "lighter";
    (S >= 100 ? ORB2_GALD : ORB2_GAL).forEach(p => { const a = p.a0 + gt*p.w, x = Math.cos(a)*p.r0, z = Math.sin(a)*p.r0; if(front ? z < 0 : z >= 0) return;
      c.globalAlpha = front ? .45 + .3*z : .35 + .3*(1 + z); c.fillStyle = p.c; c.fillRect(cx + x*r*.95 - gdot/2, cy + z*r*.42 + r*.04 - gdot/2, gdot, gdot); });
    c.restore(); c.globalAlpha = 1; };
  galaxy(false);
  const HL = r*.56, roll = gt ? gt*.55 : 1.05, tiltS = -.32 + (gt ? Math.sin(gt*.4)*.08 : 0), fy = gt ? Math.sin(gt*.8)*r*.03 : 0;
  // soft violet light under the ball gives it a place to sit in the glass
  g = c.createRadialGradient(cx, cy + fy, 0, cx, cy + fy, HL*1.25); g.addColorStop(0, "rgba(150,120,255,.55)"); g.addColorStop(1, "rgba(150,120,255,0)");
  c.fillStyle = g; c.fillRect(cx - HL*1.3, cy - HL*1.3, HL*2.6, HL*2.6);
  if(tiny){ c.save(); c.translate(cx, cy); c.rotate(tiltS); c.scale(1, .6); g = c.createRadialGradient(-HL*.3, -HL*.35, 0, 0, 0, HL);
    g.addColorStop(0, "rgba(240,248,255,.95)"); g.addColorStop(.45, "rgba(170,150,255,.9)"); g.addColorStop(1, "rgba(90,70,220,.15)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, HL, 0, ORB2_TAU); c.fill(); c.restore(); }
  else {
    const cr = Math.cos(roll), sr = Math.sin(roll), ca = Math.cos(tiltS), sa = Math.sin(tiltS), dot = Math.max(.75, S/(small ? 34 : S >= 100 ? 120 : 54));
    // a soft shadow behind the ball, so it sits in front of the galaxy
    c.save(); c.translate(cx + HL*.08, cy + fy + HL*.12); c.rotate(tiltS); c.scale(1, .55); g = c.createRadialGradient(0, 0, 0, 0, 0, HL*1.05);
    g.addColorStop(0, "rgba(8,6,30,.75)"); g.addColorStop(1, "rgba(8,6,30,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, HL*1.05, 0, ORB2_TAU); c.fill(); c.restore();
    c.save();
    const pts = [];
    for(const p of S >= 100 ? ORB2_FBPD : ORB2_FBP){
      const y1 = p.y*cr - p.z*sr, z1 = p.y*sr + p.z*cr, ny = p.ny*cr - p.nz*sr, nz = p.ny*sr + p.nz*cr;
      if(z1 < -.05 && p.k !== 0) continue;
      const lum = Math.max(0, p.nx*-.4 + ny*.6 + nz*.7), front = z1 > 0;
      const X = p.x*HL, Y = -y1*HL, sx = cx + X*ca - Y*sa, sy = cy + fy + X*sa + Y*ca;
      const rim = Math.max(0, 1 - Math.abs(nz)*2.2);
      pts.push([z1, sx, sy, p.k ? .95 : front ? .45 + .5*lum + .3*rim : .14, p.k ? "#F4F6FF" : rim > .4 && front ? "#9FEFFF" : lum > .72 ? "#E3EDFF" : lum > .4 ? "#B3A0FF" : "#6F55F0", dot*(front ? .8 + .25*z1 : .65)*(p.k ? .85 : 1)]);
    }
    pts.sort((a, b) => a[0] - b[0]);
    for(const q of pts){ c.globalAlpha = Math.min(1, q[3]); c.fillStyle = q[4]; c.beginPath(); c.arc(q[1], q[2], q[5]/1.7, 0, ORB2_TAU); c.fill(); }
    // a rim of light along the silhouette keeps the pointed football shape readable at small sizes
    c.fillStyle = "#A8EEFF"; const nO = small ? 26 : S >= 100 ? 110 : 38;
    for(let i = 0; i < nO; i++){ const a = i/nO*ORB2_TAU, u = Math.cos(a), pr = .56*Math.pow(Math.max(0, 1 - u*u), .8)*Math.sign(Math.sin(a));
      const X = u*HL, Y = -pr*HL, sx = cx + X*ca - Y*sa, sy = cy + fy + X*sa + Y*ca;
      c.globalAlpha = Math.sin(a) < 0 ? .85 : .55; c.beginPath(); c.arc(sx, sy, dot*.42, 0, ORB2_TAU); c.fill(); }
    c.restore(); c.globalAlpha = 1;
  }
  galaxy(true);
  // glass front
  g = c.createRadialGradient(cx, cy, r*.7, cx, cy, r); g.addColorStop(0, "rgba(200,230,255,0)"); g.addColorStop(1, "rgba(220,240,255,.45)");
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, ORB2_TAU); c.fill();
  c.strokeStyle = "rgba(225,242,255,.75)"; c.lineWidth = Math.max(.8, S/64); c.beginPath(); c.arc(cx, cy, r, 0, ORB2_TAU); c.stroke();
  if(!tiny){ c.save(); c.translate(cx - r*.42, cy - r*.48); c.rotate(-.62); c.scale(1, .42); g = c.createRadialGradient(0, 0, 0, 0, 0, r*.42); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r*.42, 0, ORB2_TAU); c.fill(); c.restore(); }
  ring(true);
}

const ORB2_VIS = {cv:null, on:true, io:null, watch(cv){ this.cv = cv; this.on = true; if(!("IntersectionObserver" in window)) return;
  if(this.io) this.io.disconnect(); this.io = new IntersectionObserver(es => { for(const e of es) if(e.target === this.cv) this.on = e.isIntersecting; }, {rootMargin:"80px"}); this.io.observe(cv); }};
const orb2Ease = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3);
function orb2Frame(now){
  const cv = $("orb"); this.cv = cv;
  const dt = Math.min(.05, (now - this.last)/1000); this.last = now;
  if(!cv){ this.raw = 0; this.phase = 0; return; }   // off screen: the next ball forms fresh
  // Dec 12 speed pass: a ball scrolled out of view costs nothing (its clock keeps running, so it picks up where it would be),
  // and a device that can't hold the frame rate draws the ball at a lower resolution instead of stuttering
  if(cv !== ORB2_VIS.cv) ORB2_VIS.watch(cv);
  if(!ORB2_VIS.on || scrollingNow() || (cv._hero && document.body.classList.contains("ffuhyper"))){ if(!this.reduce) this.t += dt*(cv._hero ? ORB2_HCALM : ORB2_CALM); return; }
  const dpr = Math.min(cv.clientWidth >= 360 ? (ORB2_Q.q < .85 ? 1.5 : 2) : 1.75, window.devicePixelRatio || 1), size = cv.clientWidth, W = Math.round(size*dpr), H = Math.round(cv.clientHeight*dpr);
  if(!W || !H) return;
  if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
  const ctx = cv.getContext("2d"), red = this.reduce, TAU = ORB2_TAU;
  // calm pace (Dec 10): the ball drifts; time runs at a fraction of real time, quickening only while it thinks or answers
  // the Home hero (Dec 11): slower still, no glass (the star shell keeps its form), a calmer palette, small satellites on their own slow orbits
  if(cv._hero === undefined) cv._hero = !!cv.closest(".hh3");
  const hero = cv._hero, CALM = hero ? ORB2_HCALM : ORB2_CALM, SPIN = hero ? ORB2_HSPIN : ORB2_SPIN;
  // the hero glides (Dec 11 pm): a tap or spin eases its pace up and back down instead of lurching
  let bo = this.boost; if(hero){ this.hb = (this.hb || 0) + (this.boost - (this.hb || 0))*Math.min(1, dt*.8); bo = this.hb; }
  if(!red) this.t += dt*(CALM + (1 - CALM)*Math.min(1, this.think + bo));
  const t = this.t, mode = this.mode, target = mode === "out" ? 0 : 1;
  if(red) this.raw = target; else this.raw += Math.sign(target - this.raw)*Math.min(Math.abs(target - this.raw), dt/(mode === "out" ? 1.1 : 1.5));
  const ph = mode === "out" ? this.raw : orb2Ease(this.raw); this.phase = ph;
  this.think += ((mode === "think" ? 1 : 0) - this.think)*Math.min(1, dt*3);
  this.pulse *= Math.pow(.03, dt);
  if(!this.drag){ this.vel += (.0045*SPIN*(1 + this.think*2 + bo*7 + (1 - ph)*3) - this.vel)*Math.min(1, dt*1.5); if(!red) this.rot += this.vel*dt*60;
    // hero (Dec 20): let go and the ball rolls back to its seat on a soft spring, one gentle sway past and home, like a moon settling into orbit
    if(hero && !red){ const tv0 = this.tv || 0; this.tv = tv0 + (-(this.tilt + .28)*4.2 - tv0*2.5)*dt; this.tilt += this.tv*dt; }
    else this.tilt += (-.28-this.tilt)*Math.min(1, dt*1.2); }
  else this.tv = 0;
  const th = this.think, cx = W/2, cy = H*.47, R = Math.min(W,H)*.235, sk = size < 200 ? .85 : 1;
  ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.clearRect(0,0,W,H);
  if(ph <= .001) return;
  let g = ctx.createRadialGradient(cx,cy,R*.1,cx,cy,R*2.1);
  g.addColorStop(0,`rgba(123,92,255,${(.34*ph*(1+th*.7)).toFixed(3)})`); g.addColorStop(.45, hero ? `rgba(90,70,200,${(.08*ph).toFixed(3)})` : `rgba(60,196,214,${(.09*ph).toFixed(3)})`); g.addColorStop(1,"rgba(11,17,24,0)");
  ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
  if(hero){ g = ctx.createRadialGradient(cx - R*.12, cy - R*.15, 0, cx, cy, R*1.08); g.addColorStop(0, `rgba(232,224,255,${(.2*ph).toFixed(3)})`); g.addColorStop(.3, `rgba(165,140,255,${(.12*ph).toFixed(3)})`);
    g.addColorStop(.75, `rgba(95,72,220,${(.1*ph).toFixed(3)})`); g.addColorStop(1, "rgba(60,40,180,0)");
    ctx.fillStyle = g; ctx.fillRect(cx - R*1.1, cy - R*1.1, R*2.2, R*2.2); }
  // HUD rings draw themselves on as the ball forms (Dec 12: the Dyson lattice is gone, the hero keeps these quieter rings)
  ctx.save(); ctx.translate(cx,cy); ctx.strokeStyle = "#3CC4D6"; ctx.lineWidth = dpr; const hq = hero ? .6 : 1;
  ctx.globalAlpha = .5*ph*hq; ctx.setLineDash([2*dpr,6*dpr]); ctx.beginPath(); ctx.arc(0,0,R*1.8,t*.15,t*.15+Math.PI*1.3*ph); ctx.stroke();
  ctx.setLineDash([]); ctx.globalAlpha = .32*ph*hq; ctx.beginPath(); ctx.arc(0,0,R*1.92,-t*.22,-t*.22+.9*ph); ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,R*1.92,-t*.22+Math.PI,-t*.22+Math.PI+.5*ph); ctx.stroke();
  ctx.beginPath(); for(let i = 0; i < 60*ph; i++){ if(i%5 === 0) continue; const a = i/60*TAU + t*.04; ctx.moveTo(Math.cos(a)*R*2.02, Math.sin(a)*R*2.02); ctx.lineTo(Math.cos(a)*(R*2.02+3*dpr), Math.sin(a)*(R*2.02+3*dpr)); }
  ctx.globalAlpha = .18*ph*hq; ctx.stroke();
  ctx.beginPath(); for(let i = 0; i < 60*ph; i += 5){ const a = i/60*TAU + t*.04; ctx.moveTo(Math.cos(a)*R*2.02, Math.sin(a)*R*2.02); ctx.lineTo(Math.cos(a)*(R*2.02+6*dpr), Math.sin(a)*(R*2.02+6*dpr)); }
  ctx.globalAlpha = .45*ph*hq; ctx.stroke();
  if(th > .02 && !hero){ ctx.strokeStyle = "#B9A6FF"; ctx.lineWidth = 2*dpr; ctx.globalAlpha = .8*th;
    ctx.beginPath(); ctx.arc(0,0,R*1.2,t*4,t*4+1.1); ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,R*1.2,t*4+Math.PI,t*4+Math.PI+1.1); ctx.stroke(); }
  ctx.restore();
  const ga = hero ? 0 : .3*ph, Rg = R*1.1;
  if(!hero){ g = ctx.createRadialGradient(cx - R*.3, cy - R*.35, R*.1, cx, cy, Rg); g.addColorStop(0,`rgba(46,58,130,${(.3*ga).toFixed(3)})`); g.addColorStop(1,`rgba(6,8,26,${(.6*ga).toFixed(3)})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rg, 0, TAU); ctx.fill(); }
  const cr = Math.cos(this.rot), sr = Math.sin(this.rot), ct = Math.cos(this.tilt), st = Math.sin(this.tilt);
  // a resting mouse lets go too (Dec 20): half a second after the pointer stops moving its push fades, and the stars circle home
  const pw = this.drag || !this.ptr ? 1 : Math.max(0, Math.min(1, 1 - (now - (this.ptrAt || now) - 500)/600));
  const ptr = this.ptr && pw > 0 ? {x:this.ptr.x*W, y:this.ptr.y*H} : null, rad = R*.62;
  if(ptr){ if(this.pp){ const k = Math.min(1, dt*18); this.pvx += ((ptr.x-this.pp.x)/Math.max(dt,.001) - this.pvx)*k; this.pvy += ((ptr.y-this.pp.y)/Math.max(dt,.001) - this.pvy)*k; } this.pp = {x:ptr.x, y:ptr.y}; }
  else { this.pp = null; this.pvx *= .8; this.pvy *= .8; }
  const shock = this.shock ? {x:this.shock.x*W, y:this.shock.y*H} : null, srad = R*1.9; this.shock = null;
  const pvx = this.pvx, pvy = this.pvy, pr = hero ? 1 : 1 + this.pulse*.12 + th*.025*Math.sin(t*9);
  // hero: the whole cluster sits on its own randomly tilted axis (new each visit) that precesses very slowly, like a galaxy seen in space
  if(hero && !cv._ori){ const rs = Math.random() < .5 ? -1 : 1; cv._ori = {z:(Math.random()*2 - 1)*.65, x:rs*(.25 + Math.random()*.5), p:Math.random()*TAU}; }
  const ori = cv._ori, oz = hero ? ori.z + Math.sin(t*.031 + ori.p)*.14 : 0, ox = hero ? ori.x + Math.sin(t*.023 + ori.p*1.7)*.1 : 0,
    coz = Math.cos(oz), soz = Math.sin(oz), cox = Math.cos(ox), sox = Math.sin(ox);
  const c1 = Math.cos(.42), s1 = Math.sin(.42), c2 = Math.cos(-.22), s2 = Math.sin(-.22);
  const sp = t*.26*(1 + th), cs = Math.cos(sp), ss = Math.sin(sp), pt = .22 + Math.sin(t*.09 + .5)*.28, cp = Math.cos(pt), spt = Math.sin(pt),
    yw = Math.sin(t*.11)*.5 + Math.sin(t*.047 + 1)*.25, cy2 = Math.cos(yw), sy2 = Math.sin(yw),
    oa = t*.12, bob = hero ? Math.sin(oa)*.035 : Math.sin(t*.17 + 2)*.06 + Math.sin(t*.41)*.02,
    dxw = hero ? Math.cos(oa)*.08 : Math.sin(t*.13)*.08 + Math.sin(t*.29 + 1)*.03, dzw = hero ? Math.sin(oa)*.08 : Math.sin(t*.08 + 3)*.09;   // hero: the football drifts on a small tilted orbit, no bob
  const L0 = -.45, L1 = .62, L2 = .64, Ln = Math.hypot(L0, L1, L2), Q = ORB2_Q.q;
  ctx.globalCompositeOperation = "lighter";
  let lastC = "";
  for(const p of this.P){
    if(p.q > Q && (p.k === 1 || p.k === 5)) continue;
    if(hero ? p.k === 4 : p.k === 8) continue;
    let e = (ph*1.5 - p.d)/.5; if(e <= 0) continue; if(e > 1) e = 1; e = e*e*(3-2*e);
    let x, y, z, col = hero && p.k === 1 ? p.hc : p.c, a0 = 1;
    const k = p.k;
    if(k === 6){
      const y1a = p.y*cs - p.z*ss, z1a = p.y*ss + p.z*cs, x2a = p.x*cp - y1a*spt, y2a = p.x*spt + y1a*cp;
      const qx = x2a*cy2 + z1a*sy2 + dxw, qy = y2a + bob, qz = -x2a*sy2 + z1a*cy2 + dzw;
      x = qx*cr - qz*sr; z = qx*sr + qz*cr; y = qy;
      const ny1 = p.ny*cs - p.nz*ss, nz1 = p.ny*ss + p.nz*cs, nx2 = p.nx*cp - ny1*spt, ny2 = p.nx*spt + ny1*cp;
      const nX = nx2*cy2 + nz1*sy2, nZ = -nx2*sy2 + nz1*cy2, ny = ny2*ct - nZ*st, nz = ny2*st + nZ*ct;
      const lum = Math.max(0, (nX*L0 + ny*L1 + nz*L2)/Ln), facing = nz > -.15;
      if(!col) col = ORB2_LUM[Math.round(lum*11)];
      a0 = p.kind === 3 ? (nz > .1 ? .8 : .03) : (facing ? .6 + .5*lum + Math.pow(lum, 10)*.5 : p.kind ? .04 : .16)*1.25;
    }
    else if(k === 0){ x = p.x*pr; y = p.y*pr; z = p.z*pr; if(hero) col = p.y > .35 ? "#C9BCFF" : p.y < -.35 ? "#8470FF" : "#B3A2FF"; }
    else if(k === 1){ const a = p.a0 + t*p.w*(1+th*2.5)*(hero ? .5 : 1); x = Math.cos(a)*p.r0; z = Math.sin(a)*p.r0; y = hero ? p.y0 : p.y0 + Math.sin(t*.9+p.ph)*.06; }
    else if(k === 2){ const a = p.a0 + orb2Kep(t*.35*(1+th)*(hero ? .5 : 1), .5), rx = Math.cos(a)*p.r0, rz = Math.sin(a)*p.r0; x = rx; y = rz*s1; z = rz*c1; }
    else if(k === 3){ const a = p.a0 - orb2Kep(t*.2 + 1.3, .38), rx = Math.cos(a)*p.r0, rz = Math.sin(a)*p.r0; x = rx*c2; y = rx*s2; z = rz; }
    else if(k === 4){ x = p.x; y = p.y; z = p.z; }
    else if(k === 8){ const a = p.a0 + orb2Kep(t*p.w*(1 + th), p.ecc), ox = Math.cos(a)*p.r0, oz = Math.sin(a)*p.r0, yy = oz*Math.sin(p.inc), zz = oz*Math.cos(p.inc), nd = p.a0*.7, cn = Math.cos(nd), sn = Math.sin(nd); x = ox*cn + zz*sn; y = yy; z = -ox*sn + zz*cn; }
    else { x = p.x; z = p.z; y = ((p.y0 + t*.05*p.tw) % 3.2) - 1.6; }
    if(hero && k !== 6){ const x0 = x*coz - y*soz, y0 = x*soz + y*coz; x = x0; y = y0*cox - z*sox; z = y0*sox + z*cox; }
    if(e < 1){ const qq = (1-e)*2.2, cq = Math.cos(qq), sq = Math.sin(qq), scx = p.sx*cq - p.sz*sq, scz = p.sx*sq + p.sz*cq;
      x = scx + (x-scx)*e; y = p.sy + (y-p.sy)*e; z = scz + (z-scz)*e; }
    const x1 = x*cr + z*sr, z1 = -x*sr + z*cr, y1 = y*ct - z1*st, z2 = y*st + z1*ct;
    const f = 3.6/(3.6 - (z2 > 2.4 ? 2.4 : z2 < -3 ? -3 : z2));
    let sx = cx + x1*R*f, sy = cy - y1*R*f;
    if(k !== 4 && !red && (ptr || shock || p.vx || p.vy || p.ox || p.oy)){
      const px = sx + p.ox, py = sy + p.oy;
      if(ptr){ const dx = px-ptr.x, dy = py-ptr.y, d2 = dx*dx + dy*dy;
        if(d2 < rad*rad){ const d = Math.sqrt(d2) || 1, fall = 1 - d/rad, f2 = fall*fall;
          const hp = (hero ? 4000 : 5600)*dpr*f2*dt*pw, hv = (hero ? .12 : .09)*fall*pw; p.vx += dx/d*hp + pvx*hv; p.vy += dy/d*hp + pvy*hv; } }
      if(shock){ const dx = px-shock.x, dy = py-shock.y, d = Math.sqrt(dx*dx + dy*dy) || 1;
        if(d < srad){ const fall = 1 - d/srad; const sf = hero ? 260 : 620; p.vx += dx/d*sf*dpr*fall; p.vy += dy/d*sf*dpr*fall; } }
      // hero (Dec 20): an orbital return. A push sets a star moving (friction soon calms it), while its pull home runs on a shrinking
      // spiral: the offset turns around the star's seat as it closes in, like a moon settling into orbit. Every star is home in ~2 s, nothing can stall
      if(hero){ const fr = Math.exp(-7*dt), lam = 2.3*dt, om = 2.6*dt, ox = p.ox, oy = p.oy; p.vx *= fr; p.vy *= fr;
        p.ox += p.vx*dt - lam*ox + om*oy; p.oy += p.vy*dt - lam*oy - om*ox; }
      else { const kk = 30 + Math.min(120, Math.sqrt(p.ox*p.ox + p.oy*p.oy)/dpr*.6), dmp = 4.6;
        p.vx += (-kk*p.ox - dmp*p.vx)*dt; p.vy += (-kk*p.oy - dmp*p.vy)*dt; p.ox += p.vx*dt; p.oy += p.vy*dt; }
      if(Math.abs(p.ox) + Math.abs(p.oy) < .05 && Math.abs(p.vx) + Math.abs(p.vy) < .5){ p.ox = p.oy = p.vx = p.vy = 0; }
      sx += p.ox; sy += p.oy;
    }
    const depth = Math.max(0, Math.min(1, (z2+1.2)/2.4));
    let a = p.al*e*(hero ? .9 + .1*Math.sin(t*.5*p.tw + p.ph) : .75 + .25*Math.sin(t*3*p.tw + p.ph))*a0;   // hero: a slow shimmer, no flicker
    if(hero && p.gl) a *= .3 + 1.5*Math.pow(Math.max(0, Math.sin(t*.9*p.tw + p.ph)), 14);   // rare warm glimmer: mostly faint, a soft flare now and then
    if(k === 0){ const rim = 1 - Math.min(1, Math.abs(z2)); a *= .32 + .95*rim*rim; }
    else if(k !== 6) a *= .3 + .7*depth;
    if(z2 < 0 && k !== 0 && k !== 4 && k !== 6) a *= 1 - ga*.3;
    const spd = p.vx || p.vy ? Math.abs(p.vx) + Math.abs(p.vy) : 0;
    if(spd > 50) a = Math.min(1, a + spd/1200);
    if(a < .01) continue;
    const sz = p.s*dpr*f*(.7 + .5*depth)*(e < 1 ? 1 + (1-e)*.6 : 1)*sk;
    if(k === 8){ const gr = sz*2.6; a *= Math.max(0, Math.min(1, (Math.min(sx, sy, W - sx, H - sy) - gr)/(gr*2)));   // fades out before the canvas edge instead of being cut by it
      const hg = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr); hg.addColorStop(0, `rgba(230,247,255,${(.9*Math.min(1, a)).toFixed(3)})`); hg.addColorStop(.25, `rgba(160,220,255,${(.35*Math.min(1, a)).toFixed(3)})`); hg.addColorStop(1, "rgba(160,220,255,0)");
      ctx.globalAlpha = 1; ctx.fillStyle = hg; ctx.fillRect(sx - gr, sy - gr, gr*2, gr*2); lastC = ""; continue; }
    ctx.globalAlpha = a > 1 ? 1 : a; if(col !== lastC){ ctx.fillStyle = col; lastC = col; } ctx.fillRect(sx - sz/2, sy - sz/2, sz, sz);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  if(hero){ GALAXY.draw(dt, bo, ph, red); return; }
  g = ctx.createRadialGradient(cx, cy, Rg*.72, cx, cy, Rg); g.addColorStop(0,"rgba(200,230,255,0)"); g.addColorStop(.85,`rgba(170,215,255,${(.16*ph).toFixed(3)})`); g.addColorStop(1,`rgba(230,245,255,${(.4*ph).toFixed(3)})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rg, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(220,240,255,${(.45*ph).toFixed(3)})`; ctx.lineWidth = 1.1*dpr; ctx.beginPath(); ctx.arc(cx, cy, Rg, -Math.PI/2, -Math.PI/2 + TAU*ph); ctx.stroke();
  ctx.save(); ctx.translate(cx - Rg*.4, cy - Rg*.46); ctx.rotate(-.62); ctx.scale(1, .42);
  g = ctx.createRadialGradient(0,0,0,0,0,Rg*.42); g.addColorStop(0,`rgba(255,255,255,${(.38*ph).toFixed(3)})`); g.addColorStop(1,"rgba(255,255,255,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, Rg*.42, 0, TAU); ctx.fill(); ctx.restore();
  ctx.globalCompositeOperation = "lighter"; ctx.save(); ctx.translate(cx, cy + R*1.2); ctx.scale(1, .28); g = ctx.createRadialGradient(0,0,0,0,0,R*.9);
  g.addColorStop(0,`rgba(95,214,230,${(.28*ph).toFixed(3)})`); g.addColorStop(1,"rgba(95,214,230,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R*.9, 0, TAU); ctx.fill(); ctx.restore();
  ctx.globalCompositeOperation = "source-over";
}
// quality: if a slow phone can't keep up, quietly draw fewer galaxy and dust particles (never the shell, football or rings)
const ORB2_Q = {q:1, ema:16, n:0, last:0, hold:false, tick(now){ if(this.hold){ this.last = now; return; } if(this.last){ const ms = now - this.last; if(ms < 200){ this.n++; this.ema += (ms - this.ema)*.08; if(this.n > 40 && this.ema > 21 && this.q > .7){ this.q -= .1; this.ema = 16; this.n = 20; } } } this.last = now; }};

/* ---------- small mark: canvases that stand in for the old logo, ask-bar orb and dock button ---------- */
const MARKS = {list:[], last:0,
  // static marks redraw when their box changes size (the header logo grows on desktop, shrinks on small phones)
  ro: new ResizeObserver(es => es.forEach(e => { const m = MARKS.list.find(x => x.cv === e.target), s = Math.round(e.contentRect.width); if(m && s && s !== m.S){ m.S = s; MARKS.draw(m, 0); } })),
  mk(S, live, cls){ const cv = document.createElement("canvas"); cv.setAttribute("class", "ffmark" + (cls ? " " + cls : "")); cv.setAttribute("aria-hidden", "true");
    cv.style.width = cv.style.height = S + "px"; const m = {cv, S, live, t:Math.random()*10, drawn:false}; this.list.push(m); return cv; },
  draw(m, dt){ const d = Math.min(3, (window.devicePixelRatio || 1)*(m.S < 40 ? 1.5 : 1)), W = Math.round(m.S*d);
    if(m.cv.width !== W){ m.cv.width = m.cv.height = W; } m.t += dt; const c = m.cv.getContext("2d"); c.setTransform(d, 0, 0, d, 0, 0); ffuLogo(c, m.S, m.t, {live:m.live, dpr:d}); m.drawn = true; },
  sweep(){
    // header, welcome and pull-to-refresh logos: the planet SVG becomes the mark, keeping its classes so sizes and spins still apply
    document.querySelectorAll("svg.ffum").forEach(svg => { const b = svg.getBoundingClientRect(), S = Math.round(b.width || +svg.getAttribute("width") || 34) || 34;
      const cv = this.mk(S, false, svg.getAttribute("class")); cv.style.width = cv.style.height = ""; if(svg.getAttribute("width")) cv.style.setProperty("--mk", svg.getAttribute("width") + "px");
      svg.replaceWith(cv); this.ro.observe(cv); });
    document.querySelectorAll("#miniOrb:not(.mk2),.miniorb.sm:not(.mk2)").forEach(el => { el.classList.add("mk2"); const sm = el.classList.contains("sm"); el.appendChild(this.mk(sm ? 20 : 40, !sm)); });
    const ob = $("orbBtn"); if(ob && !ob.classList.contains("mk2")){ ob.classList.add("mk2"); ob.appendChild(this.mk(70, true)); }
    this.list = this.list.filter(m => m.cv.isConnected);
    this.list.forEach(m => { if(!m.live && !m.drawn){ const s = Math.round(m.cv.getBoundingClientRect().width); if(!s) return; m.S = s; this.draw(m, 0); } });
  },
  loop(now){ requestAnimationFrame(t => this.loop(t)); if(document.hidden) return; ORB2_Q.tick(now);
    if(now - this.last < 32) return; const dt = Math.min(.1, (now - this.last)/1000); this.last = now;   // small marks: 30fps is plenty
    for(const m of this.list){ if(m.cv.offsetParent === null) continue;
      if(!m.drawn){ const s = Math.round(m.cv.getBoundingClientRect().width); if(s){ m.S = s; this.draw(m, 0); } }
      else if(m.live && !reduceMotion()) this.draw(m, dt); } }
};
if(!ORB_CLASSIC){
  document.documentElement.classList.add("ballv2");
  const oldInit = ORB.init;
  ORB.init = function(){ oldInit.call(this); this.P = orb2Build(window.innerWidth < 500 ? 385 : 500); this.raw = 0; };
  ORB.frame = orb2Frame;
  let swT = 0; const queue = () => { if(swT) return; swT = requestAnimationFrame(() => { swT = 0; MARKS.sweep(); }); };
  new MutationObserver(queue).observe(document.body, {childList:true, subtree:true});
  queue();
  requestAnimationFrame(t => { MARKS.last = t; MARKS.loop(t); });
}
