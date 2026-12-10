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

/* ---------- headline (round 2): no account/week line, one status bar with the count, what's behind it, and the fix ---------- */
{ const _hh = homeHead; homeHead = function(){
    if(S.view !== "home" || !S.results.length) return _hh.apply(this, arguments);
    const c = fixCounts(), out = typeof injStarters === "function" ? injStarters().filter(x => INJ_BAD(x.st) || x.f.marked).length : 0;
    const bits = [out ? `<span class="hh-b r">${out} starter${out > 1 ? "s" : ""} out</span>` : "", c.monitor ? `<span class="hh-b a">${c.monitor} game-time call${c.monitor > 1 ? "s" : ""}</span>` : "", c.startsit ? `<span class="hh-b c">${c.startsit} upgrade${c.startsit > 1 ? "s" : ""}</span>` : ""].filter(Boolean).join("");
    const hot = c.fix > 0, pctSet = Math.round(100 * (1 - c.fix / Math.max(1, S.results.filter(r => r.sev !== "off").length)));
    // the h1 stays last so the page can find where the headline ends; the grid puts each piece in place
    return `<section class="hhead hh2${hot ? " hot" : ""}" style="--p:${hot ? pctSet : 100}"><button class="hh-ring" data-go="fix" data-tab="fix" aria-label="${hot ? `Fix ${c.fix} lineups` : "Lineups"}"><b>${hot ? c.fix : "✓"}</b></button>${hot ? `<button class="hh-go" data-go="fix" data-tab="fix">Fix<span aria-hidden="true">→</span></button>` : ""}<small class="hh-k">${hot ? `${pctSet}% set · week ${S.week}` : `Week ${S.week}`}</small>${bits ? `<div class="hh-bits">${bits}</div>` : ""}<h1 class="h1">${hot ? `Lineup${c.fix > 1 ? "s" : ""} need you` : "Every lineup is set"}</h1></section>`;
  }; }

/* ---------- Orb hero (Dec 8 concept, behind ?hero=orb until approved) ----------
   The live crystal ball becomes Home's centerpiece. Its HUD carries the week: lineups set as an arc,
   and holo readouts docked around it (starters out, game-time calls, upgrades, next lock). Tap sends a
   shockwave, flick asks the crystal ball. */
const HERO = { get(){ try{ const q = new URLSearchParams(location.search).get("hero"); if(q) store.set("homeHero", q); }catch(_){ } return store.get("homeHero", "orb"); } };
{ const _hh2 = homeHead; homeHead = function(){
    if(S.view !== "home" || !S.results.length || HERO.get() !== "orb") return _hh2.apply(this, arguments);
    const c = fixCounts(), live = Math.max(1, S.results.filter(r => r.sev !== "off").length), set = Math.round(100 * (1 - c.fix / live));
    const out = typeof injStarters === "function" ? injStarters().filter(x => INJ_BAD(x.st) || x.f.marked).length : 0;
    let lock = "", lockP = 0; try{ const nl = typeof nextLock === "function" && nextLock(); if(nl){ const ms = nl.k.ts - Date.now(); lock = ms > 0 ? twLeft(ms) : "Locked"; lockP = Math.max(.04, Math.min(1, 1 - ms / 6048e5)); } }catch(_){ }
    const sat = (pos, n, lab, col, go, ic, p) => `<button class="ohsat ${pos}" style="--sc:${col};--p:${Math.round((p || 0) * 100)}%" ${go}><b>${typeof svgI === "function" ? `<i>${svgI(ic, 11)}</i>` : ""}${n}</b><span>${lab}</span><em></em></button>`;
    const size = Math.round(window.innerWidth < 700 ? Math.min(390, window.innerWidth - 30) : 440);
    setTimeout(() => { try{ if(typeof orb2Build === "function" && ORB._ohs !== size){ ORB._ohs = size; ORB.P = orb2Build(size); } }catch(_){ } }, 0);   // particles sized for this ball, so it stays sharp
    const R = 46, C = 2 * Math.PI * R;
    return `<section class="hhead hh3${c.fix ? " hot" : ""}" style="--os:${size}px">
      <div class="ohstage">
        <svg class="ohring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${R}" class="bg"/><circle cx="50" cy="50" r="${R}" class="ok" style="stroke-dasharray:${(C * set / 100).toFixed(1)} ${C.toFixed(1)}"/><circle cx="50" cy="50" r="${R}" class="bad" style="stroke-dasharray:${(C * (100 - set) / 100).toFixed(1)} ${C.toFixed(1)};stroke-dashoffset:${(-C * set / 100).toFixed(1)}"/></svg>
        <div class="ohorb">${orbCanvas(size)}</div>
        ${out ? sat("tl", out, "Starters out", "#FF5C7A", 'data-go="injuries"', "monitor", Math.min(1, out / 12)) : ""}
        ${c.monitor ? sat("tr", c.monitor, "Game-time calls", "#FFC15C", 'data-go="fix" data-tab="monitor"', "weather", c.monitor / live) : ""}
        ${c.startsit ? sat("bl", c.startsit, "Upgrades", "#5CE1E6", 'data-go="fix" data-tab="startsit"', "swaps", c.startsit / live) : ""}
        ${lock ? sat("br", lock, "Next lock", "#A08CFF", 'data-go="fix"', "lineups", lockP) : ""}
      </div>
      <div class="ohcap"><small>${set}% of lineups set · week ${S.week} · flick the ball to ask</small>
        ${c.fix ? `<button class="hh-go" data-go="fix" data-tab="fix">Fix ${c.fix} lineup${c.fix > 1 ? "s" : ""}<span aria-hidden="true">→</span></button>` : ""}</div>
      <h1 class="h1">${c.fix ? `${c.fix} lineup${c.fix > 1 ? "s" : ""} need you` : "Every lineup is set"}</h1></section>`;
  }; }

