/* ---------- Arrival (Dec 10): login → warp jump → drift → the command center assembles → the title lands ----------
   Runs once after Launch. The warp and the drift come from the launch (warpIn) and the loading starfield; this adds
   the entrance: side panels glide in from opposite sides, the middle rises into place, then the title touches down
   on jet boosters. ?intro=off turns it off on this device, ?intro=on brings it back.
   Speed (Dec 10 pm): a returning account opens from its saved copy during the warp and refreshes from Sleeper once
   the entrance has settled; heavy background work (season sims, blueprints) waits until then so nothing stutters. */
const INTRO = {
  on(){ try{ const q = new URLSearchParams(location.search).get("intro"); if(q) store.set("introFx", q); }catch(_){ } return store.get("introFx", "on") !== "off" && !reduceMotion(); },
  pending: false, t: 0, until: 0, fastFirst: false, refresh: false,
  busy(){ return performance.now() < this.until; },
  later(fn){ const w = this.until - performance.now(); if(w <= 0) return false; setTimeout(fn, w + 80); return true; },
  play(){
    this.pending = false; const b = document.body; clearTimeout(this.t);
    this.until = performance.now() + 2300;
    b.classList.remove("ffuintro"); void b.offsetWidth;
    const holo = document.querySelector("#markBtn .holo");
    if(holo && !holo.querySelector(".ffujets")) holo.insertAdjacentHTML("beforeend", `<i class="ffujets" aria-hidden="true"><i></i><i></i><i class="ffushock"></i></i>`);
    b.classList.add("ffuintro");
    // the jump has already happened: let the streaks fall away fast so the full-screen starfield stops redrawing while panels move
    SPACE.warpTarget = 0; SPACE.warp = Math.min(SPACE.warp || 0, .08);
    this.t = setTimeout(() => { b.classList.remove("ffuintro", "ffuwarp"); document.querySelectorAll(".ffujets").forEach(j => j.remove()); }, 2400);
  }
};
// a returning account: open from the saved copy during the warp, then refresh quietly after the entrance
{ const _la = loadAll; loadAll = async function(week, opts){
    if(INTRO.fastFirst && week == null && !(opts && (opts.fast || opts.quiet))){
      INTRO.fastFirst = false;
      if(store.get("savedAt", 0)){
        const ok = await _la.call(this, null, {fast:true});
        if(ok && S.results.length){ const go = () => { if(!INTRO.later(go)) _la.call(this, S.week, {quiet:true}); }; setTimeout(go, 400); return ok; }
      }
    }
    return _la.apply(this, arguments);
  }; }
{ const _w = warpIn; warpIn = function(){ INTRO.pending = INTRO.on(); INTRO.fastFirst = true; if(INTRO.pending) document.body.classList.add("ffuwarp"); return _w.apply(this, arguments); }; }
{ const _r = render; render = function(){ const r = _r.apply(this, arguments);
    if(INTRO.pending && !S.warping && S.view === "home" && S.results.length){ INTRO.pending = false; INTRO.until = performance.now() + 2300; requestAnimationFrame(() => INTRO.play()); }
    return r; }; }
// heavy work waits for the entrance to settle
{ const _lw = lgWork; lgWork = function(){ if(INTRO.later(lgWork)) return; return _lw.apply(this, arguments); }; }
{ const _lb = loadBlueprints; loadBlueprints = function(){ if(INTRO.busy()){ const a = arguments; INTRO.later(() => loadBlueprints.apply(this, a)); return Promise.resolve(); } return _lb.apply(this, arguments); }; }
