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
    // your leagues sit right under the hero, in view on load; the go-to tools follow them (Dec 10)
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
    // readouts hang off the ring on a HUD leader line: node on the ring, a short diagonal, a run outward, text on the run
    const sat = (pos, n, lab, col, go, ic, p) => `<button class="ohsat ${pos}" style="--sc:${col};--p:${Math.round((p || 0) * 100)}%" ${go}><i class="nd"></i><i class="ld"></i><i class="lh"></i><span class="ot"><b>${typeof svgI === "function" ? `<i>${svgI(ic, 11)}</i>` : ""}${n}</b><small>${lab}</small><em></em></span></button>`;
    const vw = Math.min(window.innerWidth, document.documentElement.clientWidth || window.innerWidth);
    const size = Math.round(vw < 700 ? Math.min(400, vw) : 440), ball = GALAXY.mq.matches ? 520 : size, gal = GALAXY.html();   // wide screens: a bigger ball in its galaxy (galaxy.css)
    setTimeout(() => { try{ if(typeof orb2Build === "function" && ORB._ohs !== ball){ ORB._ohs = ball; ORB.P = orb2Build(ball); } }catch(_){ } }, 0);   // particles sized for this ball, so it stays sharp
    const R = 46, C = 2 * Math.PI * R;
    const ltab = c.fix ? "fix" : c.startsit ? "startsit" : c.monitor ? "monitor" : "fix";   // nothing broken: open Lineups on the tab that still has moves to make
    const ticks = Array.from({length:72}, (_, i) => { const a = i * 5 * Math.PI / 180, big = i % 6 === 0, r1 = big ? 47.4 : 48.3, r2 = 49.5; return `<line x1="${(50 + r1 * Math.cos(a)).toFixed(2)}" y1="${(50 + r1 * Math.sin(a)).toFixed(2)}" x2="${(50 + r2 * Math.cos(a)).toFixed(2)}" y2="${(50 + r2 * Math.sin(a)).toFixed(2)}"${big ? ' class="b"' : ""}/>`; }).join("");
    const first = !HERO.shown; HERO.shown = true; if(first) setTimeout(heroCount, 60);
    return `<section class="hhead hh3${c.fix ? " hot" : ""}${first ? " ohin" : ""}" style="--os:${size}px">
      <div class="ohstage">
        ${gal[0]}<div class="ohorb">${orbCanvas(ball)}</div>${gal[1]}
        <i class="ohsweep" aria-hidden="true"></i>
        <svg class="ohring" viewBox="0 0 100 100" aria-hidden="true"><g class="tk">${ticks}</g><circle cx="50" cy="50" r="${R}" class="bg"/><circle cx="50" cy="50" r="${R}" class="ok" style="stroke-dasharray:${(C * set / 100).toFixed(1)} ${C.toFixed(1)}"/><circle cx="50" cy="50" r="${R}" class="bad" style="stroke-dasharray:${(C * (100 - set) / 100).toFixed(1)} ${C.toFixed(1)};stroke-dashoffset:${(-C * set / 100).toFixed(1)}"/></svg>
        <button class="ohk" data-go="fix" data-tab="${ltab}" aria-label="${set}% of lineups set${c.fix ? `, ${c.fix} to fix` : ""}. Open Lineups"><b>${set}%</b><span>Lineups set</span>${c.fix ? `<em>${c.fix} to fix<i aria-hidden="true">›</i></em>` : ""}</button>
        ${out ? sat("tl", out, "Starters out", "#FF5C7A", 'data-go="injuries"', "monitor", Math.min(1, out / 12)) : ""}
        ${c.monitor ? sat("tr", c.monitor, "Game-time calls", "#FFC15C", 'data-go="fix" data-tab="monitor"', "weather", c.monitor / live) : ""}
        ${c.startsit ? sat("bl", c.startsit, "Upgrades", "#5CE1E6", 'data-go="fix" data-tab="startsit"', "swaps", c.startsit / live) : ""}
        ${lock ? sat("br", lock, "Next lock", "#A08CFF", 'data-go="fix"', "lineups", lockP) : ""}
      </div>
      <h1 class="h1 ohbrand">Fantasy Football Universe</h1></section>`;
  }; }


/* ---------- go-to tools (Dec 10): FFU originals stand apart from the classics FFU rebuilt ---------- */
{ const ORIG = new Set(["optimizer", "database"]);
  const _gt = goTilesHTML; goTilesHTML = function(){
    if(S.view !== "home") return _gt.apply(this, arguments);
    return `<section class="gotools" aria-label="Your go-to tools"><div class="lab">Your go-to tools<small><i class="gk o"></i>FFU original<i class="gk c"></i>Rebuilt classic</small></div>${GOTOOLS.map(t => { const o = ORIG.has(t.id);
      return `<button class="gt${o ? " gt-o" : " gt-c"}" style="--c:${t.col}" ${t.attr}><i>${svgI(t.ic, 18)}</i><u>${o ? "FFU original" : "Rebuilt classic"}</u><b>${t.label}</b><small>${t.sub}</small></button>`; }).join("")}</section>`;
  }; }

/* ---------- mission feed (Dec 10): one transmission at a time instead of a scrolling marquee ----------
   Each item writes itself in behind a scan caret, holds, then lifts away; a hairline under it fills while it holds.
   Hover or focus holds it. Tap goes where it says. */
const HF = { i:0, t:0, node:null, hold:4600,
  boot(){ const el = $("hfeed"); if(!el || el._hf) return; el._hf = 1;
    new MutationObserver(() => this.sync()).observe(el, {childList:true});
    el.addEventListener("pointerenter", () => el.classList.add("hold")); el.addEventListener("pointerleave", () => el.classList.remove("hold"));
    el.addEventListener("focusin", () => el.classList.add("hold")); el.addEventListener("focusout", () => el.classList.remove("hold"));
    this.sync(); },
  items(){ const t = this.node; return t ? [...t.querySelectorAll(":scope > button")] : []; },
  sync(){ const el = $("hfeed"), t = el && el.querySelector(".hft"); if(!t || t === this.node) return;
    this.node = t; el.classList.add("hfx");
    if(!el.querySelector(".hfsig")) el.insertAdjacentHTML("afterbegin", `<span class="hfsig" aria-hidden="true"><i></i>Live</span>`);
    if(!el.querySelector(".hfn")) el.insertAdjacentHTML("beforeend", `<span class="hfn" aria-hidden="true"></span><i class="hfbar" aria-hidden="true"></i>`);
    this.i = this.i % Math.max(1, this.items().length); this.show(false); },
  show(adv){ const el = $("hfeed"), bs = this.items(); if(!el || !bs.length) return;
    clearTimeout(this.t);
    if(adv){ if(el.classList.contains("hold") || document.hidden){ this.t = setTimeout(() => this.show(true), 800); return; }
      const cur = bs[this.i % bs.length]; if(cur){ cur.classList.remove("on"); cur.classList.add("off"); setTimeout(() => cur.classList.remove("off"), 500); }
      this.i = (this.i + 1) % bs.length; }
    const b = bs[this.i % bs.length]; bs.forEach(x => { if(x !== b) x.classList.remove("on"); }); b.classList.remove("off"); void b.offsetWidth; b.classList.add("on");
    const n = el.querySelector(".hfn"); if(n) n.textContent = `${String(this.i + 1).padStart(2, "0")}/${String(bs.length).padStart(2, "0")}`;
    const bar = el.querySelector(".hfbar"); if(bar){ bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = ""; bar.style.setProperty("--hold", this.hold + "ms"); }
    this.t = setTimeout(() => this.show(true), this.hold); }
};
{ const _r = render; render = function(){ const r = _r.apply(this, arguments); HF.boot(); HF.sync(); return r; }; }

// first look at the hero: readout numbers count up as their lines draw in
function heroCount(){ if(reduceMotion()) return;
  document.querySelectorAll(".hh3.ohin .ohsat .ot b").forEach((b, k) => { const tn = b.lastChild; if(!tn || tn.nodeType !== 3 || !/^\d+$/.test(tn.data)) return;
    const to = +tn.data, t0 = performance.now() + 600 + k * 80;
    const step = now => { const q = Math.max(0, Math.min(1, (now - t0) / 900)), e = 1 - Math.pow(1 - q, 3); tn.data = String(Math.round(to * e)); if(q < 1) requestAnimationFrame(step); };
    tn.data = "0"; requestAnimationFrame(step); }); }
