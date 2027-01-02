/* ---------- the galaxy behind the Home hero (Dec 23, wide screens only) ----------
   The live ball sits at the core of a thin, slow disk of star dust that reaches both edges of the column, with three small moons far out.
   Two canvases, one behind the ball and one in front, so the dust passes around it. Drawn from the ball's own frame (orb2Frame in orb.js),
   so it pauses, fades and quickens with the ball. No rings, the ball's own violet palette. */
const GALAXY = {t:0, acc:0, P:null, mq: window.matchMedia("(min-width:1100px)"),
  html(){ return ["back", "front"].map(f => `<canvas class="hgal ${f}" aria-hidden="true"></canvas>`); },
  COL: ["#C9BCFF", "#A08CFF", "#8B6CFF", "#E6DEFF", "#8FC7FF", "#D79BEA"],
  // q: distance out (0-1), a: angle, w: pace (outer dust is slower). Grouped by color so the brush rarely changes
  build(){ let n = 0x9E3779B9; const r = () => { n = n + 0x6D2B79F5 | 0; let q = Math.imul(n ^ n >>> 15, 1 | n); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0)/4294967296; };   // seeded, the same galaxy every visit
    const g = () => (r() + r() + r())/1.5 - 1;
    return Array.from({length: 4600}, (_, i) => { const q = .34 + .66*Math.pow(r(), .62), loose = r() < .6, big = r() < .05;
      return {q, a: loose ? r()*6.283 : (i % 2)*Math.PI + 2.5 + q*3.1 + g()*.62, y: g()*.09, s: big ? 1.1 + r()*.7 : .35 + r()*.55, al: big ? .9 : .25 + .55*r(), w: .03/Math.pow(q, 1.2), tw: r()*6.283, c: Math.floor(r()*6), o: r()}; }).sort((x, y) => x.c - y.c); },
  MOONS: [[.86, 2.75, .05, 2.6], [.82, 5.9, .05, 2.2], [.68, .55, .07, 1.8]],
  draw(dt, boost, ph, still){
    if(!this.mq.matches) return;
    const st = this.st && this.st.isConnected ? this.st : (this.st = document.querySelector(".hh3 .ohstage")); if(!st) return;
    const back = st.querySelector(".hgal.back"), front = st.querySelector(".hgal.front"), cv = $("orb"); if(!back || !front || !cv) return;
    this.acc += dt; const W = st.clientWidth, H = st.clientHeight, d = Math.min(ORB2_Q.q < .85 ? 1 : 1.5, window.devicePixelRatio || 1), pw = Math.round(W*d), hh = Math.round(H*d);
    const fresh = back.width !== pw || back.height !== hh;
    if(!fresh && (still ? this.ph === ph : this.acc < (INTRO.busy() && ARRIVE.t > 5 ? .064 : .03))) return;   // it moves slowly, so 30 frames a second is plenty (15 while the ball flies in and it is still fading up)
    if(!still) this.t += this.acc*(1 + 3*Math.min(1, boost)); this.acc = 0; this.ph = ph;
    if(fresh) for(const c of [back, front]){ c.width = pw; c.height = hh; }
    const P = this.P ||= this.build(), t = this.t, Q = ORB2_Q.q, ball = cv.clientWidth*.235, cx = W/2, cy = cv.parentNode.offsetTop + cv.clientHeight*.47, rx = W*.55, ry = 119, rot = -.13, cs = Math.cos(rot), sn = Math.sin(rot);
    const B = back.getContext("2d"), F = front.getContext("2d");
    for(const c of [B, F]){ c.setTransform(d, 0, 0, d, 0, 0); c.globalCompositeOperation = "source-over"; c.clearRect(0, 0, W, H); c.globalCompositeOperation = "lighter"; }
    const side = x => Math.max(0, Math.min(1, Math.min(x, W - x)/60));   // everything fades out before the column's edge
    B.save(); B.globalAlpha = ph; B.translate(cx, cy); B.rotate(rot); B.scale(1, ry/rx);
    const g = B.createRadialGradient(0, 0, ball*.8, 0, 0, W/2); g.addColorStop(0, "rgba(123,92,255,.30)"); g.addColorStop(.5, "rgba(110,80,230,.12)"); g.addColorStop(1, "rgba(90,60,200,0)"); B.fillStyle = g; B.fillRect(-W/2, -W/2, W, W); B.restore();
    let col = -1;
    for(const p of P){ if(p.o > Q) continue;
      const a = p.a + t*p.w, z = Math.sin(a), x0 = Math.cos(a)*p.q*rx, y0 = z*p.q*ry + p.y*ball, x = cx + x0*cs - y0*sn, y = cy + x0*sn + y0*cs;
      const al = ph*p.al*Math.min(1, (1 - p.q)/.16)*(.72 + .28*z)*(.85 + .15*Math.sin(t*.6 + p.tw))*side(x); if(al < .02) continue;
      if(p.c !== col){ col = p.c; B.fillStyle = F.fillStyle = this.COL[col]; }
      const c = z > 0 ? F : B, s = p.s*(.8 + .35*z); c.globalAlpha = al > 1 ? 1 : al;
      if(s > .9){ c.beginPath(); c.arc(x, y, s, 0, 6.283); c.fill(); } else c.fillRect(x - s*.89, y - s*.89, s*1.78, s*1.78); }
    // the moons, each with a short fading wake
    const AR = ARRIVE.t;
    for(const [q0, a0, w, s] of this.MOONS) for(let k = 26; k >= 0; k--){ const V = AR < 5 ? orb6In(AR - k*.012, .35 + q0*.3, 2.9) : 1, q = q0*(.1 + .9*V), a = a0 + t*w - k*.012 - (1 - V)*1.1, z = Math.sin(a), x0 = Math.cos(a)*q*rx, y0 = z*q*ry, x = cx + x0*cs - y0*sn, y = cy + x0*sn + y0*cs, c = z > 0 ? F : B;
      if(k){ c.globalAlpha = .3*ph*Math.pow(1 - k/27, 2)*side(x); c.fillStyle = "#A9D8FF"; c.beginPath(); c.arc(x, y, s*.45, 0, 6.283); c.fill(); }
      else { const m = c.createRadialGradient(x, y, 0, x, y, s*5); m.addColorStop(0, "rgba(235,245,255,.95)"); m.addColorStop(.22, "rgba(165,205,255,.4)"); m.addColorStop(1, "rgba(150,170,255,0)"); c.globalAlpha = ph*side(x); c.fillStyle = m; c.fillRect(x - s*5, y - s*5, s*10, s*10); } }
  } };
