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
const HERO = { get(){ try{ const q = new URLSearchParams(location.search).get("hero"); if(q) store.set("homeHero", q); }catch(_){ } return store.get("homeHero", "bar"); } };
{ const _hh2 = homeHead; homeHead = function(){
    if(S.view !== "home" || !S.results.length || HERO.get() !== "orb") return _hh2.apply(this, arguments);
    const c = fixCounts(), live = Math.max(1, S.results.filter(r => r.sev !== "off").length), set = Math.round(100 * (1 - c.fix / live));
    const out = typeof injStarters === "function" ? injStarters().filter(x => INJ_BAD(x.st) || x.f.marked).length : 0;
    let lock = ""; try{ const nl = typeof nextLock === "function" && nextLock(); if(nl){ const ms = nl.k.ts - Date.now(); lock = ms > 0 ? twLeft(ms) : "Locked"; } }catch(_){ }
    const sat = (pos, n, lab, col, go) => `<button class="ohsat ${pos}" style="--sc:${col}" ${go}><b>${n}</b><span>${lab}</span></button>`;
    const size = Math.round(Math.min(window.innerWidth < 700 ? window.innerWidth - 60 : 400, 400));
    const R = 46, C = 2 * Math.PI * R;
    return `<section class="hhead hh3${c.fix ? " hot" : ""}" style="--os:${size}px">
      <div class="ohstage">
        <svg class="ohring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${R}" class="bg"/><circle cx="50" cy="50" r="${R}" class="ok" style="stroke-dasharray:${(C * set / 100).toFixed(1)} ${C.toFixed(1)}"/><circle cx="50" cy="50" r="${R}" class="bad" style="stroke-dasharray:${(C * (100 - set) / 100).toFixed(1)} ${C.toFixed(1)};stroke-dashoffset:${(-C * set / 100).toFixed(1)}"/></svg>
        <div class="ohorb">${orbCanvas(size)}</div>
        ${out ? sat("tl", out, "Starters out", "#FF5C7A", 'data-go="injuries"') : ""}
        ${c.monitor ? sat("tr", c.monitor, "Game-time calls", "#FFC15C", 'data-go="fix" data-tab="monitor"') : ""}
        ${c.startsit ? sat("bl", c.startsit, "Upgrades", "#5CE1E6", 'data-go="fix" data-tab="startsit"') : ""}
        ${lock ? sat("br", lock, "Next lock", "#A08CFF", 'data-go="fix"') : ""}
      </div>
      <div class="ohcap"><small>${set}% of lineups set · week ${S.week} · flick the ball to ask</small>
        ${c.fix ? `<button class="hh-go" data-go="fix" data-tab="fix">Fix ${c.fix} lineup${c.fix > 1 ? "s" : ""}<span aria-hidden="true">→</span></button>` : ""}</div>
      <h1 class="h1">${c.fix ? `${c.fix} lineup${c.fix > 1 ? "s" : ""} need you` : "Every lineup is set"}</h1></section>`;
  }; }

/* ---------- Orb hero, design round (Dec 10): three layouts on ?hero=orbA / orbB / orbC ----------
   Shared: a bigger ball rebuilt for its size, readouts with an icon, a detail line and a small gauge. */
function ohData(){
  const c = fixCounts(), live = Math.max(1, S.results.filter(r => r.sev !== "off").length), set = Math.round(100 * (1 - c.fix / live));
  const outs = typeof injStarters === "function" ? injStarters().filter(x => INJ_BAD(x.st) || x.f.marked).sort((a, b) => b.leagues.length - a.leagues.length) : [];
  let lock = null; try{ const nl = typeof nextLock === "function" && nextLock(); if(nl){ const ms = nl.k.ts - Date.now(); lock = {t: ms > 0 ? twLeft(ms) : "Locked", when: kickLabel(nl.k), p: Math.max(.04, Math.min(1, 1 - ms / 6048e5)), n: nl.n}; } }catch(_){ }
  let und = 0; try{ und = lgRows().filter(R => R.lane === "middle").length; }catch(_){ }
  const last = s => { const w = (s || "").split(" ").filter(x => !/^(Jr\.?|Sr\.?|II|III|IV|V)$/i.test(x)); return w.slice(-1)[0] || s; };
  return {c, set, live, outs, lock, und,
    reads: [
      outs.length ? {pos:"tl", n:outs.length, lab:"Starters out", sub:`${esc(last(outs[0].f.full))}${outs.length > 1 ? ` +${outs.length - 1}` : ""}`, col:"#FF5C7A", ic:"monitor", p: Math.min(1, outs.length / 12), go:'data-go="injuries"'} : null,
      c.monitor ? {pos:"tr", n:c.monitor, lab:"Game-time calls", sub:"Questionable starters", col:"#FFC15C", ic:"weather", p: Math.min(1, c.monitor / live), go:'data-go="fix" data-tab="monitor"'} : null,
      c.startsit ? {pos:"bl", n:c.startsit, lab:"Upgrades", sub:"Bench beats a starter", col:"#5CE1E6", ic:"swaps", p: Math.min(1, c.startsit / live), go:'data-go="fix" data-tab="startsit"'} : null,
      lock ? {pos:"br", n:lock.t, lab:"Next lock", sub:`${esc(lock.when)} · ${lock.n} lineup${lock.n > 1 ? "s" : ""}`, col:"#A08CFF", ic:"lineups", p: lock.p, go:'data-go="fix"'} : null
    ].filter(Boolean)};
}
function ohRead(r, cls){
  return `<button class="ohr ${cls || ""} ${r.pos}" style="--sc:${r.col};--p:${Math.round(r.p * 100)}%" ${r.go}><span class="ohri">${svgI(r.ic, 14)}</span><span class="ohrt"><b>${r.n}</b><span>${r.lab}</span><small>${r.sub}</small></span><i class="ohrg"></i></button>`;
}
function ohStage(d, size, withReads){
  const R = 46, C = 2 * Math.PI * R, ticks = Array.from({length: 60}, (_, i) => { const a = i / 60 * 2 * Math.PI, r1 = i % 5 ? 48.6 : 47.8; return `<line x1="${(50 + Math.cos(a) * r1).toFixed(2)}" y1="${(50 + Math.sin(a) * r1).toFixed(2)}" x2="${(50 + Math.cos(a) * 49.4).toFixed(2)}" y2="${(50 + Math.sin(a) * 49.4).toFixed(2)}"/>`; }).join("");
  const ok = C * d.set / 100;
  return `<div class="ohstage2" style="--os:${size}px">
    <svg class="ohring2" viewBox="0 0 100 100" aria-hidden="true"><g class="tk">${ticks}</g><circle cx="50" cy="50" r="${R}" class="bg"/><circle cx="50" cy="50" r="${R}" class="ok" style="stroke-dasharray:${ok.toFixed(1)} ${C.toFixed(1)}"/><circle cx="50" cy="50" r="${R}" class="bad" style="stroke-dasharray:${(C - ok).toFixed(1)} ${C.toFixed(1)};stroke-dashoffset:${(-ok).toFixed(1)}"/>
      <circle cx="${(50 + Math.cos(2 * Math.PI * d.set / 100) * R).toFixed(2)}" cy="${(50 + Math.sin(2 * Math.PI * d.set / 100) * R).toFixed(2)}" r="1.3" class="nub"/></svg>
    <div class="ohorb2">${orbCanvas(size)}</div>
    <div class="ohpct"><b>${d.set}%</b><span>lineups set</span></div>
    ${withReads ? d.reads.map(r => ohRead(r)).join("") : ""}
  </div>`;
}
const OH_MODES = [["start", "Start / Sit", "start"], ["trade", "Trade check", "swaps"], ["compare", "Compare", "compare"]];
function ohModes(){ return `<div class="ohmodes" role="group" aria-label="Ask the crystal ball">${OH_MODES.map(([t, l, ic]) => `<button data-opentool="${t}">${svgI(ic, 15)}${l}</button>`).join("")}</div>`; }
function ohFix(d){ return d.c.fix ? `<button class="hh-go" data-go="fix" data-tab="fix">Fix ${d.c.fix} lineup${d.c.fix > 1 ? "s" : ""}<span aria-hidden="true">→</span></button>` : ""; }
function ohSize(desk, phone){ return Math.round(window.innerWidth < 700 ? Math.min(phone, window.innerWidth - 16) : desk); }
function ohRebuild(size){ setTimeout(() => { try{ if(typeof orb2Build === "function" && ORB._ohs !== size){ ORB._ohs = size; ORB.P = orb2Build(size); } }catch(_){ } }, 0); }
{ const _hh3 = homeHead; homeHead = function(){
    const v = HERO.get();
    if(S.view !== "home" || !S.results.length || !/^orb[ABC]$/.test(v)) return _hh3.apply(this, arguments);
    const d = ohData(), h1 = `<h1 class="h1">${d.c.fix ? `${d.c.fix} lineup${d.c.fix > 1 ? "s" : ""} need you` : "Every lineup is set"}</h1>`;
    if(v === "orbA"){ const size = ohSize(460, 390); ohRebuild(size);
      return `<section class="hhead hh4 vA">${ohStage(d, size, true)}<div class="ohbelow"><small class="ohk">Week ${S.week} · tap the ball, or pick what to ask</small>${ohModes()}${ohFix(d)}</div>${h1}</section>`; }
    if(v === "orbB"){ const size = ohSize(430, 370); ohRebuild(size);
      const hub = (lab, n, sub, col, ic, go) => `<button class="ohhub" style="--hc:${col}" ${go}><span class="ohhi">${svgI(ic, 18)}</span><b>${lab}</b><span class="ohhn">${n}</span><small>${sub}</small></button>`;
      return `<section class="hhead hh4 vB">${ohStage(d, size, true)}<div class="ohbelow">${ohFix(d)}</div>
        <div class="ohhubs">${hub("Lineups", d.c.fix || "✓", d.c.fix ? "need a fix" : "all set", "#FF5C7A", "lineups", 'data-go="fix"')}${hub("Trades", "Check", "grade any offer", "#5CE1E6", "swaps", 'data-opentool="trade"')}${hub("Direction", d.und, "undecided teams", "#FFC15C", "diagnose", 'data-lgf="middle" data-ohscroll="1"')}${hub("Analytics", "Values", "movers & exposure", "#A08CFF", "market", 'data-go="players"')}</div>${h1}</section>`; }
    const size = ohSize(420, 360); ohRebuild(size);
    const pri = [
      d.c.fix ? {t:`Fix ${d.c.fix} lineups`, s: d.outs.length ? `${d.outs.length} starters out, swaps ready` : "Starters who can't play", col:"#FF5C7A", ic:"lineups", go:'data-go="fix" data-tab="fix"'} : null,
      d.lock ? {t:`Next lock ${d.lock.t}`, s:`${esc(d.lock.when)} · ${d.lock.n} lineup${d.lock.n > 1 ? "s" : ""} lock first`, col:"#A08CFF", ic:"monitor", go:'data-go="fix"'} : null,
      d.und ? {t:`Give ${d.und} teams direction`, s:"Undecided: one trade picks the lane", col:"#FFC15C", ic:"diagnose", go:'data-lgf="middle" data-ohscroll="1"'} : null,
      {t:"Check a trade", s:"Graded against real trades", col:"#5CE1E6", ic:"swaps", go:'data-opentool="trade"'}
    ].filter(Boolean).slice(0, 4);
    return `<section class="hhead hh4 vC"><div class="ohsplit">${ohStage(d, size, false)}<div class="ohside"><div class="ohsh"><small>Week ${S.week} · today's priorities</small></div>
      ${pri.map((p, i) => `<button class="ohpri" style="--pc:${p.col}" ${p.go}><span class="ohpn">${i + 1}</span><span class="ohpi">${svgI(p.ic, 16)}</span><span class="ohpt"><b>${p.t}</b><small>${p.s}</small></span><span class="ohpa">›</span></button>`).join("")}
      <div class="ohchips">${d.reads.map(r => `<button class="ohchip" style="--sc:${r.col}" ${r.go}><b>${r.n}</b>${r.lab}</button>`).join("")}</div>${ohModes()}</div></div>${h1}</section>`;
  }; }
// the hero variants carry the go-to tools themselves
{ const _vh4 = viewHome; viewHome = function(){ let h = _vh4.apply(this, arguments); if(S.view === "home" && /^orb[ABC]$/.test(HERO.get())) h = h.replace(/<section class="gotools"[\s\S]*?<\/section>/, ""); return h; }; }
document.addEventListener("click", e => { const b = e.target.closest("[data-ohscroll]"); if(b) setTimeout(() => { const p = $("myleagues"); if(p) p.scrollIntoView({behavior: reduceMotion() ? "auto" : "smooth", block: "start"}); }, 50); });
