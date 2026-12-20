/* ---------- Dec 16: background renders wait for the finger (loads last, so it wraps every other render step) ----------
   A screen update that comes from background work (sims finishing, a league's details, a data refresh) while you are
   dragging or the page is still gliding is held until the scroll settles, then drawn once. Taps, typing and the back
   gesture still render right away. */
{ const _r = render; let pend = false, seq = 0;
  render = function(){
    if(performance.now() - UIB.actAt > 400 && uiBusy()){
      if(!pend){ pend = true; const at = seq; uiIdle().then(() => { pend = false; if(seq === at) render(); }); }
      return;
    }
    seq++;
    return _r.apply(this, arguments);
  }; }

/* the Blueprints and season sims wait for the opening refresh from Sleeper (see startup), so they are built once, on fresh data */
// deferred, not skipped: the promise resolves when the real load is done (callers await it)
{ const _lb = loadBlueprints; loadBlueprints = function(){ if(S.refreshWait){ const a = arguments; return new Promise(res => setTimeout(() => res(loadBlueprints.apply(this, a)), 250)); } return _lb.apply(this, arguments); }; }
{ const _ld = loadDirection; loadDirection = function(){ if(S.refreshWait){ const a = arguments; return new Promise(res => setTimeout(() => res(loadDirection.apply(this, a)), 250)); } return _ld.apply(this, arguments); }; }

/* Dec 20 speed pass: the small live marks (the ask-bar ball and the dock button) hold still while a finger moves the page or it
   glides, like the sky and the hero ball (scrollingNow), and pick up where they were the moment it stops */
if(typeof MARKS !== "undefined" && MARKS.loop){ const _ml = MARKS.loop;
  MARKS.loop = function(now){ if(scrollingNow()){ this.last = now; requestAnimationFrame(t => this.loop(t)); return; } return _ml.call(this, now); }; }
