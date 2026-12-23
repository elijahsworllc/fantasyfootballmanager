/* ---------- a clear runway (Dec 23): nothing redraws the page while the ball lands ----------
   Elijah: "site gets stuttery towards the end of the intro animation". Weather, news and projections arrive at their own pace, and each one
   redrew the whole page, often in the middle of the arrival. Now a background update that lands during the arrival is held and drawn once
   afterwards. Anything the person taps still draws right away. */
const LANDING = {
  live(){ const c = document.body.classList; return INTRO.busy() && (c.contains("ffuquick") || c.contains("ffuintro")); },
  tapped(){ return performance.now() - UIB.actAt < 400; }
};
{ const _r = render; let held = false;
  render = function(){
    if(LANDING.live() && !LANDING.tapped() && S.lastView === currentView() && S.results.length){
      if(!held) held = INTRO.later(() => { held = false; render(); });
      if(held) return;
    }
    return _r.apply(this, arguments);
  }; }
// the page's own entrance (main.flow) has been covered by the arrival's; left on, it would play again, a blink, the moment the arrival clears
{ const _p = INTRO.play; INTRO.play = function(){ const r = _p.apply(this, arguments); S.flowUntil = 0; $("main").classList.remove("flow"); return r; }; }
{ const _wx = wxApply; let held = false;
  wxApply = function(){ if(held) return; held = INTRO.later(() => { held = false; wxApply(); }); if(!held) return _wx.apply(this, arguments); }; }

/* the menu and the side column: a burst of background updates refreshes them once, in a quiet moment, instead of once per update.
   The first build, a change of screen and anything tapped still go straight through. */
{ const _cs = ccSync; let wait = false, view = "";
  ccSync = function(){
    const side = $("ccside"), v = currentView(), ready = !!S.results.length && !["connect", "loading"].includes(v);
    if(!side || !side.childElementCount || v !== view || ready !== document.body.classList.contains("cc-ready") || LANDING.tapped()){ view = v; return _cs(); }
    if(wait) return; wait = true;
    const go = () => { wait = false; try{ _cs(); }catch(e){ console.warn(e); } };
    if(!INTRO.later(go)) uiIdle().then(() => window.requestIdleCallback ? requestIdleCallback(go, {timeout: 500}) : setTimeout(go, 120));
  }; }
