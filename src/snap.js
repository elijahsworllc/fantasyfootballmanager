/* The Snap: the film plays over the real sign-in page and hands over to it. The page underneath is live the whole time. */
{
  const $i = id => document.getElementById(id), box = $i("snap"), v = $i("snapv"), hold = $i("snapm"), skip = $i("snapskip"), re = $i("snapre"), snd = $i("snapsound");
  // the film's own geometry, in its 1920x1080 picture: where its ball ends up, and how big it is there
  const FX = 960, FY = 408.75, FR = 157.5, PULSE = 27.70, clamp = x => Math.max(0, Math.min(1, x)), ease = (t, a, b) => { const x = clamp((t - a)/(b - a)); return x*x*x*(x*(6*x - 15) + 10); };
  let run = 0, over = SNAPON;
  // the ball sleeps under the film until it is needed, so the film never stutters
  const awake = (T = 22.0) => over ? v.currentTime > T : true, _f = ORB.frame, _s = SPACE.draw;
  ORB.frame = function(now){ if(!awake()){ this.last = now; return; } return _f.apply(this, arguments); };
  SPACE.draw = function(){ if(!awake(21.5)) return; return _s.apply(this, arguments); };
  // get the ball ready while the opening screen waits: build its gas in the background, then draw the page once, unseen
  let warmed; const ready = new Promise(r => warmed = r);
  const warm = () => { let n = 0; const x = document.createElement("canvas").getContext("2d"), id = setInterval(() => { if(!over || v.currentTime > 9 || ++n > 400){ warmed(); return clearInterval(id); } const N = ORB2_NEB; N.paint(x, 8, 8, seat()?.R || 105, [1,0,0,0,1,0,0,0,1], [0,0,0], 40, 1, 1, null, .016);
    if(N.ok === false || N.layer >= N.NZ){ clearInterval(id); if(v.currentTime < .1 || v.paused){ pose(23); try{ _f.call(ORB, performance.now()); _s.call(SPACE); _f.call(ORB, performance.now()); }catch(e){ } } requestAnimationFrame(() => requestAnimationFrame(warmed)); } }, 40); };
  const seat = () => { const c = $i("orb"); if(!c) return null; const b = c.getBoundingClientRect(); return b.width ? {x: b.left + b.width/2, y: b.top + b.height*.47, R: Math.min(b.width, b.height)*.235} : null; };
  // the page's own entrance was covered by the film. Left on, it played again, a blink, the moment the page was let go
  const live = on => { const m = document.getElementById("main"); if(m){ m.inert = !on; if(on){ S.flowUntil = 0; m.classList.remove("flow"); } } document.body.classList.toggle("snapping", !on); re.hidden = !on; };
  const pose = T => { T = T || v.currentTime; ORB.raw = 1; ORB.phase = 1; ORB.fy = 0; ORB.pulse = 0; ORB.t = 40 + (T - 28)*.6; ORB.rot = .92 + (T - 28)*.108; ORB.vel = .0018; ORB.tilt = -.28; ORB.tv = 0; };
  function place(t){
    const w = box.clientWidth || innerWidth, h = box.clientHeight || innerHeight, cover = Math.max(w/1920, h/1080), s = seat() || {x: w/2, y: h*.378, R: 105*h/720}, wide = snapFit();
    // fills the window through the story, then settles, in the same breath as the camera's own pull-back, exactly onto the live ball
    const e = ease(t, 23, wide ? 27.2 : 26.6), k = Math.exp(Math.log(cover)*(1 - e) + Math.log(s.R/FR)*e);
    const x0 = w/2 + (FX - 960)*cover, y0 = h/2 + (FY - 540)*cover, bx = x0 + (s.x - x0)*e, by = y0 + (s.y - y0)*e;
    // Jan 1 (Elijah: a stutter and an adjustment at the hand-over): the soft edge used to be a mask redrawn at full size on every frame, which a
    // phone draws on its processor. Now it is painted once on a small frame around the film, and the graphics chip only moves and scales it.
    const X = bx - FX*k, Y = by - FY*k, edge = t <= 22.3 || (wide && w/h <= 1.79 && w/h >= 1.76) ? "" : wide ? "edge" : "ball";
    let m = 1, mx = 0, my = 0;
    // a phone keeps only the ball, since the page is laid out differently there. The circle is inside the picture's bottom edge before that edge
    // can come into view, and inside the film's own title and words before they form
    if(edge === "ball"){ const r = 1400*Math.pow(668/1400, ease(t, 22.6, 23.8))*Math.pow(295/668, ease(t, 24, 26.3)); m = r*k/200; mx = bx - 200*m; my = by - 200*m; }
    else if(edge){ const z = 1.163 - .163*ease(t, 23, 26); m = 2*k*z; mx = X + 960*k - 480*m; my = Y + 540*k - 270*m; }
    if(hold.className !== edge) hold.className = edge;
    hold.style.transform = edge ? `translate(${mx.toFixed(2)}px,${my.toFixed(2)}px) scale(${m.toFixed(5)})` : "none";
    v.style.transform = `translate(${((X - mx)/m).toFixed(3)}px,${((Y - my)/m).toFixed(3)}px) scale(${(k/m).toFixed(6)})`;
    return wide;
  }
  function pageIn(t, wide){
    const c = document.querySelector(".connect.hero1"); if(!c) return;
    // phones: the words arrive with the live page, then the same pulse lights them
    for(const el of c.children) if(!el.classList.contains("orbwrap")) el.style.opacity = wide || t >= PULSE + .5 ? "" : (.55*ease(t, 26.0, 27.3) + .45*ease(t, PULSE, PULSE + .5)).toFixed(3);
  }
  function finish(){ if(!over) return; over = false; setTimeout(() => { if(!over) ORB2_Q.hold = false; }, 1500); cancelAnimationFrame(run); box.classList.add("done"); v.pause(); const c = document.querySelector(".connect.hero1"); if(c) for(const el of c.children) el.style.opacity = ""; live(true); try{ localStorage.setItem("ffuSnapSeen", "1"); }catch(_){ } }
  function frame(){
    if(!over) return; run = requestAnimationFrame(frame); const t = v.currentTime, wide = place(t);
    box.classList.toggle("clear", t > 22.3);
    if(t > 21.4 && t < PULSE + .06) pose();   // the live ball keeps the film's own clock until it takes over
    pageIn(t, wide); ORB2_Q.hold = t > PULSE - .5;   // the ball keeps its sharpness while the film fades off it
    if(!skipping) v.style.opacity = Math.min(.998, 1 - ease(t, PULSE + .06, PULSE + 1.3)).toFixed(3);   // blended a touch early, so the browser never changes gear in the middle of the film
    if(t > PULSE + .2) box.classList.add("out");
    if(t > PULSE + 1.2){ live(true); box.style.pointerEvents = "none"; }
    if(v.ended || t > 29.9) return finish();
    if(!document.querySelector(".connect.hero1")) return leave();   // the page moved on by itself (an account signed in)
    // a connection too slow for the film: don't hold anyone in the dark, go to the page
    const n = performance.now(); if(t !== lt || held || stuck || document.hidden){ lt = t; ln = n; } else if(n - ln > 7000) leave();
  }
  let skipping = false, lt = -1, ln = 0;
  function leave(){ if(skipping || !over) return; skipping = true; SNAPLINE.stop(); box.classList.add("out", "clear"); pose(28);
    const c = document.querySelector(".connect.hero1"); if(c) for(const el of c.children) el.style.opacity = "";
    const t0 = performance.now(), v0 = v.volume; box.style.transition = "opacity .7s ease"; box.style.opacity = "0"; over = true; cancelAnimationFrame(run);
    const _aw = () => { const k = clamp((performance.now() - t0)/650); try{ v.volume = v0*(1 - k); }catch(_){ } if(k < 1) requestAnimationFrame(_aw); else { finish(); } }; v.currentTime > 23 || (ORB.frame = _f, SPACE.draw = _s); _aw(); }
  // It starts by itself. Browsers only allow sound without a click on sites they already trust, so try it, and otherwise play silent until the first tap or key anywhere.
  let held = false, loud = false, stuck = false;
  const quiet = () => { loud = false; v.muted = true; snd.hidden = false; };
  const roll = () => { held = false; if(!over || skipping) return; const p = v.play(); if(p && p.catch) p.catch(x => { if(x.name === "AbortError" || !over || skipping) return;
    if(!v.muted){ quiet(); roll(); } else { stuck = true; box.classList.add("need"); } }); };   // a phone saving power can refuse even a silent film: then a light waits for one tap
  function hear(e){ if(!over || skipping || (e.key && (e.key === "Escape" || e.key === "Tab")) || (e.target.closest && e.target.closest("#snapskip"))) return;
    if(loud && !stuck) return; loud = true; snd.hidden = true; v.muted = false;
    if(stuck){ stuck = false; box.classList.remove("need"); return roll(); }
    if(held){ const p = v.play(); if(p && p.then) p.then(() => { if(held){ v.pause(); v.currentTime = 0; } }, x => { if(x.name !== "AbortError") quiet(); }); return; }
    if(v.paused) roll(); const t0 = performance.now(), up = () => { if(skipping || !over) return; const k = clamp((performance.now() - t0)/900); try{ v.volume = k; }catch(_){ } if(k < 1) requestAnimationFrame(up); }; up(); }   // the score swells in, never snaps on
  for(const n of ["pointerup", "touchend", "click", "keydown"]) addEventListener(n, hear, {capture: true, passive: true});
  function begin(words){ v.volume = 1; v.currentTime = 0; stuck = false; box.classList.remove("need");
    if(!words){ loud = true; v.muted = false; snd.hidden = true; return roll(); }
    held = true; loud = false; v.muted = false; const p = v.play(); if(p && p.then) p.then(() => { loud = true; snd.hidden = true; if(held){ v.pause(); v.currentTime = 0; } }, x => { if(!loud && x.name !== "AbortError") quiet(); });
    // the first words wait, in the dark, until the page has finished its heavy lifting
    Promise.race([ready, new Promise(r => setTimeout(r, 4000))]).then(() => { if(over && !skipping && held) SNAPLINE.go(() => { v.currentTime = 0; roll(); }); }); }
  function reset(auto){ over = true; lt = -1; skipping = false; box.className = ""; SNAPLINE.reset(!auto); box.style.cssText = ""; v.style.opacity = "1"; try{ v.currentTime = 0; v.volume = 1; }catch(_){ }
    ORB.frame = function(now){ if(!awake()){ this.last = now; return; } return _f.apply(this, arguments); }; SPACE.draw = function(){ if(!awake(21.5)) return; return _s.apply(this, arguments); }; live(false); cancelAnimationFrame(run); frame(); begin(!auto); }
  skip.addEventListener("click", leave); re.addEventListener("click", () => { if(!v.getAttribute("src")) v.src = "the-snap.mp4"; document.documentElement.classList.add("snapon"); reset(true); });
  v.addEventListener("error", () => { if(over) leave(); });
  addEventListener("keydown", e => { if(over && e.key === "Escape") leave(); });
  let wk = 0; addEventListener("pointermove", () => { if(!over) return; box.classList.add("wake"); clearTimeout(wk); wk = setTimeout(() => box.classList.remove("wake"), 1800); }, {passive: true});
  addEventListener("resize", () => { snapFit(); if(!document.querySelector(".hero1")) return; const c = $i("orb"); if(c){ const z = welcomeOrbSize(); c.style.width = c.style.height = z + "px"; } });
  window.SNAPT = {place, pose, v, finish, frame, reset, leave, seat, set over(x){ over = x; }};
  window.SNAPUP = true;
  if(SNAPON && document.querySelector(".connect.hero1")){ reset(false); setTimeout(warm, 60); } else { over = false; box.classList.add("done"); re.hidden = matchMedia("(prefers-reduced-motion:reduce)").matches; }
}
