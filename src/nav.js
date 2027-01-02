/* =====================================================================
   Navigation rail V5 (Dec 2, 2026)
   The desktop rail is the platform's main way around, so it now always shows where everything is,
   instead of a hover strip that only held Home, Jump and a badge:
   - Wide (labels, default from 1280px) or slim (icons, flyout menus). The « button or the [ key
     switches; the choice is remembered on this device. No more expanding on hover.
   - Jump to… (⌘K) on top, then Right now: only what needs you (lineups to fix, injured starters, live
     games, offers waiting, trade deadlines closing).
   - The tools in the five Week Path stages (Check in, Pick up, Trade, Set lineups, Game day), one hue per
     stage, today's stage marked Now and open. A simplified Jump to: every tool, grouped the way you
     work a week.
   - Your leagues that need a decision (a lineup to fix, or a team stuck in the middle), one tap to the
     team, and All leagues to the panel on Home.
   - Settings at the bottom.
   ===================================================================== */
Object.assign(NI, {
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  collapse:'<path d="M15 6l-6 6 6 6"/><path d="M20 4v16" opacity=".5"/>',
  expand:'<path d="M9 6l6 6-6 6"/><path d="M4 4v16" opacity=".5"/>',
  film:'<circle cx="12" cy="12" r="8.5"/><path d="M10.2 8.6v6.8l5.4-3.4z"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  leagues:'<path d="M4 6.5h16M4 12h16M4 17.5h10"/><circle cx="19" cy="17.5" r="1.6"/>'
});
const RAILX = {
  pref(){ return store.get("railMode", null); },
  // Dec 19: a media query instead of innerWidth, which made the browser lay the page out mid-update on every screen change
  wq: matchMedia("(min-width:1280px)"),
  mode(){ const p = this.pref(); return p === "wide" || p === "slim" ? p : this.wq.matches ? "wide" : "slim"; },
  open: null, lastAct: null
};
// under the wordmark: whose universe this is and where the season stands
function nvBrandLine(){ let n = 0; try{ n = typeof lgRows === "function" ? lgRows().length : 0; }catch(_){ } if(!n) n = (S.results || []).filter(r => r.roster).length;   // the same count Your leagues shows (drafted leagues with a team)
  return [S.week ? `Week ${S.week}` : "", n ? `${n} league${n === 1 ? "" : "s"}` : "Fantasy Football Universe"].filter(Boolean).join(" · "); }
const nvStageOf = id => WSTAGES.findIndex(s => s.tools.includes(id));
function nvNow(){
  const out = [], c = fixCounts();
  if(c.fix) out.push({id:"fix", label:"Lineups to fix", n:c.fix, lvl:"crit", attr:`data-go="fix" data-tab="fix"`, ic:"lineups"});
  if(typeof injStarters === "function"){ const n = injStarters().filter(x => INJ_BAD(x.st) || x.f.marked).length; if(n) out.push({id:"injuries", label:"Starters ruled out", n, lvl:"crit", attr:`data-go="injuries"`, ic:"injury"}); }
  if(typeof LIVE !== "undefined" && LIVE.anyLive) out.push({id:"live", label:"Games live", n:"Live", lvl:"live", attr:`data-go="live"`, ic:"live"});
  const inb = INBOX.all().filter(x => x.status === "open").length;
  if(inb) out.push({id:"offers", label:"Offers waiting", n:inb, lvl:"info", attr:`data-go="offers"`, ic:"offers"});
  const tw = typeof twSoon === "function" ? twSoon() : [];
  if(tw.length) out.push({id:"deadline", label:"Deadlines closing", n:tw.length, lvl:"warn", attr:`data-go="optimizer"`, ic:"clock"});
  return out;
}
// leagues that need a decision: a starter who can't play first, then teams stuck in the middle
function nvLeagues(){
  if(typeof lgRows !== "function") return [];
  const rows = lgRows(), out = [];
  const mid = rows.filter(R => R.lane === "middle" && R.tw.open).sort((a, b) => b.lev - a.lev).slice(0, 3);
  const fix = rows.filter(R => R.x.alert === "crit" && !mid.includes(R)).slice(0, 5 - mid.length);
  for(const R of fix) out.push({R, tag:"Fix", lvl:"crit"});
  for(const R of mid) out.push({R, tag:"Undecided", lvl:"mid"});
  return out;
}
function nvTool(id, defs, hue, act){
  const t = defs[id]; if(!t) return "";
  const st = toolStatus(id), b = ccBadge(id);
  return `<button class="nvi" style="--h:${hue}" ${toolAttr(t.how)}${act === id ? ' aria-current="page"' : ""} data-nvtip="${esc(t.label)}${st.t ? "|" + esc(st.t) : ""}">${svgI(t.ic, 18)}<span class="cl">${esc(t.label)}</span>${b}</button>`;
}
ccRailHTML = function(){
  const defs = toolDefs(), act = ccActive(), v = currentView(), now = weekStage(), wide = RAILX.mode() === "wide";
  if(!RAILX.open) RAILX.open = new Set([now]);
  if(act !== RAILX.lastAct){ RAILX.lastAct = act; const k = nvStageOf(act); if(k >= 0) RAILX.open.add(k); }
  let h = `<div class="nvtop"><button class="nvhome" data-go="home" aria-label="Home"${v === "home" ? ' aria-current="page"' : ""}><span class="nvmark">${FFU_MARK(28)}</span><span class="cl nvbrand"><b>FFU<u>Toolbar</u></b><small>${nvBrandLine()}</small></span></button>
    <button class="nvtog" data-railtog="1" aria-label="${wide ? "Collapse" : "Expand"} the menu" data-nvtip="${wide ? "Collapse" : "Expand"} menu|Shortcut: [">${svgI(wide ? "collapse" : "expand", 16)}</button></div>`;
  h += `<button class="nvjump" data-jump="1" aria-label="Jump to any tool, team or league (Command K)" data-nvtip="Jump to…|Any tool, team or league · ⌘K">${svgI("jump", 17)}<span class="cl">Jump to…</span><kbd class="cl">⌘K</kbd></button>`;
  h += `<button class="nvi nvh" style="--h:#46E6F5" data-go="home"${v === "home" ? ' aria-current="page"' : ""} data-nvtip="Home|Your week and your leagues">${svgI("home", 18)}<span class="cl">Home</span></button>`;
  // right now: only what needs you
  const nw = nvNow();
  if(nw.length) h += `<div class="nvsec"><span class="cl">Right now</span></div>` + nw.map(x => `<button class="nvi nvnow l-${x.lvl}" ${x.attr}${act === x.id ? ' aria-current="page"' : ""} data-nvtip="${esc(x.label)}">${svgI(x.ic, 18)}<span class="cl">${esc(x.label)}</span><span class="nvb l-${x.lvl}">${x.n}</span></button>`).join("");
  // the week, in order: every tool, grouped by stage
  h += `<div class="nvsec"><span class="cl">Your week</span></div>`;
  h += WSTAGES.map((s, k) => {
    const open = RAILX.open.has(k), here = s.tools.includes(act);
    const hot = s.tools.reduce((n, id) => n + (id === "fix" ? fixCounts().fix : 0) + (id === "injuries" && nw.some(x => x.id === "injuries") ? nw.find(x => x.id === "injuries").n : 0), 0);
    return `<div class="nvg${open ? " open" : ""}${k === now ? " now" : ""}${here ? " here" : ""}" style="--h:${s.hue}">
      <button class="nvgh" data-railg="${k}" aria-expanded="${open}" data-nvfly="${k}"><span class="nvgn">${k + 1}</span><span class="cl nvgt">${esc(s.name)}</span>${k === now ? `<em class="cl">Now</em>` : ""}${hot ? `<i class="nvdot" title="${hot} need${hot === 1 ? "s" : ""} you" aria-label="${hot} need${hot === 1 ? "s" : ""} you"></i>` : ""}<i class="nvchev cl" aria-hidden="true"></i></button>
      <div class="nvgl" role="group" aria-label="${esc(s.name)}">${s.tools.map(id => nvTool(id, defs, s.hue, act)).join("")}</div></div>`;
  }).join("");
  // leagues that need a decision
  const lgs = nvLeagues();
  h += `<div class="nvsec nvlh"><span class="cl">Leagues</span><button class="cl nvall" data-nvleagues="1">All ${S.results.filter(r => r.roster).length} ↓</button></div>`;
  if(wide && lgs.length) h += lgs.map(({R, tag, lvl}) => `<button class="nvlg l-${lvl}" data-team="${R.x.id}" style="--lc:${LANE[R.lane].col}" title="${esc(R.x.name)}"><i aria-hidden="true"></i><span>${esc(R.x.name)}</span><em>${tag}</em></button>`).join("");
  else if(wide) h += `<p class="nvempty">Every lineup is set and no team is stuck in the middle.</p>`;
  else h += `<button class="nvi" style="--h:#A08CFF" data-nvleagues="1" data-nvtip="Your leagues|${lgs.length ? lgs.length + " need a decision" : "All on track"}">${svgI("leagues", 18)}${lgs.length ? `<span class="nvb l-mid">${lgs.length}</span>` : ""}</button>`;
  h += `<div class="nvfill"></div>`;
  h += `<button class="nvi nvset" style="--h:#8C95B8" data-railsettings="1" data-nvtip="Settings|Look, home layout, values">${svgI("gear", 18)}<span class="cl">Settings</span></button>`;
  h += `<button class="nvi" style="--h:#8C95B8" data-watchintro="1" data-nvtip="Watch intro|The story of the universe">${svgI("film", 18)}<span class="cl">Watch intro</span></button>`;
  return h + `<p class="cccred cl">Sky: <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> (CC BY 4.0)</p>`;
};

// wide or slim, as a class on the page so the content makes room
function nvApplyMode(){ const w = RAILX.mode() === "wide"; document.body.classList.toggle("rail-wide", w); document.body.classList.toggle("rail-slim", !w); }
{ const base = ccSync; ccSync = function(){ nvApplyMode(); base(); }; }
{ let t = null; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if(RAILX.pref()) return; nvApplyMode(); try{ ccSync(); }catch(e){} }, 150); }); }
function nvToggle(){ store.set("railMode", RAILX.mode() === "wide" ? "slim" : "wide"); nvFlyHide(true); nvApplyMode(); ccSync(); }

document.addEventListener("click", e => {
  if(e.target.closest("[data-railtog]")){ nvToggle(); return; }
  const g = e.target.closest("[data-railg]");
  if(g && RAILX.mode() === "wide"){ const k = +g.dataset.railg; RAILX.open.has(k) ? RAILX.open.delete(k) : RAILX.open.add(k); ccSync(); return; }
  if(g){ nvFlyShow(g, true); return; }
  if(e.target.closest("[data-nvleagues]")){ nvFlyHide(true); const goHome = currentView() !== "home"; if(goHome) go("home");
    setTimeout(() => { const el = $("myleagues"); if(el) el.scrollIntoView({behavior: reduceMotion() ? "auto" : "smooth", block:"start"}); }, goHome ? 260 : 0); return; }
  if(e.target.closest("[data-railsettings]")){ nvFlyHide(true); const goHome = currentView() !== "home"; if(goHome) go("home");
    setTimeout(() => { const d = document.querySelector("main details.settings"); if(d){ d.open = true; d.scrollIntoView({behavior: reduceMotion() ? "auto" : "smooth", block:"start"}); } }, goHome ? 260 : 0); return; }
  if(e.target.closest("#nvfly button")) nvFlyHide(true);
});
document.addEventListener("keydown", e => {
  if(e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey && !/input|textarea|select/i.test((document.activeElement || {}).tagName || "") && document.body.classList.contains("cc-ready")){ e.preventDefault(); nvToggle(); }
  if(e.key === "Escape") nvFlyHide(true);
});

/* ---------- slim mode: labels and stage menus fly out beside the icon ---------- */
const NVF = {el:null, t:null, for:null};
function nvFlyEl(){ if(!NVF.el){ NVF.el = document.createElement("div"); NVF.el.id = "nvfly"; NVF.el.className = "nvfly"; NVF.el.setAttribute("role", "menu");
    NVF.el.addEventListener("pointerenter", () => clearTimeout(NVF.t)); NVF.el.addEventListener("pointerleave", () => nvFlyHide()); document.body.appendChild(NVF.el); } return NVF.el; }
function nvFlyShow(btn, sticky){
  if(RAILX.mode() === "wide" || !btn) return;
  clearTimeout(NVF.t);
  const el = nvFlyEl(), r = btn.getBoundingClientRect();
  if(btn.dataset.nvfly != null){
    const k = +btn.dataset.nvfly, s = WSTAGES[k], defs = toolDefs(), act = ccActive();
    el.innerHTML = `<div class="nvft" style="--h:${s.hue}"><span class="nvgn">${k + 1}</span><b>${esc(s.name)}</b><small>${esc(s.blurb)}</small></div>` + s.tools.map(id => nvTool(id, defs, s.hue, act)).join("");
    el.className = "nvfly nvmenu";
  } else {
    const [a, b] = (btn.dataset.nvtip || "").split("|");
    el.innerHTML = `<b>${a || ""}</b>${b ? `<small>${b}</small>` : ""}`;
    el.className = "nvfly nvtip";
  }
  el.style.left = Math.round(r.right + 10) + "px";
  el.style.top = Math.round(Math.max(10, Math.min(r.top - (el.classList.contains("nvmenu") ? 8 : 0), innerHeight - el.offsetHeight - 10))) + "px";
  el.classList.add("on"); NVF.for = btn; NVF.sticky = !!sticky;
}
function nvFlyHide(now){ clearTimeout(NVF.t); const f = () => { if(NVF.el) NVF.el.classList.remove("on"); NVF.for = null; NVF.sticky = false; }; if(now) f(); else NVF.t = setTimeout(f, 220); }
document.addEventListener("pointerover", e => { const b = e.target.closest("#ccrail [data-nvtip], #ccrail [data-nvfly]"); if(b && b !== NVF.for) nvFlyShow(b); });
document.addEventListener("pointerout", e => { const r = $("ccrail"); if(!r || !r.contains(e.target)) return; if(e.relatedTarget && (r.contains(e.relatedTarget) || (NVF.el && NVF.el.contains(e.relatedTarget)))) return; if(!NVF.sticky || NVF.el && !NVF.el.classList.contains("nvmenu")) nvFlyHide(); });
document.addEventListener("focusin", e => { const b = e.target.closest("#ccrail [data-nvtip], #ccrail [data-nvfly]"); if(b) nvFlyShow(b); else if(!(NVF.el && NVF.el.contains(e.target))) nvFlyHide(true); });
document.addEventListener("pointerdown", e => { if(NVF.el && NVF.el.classList.contains("on") && !NVF.el.contains(e.target) && !e.target.closest("#ccrail")) nvFlyHide(true); });
