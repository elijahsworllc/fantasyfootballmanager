/* =====================================================================
   Long lists on phones (Dec 5, 2026): the busiest pages ran 15 to 40 screens tall.
   On narrow screens each long list shows its first 15 entries, then "Show N more".
   ===================================================================== */
const CAPS = {n:15, open:{}, view:null};
const CAPQ = matchMedia("(max-width:699px)");   // Dec 19: not innerWidth, which forced a layout of the whole page on every update
const CAP_LISTS = {direction:["main", "article.card"], waivers:["main", "article.card"], rankings:[".rklist", ":scope > *"], live:[".lvgrid", ":scope > *"], matchups:[".mplist", ":scope > *"], managers:[".ccgrid", ":scope > *"]};
function capLists(){
  const v = S.view; if(v !== CAPS.view){ CAPS.view = v; CAPS.open = {}; }
  const spec = CAP_LISTS[v]; if(!spec) return;
  const box = spec[0] === "main" ? document.querySelector("main") : document.querySelector("main " + spec[0]); if(!box) return;
  box.querySelectorAll(":scope > .capmore").forEach(b => b.remove());
  const items = [...box.querySelectorAll(":scope > " + (spec[1].startsWith(":scope") ? "*" : spec[1].split(",")[0].trim()))].filter(e => !e.classList.contains("capmore"));
  const phone = CAPQ.matches, open = CAPS.open[v] || !phone;
  items.forEach((e, i) => e.classList.toggle("capped", !open && i >= CAPS.n));
  if(!open && items.length > CAPS.n){
    const b = document.createElement("button"); b.className = "ghost capmore"; b.dataset.capmore = v;
    b.textContent = `Show ${items.length - CAPS.n} more`; items[CAPS.n - 1].after(b);
  }
}
document.addEventListener("click", e => { const b = e.target.closest("[data-capmore]"); if(!b) return; CAPS.open[b.dataset.capmore] = true; capLists(); });
{ const _r = render; render = function(){ const out = _r.apply(this, arguments); try{ capLists(); }catch(_){ } return out; }; }
