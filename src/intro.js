/* ---------- Arrival (Dec 10): login → warp jump → drift → the command center assembles → the title lands ----------
   Runs once after Launch. The warp and the drift come from the launch (warpIn) and the loading starfield; this adds
   the entrance: side panels glide in from opposite sides, the middle rises into place, then the title touches down
   on jet boosters. ?intro=off turns it off on this device, ?intro=on brings it back. */
const INTRO = {
  on(){ try{ const q = new URLSearchParams(location.search).get("intro"); if(q) store.set("introFx", q); }catch(_){ } return store.get("introFx", "on") !== "off" && !reduceMotion(); },
  pending: false, t: 0,
  play(){
    this.pending = false; const b = document.body; clearTimeout(this.t);
    b.classList.remove("ffuintro"); void b.offsetWidth;
    const holo = document.querySelector("#markBtn .holo");
    if(holo && !holo.querySelector(".ffujets")) holo.insertAdjacentHTML("beforeend", `<i class="ffujets" aria-hidden="true"><i></i><i></i><i class="ffushock"></i></i>`);
    b.classList.add("ffuintro");
    SPACE.warpTarget = .5; setTimeout(() => { if(!S.warping) SPACE.warpTarget = 0; }, 420);   // the last of the jump, easing to a drift
    this.t = setTimeout(() => { b.classList.remove("ffuintro", "ffuwarp"); document.querySelectorAll(".ffujets").forEach(j => j.remove()); }, 3600);
  }
};
{ const _w = warpIn; warpIn = function(){ INTRO.pending = INTRO.on(); if(INTRO.pending) document.body.classList.add("ffuwarp"); return _w.apply(this, arguments); }; }
{ const _r = render; render = function(){ const r = _r.apply(this, arguments);
    if(INTRO.pending && !S.warping && S.view === "home" && S.results.length) requestAnimationFrame(() => INTRO.play());
    return r; }; }
