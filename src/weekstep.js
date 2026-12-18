/* ---------- Week Path, one step at a time (Dec 18) ----------
   Home opens on this week's step and shows only its tools. Tapping a step number swaps its tools in place,
   and an "Up next" line under the tools leads to the following step. The pick lasts for the visit only. */
const WSTEP = { sel:null };
const wStepSel = () => WSTEP.sel == null ? weekStage() : WSTEP.sel;
{ const base = viewHomeWeek; viewHomeWeek = function(){
    let h = base(); const sel = wStepSel(), n = WSTAGES.length, nx = (sel + 1) % n, s = WSTAGES[nx];
    h = h.replace(/<button class="wpn([^"]*)" style="([^"]*)" data-wstage="(\d+)"/g, (m, c, st, k) => `<button class="wpn${c}${+k === sel ? " sel" : ""}" style="${st}" data-wstage="${k}" aria-pressed="${+k === sel}"`);
    h = h.replace(/<section class="wsec([^"]*)" id="wsec-(\d+)"/g, (m, c, k) => `<section class="wsec wf${c}${+k === sel ? " wshow" : ""}" id="wsec-${k}"`);
    const nextB = `<button class="wnext" data-wnx="${nx}" style="--h:${s.hue}"><small>Up next</small><span class="wdot2">${nx + 1}</span><b>${esc(s.name)}</b><em>${esc(s.when)}</em><i aria-hidden="true"></i></button>`;
    const i = h.indexOf('<div class="wfoot">');
    return i >= 0 ? h.slice(0, i) + nextB + h.slice(i) : h;
  }; }
// runs before the Week Path's own handler (which scrolls to a stage), so a tap picks the step instead
addEventListener("click", e => {
  const pn = e.target.closest("[data-wstage],[data-wnx]"); if(!pn || !pn.closest("main")) return;
  e.stopPropagation(); e.preventDefault();
  WSTEP.sel = +(pn.dataset.wstage ?? pn.dataset.wnx); render();
  if(pn.dataset.wnx != null){ const w = document.querySelector(".wpath"); if(w) w.scrollIntoView({behavior: reduceMotion() ? "auto" : "smooth", block:"start"}); }
}, true);
{ const t = WSTEPS.find(x => x.sel === '[data-wtour="path"]'); if(t) t.p = "Every tool lives in one of five steps, from Check in on Tuesday to Game day on Sunday. Home opens on today's step. Tap any step to see its tools."; }
