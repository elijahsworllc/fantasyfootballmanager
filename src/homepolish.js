/* =====================================================================
   Home polish (Dec 8, 2026), from Elijah's phone review of the live Home:
   - Your leagues moves to the top of the stack, right under the headline.
   - Go-to tiles: no status lines under them, titles on one line, Start/Sit says "Decide with confidence".
   - Games today leaves Home (the ticker and the Lineups tools still cover kickoffs).
   - The HIGH PRIORITY pill is gone (round 1); the ticker stays.
   - One logo in the header: the ask bar's crystal ball. The banner keeps the wordmark.
   - Buttons answer the finger the moment it lands: a glow blooms from the touch point,
     the button lights up, and it springs back. The glow is not motion, so it also shows
     when the phone asks for reduced motion.
   ===================================================================== */
{ const t = GOTOOLS.find(x => x.id === "start"); if(t) t.sub = "Decide with confidence"; }
{ const _gt = goTilesHTML; goTilesHTML = function(){ return _gt.apply(this, arguments).replace(/<em>[\s\S]*?<\/em>/g, ""); }; }

{ const _td = todayHTML; todayHTML = function(){ return S.view === "home" ? "" : _td.apply(this, arguments); }; }

// leagues first: lift the panel out of wherever the Week Path put it and set it under the headline
let HP_LG = "";
{ const _lh = leaguesHTML; leaguesHTML = function(){ return HP_LG = _lh.apply(this, arguments); }; }
{ const _vh = viewHome; viewHome = function(){
    HP_LG = ""; let h = _vh.apply(this, arguments);
    const L = HP_LG, i = L ? h.indexOf(L) : -1, at = h.indexOf("</h1></section>");
    if(i < 0 || at < 0 || i < at) return h;
    h = h.slice(0, i) + h.slice(i + L.length);
    return h.slice(0, at + 15) + L + h.slice(at + 15);
  }; }

// the red pill is gone; the banner's alert tint goes with it
{ const _hs = headerStatus; headerStatus = function(){ const r = _hs.apply(this, arguments); const el = $("hstat"), top = $("top");
    if(el && el.firstChild) el.textContent = ""; if(top) top.classList.remove("alert"); return r; }; }

/* ---------- press feel ---------- */
const PRESS_SEL = "button, a, summary, [data-go], [role=button]";
document.addEventListener("pointerdown", e => {
  if(e.button > 0) return;
  const el = e.target.closest(PRESS_SEL); if(!el || el.disabled || el.closest(".askbar input")) return;
  const r = el.getBoundingClientRect(); if(!r.width || r.width > innerWidth * .98 && r.height > 200) return;
  el.classList.add("hp-on");
  const cs = getComputedStyle(el), size = Math.max(r.width, r.height) * 2.2;
  const box = document.createElement("div"); box.className = "hp-bloom";
  Object.assign(box.style, {left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: cs.borderRadius});
  const dot = document.createElement("i");
  Object.assign(dot.style, {left: (e.clientX - r.left) + "px", top: (e.clientY - r.top) + "px", width: size + "px", height: size + "px"});
  box.appendChild(dot); document.body.appendChild(box);
  let gone = false; const done = () => { if(gone) return; gone = true; el.classList.remove("hp-on"); box.classList.add("out"); setTimeout(() => box.remove(), 420); };
  // stays lit while the finger is down, even if the page re-renders underneath
  const up = () => { removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); setTimeout(done, 120); };
  addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  setTimeout(done, 1500);
}, {passive: true});
