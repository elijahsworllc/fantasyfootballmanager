
/* =====================================================================
   V2 UI: space background, particle crystal ball, screens
   ===================================================================== */
const reduceMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const sleep = ms => new Promise(r=>setTimeout(r, ms));

/* ---------- space background: nebulae, stars, shooting stars, floating football things ---------- */
const SPACE = {
  t:0, last:0, items:[], shots:[], nextItem:1.2, nextShot:1.6, inten:0.85, target:0.85, frame:0, warp:0, warpTarget:0, warpFrom:null, ws:null,
  init(){
    const rnd = Math.random;
    this.stars = [];
    for(let i = 0; i < 260; i++){ const d = i < 160 ? 0.2 : i < 235 ? 0.5 : 1;
      this.stars.push({x:rnd(), y:rnd(), d, s: d===1 ? 1.2+rnd() : d===0.5 ? 0.7+rnd()*0.6 : 0.4+rnd()*0.5, ph:rnd()*6.28, tw:0.4+rnd()*1.8, c: rnd()<0.18 ? "#BFD0FF" : rnd()<0.1 ? "#FFDDB8" : "#FFFFFF"}); }
    try{ const g = document.createElement("canvas"); g.width = 160; g.height = 160; const gx = g.getContext("2d"), img = gx.createImageData(160,160);
      for(let i = 0; i < img.data.length; i += 4){ const v = 120 + Math.random()*135; img.data[i] = img.data[i+1] = img.data[i+2] = v; img.data[i+3] = Math.random()*40; }
      gx.putImageData(img, 0, 0); $("grain").style.backgroundImage = `url(${g.toDataURL()})`; }catch(e){}
    this.reduce = reduceMotion();
    const loop = now => { requestAnimationFrame(loop); if(document.hidden) return; this.frame++; if(this.frame % 2 && this.warp < .02 && this.warpTarget < .02) return; this.draw(now); };
    requestAnimationFrame(loop);
  },
  spawn(W, H, mid){
    const kinds = ["football","football","helmet","trophy","goalpost","jersey"], k = kinds[Math.floor(Math.random()*kinds.length)];
    const left = Math.random() < 0.5, depth = 0.55 + Math.random()*0.75, sp = (10 + Math.random()*16)*depth;
    this.items.push({k, depth, x: mid ? W*(0.15+Math.random()*0.7) : (left ? -50 : W+50), y: H*(0.08+Math.random()*0.84),
      vx: (left ? 1 : -1)*sp, vy:(Math.random()-0.5)*6, rot:Math.random()*6.28, vr:(Math.random()-0.5)*0.5, life:0});
  },
  item(c, it){
    const col = {football:"#C77A4A", helmet:"#8FEAF5", trophy:"#F2CF7E", goalpost:"#F2CF7E", jersey:"#B9A6FF"}[it.k];
    c.save(); c.translate(it.x, it.y); c.rotate(it.rot); c.scale(it.depth, it.depth);
    c.globalAlpha = (0.2 + 0.3*it.depth) * Math.min(1, it.life/1.5) * this.inten;
    c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = 1.6; c.shadowColor = col; c.shadowBlur = 12;
    if(it.k === "football"){
      const g = c.createRadialGradient(-6,-5,1,0,0,20); g.addColorStop(0,"#E0A070"); g.addColorStop(.55,"#8A4526"); g.addColorStop(1,"#2E140A");
      c.fillStyle = g; c.beginPath(); c.ellipse(0,0,19,11,0,0,6.283); c.fill();
      c.shadowBlur = 0; c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 1.3; c.beginPath(); c.moveTo(-7,0); c.lineTo(7,0);
      for(let k = -2; k <= 2; k++){ c.moveTo(k*2.8,-2.4); c.lineTo(k*2.8,2.4); } c.moveTo(-15,-5); c.lineTo(-15,5); c.moveTo(15,-5); c.lineTo(15,5); c.stroke();
    } else {
      c.strokeStyle = col; c.beginPath();
      if(it.k === "helmet"){ c.moveTo(-18,8); c.bezierCurveTo(-21,-14,0,-22,14,-12); c.bezierCurveTo(20,-6,20,4,16,8); c.lineTo(4,8); c.lineTo(2,14); c.lineTo(-14,14); c.closePath();
        c.moveTo(16,-2); c.lineTo(27,-2); c.lineTo(27,12); c.lineTo(13,12); c.moveTo(17,5); c.lineTo(27,5); c.moveTo(-8,-18); c.quadraticCurveTo(6,-18,12,-10); c.moveTo(1,2); c.arc(-2,2,3,0,6.283); }
      else if(it.k === "trophy"){ c.moveTo(-12,-16); c.lineTo(12,-16); c.quadraticCurveTo(12,4,0,6); c.quadraticCurveTo(-12,4,-12,-16);
        c.moveTo(-12,-12); c.quadraticCurveTo(-20,-11,-18,-4); c.quadraticCurveTo(-16,0,-10,-2); c.moveTo(12,-12); c.quadraticCurveTo(20,-11,18,-4); c.quadraticCurveTo(16,0,10,-2);
        c.moveTo(0,6); c.lineTo(0,12); c.moveTo(-9,12); c.lineTo(9,12); c.lineTo(9,17); c.lineTo(-9,17); c.closePath(); }
      else if(it.k === "goalpost"){ c.moveTo(0,22); c.lineTo(0,2); c.moveTo(-17,2); c.lineTo(17,2); c.moveTo(-17,2); c.lineTo(-17,-24); c.moveTo(17,2); c.lineTo(17,-24); }
      else { c.moveTo(-8,-16); c.lineTo(-18,-11); c.lineTo(-22,-1); c.lineTo(-14,1); c.lineTo(-13,18); c.lineTo(13,18); c.lineTo(14,1); c.lineTo(22,-1); c.lineTo(18,-11); c.lineTo(8,-16); c.quadraticCurveTo(0,-10,-8,-16); }
      c.stroke();
      if(it.k === "jersey"){ c.shadowBlur = 6; c.fillStyle = col; c.font = '800 13px "Barlow Condensed", sans-serif'; c.textAlign = "center"; c.fillText("12", 0, 10); }
    }
    c.restore();
  },
  draw(now){
    const cv = $("space"); if(!cv) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    if(cv.width !== Math.round(W*dpr) || cv.height !== Math.round(H*dpr)){ cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); }
    const c = cv.getContext("2d"), dt = Math.min(0.08, (now - (this.last||now))/1000); this.last = now;
    if(!this.reduce) this.t += dt;
    this.inten += (this.target - this.inten) * Math.min(1, dt*2);
    this.warp += (this.warpTarget - this.warp) * Math.min(1, dt*(this.warpTarget > this.warp ? 1.7 : this.decay || 1.1));
    const t = this.t, I = this.inten, Wp = this.warp;
    c.setTransform(dpr,0,0,dpr,0,0); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.shadowBlur = 0;
    // command-center look: the photographic sky sits behind; this layer only draws the hyperspace streaks and the odd meteor
    const CCM = document.body.classList.contains("cc");
    if(CCM){ const busy = this.warp > .01 || this.warpTarget > 0 || this.shots.length || this.items.length || this.nextShot <= dt;
      if(!busy && this.clean){ if(!this.reduce){ this.nextShot -= dt; } return; }
      c.clearRect(0,0,W,H); this.clean = !busy; if(!busy) return; }
    else { const bg = c.createLinearGradient(0,0,W*0.3,H); bg.addColorStop(0,"#060818"); bg.addColorStop(.45,"#0A0C22"); bg.addColorStop(1,"#04060D");
    c.fillStyle = bg; c.fillRect(0,0,W,H); }
    c.globalCompositeOperation = "lighter";
    const M = Math.max(W, 420);
    if(!CCM) for(const n of [[W*.1+Math.sin(t*.05)*30, H*.22, M*.9, "123,92,255", .2], [W*.95, H*.62+Math.cos(t*.04)*30, M*.85, "60,196,214", .12], [W*.65+Math.cos(t*.06)*20, H*.05, M*.6, "224,123,255", .1], [W*.2, H*.95, M*.8, "70,100,255", .11]]){
      const g = c.createRadialGradient(n[0],n[1],0,n[0],n[1],n[2]); g.addColorStop(0,`rgba(${n[3]},${(n[4]*I).toFixed(3)})`); g.addColorStop(1,`rgba(${n[3]},0)`); c.fillStyle = g; c.fillRect(0,0,W,H); }
    if(!CCM) for(const s of this.stars){ const y = ((s.y*H - t*3*s.d) % H + H) % H, x = s.x*W, a = (0.35+0.55*s.d)*(0.55+0.45*Math.sin(t*s.tw+s.ph));
      c.globalAlpha = a*(1 - Wp*.75); c.fillStyle = s.c; c.fillRect(x-s.s/2, y-s.s/2, s.s, s.s);
      if(s.d === 1 && s.s > 1.8){ c.globalAlpha = a*0.3; c.fillRect(x-s.s*2.4, y-.25, s.s*4.8, .5); c.fillRect(x-.25, y-s.s*2.4, .5, s.s*4.8); } }
    c.globalAlpha = 1;
    // hyperspace: streaks rushing out of the crystal ball
    if(Wp > .01 && !this.reduce){
      if(!this.ws){ this.ws = []; for(let i = 0, n = W < 700 ? 260 : 420; i < n; i++) this.ws.push({a:Math.random()*6.283, r:Math.random()*Math.hypot(W,H)*.6, s:.5+Math.random()*1.3, c:["#FFFFFF","#C9B8FF","#8FEAF5","#FFFFFF"][i%4]}); }
      const f = this.warpFrom || {x:W/2, y:H/2}, m = Math.min(1, Wp*1.3), cx = f.x + (W/2 - f.x)*m, cy = f.y + (H/2 - f.y)*m, maxR = Math.hypot(W,H)*.62;
      const tg = c.createRadialGradient(cx,cy,0,cx,cy,maxR*.7); tg.addColorStop(0,`rgba(160,140,255,${(.32*Wp).toFixed(3)})`); tg.addColorStop(.4,`rgba(60,196,214,${(.1*Wp).toFixed(3)})`); tg.addColorStop(1,"rgba(0,0,0,0)");
      c.globalAlpha = 1; c.fillStyle = tg; c.fillRect(0,0,W,H);
      c.lineCap = "round";
      for(const st of this.ws){
        const r0 = st.r; st.r += (24 + st.r*(.6 + Wp*4.2)) * dt * (.35 + Wp*2.2);
        if(st.r > maxR){ st.r = 2 + Math.random()*40; st.a = Math.random()*6.283; continue; }
        const len = Math.min(st.r*.85, (st.r - r0)*(1.5 + Wp*9)), ca = Math.cos(st.a), sa = Math.sin(st.a);
        c.globalAlpha = Math.min(1, st.r/maxR*2.4) * Wp; c.strokeStyle = st.c; c.lineWidth = st.s*(.5 + st.r/maxR*1.8);
        c.beginPath(); c.moveTo(cx + ca*(st.r-len), cy + sa*(st.r-len)); c.lineTo(cx + ca*st.r, cy + sa*st.r); c.stroke();
      }
      c.globalAlpha = 1;
    }
    if(!this.reduce){
      this.nextShot -= dt;
      if(this.nextShot <= 0){ const L = Math.random() < .5, ang = (.35 + Math.random()*.5);
        this.shots.push({x: L ? Math.random()*W*.6 : W*.4 + Math.random()*W*.6, y: Math.random()*H*.45, dx: Math.cos(ang)*(L?1:-1), dy: Math.sin(ang), sp: 520+Math.random()*420, len: 70+Math.random()*90, l:0});
        this.nextShot = CCM ? 14 + Math.random()*20 : 2.5 + Math.random()*6.5; }
      this.shots = this.shots.filter(sh=>{ sh.l += dt; const a = Math.max(0, 1-sh.l/1.1), hx = sh.x + sh.dx*sh.sp*sh.l, hy = sh.y + sh.dy*sh.sp*sh.l;
        const g = c.createLinearGradient(hx-sh.dx*sh.len, hy-sh.dy*sh.len, hx, hy); g.addColorStop(0,"rgba(185,166,255,0)"); g.addColorStop(1,`rgba(255,255,255,${(.95*a).toFixed(2)})`);
        c.strokeStyle = g; c.lineWidth = 1.5; c.beginPath(); c.moveTo(hx-sh.dx*sh.len, hy-sh.dy*sh.len); c.lineTo(hx, hy); c.stroke();
        const hg = c.createRadialGradient(hx,hy,0,hx,hy,6); hg.addColorStop(0,`rgba(220,235,255,${(.8*a).toFixed(2)})`); hg.addColorStop(1,"rgba(220,235,255,0)"); c.fillStyle = hg; c.fillRect(hx-6,hy-6,12,12);
        return sh.l < 1.1; });
      c.globalCompositeOperation = "source-over";
      if(!this.seeded && !CCM){ this.spawn(W, H, true); this.seeded = true; }
      this.nextItem -= dt;
      if(this.nextItem <= 0 && this.items.length < 3 && !CCM){ this.spawn(W, H, false); this.nextItem = 3 + Math.random()*6; }
      this.items = this.items.filter(it=>{ it.life += dt; it.x += it.vx*dt; it.y += it.vy*dt; it.rot += it.vr*dt; this.item(c, it); return it.x > -80 && it.x < W+80 && it.y > -80 && it.y < H+80; });
    }
    c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.shadowBlur = 0;
    if(CCM) return;
    const vg = c.createRadialGradient(W/2, H*.45, Math.min(W,H)*.35, W/2, H*.5, Math.max(W,H)*.75); vg.addColorStop(0,"rgba(2,3,8,0)"); vg.addColorStop(1,"rgba(2,3,8,.6)");
    c.fillStyle = vg; c.fillRect(0,0,W,H);
  }
};

/* ---------- the crystal ball: particles with gravity ---------- */
const ORB = {
  mode:"in", boost:0, phase:0, think:0, pulse:0, t:0, rot:.6, vel:.0045, tilt:-.28, ptr:null, pp:null, pvx:0, pvy:0, shock:null, drag:null, cv:null,
  init(){
    const N = window.innerWidth < 500 ? 2000 : 2600, P = [], rnd = Math.random, TAU = Math.PI*2, pick = a => a[Math.floor(rnd()*a.length)];
    const add = o => { const a = rnd()*TAU, r = 2 + rnd()*2.4; o.sx = Math.cos(a)*r; o.sy = -1.8 + rnd()*3.8; o.sz = Math.sin(a)*r; o.ph = rnd()*TAU; o.tw = .6 + rnd()*.9; o.ox = o.oy = o.vx = o.vy = 0; P.push(o); };
    const ns = Math.round(N*.5);
    for(let i = 0; i < ns; i++){ const y = 1 - 2*(i+.5)/ns, r = Math.sqrt(1-y*y), th = i*2.399963;
      add({k:0, x:Math.cos(th)*r, y, z:Math.sin(th)*r, d:(y+1)*.38 + rnd()*.14, c: y > .35 ? "#8FEAF5" : y < -.35 ? "#7B5CFF" : "#B9A6FF", s:1.5, al:.9}); }
    for(let i = 0, n = Math.round(N*.26); i < n; i++){ const r0 = .08 + .74*Math.sqrt(rnd()), arm = Math.floor(rnd()*3);
      add({k:1, r0, a0: arm*TAU/3 + r0*3.2 + (rnd()-.5)*.7, w:.55/(.25+r0), y0:(rnd()-.5)*.5*(1-r0*.7), d:.35 + rnd()*.45, c: rnd() < .06 ? "#FFFFFF" : pick(["#F2A9E8","#B9A6FF","#7B5CFF","#E07BFF"]), s:1.8, al:.75}); }
    for(let i = 0, n = Math.round(N*.11); i < n; i++) add({k:2, r0:1.42 + (rnd()-.5)*.05, a0:i/n*TAU, d:.75 + rnd()*.25, c:"#3CC4D6", s:1.3, al:.85});
    for(let i = 0, n = Math.round(N*.05); i < n; i++){ const a0 = i/n*TAU; if(Math.floor(a0/TAU*28) % 2) continue; add({k:3, r0:1.62, a0, d:.85 + rnd()*.15, c:"#7FDCE8", s:1.2, al:.7}); }
    const lv = [[-1.1,.52],[-1.2,.68],[-1.32,.6]];
    for(let i = 0, n = Math.round(N*.06); i < n; i++){ const l = lv[i%3], a = rnd()*TAU; add({k:4, x:Math.cos(a)*l[1], y:l[0], z:Math.sin(a)*l[1], d:rnd()*.12, c:"#5A7CFF", s:1.3, al:.75}); }
    while(P.length < N){ const a = rnd()*TAU, r = 1.15 + rnd()*.95; add({k:5, x:Math.cos(a)*r, y0:rnd()*3.2, z:Math.sin(a)*r, d:.5 + rnd()*.5, c:"#C9D2DB", s:1.1, al:.35}); }
    this.P = P; this.reduce = reduceMotion(); this.last = performance.now();
    const loop = now => { requestAnimationFrame(loop); if(document.hidden) return; this.frame(now); };
    requestAnimationFrame(loop);
    // pointer: one set of listeners on the document, applied to whichever orb canvas is on screen
    const local = e => { const cv = this.cv; if(!cv) return null; const b = cv.getBoundingClientRect(); if(!b.width) return null; return {x:(e.clientX-b.left)/b.width, y:(e.clientY-b.top)/b.height, inside: e.clientX>=b.left && e.clientX<=b.right && e.clientY>=b.top && e.clientY<=b.bottom}; };
    document.addEventListener("pointerdown", e=>{ if(e.target.id !== "orb") return; this.drag = {x:e.clientX, y:e.clientY, r:this.rot, t:this.tilt, lx:e.clientX, moved:0}; try{ e.target.setPointerCapture(e.pointerId); }catch(_){} });
    document.addEventListener("pointermove", e=>{ const p = local(e); this.ptr = p && (p.inside || this.drag) ? p : null; if(this.ptr) this.ptrAt = performance.now(); const d = this.drag; if(!d) return;
      const dx = e.clientX-d.x, dy = e.clientY-d.y; d.moved = Math.max(d.moved, Math.abs(dx)+Math.abs(dy));
      this.rot = d.r + dx*.012; this.tilt = Math.max(-.95, Math.min(.5, d.t + dy*.006)); this.vel = (e.clientX-d.lx)*.012; d.lx = e.clientX; }, {passive:true});
    document.addEventListener("pointerup", e=>{ const d = this.drag; if(d && d.moved < 6){ this.pulse = .5; this.shock = this.ptr ? {x:this.ptr.x, y:this.ptr.y} : {x:.5, y:.47}; } else if(d && d.moved > 40 && Math.abs(this.vel) > .14){ this.boost = 1; setTimeout(()=>{ this.boost = 0; }, 900); window.dispatchEvent(new CustomEvent("orbspin")); } this.drag = null;
      if(e.pointerType !== "mouse") this.ptr = null; });   // Dec 20: a lifted finger lets go of the ball (it used to keep pushing stars from where it left)
    document.addEventListener("pointercancel", ()=>{ this.drag = null; this.ptr = null; });
    document.addEventListener("pointerout", e=>{ if(!e.relatedTarget && !this.drag) this.ptr = null; });   // the mouse left the window
    addEventListener("blur", ()=>{ this.drag = null; this.ptr = null; });
  },
  frame(now){
    const cv = $("orb"); this.cv = cv;
    const dt = Math.min(.05, (now - this.last)/1000); this.last = now;
    if(!cv){ this.phase = 0; return; }   // off screen: the next orb materializes fresh
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(cv.clientWidth*dpr), H = Math.round(cv.clientHeight*dpr);
    if(!W || !H) return;
    if(cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
    const ctx = cv.getContext("2d");
    if(!this.reduce) this.t += dt;
    const t = this.t, mode = this.mode, target = mode === "out" ? 0 : 1;
    if(this.reduce) this.phase = target; else this.phase += Math.sign(target-this.phase)*Math.min(Math.abs(target-this.phase), dt*(mode === "out" ? .85 : .55));
    this.think += ((mode === "think" ? 1 : 0) - this.think)*Math.min(1, dt*3);
    this.pulse *= Math.pow(.03, dt);
    if(!this.drag){ this.vel += (.0045*(1+this.think*2+this.boost*7) - this.vel)*Math.min(1, dt*1.5); if(!this.reduce) this.rot += this.vel*dt*60; this.tilt += (-.28-this.tilt)*Math.min(1, dt*1.2); }
    const ph = this.phase, th = this.think, cx = W/2, cy = H*.47, R = Math.min(W,H)*.235;
    ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.clearRect(0,0,W,H);
    if(ph <= .001) return;
    const g = ctx.createRadialGradient(cx,cy,R*.1,cx,cy,R*2.1);
    g.addColorStop(0,`rgba(123,92,255,${(.34*ph*(1+th*.7)).toFixed(3)})`); g.addColorStop(.45,`rgba(60,196,214,${(.09*ph).toFixed(3)})`); g.addColorStop(1,"rgba(11,17,24,0)");
    ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
    ctx.save(); ctx.translate(cx,cy); ctx.strokeStyle = "#3CC4D6"; ctx.lineWidth = dpr;
    ctx.globalAlpha = .5*ph; ctx.setLineDash([2*dpr,6*dpr]); ctx.beginPath(); ctx.arc(0,0,R*1.8,t*.15,t*.15+Math.PI*1.3); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = .32*ph; ctx.beginPath(); ctx.arc(0,0,R*1.92,-t*.22,-t*.22+.9); ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,R*1.92,-t*.22+Math.PI,-t*.22+Math.PI+.5); ctx.stroke();
    for(let i = 0; i < 60; i++){ const a = i/60*Math.PI*2 + t*.04, big = i%5 === 0, l = (big?6:3)*dpr; ctx.globalAlpha = (big?.45:.18)*ph;
      ctx.beginPath(); ctx.moveTo(Math.cos(a)*R*2.02, Math.sin(a)*R*2.02); ctx.lineTo(Math.cos(a)*(R*2.02+l), Math.sin(a)*(R*2.02+l)); ctx.stroke(); }
    if(th > .02){ ctx.strokeStyle = "#B9A6FF"; ctx.lineWidth = 2*dpr; ctx.globalAlpha = .8*th;
      ctx.beginPath(); ctx.arc(0,0,R*1.2,t*4,t*4+1.1); ctx.stroke(); ctx.beginPath(); ctx.arc(0,0,R*1.2,t*4+Math.PI,t*4+Math.PI+1.1); ctx.stroke(); }
    ctx.restore();
    const cr = Math.cos(this.rot), sr = Math.sin(this.rot), ct = Math.cos(this.tilt), st = Math.sin(this.tilt);
    const ptr = this.ptr ? {x:this.ptr.x*W, y:this.ptr.y*H} : null, rad = R*.62;
    if(ptr){ if(this.pp){ const k = Math.min(1, dt*18); this.pvx += ((ptr.x-this.pp.x)/Math.max(dt,.001) - this.pvx)*k; this.pvy += ((ptr.y-this.pp.y)/Math.max(dt,.001) - this.pvy)*k; } this.pp = {x:ptr.x, y:ptr.y}; }
    else { this.pp = null; this.pvx *= .8; this.pvy *= .8; }
    const shock = this.shock ? {x:this.shock.x*W, y:this.shock.y*H} : null, srad = R*1.9; this.shock = null;
    const pvx = this.pvx, pvy = this.pvy, pr = 1 + this.pulse*.12 + th*.025*Math.sin(t*9);
    const c1 = Math.cos(.42), s1 = Math.sin(.42), c2 = Math.cos(-.22), s2 = Math.sin(-.22);
    ctx.globalCompositeOperation = "lighter";
    for(const p of this.P){
      let e = (ph*1.6 - p.d)/.6; if(e <= 0) continue; if(e > 1) e = 1; e = e*e*(3-2*e);
      let x, y, z;
      if(p.k === 0){ x = p.x*pr; y = p.y*pr; z = p.z*pr; }
      else if(p.k === 1){ const a = p.a0 + t*p.w*(1+th*2.5); x = Math.cos(a)*p.r0; z = Math.sin(a)*p.r0; y = p.y0 + Math.sin(t*.9+p.ph)*.06; }
      else if(p.k === 2){ const a = p.a0 + t*.35*(1+th), rx = Math.cos(a)*p.r0, rz = Math.sin(a)*p.r0; x = rx; y = rz*s1; z = rz*c1; }
      else if(p.k === 3){ const a = p.a0 - t*.2, rx = Math.cos(a)*p.r0, rz = Math.sin(a)*p.r0; x = rx*c2; y = rx*s2; z = rz; }
      else if(p.k === 4){ x = p.x; y = p.y; z = p.z; }
      else { x = p.x; z = p.z; y = ((p.y0 + t*.05*p.tw) % 3.2) - 1.6; }
      if(e < 1){ const q = (1-e)*2.6, cq = Math.cos(q), sq = Math.sin(q), scx = p.sx*cq - p.sz*sq, scz = p.sx*sq + p.sz*cq;
        x = scx + (x-scx)*e; y = p.sy + (y-p.sy)*e; z = scz + (z-scz)*e; }
      const x1 = x*cr + z*sr, z1 = -x*sr + z*cr, y1 = y*ct - z1*st, z2 = y*st + z1*ct;
      const f = 3.6/(3.6 - (z2 > 2.4 ? 2.4 : z2 < -3 ? -3 : z2));
      let sx = cx + x1*R*f, sy = cy - y1*R*f;
      if(p.k !== 4 && !this.reduce){
        const px = sx + p.ox, py = sy + p.oy;
        if(ptr){ const dx = px-ptr.x, dy = py-ptr.y, d2 = dx*dx + dy*dy;
          if(d2 < rad*rad){ const d = Math.sqrt(d2) || 1, fall = 1 - d/rad, f2 = fall*fall;
            p.vx += dx/d*5600*dpr*f2*dt + pvx*fall*.09; p.vy += dy/d*5600*dpr*f2*dt + pvy*fall*.09; } }
        if(shock){ const dx = px-shock.x, dy = py-shock.y, d = Math.sqrt(dx*dx + dy*dy) || 1;
          if(d < srad){ const fall = 1 - d/srad; p.vx += dx/d*620*dpr*fall; p.vy += dy/d*620*dpr*fall; } }
        if(p.ox || p.oy || p.vx || p.vy){
          const kk = 30 + Math.min(120, Math.sqrt(p.ox*p.ox + p.oy*p.oy)/dpr*.6);   // the further a particle strays, the harder the ball pulls it home
          p.vx += (-kk*p.ox - 4.6*p.vx)*dt; p.vy += (-kk*p.oy - 4.6*p.vy)*dt; p.ox += p.vx*dt; p.oy += p.vy*dt;
          if(Math.abs(p.ox) + Math.abs(p.oy) < .05 && Math.abs(p.vx) + Math.abs(p.vy) < .5){ p.ox = p.oy = p.vx = p.vy = 0; } }
        sx += p.ox; sy += p.oy;
      }
      const depth = Math.max(0, Math.min(1, (z2+1.2)/2.4));
      let a = p.al*e*(.75 + .25*Math.sin(t*3*p.tw + p.ph));
      if(p.k === 0){ const rim = 1 - Math.min(1, Math.abs(z2)); a *= .28 + .95*rim*rim; } else a *= .3 + .7*depth;
      const spd = p.vx || p.vy ? Math.sqrt(p.vx*p.vx + p.vy*p.vy)/dpr : 0;
      if(spd > 40) a = Math.min(1, a + spd/900);
      if(a < .01) continue;
      const size = p.s*dpr*f*(.7 + .5*depth)*(e < 1 ? 1 + (1-e)*.8 : 1)*(1 + Math.min(.8, spd/600));
      ctx.globalAlpha = a > 1 ? 1 : a; ctx.fillStyle = p.c; ctx.fillRect(sx - size/2, sy - size/2, size, size);
    }
    if(ph > .02 && ph < .98){ const yl = -1 + 2*Math.max(0, Math.min(1, (ph*1.6 - .45)/.85)), rr = Math.sqrt(Math.max(0, 1 - yl*yl))*R;
      ctx.globalAlpha = .9; ctx.strokeStyle = "#8FEAF5"; ctx.lineWidth = 1.5*dpr; ctx.beginPath(); ctx.ellipse(cx, cy - yl*R*ct, rr + 6*dpr, (rr + 6*dpr)*Math.abs(st) + dpr, 0, 0, Math.PI*2); ctx.stroke(); }
    const hg = ctx.createRadialGradient(cx-R*.38, cy-R*.45, 0, cx-R*.38, cy-R*.45, R*.45);
    hg.addColorStop(0,`rgba(255,255,255,${(.22*ph).toFixed(3)})`); hg.addColorStop(1,"rgba(255,255,255,0)");
    ctx.globalAlpha = 1; ctx.fillStyle = hg; ctx.fillRect(cx-R, cy-R, R, R); ctx.globalCompositeOperation = "source-over";
  }
};
const orbCanvas = size => `<canvas id="orb" role="img" aria-label="The crystal ball. Drag to spin it, tap to send a shockwave." style="width:${size}px;height:${size}px"></canvas>`;

/* ---------- view state ---------- */
Object.assign(S, {view: "home", sort: store.get("sort", "next"), dirF: "all", fixTab: "fix", ptab: "exposure", teamLid: null, sim: {}, brief: {}, briefPhase: "idle", thinking: false, lastKey: null, counted: false});
const VIEWS = new Set(["home","fix","ask","waivers","players","team","brief","rankings"]);
if(!VIEWS.has(S.view) || S.view === "team") S.view = "home";
function go(view, opts={}){
  const prevKey = S.view + (S.view === "team" ? ":" + S.teamLid : "");
  if(view === "team") S.teamLid = opts.lid || S.teamLid;
  if(view === "fix" && opts.tab) S.fixTab = opts.tab;
  if(view !== "team") S.navFrom = null;
  S.view = view;
  const key = view + (view === "team" ? ":" + S.teamLid : "");
  if(!opts.fromPop && key !== prevKey && S.results.length){ try{ history.pushState({cc:1, v:view, lid:S.teamLid, tab:S.fixTab, ptab:S.ptab}, ""); S.hdepth = (S.hdepth||0) + 1; }catch(_){} }
  if(typeof closeMenu === "function") closeMenu();
  render();
  if(opts.anchor){ window.scrollTo(0, 0); setTimeout(()=>{ const a = document.getElementById(opts.anchor); if(a) a.scrollIntoView({behavior: reduceMotion() ? "auto" : "smooth", block:"start"}); }, 120); }
  else window.scrollTo(0, 0);
}
// surname for tight spots: "Deebo Samuel Sr." -> "Samuel", not "Sr."
function lastNm(full){ const w = String(full || "").trim().split(/\s+/); while(w.length > 1 && /^(jr|sr|ii|iii|iv|v)\.?$/i.test(w[w.length - 1])) w.pop(); return w[w.length - 1] || ""; }
function openTradeCheck(){ if(typeof TOOL !== "undefined") TOOL.mode = "trade"; if(CB.mode !== "trade"){ CB.mode = "trade"; CB.a = []; CB.b = []; CB.qa = ""; } go("ask"); }
document.addEventListener("click", e => { const b = e.target.closest('.navb[data-go="trades"]'); if(!b) return;
  e.preventDefault(); e.stopImmediatePropagation(); try{ USE.hit("trade"); }catch(_){} openTradeCheck(); }, true);
function openCB(){ go("ask"); }
function closeCB(){ go("home"); }

/* ---------- team direction ---------- */
const DIR3 = {contend:"Contend", rebuild:"Rebuild", none:"Undecided"};
const suggestDir = arch => ["jugg","win"].includes(arch) ? "contend" : ["build","reset"].includes(arch) ? "rebuild" : "none";
function teamList(){
  const bpBy = {}; for(const b of S.bp||[]) bpBy[b.lg.league_id] = b;
  return S.results.filter(r=>r.roster && r.league && r.league.status !== "pre_draft").map(r=>{
    const lg = r.league, id = lg.league_id, b = bpBy[id], set = store.get("dir:"+id, null);
    let cs = null, rs = null, sug = null;
    if(b){ const mx = k => Math.max(1, ...b.teams.map(t=>t[k])); cs = Math.round(100*b.me.now/mx("now")); rs = Math.round(100*b.me.young/mx("young")); sug = suggestDir(b.me.arch); }
    const st = r.roster.settings, rec = st ? `${st.wins}-${st.losses}${st.ties?"-"+st.ties:""}` : "";
    const typ = {0:"Redraft",1:"Keeper",2:"Dynasty"}[(lg.settings||{}).type] || "", sf = (lg.roster_positions||[]).includes("SUPER_FLEX") ? "SF" : "1QB";
    return {r, id, name:lg.name, b, cs, rs, sug, dir: set || sug || "none", userSet: !!set, rec,
      meta:[r.bestBall ? "Best ball" : rec, typ, sf, lg.total_rosters ? lg.total_rosters+"T" : ""].filter(Boolean).join(" · "),
      alert: r.sev === "crit" ? "crit" : r.sev === "warn" ? "warn" : null};
  });
}

/* ---------- must fix: every unplayable starter, grouped by player ---------- */
function statusLabel(f){ if(!f) return "Empty"; if(f.reason) return f.reason === "Bye week" ? "Bye" : f.reason === "Game canceled" ? "No game" : "FA"; return f.status === "Doubtful" ? "Doubt" : f.status; }
function outGroups(){
  const groups = {};
  for(const r of S.results){
    if(!r.slots || r.sev === "off") continue;
    const info = p => p && p !== "0" ? (r._c[p] ||= pinfo(p, r.league)) : null;
    const swap = {}; if(r.moves) r.moves.outs.forEach((o,i)=>{ if(o && r.moves.ins[i]) swap[o.pid] = r.moves.ins[i]; });
    const used = new Set(Object.values(swap).map(x=>x.pid));
    const spare = r.moves ? r.moves.ins.filter(x=>!used.has(x.pid)) : [];
    r.current.forEach((pid,i)=>{
      const f = info(pid);
      let key;
      if(!f) key = "empty";
      else { if(f.locked || !(f.reason || OUT_STATUSES.has(f.status) || f.status === "Doubtful")) return; key = pid; }
      const sub = f ? swap[pid] : spare.shift();
      // you have to act before the earlier of the two games locks: his (if he plays) or the replacement's
      const ks = [f && kickoff(f.team), sub && kickoff(sub.team)].filter(Boolean).sort((a,b)=>a.ts-b.ts);
      const g = groups[key] ||= {key, f, k: f ? kickoff(f.team) : null, rows:[]};
      g.rows.push({r, slot: SLOT_LABEL[r.slots[i]] || r.slots[i], sub, subK: sub ? kickoff(sub.team) : null, dl: ks[0] || null, gain: sub ? sub.eff - (f ? f.eff : 0) : 0});
    });
  }
  const out = Object.values(groups);
  for(const g of out){ g.rows.sort((a,b)=>((a.dl||{}).ts||9e15) - ((b.dl||{}).ts||9e15) || a.r.league.name.localeCompare(b.r.league.name)); g.dl = g.rows[0].dl; }
  return out.sort((a,b)=>((a.dl||{}).ts||9e15) - ((b.dl||{}).ts||9e15) || b.rows.length - a.rows.length);
}
function fixCounts(){
  const live = S.results.filter(r=>r.sev !== "off");
  return {fix: live.filter(r=>r.sev === "crit").length, monitor: live.filter(r=>r.issues.some(x=>x.sev === "warn")).length, startsit: live.filter(r=>r.moves && r.gain > 0).length};
}

/* ---------- the ask bar: plain words in, the right tool out ---------- */
const STOP = new Set(["start","sit","should","i","in","my","the","who","whom","do","or","vs","versus","and","for","trade","compare","better","is","a","an","to","this","week","leagues","league","all","give","get","player","players","who's","whos","what","play","over","than","with","dynasty","value","sf","superflex"]);
function nameIndex(){
  if(S.nameIdx && S.nameIdxN === Object.keys(S.proj).length) return S.nameIdx;
  const mine = new Set(cbLeagues().flatMap(x=>x.mine.players||[]));
  S.nameIdx = Object.values(S.proj).filter(e=>e.player && e.player.first_name && e.player.team && ["QB","RB","WR","TE","K"].includes(e.player.position))
    .map(e=>{ const full = (e.player.first_name+" "+(e.player.last_name||"")).toLowerCase(); return {id:e.player_id, full, last:(e.player.last_name||"").toLowerCase(), first:e.player.first_name.toLowerCase(), pts:(e.stats&&e.stats.pts_ppr)||0, mine:mine.has(e.player_id)}; });
  S.nameIdxN = Object.keys(S.proj).length;
  return S.nameIdx;
}
function findPlayers(text){
  const idx = nameIndex(), out = [];
  for(const chunk of text.toLowerCase().split(/\s+(?:or|vs\.?|versus|and|over|for)\s+|[,/|?]+/)){
    const words = chunk.replace(/[^a-z.' -]/g," ").split(/\s+/).filter(w=>w && !STOP.has(w));
    if(!words.length) continue;
    const q = words.join(" ");
    let best = null, bs = 0;
    for(const p of idx){
      let s = 0;
      if(p.full === q) s = 100; else if(p.full.includes(q)) s = 60;
      else if(words.includes(p.last)) s = 40 + (words.includes(p.first) ? 30 : 0);
      else if(words.some(w=>w.length >= 4 && p.last.startsWith(w))) s = 20;
      if(!s) continue;
      s += (p.mine ? 15 : 0) + Math.min(10, p.pts/2);
      if(s > bs){ bs = s; best = p; }
    }
    if(best && !out.some(o=>o.id === best.id)) out.push({id:best.id, name:pname(best.id)});
  }
  return out;
}
function promptIdeas(){
  if(S._ideas && S._ideasAt === S.loadedAt) return S._ideas;
  const ideas = ["Who's out in my lineups?", "Best waiver adds this week", "Give me my weekly brief"];
  try{ const ex = exposure().filter(e=>["WR","RB"].includes(e.f.pos) && !e.f.status && !e.f.reason).sort((a,b)=>b.leagues.length-a.leagues.length);
    if(ex.length >= 2) ideas.unshift(`Start ${ex[0].f.full} or ${ex[1].f.full}?`);
    if(ex.length >= 4) ideas.splice(2, 0, `${ex[2].f.full} or ${ex[3].f.full}, dynasty value?`); }catch(e){}
  S._ideasAt = S.loadedAt; S._ideas = ideas;
  return ideas;
}

/* ---------- weekly brief ---------- */
function makeBrief(){
  const groups = outGroups().filter(g=>g.key !== "empty"), live = S.results.filter(r=>r.sev !== "off");
  const matches = live.filter(r=>r.match), proj = r => r.moves ? r.match.meOpt : r.match.me, wins = matches.filter(r=>proj(r) > r.match.opp).length, flips = matchupStats().close;
  const fixes = live.filter(r=>r.sev === "crit").length, bench = benchLeft();
  const q = {}; for(const r of live){ if(!r.current) continue; for(const pid of r.current){ const f = r._c[pid]; if(f && !f.locked && f.status === "Questionable"){ (q[pid] ||= {f, n:0, subs:0}).n++; if((r.league.settings||{}).max_subs) q[pid].subs++; } } }
  const qTop = Object.values(q).sort((a,b)=>b.n-a.n)[0], top = groups.slice().sort((a,b)=>b.rows.length-a.rows.length)[0];
  const rate = matches.length ? wins/matches.length : 0;
  let title, story;
  if(top && top.rows.length >= 3){ title = `The ${lastNm(top.f.full)} fallout`; story = `${top.f.full} is ${statusLabel(top.f).toLowerCase()} and he starts in ${top.rows.length} of your lineups. That one name is the story of your week.`; }
  else if(fixes >= 4){ title = "Crunch-time cleanup"; story = `${fixes} lineups have a starter who can't play. None of it is hard, but all of it has a clock on it.`; }
  else if(matches.length && flips >= matches.length/3){ title = "Coin-flip week"; story = `${flips} of your ${matches.length} matchups are projected within 6 points. Small edges on your benches decide this one.`; }
  else if(rate >= .6){ title = "Favored and focused"; story = `You're projected to outscore your opponent in ${wins} of ${matches.length} matchups. Protect the leads: clean up the few problem lineups and let the favorites play.`; }
  else { title = "Grind week"; story = `You're projected to outscore your opponent in ${wins} of ${matches.length} matchups. Every bench point you move into a lineup matters this week.`; }
  story += ` ${fmt(bench)} projected points are sitting on your benches.`;
  const items = [];
  if(top) items.push({title:`${top.f.full} is ${statusLabel(top.f) === "Bye" ? "on bye" : statusLabel(top.f).toLowerCase()}`, body:(()=>{ const n = top.rows.length, ok = top.rows.filter(x=>x.sub).length, no = n - ok; return `He starts in ${n} lineup${n>1?"s":""}. ` + (n === 1 ? (ok ? "There's a clean swap on your bench." : "There's no healthy swap on your bench, so it needs a waiver add.") : `${ok} ha${ok===1?"s":"ve"} a clean swap on the bench${no?`, ${no} need${no===1?"s":""} a waiver add`:""}.`); })(), cta:`Fix ${fixes} lineup${fixes===1?"":"s"}`, go:"fix", tab:"fix"});
  if(qTop) items.push({title:`${qTop.f.full} is a game-time call`, body:`Questionable in ${qTop.n} league${qTop.n>1?"s":""}. ${qTop.subs ? `${qTop.subs} allow auto-subs, so set them now; the rest need a check before kickoff.` : "None of those leagues allow auto-subs, so check before kickoff."}`, cta:"See every Questionable starter", go:"fix", tab:"monitor"});
  if(bench >= 1) items.push({title:`${fmt(bench)} points on your benches`, body:`Upgrades are available in ${live.filter(r=>r.moves && r.gain>0).length} leagues, scored with each league's own settings.`, cta:"See the swaps", go:"fix", tab:"startsit"});
  if(items.length < 3 && S.bp){ const weak = {}; for(const b of S.bp) for(const p of ["QB","RB","WR","TE"]) if(["D","F"].includes(b.me.grades[p])) weak[p] = (weak[p]||0)+1;
    const w = Object.entries(weak).sort((a,b)=>b[1]-a[1])[0]; if(w) items.push({title:`${w[0]} is your thinnest spot`, body:`Graded D or F in ${w[1]} leagues. It's the position to target in trades and on waivers.`, cta:"Open waivers", go:"waivers"}); }
  let long = null;
  const tl = teamList().filter(x=>x.b);
  if(tl.length){ const undecided = tl.filter(x=>x.dir === "none").length, rb = tl.filter(x=>x.dir === "rebuild").length, ct = tl.filter(x=>x.dir === "contend").length;
    long = `${ct} teams have a contend plan, ${rb} a rebuild plan, and ${undecided} have no plan yet. Teams without a plan lose value every season, so give each one a direction.`; }
  return {title, story, wins, n:matches.length, fixes, flips, items:items.slice(0,3), long, at:new Date()};
}

/* ---------- trade recs for one league ---------- */
async function ensureSim(lid){
  const st = S.sim[lid] ||= {};
  if(st.busy || st.detail || st.error) return;
  st.busy = true; st.phase = "Loading team values"; render();
  const pre = S.dir && S.dir.leagues && S.dir.leagues[lid];
  if(pre){ st.phase = `Testing trades against ${pre.N-1} league mates`; await sleep(30); try{ st.L = pre; st.detail = buildDetail(pre); }catch(e){ st.error = e.message || String(e); } st.busy = false; render(); return; }
  try{
    while(S.bpLoading) await sleep(250);
    if(!S.bp) await loadBlueprints();
    const b = (S.bp||[]).find(z=>z.lg.league_id === lid);
    if(!b) throw new Error("This league doesn't have enough roster data for trade recs yet.");
    if(!lgLive(b.lg)) throw new Error("Trade recs run once the season is underway.");   // Dec 21: playoffs (post_season) count too
    st.phase = "Reading next week's projections and league trades"; render();
    if(!S.proj2){ const p2 = S.week < 18 ? await getJSON(`${API}/projections/nfl/${S.season}/${S.week+1}?season_type=regular&${PROJ_POS}`).catch(()=>[]) : []; S.proj2 = {}; for(const e of p2||[]) S.proj2[e.player_id] = e; }
    await loadTx().catch(()=>null);
    st.phase = "Simulating the rest of the season"; render();
    const L = await seasonFor(b);
    diagnoseLeague(L); st.L = L;
    st.phase = `Testing trades against ${L.N-1} league mates`; render();
    await sleep(30);
    st.detail = buildDetail(L);
  }catch(e){ st.error = e.message || String(e); }
  st.busy = false; render();
}
function recsFor(D, dir){
  if(dir === "contend") return D.buy.slice(0,3).map(e=>[e,"buy"]);
  if(dir === "rebuild") return D.sell.slice(0,3).map(e=>[e,"sell"]);
  return [[D.buy[0],"buy"],[D.sell[0],"sell"],[D.buy[1],"buy"],[D.sell[1],"sell"]].filter(x=>x[0]).slice(0,3);
}
function recHTML(L, ev, mode, i){
  const t = ev.them, b = t.bp, id = L.lg.league_id, diff = (ev.getV - ev.giveV)/Math.max(ev.giveV, ev.getV, 1);
  const fair = Math.abs(diff) < .05 ? "Fair" : diff > 0 ? `You win +${Math.round(diff*100)}%` : `Overpay ${Math.round(-diff*100)}%`;
  const line = x => `${esc(x.name)} <span class="sub">${x.pos === "PICK" ? "pick" : x.pos}${x.age ? " · "+Math.floor(x.age) : ""}</span>`;
  const title = mode === "buy" ? `Upgrade: get ${ev.get[0].name}` : `Sell ${ev.give[0].name} for the future`;
  const imp = (ev.whyThem ? [esc(ev.whyThem)] : []).concat(ev.eqTh && themResult(ev) ? [`Them: ${esc(themResult(ev))}${winWin(ev) ? " · <b>win-win</b>" : ""}`] : []).concat(mode === "buy"
    ? [`Playoffs <b>${pct(ev.me.po0)} → ${pct(ev.me.po1)}</b>`, `Title <b>${pct(ev.me.t0)} → ${pct(ev.me.t1)}</b>`, `Lineup <b>${sgn(ev.dMe)}</b> pts/wk`]
    : [`Future value <b>${sgn((ev.me.y1-ev.me.y0)/Math.max(ev.me.y0,1)*100,0)}%</b>`, `Future rank <b>${ord(ev.me.f0)} → ${ord(ev.me.f1)}</b>`, `Playoffs <b>${pct(ev.me.po0)} → ${pct(ev.me.po1)}</b>`]);
  const a = ev.act || {}, activity = a.moves ? `${a.trades} trade${a.trades===1?"":"s"} this season, last move ${ago(a.last)}` : "no trades or moves this season";
  const why = BUYERS.has(t.dir) ? `${b.name} is ${b.rec} and chasing a title${ev.dTh >= 0.5 ? `: this adds ${fmt(ev.dTh)} pts a week to their lineup` : ", and values what you're sending"}.` : `${b.name} is building for next year, so young players and picks fit their plan.`;
  const mk = marketLines(ev, mode).map(x=>`<div class="mline ${/down/.test(x) ? (mode==="buy"?"down":"up") : /up \d/.test(x) ? (mode==="sell"?"down":"up") : ""}">${esc(x)}</div>`).join("");
  const pitch = pitchText(ev, mode), cbOk = ev.give.concat(ev.get).every(x=>x.cb);
  const cbData = esc(JSON.stringify({lid:id, give:ev.give.map(x=>({id:x.id, name:x.name.replace(" (via trade)","")})), get:ev.get.map(x=>({id:x.id, name:x.name.replace(" (via trade)","")}))}));
  return `<article class="rec glass rise" style="animation-delay:${i*.08}s"><div class="rh"><span class="n">0${i+1}</span><b>${esc(title)}</b><span class="fair">${fair}</span></div>
    <div class="gs"><span class="k in">Get</span><span>${ev.get.map(line).join("<br>")}</span><span class="v">${Math.round(sumV(ev.get)).toLocaleString()}</span>
      <span class="k out">Send</span><span>${ev.give.map(line).join("<br>")}</span><span class="v">${Math.round(sumV(ev.give)).toLocaleString()}</span></div>
    ${mk}<div class="imp">${imp.map(x=>`<span>${x}</span>`).join("")}</div><div class="sub">${esc(why)} ${esc(b.name)}: ${b.rec}, ${esc(activity)}.</div>
    <details class="pitch"><summary>Message to send ${esc(b.name)}</summary><p>${esc(pitch)}</p></details>
    <div class="cfoot" style="padding:0">${cbOk?`<button class="ghost tint" data-cbt="${cbData}">Check with the crystal ball</button>`:""}<button class="ghost" data-copy="${esc(pitch)}" data-offer="${esc(JSON.stringify({lid:id, league:L.lg.name, partner:b.name, give:ev.give.map(x=>x.name.replace(" (via trade)","")), get:ev.get.map(x=>x.name.replace(" (via trade)","")), cb: cbOk ? {lid:id, give:ev.give.map(x=>({id:x.id, name:x.name.replace(" (via trade)","")})), get:ev.get.map(x=>({id:x.id, name:x.name.replace(" (via trade)","")}))} : null}))}">Copy message</button><a class="ghost" href="${leagueLink(id)}" target="_blank" rel="noopener">Sleeper ↗</a></div></article>`;
}

/* ---------- screens ---------- */
const ICON = {
  arrow:`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l6 6-6 6"/><path d="M13 6l6 6-6 6" opacity=".55"/></svg>`,
  back:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`,
  ext:`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M9 7h8v8"/></svg>`,
  tick:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>`,
  brief:`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z" stroke="#C9B8FF" stroke-width="1.7"/><path d="M14 3v5h5" stroke="#C9B8FF" stroke-width="1.7"/><path d="M9 13h7M9 17h5" stroke="#8FEAF5" stroke-width="1.7"/></svg>`
};
const LOGO = `<svg class="ffum" width="44" height="44" viewBox="0 0 120 120" aria-hidden="true"><use href="#ffu-lite"/></svg>`;
const brandRow = spin => `<div class="brandrow">${spin ? LOGO.replace('class="ffum"', 'class="ffum spin"') : LOGO}<span class="holo"><span class="hl">Fantasy Football Universe</span></span></div>`;

// welcome ball: the hero of the first screen, as big as the screen allows (rings included) without pushing the username box off it
const welcomeOrbSize = () => { const k = snapFit(); return k ? 446 : Math.round(Math.max(260, Math.min(window.innerWidth - 8, window.innerHeight*.50, 470))); };   // snapFit: head.html
function viewConnect(){
  return `<section class="connect hero1">${brandRow()}
    <div class="orbwrap">${orbCanvas(welcomeOrbSize())}</div>
    <h1 class="h1">Every league. <br>One screen.</h1>
    <form id="setupform" style="display:flex;flex-direction:column;gap:10px">
      <label for="uname" class="vh10">Sleeper username</label>
      <div class="unamebox"><span class="at" aria-hidden="true">@</span><input id="uname" value="${esc(S.username)}" placeholder="Sleeper username" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" required><button class="cbtn" id="connectBtn" type="submit"${S.username ? "" : " disabled"}>Connect<span class="arr"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13"/><path d="M13 6l6 6-6 6"/></svg></span></button></div>
      ${S.error ? `<div class="err">${esc(S.error)}</div>` : ""}
    </form><div class="quiet10"><a href="/database">Trade database</a>${accountsOn() && !ACC.session ? `<button data-acopen="signin">Sign in</button>` : ""}<button type="button" class="wintro" data-watchintro="1">Watch intro</button></div></section>`;
}
function viewLoading(){
  return `<section class="connect scan">${brandRow(true)}
    <div class="orbwrap${S.arrive ? " arrive" : ""}">${orbCanvas(220)}</div>
    <div><div class="sub">Welcome${S.displayName ? ", <b style=\"color:var(--ink)\">"+esc(S.displayName)+"</b>" : ""}</div><h1 class="h1" style="text-align:left;font-size:40px">Building your universe…</h1></div>
    <div style="display:flex;align-items:baseline;gap:10px"><span class="bignum" id="scanN">0</span><span class="sub">of <span id="scanT">your</span> leagues scanned</span></div>
    <div class="bar" id="scanBar"><i></i></div>
    <div class="lab">Just scanned</div><div class="log" id="scanLog"></div></section>`;
}
function viewHome(){
  const c = fixCounts(), crit = c.fix, locks = lockMap();
  let h = `<section style="display:flex;flex-direction:column;gap:4px"><div class="sub">${S.displayName ? esc(S.displayName)+" · " : ""}${S.season} · week ${S.week}${S.week !== S.nflWeek ? " (next)" : ""}</div>
    <h1 class="h1">${crit ? `${crit} lineup${crit>1?"s":""} need${crit>1?"":"s"} you` : "Every lineup is set"}</h1></section>
    ${nowCardHTML()}
    <section class="tiles">
      <button class="tile glass crit" data-go="fix" data-tab="fix"><b data-count="${c.fix}">${S.counted ? c.fix : 0}</b><span>Must fix</span></button>
      <button class="tile glass warn" data-go="fix" data-tab="monitor"><b data-count="${c.monitor}">${S.counted ? c.monitor : 0}</b><span>Game-time</span></button>
      <button class="tile glass up" data-go="fix" data-tab="startsit"><b data-count="${c.startsit}">${S.counted ? c.startsit : 0}</b><span>Upgrades</span></button></section>
    ${runEntryHTML()}
    ${planHTML()}
    <div class="statusline" id="statusline"></div>`;
  h += teamsSectionHTML(locks);
  h += accountCardHTML();
  h += renderSettings();
  h += `<p class="src">Sources: Sleeper (leagues, rosters, injuries, projections rescored with each league's settings) · the NFL schedule (kickoff times and venues) · FFU values (built from real trades). Playoff and title odds are simulations built on that data and are labeled as such.</p>`;
  return h;
}
/* ---------- My teams: sort and filter every league to plan next steps ---------- */
const TSORTS = [["next","Next lock"],["rec","Record"],["now","Win-now rank"],["fut","Future rank"],["age","Youngest"],["odds","Playoff odds"],["az","A–Z"]];
const TSORT_NOTE = {
  next:"Teams with a lineup decision first, by when it locks.",
  rec:"Best record first, ties broken by points scored.",
  now:"Win-now rank: your best lineup's value against the rest of that league. 1st = strongest today.",
  fut:"Future rank: young talent, age curves and picks against the rest of that league. 1st = best set up for the next two seasons.",
  age:"Value-weighted average age of each roster, youngest first. Older rosters lose value fastest.",
  odds:"Playoff odds from 1,000 simulated seasons per league.",
  az:""};
function teamFacts(x){
  const b = x.b, st = x.r.roster && x.r.roster.settings || {}, g = (st.wins||0) + (st.losses||0) + (st.ties||0);
  const L = S.dir && S.dir.leagues && S.dir.leagues[x.id];
  return {wp: g ? ((st.wins||0) + (st.ties||0)/2)/g : -1, pf: (st.fpts||0) + (st.fpts_decimal||0)/100, N: b ? b.N : (x.r.league.total_rosters||0),
    now: b ? b.me.nowRank : null, fut: b ? b.me.futRank : null, age: b ? b.me.age : null, po: L && L.me ? L.me.odds.po : null};
}
function teamsSectionHTML(locks){
  let list = teamList();
  if(S.sort === "cs") S.sort = "now"; if(S.sort === "rs") S.sort = "fut";
  if(!TSORTS.some(z=>z[0] === S.sort)) S.sort = "next";
  if(S.sort === "odds" && !S.dir && !S.dirLoading && !S.dirError) setTimeout(loadDirection, 0);
  const F = {}; list.forEach(x=>F[x.id] = teamFacts(x));
  const filters = [["all","All"],["contend","Contend"],["rebuild","Rebuild"],["none","Undecided"],["issues","Lineup issues"],["young","Young core"],["old","Aging"]];
  const test = {all:()=>true, contend:x=>x.dir === "contend", rebuild:x=>x.dir === "rebuild", none:x=>x.dir === "none", issues:x=>!!x.alert,
    young:x=>F[x.id].age != null && F[x.id].age < 25.5, old:x=>F[x.id].age != null && F[x.id].age >= 27};
  if(!test[S.dirF]) S.dirF = "all";
  const counts = {}; for(const [k] of filters) counts[k] = list.filter(test[k]).length;
  list = list.filter(test[S.dirF]);
  const nul = (v, big) => v == null ? big : v, byName = (a,b)=>a.name.localeCompare(b.name);
  const sorters = {
    next:(a,b)=>((locks[a.id]||{k:{ts:9e15}}).k.ts - (locks[b.id]||{k:{ts:9e15}}).k.ts) || (a.alert === "crit" ? 0 : a.alert ? 1 : 2) - (b.alert === "crit" ? 0 : b.alert ? 1 : 2) || byName(a,b),
    rec:(a,b)=>F[b.id].wp - F[a.id].wp || F[b.id].pf - F[a.id].pf,
    now:(a,b)=>nul(F[a.id].now, 99) - nul(F[b.id].now, 99) || byName(a,b),
    fut:(a,b)=>nul(F[a.id].fut, 99) - nul(F[b.id].fut, 99) || byName(a,b),
    age:(a,b)=>nul(F[a.id].age, 99) - nul(F[b.id].age, 99),
    odds:(a,b)=>nul(F[b.id].po, -1) - nul(F[a.id].po, -1) || byName(a,b),
    az:byName};
  list.sort(sorters[S.sort]);
  const ages = list.map(x=>F[x.id].age).filter(v=>v != null), avgAge = ages.length ? ages.reduce((s,v)=>s+v,0)/ages.length : null;
  const sumLine = [`${list.length} team${list.length===1?"":"s"}`, avgAge ? `avg age ${avgAge.toFixed(1)}` : "", list.filter(x=>x.dir==="contend").length + " contend", list.filter(x=>x.dir==="rebuild").length + " rebuild"].filter(Boolean).join(" · ");
  const right = x => { const f = F[x.id], l = locks[x.id];
    const big = (b, s) => `<span class="lk"><b>${b}</b><small>${s}</small></span>`;
    switch(S.sort){
      case "next": return l ? `<span class="lk k-${l.kind}"><b>${esc(kickLabel(l.k))}</b><small>${LOCKWORD[l.kind]}</small></span>` : `<span class="dtag d-${x.dir}">${DIR3[x.dir]}</span>`;
      case "rec": return big(esc(x.rec || "–"), f.pf ? `${Math.round(f.pf)} PF` : "record");
      case "now": return f.now ? big(ord(f.now), `of ${f.N} now`) : big("…", "scoring");
      case "fut": return f.fut ? big(ord(f.fut), `of ${f.N} future`) : big("…", "scoring");
      case "age": return f.age ? big(f.age.toFixed(1), "avg age") : big("…", "scoring");
      case "odds": return f.po != null ? big(pct(f.po), "playoffs") : big("…", S.dirLoading ? "simulating" : "odds");
      default: return `<span class="dtag d-${x.dir}">${DIR3[x.dir]}</span>`;
    } };
  const meta = x => { const f = F[x.id]; if(!x.b) return x.meta + " · " + DIR3[x.dir];
    return [x.r.bestBall ? "Best ball" : x.rec, `Now ${ord(f.now)}`, `Future ${ord(f.fut)}`, `Age ${f.age.toFixed(1)}`, DIR3[x.dir]].join(" · "); };
  return `<section style="display:flex;flex-direction:column;gap:10px" id="myteams"><div class="sec"><h2 class="h2">My teams</h2><span class="sub">${S.bpLoading ? "Scoring teams…" : `${list.length} shown`}</span></div>
    <div class="cselrow">${chipSelect("Sort", "sort", TSORTS, S.sort)}${chipSelect("Show", "dirf", filters.filter(([k])=>k === "all" || counts[k]).map(([k,l])=>[k, `${l} · ${counts[k]}`]), S.dirF)}</div>
    <p class="scorenote"><b style="color:var(--ink-2)">${esc(sumLine)}.</b> ${TSORT_NOTE[S.sort]}</p>
    <div class="teamrow-list">${list.map(x=>`<button class="trow" data-team="${x.id}"><span class="dotx" style="background:${x.alert==="crit"?"var(--crit)":x.alert==="warn"?"var(--warn)":"transparent"};box-shadow:${x.alert?"0 0 8px currentColor":"none"}"></span><span class="t"><span class="nm">${esc(x.name)}</span><span class="mt">${esc(meta(x))}</span></span>${right(x)}</button>`).join("") || `<div class="empty" style="margin:0">No teams in this group.</div>`}</div></section>`;
}
function viewFix(){
  const c = fixCounts(), tabs = [["fix","Must fix",c.fix],["monitor","Game-time",c.monitor],["startsit","Upgrades",c.startsit]], ti = tabs.findIndex(t=>t[0] === S.fixTab);
  const K = S.kick[S.week], exact = K && K.ok;
  let h = `<section class="pagehead"><h1 class="h1">Lineups</h1>
    <div class="sub">${{fix:"Must fix: starters who can't play (out, bye or an empty slot), soonest lock first. Open jumps straight to that team in Sleeper.", monitor:"Game-time: Questionable starters and healthy players stuck in IR slots, soonest lock first.", startsit:"Upgrades: a bench player projects more than a starter in that league's own scoring, soonest lock first."}[S.fixTab]}</div></section>
    <div class="seg" role="tablist" style="--n:3;--i:${ti}">${tabs.map(([k,l,n])=>`<button role="tab" data-fixtab="${k}" aria-selected="${S.fixTab===k}">${l}<span class="ct">${n}</span></button>`).join("")}<i aria-hidden="true"></i></div>
    <div class="statusline" id="statusline"></div>${linkTestHTML()}${slpBar()}${runEntryHTML()}`;
  if(S.fixTab === "fix"){
    const groups = outGroups(), lids = [...new Set(groups.flatMap(g=>g.rows.map(x=>x.r.league.league_id)))], left = lids.filter(id=>!isDone(id)).length;
    if(!groups.length) return h + `<div class="empty">No starter is out, on bye or empty. Every lineup can play.</div>`;
    h += `<section class="progress"><div class="sub"><span class="livedot"></span><b style="color:var(--ink)">${left} of ${lids.length}</b> leagues still need a swap${S.loadedAt ? ` · checked ${S.loadedAt.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"})}` : ""}</div><div class="bar"><i style="width:${lids.length ? (lids.length-left)/lids.length*100 : 0}%;background:linear-gradient(90deg,var(--ok),#7BE0A2)"></i></div></section>`;
    bySlot(groups.map(g=>({k:g.dl, g}))).forEach((s, si)=>{
      h += slotHead(s.k, si === 0);
      for(const {g} of s.items){
        const f = g.f;
        h += `<section class="fixgroup glass"><div class="fixhead"><span class="st">${esc(statusLabel(f))}</span><span class="t"><b>${f ? esc(f.full) : "Empty lineup slot"}</b><small>${f ? `${f.pos} · ${f.team || "No team"}${g.k ? " · plays " + esc(kickLabel(g.k)) : f.reason ? " · " + esc(f.reason) : ""}` : "A starting slot has nobody in it"}</small></span>${g.k ? `<span class="day">${esc(kickLabel(g.k).split(" ")[0].toUpperCase())}</span>` : ""}</div>
          ${g.rows.map(x=>{ const id = x.r.league.league_id, d = isDone(id);
            return `<div class="fixrow${d?" done":""}"><button class="check" data-done="${id}" aria-pressed="${d}" aria-label="Mark ${esc(x.r.league.name)} done">${d?ICON.tick:""}</button>
              <span class="t"><span class="nm">${esc(x.r.league.name)}</span><span class="fx${x.sub?"":" w"}">${x.sub ? `Start ${esc(x.sub.full)} at ${x.slot} · ${x.gain >= 0 ? "+" : ""}${fmt(x.gain)} pts <span class="when">· plays ${esc(kickLabel(x.subK))}</span>` : "No healthy bench option · check waivers"}</span></span>
              ${slpOn() && x.sub && !d ? `<button class="openbtn slpset" data-slplineup="${id}">Set</button>` : ""}<a class="openbtn" href="${leagueLink(id)}" target="_blank" rel="noopener">${slpOn() && x.sub && !d ? ICON.ext : `Open ${ICON.ext}`}</a></div>`; }).join("")}</section>`;
      }
    });
    return h + `<p class="src">Ordered by when each decision locks: the earlier kickoff of the player who's out and his replacement. ${exact ? "Kickoff times from the NFL schedule." : "Exact kickoff times weren't available, so games are ordered by date with Thursday first."} Injury status from Sleeper.</p>`;
  }
  const kind = S.fixTab;
  let list = S.results.filter(r=>r.sev !== "off");
  list = kind === "monitor" ? list.filter(r=>r.issues.some(x=>x.sev === "warn")) : list.filter(r=>r.moves && r.gain > 0);
  if(S.hideDone) list = list.filter(r=>!isDone(r.league.league_id));
  if(!list.length) return h + `<div class="empty">${kind === "monitor" ? "No game-time decisions right now." : "Every lineup is already optimal."}</div>`;
  bySlot(list.map(r=>({k:resDeadline(r, kind), r}))).forEach((s, si)=>{
    h += slotHead(s.k, si === 0);
    h += s.items.sort((a,b)=>(b.r.gain||0)-(a.r.gain||0)).map(x=>cardHTML(x.r, false)).join("");
  });
  return h;
}
function viewAsk(){
  if(!cbLeagues().length) return `<div class="askhead">${orbCanvas(300)}</div><div class="empty">The crystal ball needs at least one in-season league to read.</div>`;
  return `<div class="askhead">${orbCanvas(TOOL.mode === "trade" ? 150 : Math.min(250, VWID.w - 60))}<div class="sub" id="orbline">${S.thinking ? "Reading your leagues…" : "Pick a tool, then flick the ball to spin it and ask."}</div></div><div id="askBody"></div>`;
}
function viewBrief(){
  const B = S.brief[S.week];
  let h = backBtn("home","Home");
  if(S.briefPhase === "loading") return h + `<section class="skel" aria-hidden="true"><i style="height:16px;width:40%"></i><i style="height:40px;width:85%"></i><i style="height:80px"></i><i style="height:110px"></i><i style="height:90px"></i></section><p class="sub">Reading ${S.results.filter(r=>r.sev!=="off").length} lineups and this week's injury report…</p>`;
  if(!B) return h + `<section class="brief-hero"><h1 class="h1" style="font-size:44px">Week ${S.week} brief</h1><p class="sub" style="font-size:15px">One read before kickoff: the story of your week across every team, the problems that matter, and what to do about each.</p>
    <button class="primary" data-brief="1">Generate my week ${S.week} brief</button><p class="note">Built from your rosters, this week's projections and injury news. Regenerate any time news breaks.</p></section>`;
  h += `<section style="display:flex;flex-direction:column;gap:6px"><div class="sub">Week ${S.week} · generated ${B.at.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"})}</div><h1 class="h1" style="font-size:42px">${esc(B.title)}</h1></section>
    <p style="margin:0;color:#C9D2DB">${esc(B.story)}</p>
    <section class="stats"><div><b>${B.wins}/${B.n}</b><span>projected to outscore your opponent</span></div><div><b style="color:var(--crit)">${B.fixes}</b><span>lineups with a starter who can't play</span></div><div><b style="color:var(--warn)">${B.flips}</b><span>matchups close enough to swing (within 6 pts)</span></div></section>
    <section style="display:flex;flex-direction:column;gap:10px"><h2 class="h2">What decides your week</h2>
    ${B.items.map((it,i)=>`<div class="brief-item"><span class="n">0${i+1}</span><span style="flex:1;min-width:0"><b>${esc(it.title)}</b><p>${esc(it.body)}</p><button class="ghost tint" style="margin-top:8px" data-go="${it.go}"${it.tab?` data-tab="${it.tab}"`:""}>${esc(it.cta)} →</button></span></div>`).join("")}</section>
    ${B.long ? `<section class="summary"><h3>The long game</h3><p>${esc(B.long)}</p><div><button class="ghost" data-go="home" data-dirf2="none">See undecided teams →</button></div></section>` : ""}
    <p class="src">Projections are Sleeper's, rescored with each league's settings and your best available lineup. Injury status from Sleeper, kickoff times from the NFL schedule.</p><div><button class="ghost" data-brief="1">Regenerate</button></div>`;
  return h;
}
function viewWaivers(){
  return `<section class="pagehead">${backBtn("home","Home")}<h1 class="h1">Waivers</h1><div class="sub">Holes you can fill, stashes worth adding, and what to bid based on how your leagues actually bid.</div></section><div class="statusline" id="statusline"></div>${renderWaivers()}${S.wvLoading ? `<div class="skel" aria-hidden="true"><i style="height:130px"></i><i style="height:110px"></i><i style="height:140px"></i></div>` : ""}`;
}
function viewPlayers(){
  let h = `<section class="pagehead">${backBtn("home","Home")}<h1 class="h1">Exposure</h1><div class="sub">Every player you own, how many of your leagues he's in, and where he's starting or sitting.</div></section><div class="statusline" id="statusline"></div>`;
  return h + renderPlayers();
}

/* ---------- ask screen body (the crystal ball tools) ---------- */
function renderCB(){
  const body = $("askBody"); if(!body) return;
  const focus = document.activeElement && ["cbqa","cbqb"].includes(document.activeElement.id) ? document.activeElement.id : null;
  const caret = focus ? document.activeElement.selectionStart : null;
  const lgs = cbLeagues();
  if(CB.mode === "trade" && CB.league === "all" && lgs.length) CB.league = lgs[0].lg.league_id;
  const labA = {start:"Who are you choosing between?", trade:"You give", compare:"Player A"}[CB.mode], labB = {trade:"You get", compare:"Player B"}[CB.mode];
  const modes = [["start","Start / sit"],["trade","Trade check"],["compare","Compare"]], mi = modes.findIndex(m=>m[0] === CB.mode);
  const box = (side, lab) => { const sel = side === "a" ? CB.a : CB.b, opts = cbOptions(side);
    return `<div class="cbbox"><span class="cblab">${lab}</span>
      ${sel.length ? `<div class="sel">${sel.map(o=>`<button class="chip" data-rm="${side}:${esc(o.id)}" aria-label="Remove ${esc(o.name)}">${esc(o.name)} ✕</button>`).join("")}</div>` : ""}
      <input class="search" id="cbq${side}" type="search" placeholder="${CB.mode==="trade"&&side==="b"?"Search their players or a pick (2027 1st)":"Search a player"}" value="${esc(side==="a"?CB.qa:CB.qb)}" autocomplete="off">
      <div class="pick">${opts.map(o=>`<button class="chip" data-add="${side}:${esc(o.id)}">${esc(o.name)}<small>${esc(o.sub)}</small></button>`).join("") || `<span class="note">No matches.</span>`}</div></div>`; };
  body.innerHTML = `<div class="seg" role="tablist" style="--n:3;--i:${mi}">${modes.map(([k,l])=>`<button role="tab" data-mode="${k}" aria-selected="${CB.mode===k}">${l}</button>`).join("")}<i aria-hidden="true"></i></div>
    <div class="cbbox"><label for="cbLeague">League</label><select id="cbLeague">${CB.mode!=="trade"?`<option value="all" ${CB.league==="all"?"selected":""}>All my leagues</option>`:""}${lgs.map(x=>`<option value="${x.lg.league_id}" ${CB.league===x.lg.league_id?"selected":""}>${esc(x.lg.name)}</option>`).join("")}</select></div>
    ${box("a", labA)}${labB ? box("b", labB) : ""}
    <button class="askbtn" id="cbAsk" ${cbReady() && !S.thinking ? "" : "disabled"}>${S.thinking ? "Reading your leagues…" : cbAskLabel()}</button>
    ${CB.answers.map(answerHTML).join("")}`;
  if(focus && $(focus)){ const el = $(focus); el.focus(); try{ el.setSelectionRange(caret, caret); }catch(e){} }
}
function bindCB(){}
async function cbAsk(){
  if(!cbReady() || S.thinking) return;
  const reduce = reduceMotion(), t0 = Date.now();
  S.thinking = true; ORB.mode = "think"; const line = $("orbline"); if(line) line.textContent = FOG_LINES[Math.floor(Math.random()*FOG_LINES.length)];
  renderCB(); window.scrollTo({top:0, behavior: reduce ? "auto" : "smooth"});
  let ans;
  try{ ans = await (CB.mode === "start" ? answerStart() : CB.mode === "trade" ? answerTrade() : answerCompare()); }
  catch(e){ ans = {q:cbAskLabel(), v:"The ball is cloudy", conf:null, reasons:["Couldn't load the data for this question: "+(e.message||e)], flip:null}; }
  if(!reduce){ await sleep(Math.max(0, 1300 - (Date.now()-t0))); ORB.mode = "out"; await sleep(700); }
  CB.answers.unshift(ans); CB.answers = CB.answers.slice(0, 6); S.thinking = false;
  renderCB(); const l2 = $("orbline"); if(l2) l2.textContent = "Ask a follow-up, or drag the ball to spin it";
  const first = document.querySelector(".answer"); if(first) first.scrollIntoView({behavior: reduce ? "auto" : "smooth", block:"start"});
  setTimeout(()=>{ if(!S.thinking) ORB.mode = "in"; }, 900);
}

/* ---------- render ---------- */
function currentView(){
  if(S.loading && !S.results.length) return "loading";
  if(!S.results.length) return "connect";
  return S.view;
}
function renderStatus(){
  const n = $("scanN");
  if(n){ const tot = (S.leagues||[]).length; n.textContent = Math.round((S.progress||0)*tot); $("scanT").textContent = tot || "your";
    const bar = $("scanBar"); if(bar) bar.firstElementChild.style.width = (S.progress||0)*100 + "%";
    const log = $("scanLog"); if(log){ const names = (S.scanLog||[]).slice(0,5); if(log.dataset.k !== names.join("|")){ log.dataset.k = names.join("|"); log.innerHTML = names.map(x=>`<div>${esc(x)}</div>`).join(""); } } }
  const el = $("statusline"); if(!el) return;
  let s = "";
  if(S.refreshing) s = `<span class="livedot" style="background:var(--cyan)"></span>Refreshing from Sleeper…`;
  else if(S.bpLoading) s = `<span class="sltxt">Scoring every team</span><div class="bar"><i style="width:${(S.bpProgress||0)*100}%"></i></div>`;
  else if(S.dirLoading) s = `<span class="sltxt">${esc((S.dirPhase || "Simulating").replace(/[….\s]+$/,""))}</span><div class="bar"><i style="width:${(S.dirProgress||0)*100}%"></i></div>`;
  else if(S.wvLoading) s = `<span class="sltxt">Reading this season's waiver claims</span><div class="bar"><i style="width:${(S.txProgress||0)*100}%"></i></div>`;
  else if(S.fromCache && S.loadedAt) s = `<span>Saved data from ${S.loadedAt.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"})}</span>`;
  el.innerHTML = s;
}
// a view transition skipped by the browser (the screen resized, another one started) rejects its promises: that's
// expected, so keep it out of the console as an uncaught error
function vtQuiet(vt){ if(vt) for(const k of ["ready", "finished", "updateCallbackDone"]) if(vt[k] && vt[k].catch) vt[k].catch(() => {}); return vt; }
/* ---------- Dec 16: the page never fights your finger ----------
   uiBusy() is true while a finger is dragging the page or it is still gliding from a flick. Background work (season sims,
   league details, data refreshes) waits for uiIdle(), and a re-render no longer snaps the page back to where it was when
   the render started (on a phone the page keeps gliding while the code runs, so that old position yanked it backwards). */
const UIB = {touch: false, moved: false, y0: 0, scrollAt: 0, actAt: 0};
// Dec 20: a finger on the ball spins the ball, it never scrolls the page (touch-action:none), so it must not freeze the ball as a scroll would
addEventListener("touchstart", e => { const tg = e.target; UIB.touch = !(tg && tg.closest && tg.closest("#orb,.orbwrap canvas,.askhead canvas,button.miniorb")); UIB.moved = false; UIB.y0 = e.touches[0] ? e.touches[0].clientY : 0; }, {passive: true, capture: true});
addEventListener("touchmove", e => { if(e.touches[0] && Math.abs(e.touches[0].clientY - UIB.y0) > 8) UIB.moved = true; }, {passive: true, capture: true});
addEventListener("touchend", () => { UIB.touch = false; }, {passive: true, capture: true});
addEventListener("touchcancel", () => { UIB.touch = false; }, {passive: true, capture: true});
addEventListener("scroll", () => { UIB.scrollAt = performance.now(); }, {passive: true, capture: true});
addEventListener("wheel", () => { UIB.scrollAt = performance.now(); }, {passive: true, capture: true});
for(const ev of ["click", "input", "change", "keydown", "submit", "popstate"]) addEventListener(ev, () => { UIB.actAt = performance.now(); }, {capture: true});
// the screen width, read once per resize (reading innerWidth while a screen is being built forces an early layout)
const VWID = {w: window.innerWidth}; addEventListener("resize", () => { VWID.w = window.innerWidth; }, {passive: true});
function uiBusy(){ return (UIB.touch && UIB.moved) || performance.now() - UIB.scrollAt < 160; }
// Dec 19 pm (user's phone recording: the scroll glide stepped unevenly): on a touch screen, while the page moves under a finger or
// glides from a flick, the canvases that redraw every frame (the sky, the ball) hold still, so the phone only has to move the page.
// They pick up where they would be the moment the page stops (the sky eases into its scrolled position).
const COARSE = !!(window.matchMedia && matchMedia("(pointer:coarse)").matches);
function scrollingNow(){ return COARSE && uiBusy(); }
function uiIdle(){ return new Promise(res => { const t = () => uiBusy() ? setTimeout(t, 90) : setTimeout(res, 0); t(); }); }
function render(){
  if(S.warping || S.dragging){ renderStatus(); return; }
  const v = currentView(), main = $("main");
  const key = v + (v === "team" ? ":" + S.teamLid : "");
  const changed = key !== S.lastKey;
  const ready = !!S.results.length && v !== "loading";
  // the hand-off from loading to the command center: hold the last loading frame while the new screen is built, then crossfade
  if(changed && ready && S.lastView === "loading" && !HYPER.on /* it holds the screen as a still picture while the page is built: that froze the jump */ && !S.vtGo && document.startViewTransition && !reduceMotion()){
    S.vtGo = true; try{ vtQuiet(document.startViewTransition(() => { try{ render(); } finally{ S.vtGo = false; } })); }catch(e){ S.vtGo = false; render(); } return; }
  S.lastKey = key; S.lastView = v;
  $("top").hidden = !ready; $("dock").hidden = !ready;
  $("refresh").classList.toggle("spin", !!(S.loading || S.refreshing));
  { const hm = document.querySelector("#markBtn .hm"); if(hm && !hm.classList.contains("land")) hm.classList.toggle("spin", !!(S.loading || S.refreshing)); }
  if(S.week) $("wklabel").textContent = "WK " + S.week;
  const acs = $("acslot"); if(acs){ const ah = accountChipHTML(); if(acs.innerHTML !== ah) acs.innerHTML = ah; }
  document.querySelectorAll("[data-go]").forEach(b=>{ if(!b.classList.contains("navb") && b.id !== "orbBtn") return;
    const on = b.dataset.go === v || (b.dataset.go === "home" && (["brief","waivers","players","rankings"].includes(v) || (v === "team" && !S.navFrom))) || (b.dataset.go === "trades" && (["offers","optimizer","managers","scout"].includes(v) || (v === "ask" && CB.mode === "trade") || (v === "team" && S.navFrom === "trades"))) || (b.dataset.go === "direction" && v === "team" && S.navFrom === "teams"); if(on) b.setAttribute("aria-current","page"); else b.removeAttribute("aria-current"); });
  const c = ready ? fixCounts().fix : 0, bd = $("fixBadge"); bd.hidden = !c; bd.textContent = c;
  SPACE.target = v === "connect" || v === "loading" || v === "ask" ? .95 : .7;
  SPACE.warpTarget = v === "loading" ? .22 : 0;
  if(v === "connect" || v === "loading") ORB.mode = v === "loading" ? "think" : (ORB.mode === "out" ? "in" : ORB.mode === "think" ? "in" : ORB.mode);
  else if(v === "ask" && !S.thinking && ORB.mode !== "out") ORB.mode = "in";
  // Dec 20 pm: the "thinking" pace from the loading screen (or the sign-in field) carried over to Home, so the hero ball ran at full
  // speed (think = 1) instead of its slow drift. Any other screen settles it back unless an answer is actually being worked out.
  else if(ORB.mode === "think" && !S.thinking && !(typeof TR !== "undefined" && TR.busy)) ORB.mode = "in";
  // keep typing focus across renders
  const ae = document.activeElement, fid = ae && ae.id && main.contains(ae) ? ae.id : null, caret = fid && ae.selectionStart != null ? ae.selectionStart : null, sy = window.scrollY;
  let body = "";
  if(v === "connect") body = viewConnect();
  else if(v === "loading") body = viewLoading();
  else {
    if(S.error) body += `<div class="err">${esc(S.error)}</div>`;
    body += {home:viewHome, playoffs:(typeof viewPlayoffs === "function" ? viewPlayoffs : viewHome), offseason:(typeof viewOffseason === "function" ? viewOffseason : viewHome), commish:(typeof viewCommish === "function" ? viewCommish : viewHome), rebuild:(typeof viewRebuild === "function" ? viewRebuild : viewHome), injuries:(typeof viewInjuries === "function" ? viewInjuries : viewHome), fix:viewFix, team:viewTeam, ask:viewAsk, brief:viewBrief, waivers:viewWaivers, players:viewPlayers, rankings:viewRankings, direction:viewDirection, trades:viewTrades, offers:viewOffers, edges:viewEdges, managers:viewManagers, scout:(typeof viewScout === "function" ? viewScout : viewHome), datacenter:(typeof viewDataCenter === "function" ? viewDataCenter : viewHome), live:viewLive, optimizer:viewOptimizer, weather:viewWeather, matchups:viewMatchups, odds:viewMarket}[v]();
  }
  if(changed) S.flowUntil = performance.now() + 1100;
  main.className = (performance.now() < (S.flowUntil || 0) ? "flow " : "") + (ready ? "" : "bare");
  if(changed || !main.firstElementChild) main.innerHTML = body; else morphMain(main, body);
  if(v === "ask") renderCB();
  renderStatus();
  if(ready) renderChrome();
  if(fid && $(fid)){ const el = $(fid); el.focus({preventScroll:true}); try{ if(caret != null) el.setSelectionRange(caret, caret); }catch(e){} }
  if(!changed && Math.abs(window.scrollY - sy) > 1 && !uiBusy()) window.scrollTo(0, sy);
  // count the home tiles up once
  if(v === "home" && !S.counted && !reduceMotion()){ S.counted = true; const els = [...document.querySelectorAll("[data-count]")], t0 = performance.now();
    const step = now => { const k = Math.min(1, (now-t0)/900), e = 1 - Math.pow(1-k, 3); els.forEach(el=>{ el.textContent = Math.round(+el.dataset.count * e); }); if(k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); }
  else if(v === "home"){ S.counted = true; document.querySelectorAll("[data-count]").forEach(el=>el.textContent = el.dataset.count); }
  S.arrive = false;
  // background work the home screen needs
  if(S.results.length && S.week && !S.kick[S.week]) loadKick();
  if(S.results.length && S.kick[S.week] && S.kick[S.week].ok) loadWeekWx();
  if(S.results.length && !S.loading && !S.bp && !S.bpLoading && !S.bpError && !S.bpQueued){ S.bpQueued = true;
    const go = () => { S.bpQueued = false; if(!S.bp && !S.bpLoading) loadBlueprints(); }, wait = Math.max(60, (S.flowUntil || 0) - performance.now());
    setTimeout(() => window.requestIdleCallback ? requestIdleCallback(go, {timeout: 900}) : go(), wait); }
}
// swap only the top-level sections whose markup changed; the rest stay on screen untouched
// a section that holds a live canvas (the crystal ball) is patched in place, node by node, so the canvas and every running
// animation around it carry on instead of restarting on each data refresh
function morphKeep(a, b){
  if(a.nodeType === 3 || b.nodeType === 3){ if(a.nodeType === b.nodeType){ if(a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; } else a.replaceWith(b); return; }
  if(a.tagName !== b.tagName){ a.replaceWith(b); return; }
  if(a.tagName === "CANVAS") return;
  // Jan 1: the league columns stay as they are unless a team, a place or a height really changed (their timing values always differ),
  // and a league row is swapped whole, so a picture never shows under another league's name
  if(a.id === "spbar" && b.id === "spbar"){ const k = n => n.outerHTML.replace(/--m?d:-?\d+ms/g, ""); if(k(a) !== k(b)) a.replaceWith(b); return; }
  if(a.classList.contains("lgrow")){ a.replaceWith(b); return; }
  for(const at of [...a.attributes]) if(!b.hasAttribute(at.name)) a.removeAttribute(at.name);
  for(const at of [...b.attributes]) if(a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  const kids = n => [...n.childNodes].filter(x => x.nodeType === 1 || (x.nodeType === 3 && x.nodeValue.trim()));
  const ca = kids(a), cb = kids(b);
  for(let i = 0; i < cb.length; i++){ const x = ca[i], y = cb[i];
    if(!x){ a.appendChild(y); continue; }
    if(x.nodeType === 1 && y.nodeType === 1 && x.outerHTML === y.outerHTML) continue;
    morphKeep(x, y); }
  for(let i = cb.length; i < ca.length; i++) ca[i].remove();
}
function morphMain(main, html){
  const tpl = document.createElement("template"); tpl.innerHTML = html;
  const next = [...tpl.content.childNodes].filter(n => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
  const cur = [...main.childNodes].filter(n => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
  if(Math.abs(next.length - cur.length) > 3){ main.innerHTML = html; return; }
  for(let i = 0; i < next.length; i++){
    const a = cur[i], b = next[i];
    if(!a){ main.appendChild(b); continue; }
    if(a.nodeType === b.nodeType && (a.nodeType === 3 ? a.textContent === b.textContent : a.outerHTML === b.outerHTML)) continue;
    if(a.nodeType === 1 && a.querySelector && a.querySelector("canvas") && b.nodeType === 1 && a.tagName === b.tagName && b.querySelector("canvas")){ morphKeep(a, b); continue; }
    if(a.id === "myleagues" && b.id === "myleagues"){ morphKeep(a, b); continue; }
    main.replaceChild(b, a);
  }
  for(let i = next.length; i < cur.length; i++) cur[i].remove();
}

/* ---------- events: one listener for every screen ---------- */
document.addEventListener("click", async e=>{
  const el = e.target.closest("button, a, [data-go]"); if(!el) return;
  const d = el.dataset;
  if(d.go){ if(d.dirf2) S.dirF = d.dirf2; go(d.go, {tab: d.tab}); return; }
  if(d.team){ S.navFrom = d.from || null; go("team", {lid: d.team, anchor: d.anchor}); return; }
  if(d.sort){ S.sort = d.sort; store.set("sort", S.sort); render(); return; }
  if(d.dirf){ S.dirF = d.dirf; render(); return; }
  if(d.fixtab){ S.fixTab = d.fixtab; render(); return; }
  if(d.ptab){ S.ptab = d.ptab; render(); return; }
  if(d.setdir){ store.set("dir:"+S.teamLid, d.setdir); render(); return; }
  if(d.ask){ askFromText(d.ask); return; }
  if(d.brief){ S.briefPhase = "loading"; render(); await sleep(reduceMotion() ? 0 : 1200); S.brief[S.week] = makeBrief(); S.briefPhase = "idle"; S.lastKey = null; render(); return; }
  if(d.done){ toggleDone(d.done); return; }
  if(d.expand){ const id = d.expand; S.expanded.has(id) ? S.expanded.delete(id) : S.expanded.add(id); render(); return; }
  if(d.arch){ S.bpArch = S.bpArch === d.arch ? null : d.arch; render(); return; }
  if(d.pf){ S.playerFilter = d.pf; render(); return; }
  if(d.wf){ S.wvFilter = d.wf; render(); return; }
  if(d.cbt){ try{ cbPrefillTrade(JSON.parse(d.cbt)); }catch(_){} return; }
  if(d.copy != null){ const txt = d.copy; try{ await navigator.clipboard.writeText(txt); }catch(_){ const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); try{ document.execCommand("copy"); }catch(__){} ta.remove(); }
    const lab = el.dataset.label || el.textContent; el.dataset.label = lab; el.textContent = "Copied ✓"; setTimeout(()=>{ el.textContent = lab; }, 1800);
    if(d.offer){ try{ addOffer(JSON.parse(d.offer)); showToast("Copied · saved to Offers so you can track the answer"); renderChrome(); }catch(_){} }
    return; }
  if(d.mode){ CB.mode = d.mode; CB.a = []; CB.b = []; CB.qa = ""; CB.qb = ""; renderCB(); return; }
  if(d.add){ const i = d.add.indexOf(":"), side = d.add.slice(0,i), id = d.add.slice(i+1); (side === "a" ? CB.a : CB.b).push({id, name: id.startsWith("PICK:") ? id.slice(5) : pname(id)}); if(side === "a") CB.qa = ""; else CB.qb = ""; renderCB(); return; }
  if(d.rm){ const i = d.rm.indexOf(":"), side = d.rm.slice(0,i), id = d.rm.slice(i+1); if(side === "a") CB.a = CB.a.filter(o=>o.id !== id); else CB.b = CB.b.filter(o=>o.id !== id); renderCB(); return; }
  if(el.id === "cbAsk"){ cbAsk(); return; }
  if(el.id === "switch"){ S.userId = null; S.results = []; S.displayName = ""; S.error = null; S.bp = null; S.sim = {}; S.brief = {}; S.lastKey = null; render(); return; }
  if(el.id === "markBtn"){ go("home"); return; }
});
document.addEventListener("submit", e=>{
  e.preventDefault();
  if(e.target.id === "setupform"){ if(S.warping) return; S.username = $("uname").value.trim(); if(!S.username) return; store.set("username", S.username); S.userId = null; S.error = null; S.scanLog = []; S.view = "home"; warpIn(); }
  if(e.target.id === "askform"){ const q = $("askq"); askFromText(q.value); }
});
document.addEventListener("input", e=>{
  const id = e.target.id;
  if(id === "cbqa"){ CB.qa = e.target.value; renderCB(); }
  if(id === "cbqb"){ CB.qb = e.target.value; renderCB(); }
  if(id === "q"){ S.query = e.target.value; render(); }
  if(id === "uname"){ const b = $("connectBtn"); if(b) b.disabled = !e.target.value.trim(); }
});
document.addEventListener("change", e=>{
  const id = e.target.id;
  if(id === "cbLeague"){ CB.league = e.target.value; CB.a = []; CB.b = []; renderCB(); if(CB.mode === "trade") prefetchFC(); }
  if(id === "thr"){ S.threshold = +e.target.value; store.set("threshold", S.threshold); reanalyze(); }
  if(id === "hd"){ S.hideDone = e.target.checked; store.set("hideDone", S.hideDone); render(); }
});
document.addEventListener("focusin", e=>{ if(e.target.id === "uname") ORB.mode = "think"; });
document.addEventListener("focusout", e=>{ if(e.target.id === "uname" && currentView() === "connect") ORB.mode = "in"; });
// rotate the ask bar's suggestion
setInterval(()=>{ const q = $("askq"); if(!q || q.value || document.activeElement === q) return; const ideas = promptIdeas(); S.pi = ((S.pi||0) + 1) % ideas.length;
  q.style.setProperty("--x", 0); q.placeholder = ideas[S.pi]; }, 3200);
function reanalyze(){ runAnalysis(); render(); }
// Dec 16: touch the header's class only when it actually changes (rewriting it on every scroll event restyled the whole header each frame)
{ let sc = null; window.addEventListener("scroll", ()=>{ const on = window.scrollY > 2; if(on === sc) return; sc = on; $("top").classList.toggle("scrolled", on); }, {passive:true}); }
$("refresh").onclick = ()=>{ S.sim = {}; loadAll(S.week, {quiet: S.results.length > 0}); };
$("wkprev").onclick = ()=>{ if(S.week > 1){ S.sim = {}; loadAll(S.week-1); } };
$("wknext").onclick = ()=>{ if(S.week < 18){ S.sim = {}; loadAll(S.week+1); } };

SPACE.init();
ORB.init();
if(S.username) S.loading = true;
render();
startup();
accInit();
if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
