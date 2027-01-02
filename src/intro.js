/* ---------- Arrival (Dec 10): login → warp jump → drift → the command center assembles → the title lands ----------
   Runs once after Launch. The warp and the drift come from the launch (warpIn) and the loading starfield; this adds
   the entrance: side panels glide in from opposite sides, the middle rises into place, then the title touches down
   on jet boosters. ?intro=off turns it off on this device, ?intro=on brings it back.
   Speed (Dec 10 pm): a returning account opens from its saved copy during the warp and refreshes from Sleeper once
   the entrance has settled; heavy background work (season sims, blueprints) waits until then so nothing stutters. */
const INTRO = {
  on(){ try{ const q = new URLSearchParams(location.search).get("intro"); if(q) store.set("introFx", q); }catch(_){ } return store.get("introFx", "on") !== "off" && !reduceMotion(); },
  pending: false, t: 0, until: 0, hyperUntil: 0, fastFirst: false, refresh: false, LEN: 4800,
  // Dec 18: coming back (already signed in) gets a quick arrival, the full docking (≥1.6 s jump + 4.8 s entrance) is kept for sign-in.
  // Dec 19 pm, v3 (user's phone recording: the jump froze twice for ~0.12 s and then cut to the page): the jump was drawn by
  // the starfield code on the main thread while the app was still starting up. Now it's a picture of streaks drawn once
  // (replaced Dec 20 by HYPER) that the GPU scales and fades, so nothing the app does can stall it, and it only starts once the page is built behind
  // it. The story reads in three beats: the jump (0.95 s, speeding up), the drop out (the streaks fly past and a soft flash
  // fades behind the ball), then the ball arrives and the page settles around it (~1.5 s). About 2.5 s from the page being ready.
  // Dec 20: the live streaks are back (HYPER below) and the ball comes out of the vanishing point at the screen's center into its seat,
  // the way the sign-in docking does, so the whole jump reads around one fixed point. Jump 1.3 s (0.9 until the fade from black, Dec 23) once the page is built, arrival ~1.7 s.
  quick: false, QJUMP: 1300, QLEN: 1700, len(){ return this.quick ? this.QLEN : this.LEN; },
  busy(){ return performance.now() < this.until; },
  // Dec 23 (user: stuttery towards the end of the intro): everything that waited used to start in the same instant, right as the ball
  // seated. Now it starts once the entrance has fully cleared, one job at a time, with frames in between.
  q: [], qOn: false,
  later(fn){ if(!this.busy()) return false; this.q.push(fn); if(!this.qOn){ this.qOn = true; this.drain(); } return true; },
  drain(){ const w = this.until - performance.now(); if(w > -300){ setTimeout(() => this.drain(), w + 320); return; }
    const fn = this.q.shift(); if(!fn){ this.qOn = false; return; }
    uiIdle().then(() => { try{ fn(); }catch(e){ console.warn("later", e); } setTimeout(() => this.drain(), 90); }); },
  // Dec 11: hyperdrive, then the live ball glides in from the vanishing point and docks in its place; the deck assembles around it
  play(){
    this.pending = false; const b = document.body; clearTimeout(this.t); ARRIVE.go(this.quick);   // what circles the football flies out to its orbits (signin-ball.js)
    const hero = document.querySelector(".hh3"), seat = hero && hero.querySelector(".ohorb");
    // the ball starts on the vanishing point (HYPER's fixed center), so it never has to jump or re-aim when it appears
    if(seat) HSEAT.save(HSEAT.measure());
    if(seat){ const r = seat.getBoundingClientRect(), vx = HYPER.el ? HYPER.cx : innerWidth/2, vy = HYPER.el ? HYPER.cy : innerHeight/2;
      hero.style.setProperty("--dkx", Math.round(vx - (r.left + r.width/2)) + "px");
      hero.style.setProperty("--dky", Math.round(vy - (r.top + r.height*.47)) + "px"); }
    if(this.quick){ this.quick = false; this.until = performance.now() + this.QLEN;
      b.classList.remove("ffuintro", "ffuqwait"); void b.offsetWidth; b.classList.add("ffuquick"); b.classList.remove("ffuhyper");
      HYPER.set(0, 1.05);
      if(typeof heroCount === "function") setTimeout(heroCount, 900);
      this.t = setTimeout(() => { b.classList.remove("ffuquick", "ffuwarp"); if(hero){ hero.style.removeProperty("--dkx"); hero.style.removeProperty("--dky"); } }, this.QLEN + 200); return; }
    this.until = performance.now() + this.LEN;
    b.classList.remove("ffuintro"); void b.offsetWidth;
    const holo = document.querySelector("#markBtn .holo");
    if(holo && !holo.querySelector(".ffujets")) holo.insertAdjacentHTML("beforeend", `<i class="ffujets" aria-hidden="true"><i></i><i></i><i class="ffushock"></i></i>`);
    // Dec 11 (docking): the stars slow as you drop out of hyperspace, the ball makes a slow, steady approach from the exact center of
    // the screen and seats with a soft capture pulse, the space behind it fades up, and the panels dock around it. The offsets put the ball's own center (47% down its canvas) on the screen's center.
    if(seat){
      if(!seat.querySelector(".ffulock")) seat.insertAdjacentHTML("beforeend", `<i class="ffulock" aria-hidden="true"></i><i class="ffubloom" aria-hidden="true"></i>`);
      // the HUD's draw-in (body.ffuintro rules in intro.css) is timed to lock on after the ball seats; the readouts count up then
      if(typeof heroCount === "function") setTimeout(heroCount, 2800); }
    // the sky starts dim and comes up as the ball arrives; the veil sits under the streak layer so the stars stay bright
    if(!$("ffuveil")){ const sp = $("space"); if(sp) sp.insertAdjacentHTML("beforebegin", `<i id="ffuveil" aria-hidden="true"></i>`); }
    b.classList.add("ffuintro"); b.classList.remove("ffuhyper");
    // drop out of hyperspace with the ball: the streaks keep running and slow down over the same second and a half the ball flies in
    HYPER.set(0, 1.5);
    this.t = setTimeout(() => { b.classList.remove("ffuintro", "ffuwarp"); document.querySelectorAll(".ffujets,.ffulock,.ffubloom,#ffuveil").forEach(j => j.remove()); if(hero){ hero.style.removeProperty("--dkx"); hero.style.removeProperty("--dky"); } }, this.LEN + 200);
  }
};
// a returning account: open from the saved copy during the warp, then refresh quietly after the entrance
{ const _la = loadAll; loadAll = async function(week, opts){
    if(INTRO.fastFirst && week == null && !(opts && (opts.fast || opts.quiet))){
      INTRO.fastFirst = false;
      if(store.get("savedAt", 0)){
        const ok = await _la.call(this, null, {fast:true});
        if(ok && S.results.length){ S.refreshWait = true; const go = () => { if(!INTRO.later(go)) _la.call(this, S.week, {quiet:true}).finally(() => { S.refreshWait = false; }); }; setTimeout(go, 400); return ok; }
      }
    }
    return _la.apply(this, arguments);
  }; }
{ const _w = warpIn; warpIn = function(){ INTRO.pending = INTRO.on(); INTRO.fastFirst = true; INTRO.quick = false;
    if(INTRO.pending){ const now = performance.now(); INTRO.hyperUntil = now + 2700; INTRO.until = INTRO.hyperUntil + INTRO.LEN; document.body.classList.add("ffuwarp", "ffuhyper"); HYPER.start(1, HSEAT.get()); }
    return _w.apply(this, arguments); }; }
{ const _r = render; render = function(){ const r = _r.apply(this, arguments);
    // full hyperdrive the whole time the leagues load (the base render eases it to a cruise)
    if(!INTRO.quick && ((INTRO.pending && document.querySelector("#main .cine")) || document.body.classList.contains("ffuhyper"))) HYPER.start(1);
    // any screen, not only Home: an open straight into another screen (a ?go= link, or the screen you left) used to sit
    // behind the stars until the safety below cleared it (Dec 18). Off Home there's no ball to dock; the deck just lands.
    if(INTRO.pending && !S.warping && S.results.length){ INTRO.pending = false;
      // the jump always lasts long enough to feel; a fast account waits behind the stars (hidden by ffuhyper) until then
      if(INTRO.quick){ const now = performance.now(), left = INTRO.jumpAt ? Math.max(0, INTRO.jumpAt + INTRO.QJUMP - now) : INTRO.QJUMP;
        INTRO.hyperUntil = now + left; INTRO.until = INTRO.hyperUntil + INTRO.QLEN;
        // two frames so the page built behind the stars is painted before it lands (its first frame is then free)
        requestAnimationFrame(() => requestAnimationFrame(() => { if(!HYPER.el){ INTRO.jumpAt = performance.now(); HYPER.start(.6, HSEAT.wide() ? HSEAT.measure() : null); } HYPER.set(1);
          const w = Math.max(0, (INTRO.jumpAt || 0) + INTRO.QJUMP - performance.now()); INTRO.hyperUntil = performance.now() + w; INTRO.until = INTRO.hyperUntil + INTRO.QLEN;
          // Jan 1: the ball lands whole. If its gas is still being built (a first open on a slow phone), the jump runs on a moment, never more than .9 s
          const cap = INTRO.hyperUntil + 900, land = () => { const n = performance.now(); if(n < cap && !ORB_CLASSIC && document.querySelector(".hh3 #orb") && !ORB2_NEB.done){ INTRO.hyperUntil = n + 40; INTRO.until = INTRO.hyperUntil + INTRO.QLEN; return setTimeout(land, 40); } INTRO.play(); };
          setTimeout(land, w); })); return r; }
      const w = Math.max(0, INTRO.hyperUntil - performance.now()); INTRO.until = performance.now() + w + INTRO.len();
      setTimeout(() => requestAnimationFrame(() => INTRO.play()), w); }
    return r; }; }
// Dec 20 (user: bring back the hyperspeed as it was, smooth and cheap, and centered so it never readjusts mid-flight):
// the live streaks are back (v3 had swapped them for a still picture that only scaled). They are drawn by HYPER on their own
// canvas, in a worker thread where the browser allows it (OffscreenCanvas), so the app starting up can't stall them. The vanishing
// point is the screen's center, fixed for the whole run: the canvas is sized once (tall enough for the address bar to come and go)
// and never resized, and nothing moves the center (the old starfield slid it from the login ball to the center and back).
// The streaks are drawn in about 40 batched strokes a frame instead of one per streak.
function HYPER_CORE(post, mk){
  let c = null, W = 0, H = 0, cx = 0, cy = 0, maxR = 0, ws = [], warp = 0, target = 0, decay = 1.1, last = 0, run = false, glow = null;
  const tick = typeof requestAnimationFrame === "function" ? f => requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 16);
  const COLS = ["#FFFFFF", "#C9B8FF", "#8FEAF5", "#FFFFFF"], NB = 5;
  const paths = []; for(let i = 0; i < COLS.length*NB*2; i++) paths.push([]);
  function init(m){
    const cv = m.cv; W = m.W; H = m.H; cx = m.cx; cy = m.cy; cv.width = Math.round(W*m.dpr); cv.height = Math.round(H*m.dpr);
    c = cv.getContext("2d"); c.setTransform(m.dpr, 0, 0, m.dpr, 0, 0); c.lineCap = "round";
    maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy))*1.05;
    const n = W < 700 ? 220 : 380; ws = [];
    for(let i = 0; i < n; i++) ws.push({a: Math.random()*6.283, r: Math.random()*maxR, s: Math.random() < .5 ? 0 : 1, c: i % COLS.length});
    // the soft glow at the center, drawn once
    glow = mk(256, 256); const g = glow.getContext("2d"), rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, "rgba(160,140,255,.32)"); rg.addColorStop(.4, "rgba(60,196,214,.1)"); rg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  }
  function draw(dt){
    const Wp = warp; c.clearRect(0, 0, W, H); c.globalCompositeOperation = "lighter";
    const gr = maxR*.7; c.globalAlpha = Wp; c.drawImage(glow, cx - gr, cy - gr, gr*2, gr*2);
    for(const p of paths) p.length = 0;
    const sp = (.35 + Wp*2.2)*dt, gr2 = .6 + Wp*4.2, lk = 1.5 + Wp*9;
    for(const st of ws){
      const r0 = st.r; st.r += (24 + st.r*gr2)*sp;
      if(st.r > maxR){ st.r = 2 + Math.random()*40; st.a = Math.random()*6.283; continue; }
      const len = Math.min(st.r*.85, (st.r - r0)*lk), ca = Math.cos(st.a), sa = Math.sin(st.a), b = Math.min(NB - 1, (st.r/maxR*NB)|0);
      paths[(st.c*NB + b)*2 + st.s].push(cx + ca*(st.r - len), cy + sa*(st.r - len), cx + ca*st.r, cy + sa*st.r);
    }
    for(let col = 0; col < COLS.length; col++) for(let b = 0; b < NB; b++) for(let s = 0; s < 2; s++){
      const p = paths[(col*NB + b)*2 + s]; if(!p.length) continue; const f = (b + .5)/NB;
      c.globalAlpha = Math.min(1, f*2.4)*Wp; c.strokeStyle = COLS[col]; c.lineWidth = (s ? 1.45 : .8)*(.5 + f*1.8);
      c.beginPath(); for(let i = 0; i < p.length; i += 4){ c.moveTo(p[i], p[i+1]); c.lineTo(p[i+2], p[i+3]); } c.stroke();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
  }
  function frame(now){
    if(!run) return; const dt = Math.min(.05, (now - (last || now))/1000); last = now;
    warp += (target - warp)*Math.min(1, dt*(target > warp ? 1.7 : decay));
    if(target === 0 && warp < .03){ run = false; c.clearRect(0, 0, W, H); post({done: 1}); return; }
    draw(dt); tick(frame);
  }
  return m => {
    if(m.cv) init(m);
    if(m.target != null){ target = m.target; if(m.decay) decay = m.decay; if(!run && c){ run = true; last = 0; tick(frame); } }
    if(m.stop){ run = false; }
  };
}
const HYPER = {el: null, w: null, fn: null, on: false, cx: 0, cy: 0,
  start(target, at){
    if(this.el){ this.set(target); return; }
    if(!document.body) return;
    const W = innerWidth, H0 = innerHeight, H = Math.max(H0, screen && screen.height ? Math.min(screen.height, H0 + 160) : H0), dpr = Math.min(window.devicePixelRatio || 1, W < 700 ? 1.25 : 1.5);
    this.cx = at ? at.x : W/2; this.cy = at ? at.y : H0/2;
    const cv = document.createElement("canvas"); cv.id = "ffuhs"; cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = `width:${W}px;height:${H}px`;
    document.body.insertBefore(cv, document.body.firstChild); this.el = cv; this.on = true;
    const done = () => this.drop(), msg = {W, H, cx: this.cx, cy: this.cy, dpr, target};
    try{
      if(!cv.transferControlToOffscreen || typeof Worker !== "function" || typeof OffscreenCanvas !== "function") throw 0;
      const src = `const h=(${HYPER_CORE.toString()})(m=>postMessage(m),(w,h)=>new OffscreenCanvas(w,h));onmessage=e=>h(e.data);`;
      const url = URL.createObjectURL(new Blob([src], {type: "text/javascript"}));
      const w = new Worker(url); URL.revokeObjectURL(url);
      const off = cv.transferControlToOffscreen(); msg.cv = off;
      w.onmessage = e => { if(e.data && e.data.done) done(); };
      w.onerror = () => { try{ w.terminate(); }catch(_){ } };
      w.postMessage(msg, [off]); this.w = w; return;
    }catch(_){ }
    // no worker canvas here: the same drawing on the page's own thread
    if(this.w){ try{ this.w.terminate(); }catch(_){ } this.w = null; }
    msg.cv = cv; this.fn = HYPER_CORE(m => { if(m.done) setTimeout(done, 0); }, (w, h) => Object.assign(document.createElement("canvas"), {width: w, height: h}));
    this.fn(msg);
  },
  set(target, decay){ const m = {target, decay}; if(this.w) this.w.postMessage(m); else if(this.fn) this.fn(m); },
  drop(){ this.on = false; if(this.w){ try{ this.w.terminate(); }catch(_){ } this.w = null; } if(this.fn){ this.fn({stop: 1}); this.fn = null; } if(this.el){ this.el.remove(); this.el = null; } }};
// Dec 22 (user: on the website the ball isn't centered in the jump or where it comes to rest; phones are right): on a wide screen
// the Home ball doesn't sit at the screen's center (the rail and the side column move it), so there the jump is centered on the
// ball's own seat instead, and the ball grows in place on the vanishing point. The seat is measured on every arrival and kept per
// window size, so the next open can start the jump on it before the page is built; with no saved seat the jump waits for the page.
// Phones keep the screen's center (the ball flies from it into its seat), which the user called perfect.
const HSEAT = {
  wide(){ return innerWidth >= 900 && !COARSE; },
  key(){ return innerWidth + "x" + innerHeight; },
  get(){ if(!this.wide()) return null; const s = store.get("hyperSeat", null); return s && s.k === this.key() ? s : null; },
  measure(){ const seat = document.querySelector(".hh3 .ohorb"); if(!seat) return null; const r = seat.getBoundingClientRect(); if(!r.width) return null;
    return {x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height*.47)}; },
  save(m){ if(this.wide() && m && scrollY < 4) store.set("hyperSeat", {k: this.key(), x: m.x, y: m.y}); }
};
// while HYPER runs, the old starfield streaks stay off (they slid their center around); the starfield's meteors carry on
{ const _d = SPACE.draw; SPACE.draw = function(){ if(HYPER.on){ this.warpTarget = 0; this.warp = 0; } return _d.apply(this, arguments); }; }
// safety: never leave the deck hidden if something goes sideways
setInterval(() => { const b = document.body; if(b.classList.contains("ffuhyper") && performance.now() > INTRO.hyperUntil + 9000 + (INTRO.pending ? 0 : -5000)){ INTRO.pending = false; b.classList.remove("ffuhyper", "ffuqwait"); HYPER.set(0, 2); } }, 1000);
// coming back (Dec 11): an account that is already signed in skips the login screen, so it never played the arrival. Every fresh open
// now makes a short jump and docks too. With Reduce Motion on, the deck and the ball simply fade in instead.
INTRO.soft = false;
{ const _st = startup; startup = function(){
    if(S.username && store.get("introFx", "on") !== "off"){
      if(INTRO.on()){ const now = performance.now(); INTRO.pending = true; INTRO.quick = true; INTRO.hyperUntil = now + INTRO.QJUMP; INTRO.until = INTRO.hyperUntil + INTRO.len();
        document.body.classList.add("ffuhyper", "ffuqwait");
        // wide screens: start on the saved seat, or wait for the page so the jump can be centered on the ball
        // Dec 23 (user's phone recording: about a second of dim, slow stars before the jump): the jump starts right away and the page is
        // built behind it (the streaks run in their own thread, so the build can't stall them); it lands once both are done
        INTRO.jumpAt = now;
        if(!HSEAT.wide()) HYPER.start(1); else { const at = HSEAT.get(); if(at) HYPER.start(1, at); else INTRO.jumpAt = 0; } }
      else INTRO.soft = true;
    }
    // the streaks are on screen first, then the page starts its heavy work (two frames)
    if(INTRO.quick && INTRO.pending && HYPER.el){ const a = arguments; let went = false; const go = () => { if(!went){ went = true; _st.apply(this, a); } }; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 0))); setTimeout(go, 120); return; }
    return _st.apply(this, arguments); }; }
{ const _w2 = warpIn; warpIn = function(){ if(reduceMotion() && store.get("introFx", "on") !== "off") INTRO.soft = true; return _w2.apply(this, arguments); }; }
{ const _r2 = render; render = function(){ const r = _r2.apply(this, arguments);
    if(INTRO.soft && S.results.length && !S.warping){ INTRO.soft = false; const b = document.body; b.classList.add("ffusoft"); setTimeout(() => b.classList.remove("ffusoft"), 1700); }
    return r; }; }
// heavy work waits for the entrance to settle
{ const _lw = lgWork; lgWork = function(){ if(INTRO.later(lgWork)) return; return _lw.apply(this, arguments); }; }
// waits out the intro, then resolves when Blueprints are really built (callers await it: resolving early left the season sim empty)
{ const _lb = loadBlueprints; loadBlueprints = function(){ if(INTRO.busy()){ const a = arguments; return new Promise(res => { if(!INTRO.later(() => res(loadBlueprints.apply(this, a)))) res(loadBlueprints.apply(this, a)); }); } return _lb.apply(this, arguments); }; }

/* ---------- hyperdrive (Dec 11): while the leagues load, nothing but stars streaking past ----------
   No ball and no counter here: the ball arrives at the end and docks on Home. One quiet line at the bottom and a hairline
   that fills as the leagues come in. */
const CINE = {caps:["Hyperdrive engaged", "Plotting your course", "Aligning your orbits", "On approach"], i:0, t:0};
viewLoading = function(){
  clearInterval(CINE.t); CINE.i = 0;
  CINE.t = setInterval(() => { const c = $("cineCap"); if(!c){ clearInterval(CINE.t); return; } CINE.i = Math.min(CINE.i + 1, CINE.caps.length - 1); if(c.textContent === CINE.caps[CINE.i]) return; c.classList.remove("in"); void c.offsetWidth; c.textContent = CINE.caps[CINE.i]; c.classList.add("in"); }, 1800);
  return `<section class="connect scan cine hyper" aria-label="Loading your leagues"><div class="cinefoot"><p class="cinecap in" id="cineCap" role="status">${CINE.caps[0]}</p><i class="cinetrace"><i id="cineP"></i></i></div></section>`;
};
{ const _rs = renderStatus; renderStatus = function(){ const r = _rs.apply(this, arguments); const p = $("cineP"); if(p) p.style.transform = `scaleX(${(S.progress || 0).toFixed(3)})`; return r; }; }

/* Behind the jump's stars (Jan 1, Elijah's iPhone: slow to load and not smooth): the football and the little marks are hidden there and the sky only just shows,
   yet all of them were redrawn on every frame while the phone was trying to build Home. They tick over slowly now until the landing. Nothing looks different. */
INTRO.hid = function(){ return document.body.classList.contains("ffuhyper") && !S.warping && (this.quick || S.results.length > 0); };
{ const _f = ORB.frame; let at = 0; ORB.frame = function(now){ if(INTRO.hid()){ if(now - at < 140){ this.last = now; if(!ORB_CLASSIC) ORB2_NEB.warm(105); /* its gas still gets built: the landing waits for it */ return; } at = now; } return _f.apply(this, arguments); }; }
{ const _l = MARKS.loop; let at = 0; MARKS.loop = function(now){ if(INTRO.hid()){ if(now - at < 140){ this.last = now; requestAnimationFrame(t => this.loop(t)); return; } at = now; } return _l.call(this, now); }; }
{ const _d = SPACE.draw; let at = 0; SPACE.draw = function(){ if(INTRO.hid()){ const n = performance.now(); if(n - at < 70) return; at = n; } return _d.apply(this, arguments); }; }
