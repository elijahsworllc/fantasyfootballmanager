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
  // (QHS) that the GPU scales and fades, so nothing the app does can stall it, and it only starts once the page is built behind
  // it. The story reads in three beats: the jump (0.95 s, speeding up), the drop out (the streaks fly past and a soft flash
  // fades behind the ball), then the ball arrives and the page settles around it (~1.5 s). About 2.5 s from the page being ready.
  quick: false, QJUMP: 950, QLEN: 1500, len(){ return this.quick ? this.QLEN : this.LEN; },
  busy(){ return performance.now() < this.until; },
  later(fn){ const w = this.until - performance.now(); if(w <= 0) return false; setTimeout(fn, w + 80); return true; },
  // Dec 11: hyperdrive, then the live ball glides in from the vanishing point and docks in its place; the deck assembles around it
  play(){
    this.pending = false; const b = document.body; clearTimeout(this.t);
    if(this.quick){ this.quick = false; this.until = performance.now() + this.QLEN;
      b.classList.remove("ffuintro", "ffuqwait"); void b.offsetWidth; b.classList.add("ffuquick"); b.classList.remove("ffuhyper");
      QHS.out(); SPACE.warpTarget = 0;
      if(typeof heroCount === "function") setTimeout(heroCount, 450);
      this.t = setTimeout(() => { b.classList.remove("ffuquick", "ffuwarp"); QHS.drop(); }, this.QLEN + 200); return; }
    this.until = performance.now() + this.LEN;
    b.classList.remove("ffuintro"); void b.offsetWidth;
    const holo = document.querySelector("#markBtn .holo");
    if(holo && !holo.querySelector(".ffujets")) holo.insertAdjacentHTML("beforeend", `<i class="ffujets" aria-hidden="true"><i></i><i></i><i class="ffushock"></i></i>`);
    // Dec 11 (docking): the stars slow as you drop out of hyperspace, the ball makes a slow, steady approach from the exact center of
    // the screen and seats with a soft capture pulse, the space behind it fades up, and the panels dock around it. The offsets put the ball's own center (47% down its canvas) on the screen's center.
    const hero = document.querySelector(".hh3"), seat = hero && hero.querySelector(".ohorb");
    if(seat){ const r = seat.getBoundingClientRect();
      hero.style.setProperty("--dkx", Math.round(innerWidth/2 - (r.left + r.width/2)) + "px");
      hero.style.setProperty("--dky", Math.round(innerHeight/2 - (r.top + r.height*.47)) + "px");
      if(!seat.querySelector(".ffulock")) seat.insertAdjacentHTML("beforeend", `<i class="ffulock" aria-hidden="true"></i><i class="ffubloom" aria-hidden="true"></i>`);
      // the HUD's draw-in (body.ffuintro rules in intro.css) is timed to lock on after the ball seats; the readouts count up then
      if(typeof heroCount === "function") setTimeout(heroCount, 2800); }
    // the sky starts dim and comes up as the ball arrives; the veil sits under the streak layer so the stars stay bright
    if(!$("ffuveil")){ const sp = $("space"); if(sp) sp.insertAdjacentHTML("beforebegin", `<i id="ffuveil" aria-hidden="true"></i>`); }
    b.classList.add("ffuintro"); b.classList.remove("ffuhyper");
    // drop out of hyperspace with the ball: the streaks keep running and slow down over the same second and a half the ball flies in
    SPACE.warpTarget = 0; SPACE.decay = 1.5;
    setTimeout(() => { SPACE.decay = 0; }, 3200);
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
    if(INTRO.pending){ const now = performance.now(); INTRO.hyperUntil = now + 2700; INTRO.until = INTRO.hyperUntil + INTRO.LEN; document.body.classList.add("ffuwarp", "ffuhyper"); }
    return _w.apply(this, arguments); }; }
{ const _r = render; render = function(){ const r = _r.apply(this, arguments);
    // full hyperdrive the whole time the leagues load (the base render eases it to a cruise)
    if(!INTRO.quick && ((INTRO.pending && document.querySelector("#main .cine")) || document.body.classList.contains("ffuhyper"))) SPACE.warpTarget = 1;
    // any screen, not only Home: an open straight into another screen (a ?go= link, or the screen you left) used to sit
    // behind the stars until the safety below cleared it (Dec 18). Off Home there's no ball to dock; the deck just lands.
    if(INTRO.pending && !S.warping && S.results.length){ INTRO.pending = false;
      // the jump always lasts long enough to feel; a fast account waits behind the stars (hidden by ffuhyper) until then
      if(INTRO.quick){ INTRO.hyperUntil = performance.now() + INTRO.QJUMP; INTRO.until = INTRO.hyperUntil + INTRO.QLEN;
        // two frames so the page built behind the stars is painted before the jump starts (its first frame is then free)
        requestAnimationFrame(() => requestAnimationFrame(() => { QHS.go(); setTimeout(() => INTRO.play(), INTRO.QJUMP); })); return r; }
      const w = Math.max(0, INTRO.hyperUntil - performance.now()); INTRO.until = performance.now() + w + INTRO.len();
      setTimeout(() => requestAnimationFrame(() => INTRO.play()), w); }
    return r; }; }
// the jump's streaks: drawn once into a canvas, then only scaled and faded by CSS (the GPU), so a busy main thread can't stall them
const QHS = {el: null,
  make(){ if(this.el || !document.body) return; const W = innerWidth, H = innerHeight, D = Math.ceil(Math.hypot(W, H)), k = Math.min(1.25, window.devicePixelRatio || 1);
    const box = document.createElement("div"); box.id = "ffuhs"; box.className = "wait"; box.setAttribute("aria-hidden", "true"); box.style.setProperty("--hs", D + "px");
    const cv = document.createElement("canvas"); cv.width = cv.height = Math.round(D*k); box.appendChild(cv); box.insertAdjacentHTML("beforeend", `<i class="g"></i>`);
    try{ const c = cv.getContext("2d"), S = cv.width, m = S/2, cols = ["255,255,255", "201,184,255", "143,234,245", "185,166,255", "255,255,255"];
      c.globalCompositeOperation = "lighter"; c.lineCap = "round";
      for(let i = 0; i < 240; i++){ const a = Math.random()*6.2832, r0 = S*(.03 + Math.pow(Math.random(), 1.6)*.36), len = S*(.04 + Math.random()*.16)*(.4 + r0/S*2.2),
          ca = Math.cos(a), sa = Math.sin(a), x0 = m + ca*r0, y0 = m + sa*r0, x1 = m + ca*(r0 + len), y1 = m + sa*(r0 + len), col = cols[i % cols.length];
        const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${(.45 + Math.random()*.5).toFixed(2)})`);
        c.strokeStyle = g; c.lineWidth = (.6 + Math.random()*1.4)*k*(.6 + r0/S*1.6); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); } }catch(e){}
    document.body.insertBefore(box, document.body.firstChild); this.el = box; },
  go(){ const e = this.el; if(!e) return; e.className = ""; void e.offsetWidth; e.className = "go"; },
  out(){ const e = this.el; if(!e) return; e.className = "out"; },
  drop(){ if(this.el){ this.el.remove(); this.el = null; } }};
// safety: never leave the deck hidden if something goes sideways
setInterval(() => { const b = document.body; if(b.classList.contains("ffuhyper") && performance.now() > INTRO.hyperUntil + 9000 + (INTRO.pending ? 0 : -5000)){ INTRO.pending = false; b.classList.remove("ffuhyper", "ffuqwait"); QHS.drop(); } }, 1000);
// coming back (Dec 11): an account that is already signed in skips the login screen, so it never played the arrival. Every fresh open
// now makes a short jump and docks too. With Reduce Motion on, the deck and the ball simply fade in instead.
INTRO.soft = false;
{ const _st = startup; startup = function(){
    if(S.username && store.get("introFx", "on") !== "off"){
      if(INTRO.on()){ const now = performance.now(); INTRO.pending = true; INTRO.quick = true; INTRO.hyperUntil = now + INTRO.QJUMP; INTRO.until = INTRO.hyperUntil + INTRO.len();
        document.body.classList.add("ffuhyper", "ffuqwait"); QHS.make(); }
      else INTRO.soft = true;
    }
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
