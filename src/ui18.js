/* =====================================================================
   Feel (Nov 29, 2026): small motion and touch feedback that make the app feel alive, using only
   transforms and opacity so it stays cheap on phones. Every tap already gets a press, a ring and a
   light haptic (ui2.js); this adds:
   - success and error haptics on outcomes (a lineup confirmed, a player marked out, a copy, an offer)
   - pull to refresh on phones, with the FFU mark spinning in
   - numbers that roll to their new value (trade totals) instead of jumping
   - players popping into a trade side; sheet lists building in one by one
   - screen changes that crossfade (old screen fades back, the new one builds in) and Back that
     returns to where you were scrolled
   Everything respects Reduce Motion.
   ===================================================================== */
const hapticPattern = (() => {
  const tap = () => { try{ haptic(); }catch(e){} };
  return kind => {
    if(navigator.vibrate){ try{ navigator.vibrate(kind === "err" ? [14, 50, 14, 50, 14] : [10, 45, 16]); }catch(e){} return; }
    tap(); setTimeout(tap, kind === "err" ? 90 : 110); if(kind === "err") setTimeout(tap, 180);   // iOS: two (or three) switch ticks
  };
})();
const hapticOk = () => hapticPattern("ok"), hapticErr = () => hapticPattern("err");
// outcomes speak through toasts, so the toast decides the feel
{ const base = showToast;
  showToast = function(text){ base.apply(this, arguments); const t = String(text || "");
    if(/^✓|marked out|on for @|copied|sent|saved|is set in sleeper|lineups? set|connected/i.test(t)) hapticOk();
    else if(/couldn'?t|failed|error|expired|not allowed/i.test(t)) hapticErr(); }; }

/* ---------- numbers that roll ---------- */
const ROLL = new Map();
function rollNums(){
  if(reduceMotion()) { document.querySelectorAll("[data-roll]").forEach(el => ROLL.set(el.dataset.roll, el.textContent)); return; }
  document.querySelectorAll("[data-roll]").forEach(el => {
    const k = el.dataset.roll, now = el.textContent, was = ROLL.get(k); ROLL.set(k, now);
    const a = parseFloat(String(was || "").replace(/[^\d.-]/g, "")), b = parseFloat(now.replace(/[^\d.-]/g, ""));
    if(was == null || !isFinite(a) || !isFinite(b) || a === b) return;
    const t0 = performance.now(), dur = 420, fmt = v => Math.round(v).toLocaleString();
    el.classList.add("rolling");
    const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(a + (b - a) * e);
      if(p < 1) requestAnimationFrame(step); else { el.textContent = now; el.classList.remove("rolling"); } };
    requestAnimationFrame(step);
  });
}
{ const base = render; render = function(){ const r = base.apply(this, arguments); requestAnimationFrame(rollNums); return r; }; }
{ const base = renderCB; renderCB = function(){ const r = base.apply(this, arguments); requestAnimationFrame(rollNums); return r; }; }

/* ---------- a player pops into the trade side he was added to ---------- */
document.addEventListener("click", e => { const a = e.target.closest("[data-tradd]"); if(!a) return; const uid = a.dataset.tradd;
  requestAnimationFrame(() => requestAnimationFrame(() => { if(reduceMotion()) return; const c = [...document.querySelectorAll(".tchip[data-trrm]")].find(x => x.dataset.trrm.endsWith(":" + uid)); if(c) c.classList.add("pop"); })); }, true);

/* ---------- pull to refresh (touch screens) ---------- */
(() => {
  if(!matchMedia("(pointer:coarse)").matches) return;
  const ind = document.createElement("div"); ind.className = "ptr"; ind.setAttribute("aria-hidden", "true");
  ind.innerHTML = `<svg class="ffum" viewBox="0 0 120 120"><use href="#ffu-lite"/></svg>`;
  document.body.appendChild(ind);
  let y0 = null, armed = false, d = 0;
  const blocked = t => { const sh = $("sheet"), mn = $("menu"); if((sh && !sh.hidden) || (mn && !mn.hidden) || !S.results.length || S.loading || S.refreshing) return true;
    for(let n = t; n && n !== document.body; n = n.parentElement) if(n.scrollTop > 0) return true; return false; };
  const reset = () => { ind.classList.remove("on"); ind.style.transform = ""; ind.style.opacity = ""; armed = false; };
  addEventListener("touchstart", e => { y0 = (scrollY <= 0 && e.touches.length === 1 && !blocked(e.target)) ? e.touches[0].clientY : null; d = 0; }, {passive:true});
  // Dec 12: a 28px dead zone, so the small bounce at the top of a scroll doesn't slide the ball over the title
  addEventListener("touchmove", e => { if(y0 == null) return; const dy = e.touches[0].clientY - y0 - 28; if(dy <= 0){ reset(); return; }
    d = Math.min(120, dy * .5); ind.classList.add("on");
    ind.style.transform = `translate3d(-50%, ${d}px, 0) rotate(${d * 3}deg) scale(${.6 + Math.min(.4, d / 160)})`; ind.style.opacity = Math.min(1, d / 56);
    if(d >= 66 && !armed){ armed = true; haptic(); ind.classList.add("armed"); } else if(d < 66 && armed){ armed = false; ind.classList.remove("armed"); } }, {passive:true});
  addEventListener("touchend", () => { if(y0 == null) return; y0 = null;
    if(armed){ ind.classList.add("go"); const r = $("refresh"); if(r) r.click();
      setTimeout(() => { ind.classList.remove("go", "armed"); reset(); }, 1100); }
    else { ind.classList.remove("armed"); reset(); } }, {passive:true});
})();

/* ---------- screens crossfade; Back returns to where you were ---------- */
try{ history.scrollRestoration = "manual"; }catch(e){}
const SCROLL_AT = {};
{ const base = go;
  go = function(view, opts = {}){
    const prevKey = S.view + (S.view === "team" ? ":" + S.teamLid : "");
    SCROLL_AT[prevKey] = scrollY;
    const nextKey = view + (view === "team" ? ":" + (opts.lid || S.teamLid) : "");
    const run = () => { base(view, opts); if(opts.fromPop && SCROLL_AT[nextKey] != null && !opts.anchor){ const y = SCROLL_AT[nextKey]; scrollTo(0, y); requestAnimationFrame(() => scrollTo(0, y)); } };
    const can = nextKey !== prevKey && S.results.length && document.startViewTransition && !reduceMotion() && !S.vtGo && S.view !== "loading";
    if(!can) return run();
    const de = document.documentElement; de.classList.add("vt-nav"); de.classList.toggle("vt-back", !!opts.fromPop);
    S.vtGo = true;
    let vt; try{ vt = document.startViewTransition(() => { try{ run(); } finally{ S.vtGo = false; } }); }catch(e){ S.vtGo = false; de.classList.remove("vt-nav", "vt-back"); return run(); }
    vtQuiet(vt).finished.catch(() => {}).finally(() => de.classList.remove("vt-nav", "vt-back"));
  }; }

// sheet lists build in only when a sheet opens, not on every redraw inside it
{ const sh = $("sheet"); if(sh){ let t = 0; new MutationObserver(() => { if(sh.hidden){ sh.classList.remove("opening"); return; } if(sh.dataset.open === "1") return; sh.dataset.open = "1"; sh.classList.add("opening"); clearTimeout(t); t = setTimeout(() => sh.classList.remove("opening"), 700); })
  .observe(sh, {attributes:true, attributeFilter:["hidden"]});
  new MutationObserver(() => { if(sh.hidden) sh.dataset.open = ""; }).observe(sh, {attributes:true, attributeFilter:["hidden"]}); } }
