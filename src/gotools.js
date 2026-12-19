/* =====================================================================
   Go-to tools (Dec 5, 2026): the three FFU tools people use most, always close.
   Home: three tiles under the headline, each with a live line.
   Every other page: a slim row under the ask bar, in place of the scrolling feed.
   ===================================================================== */
const GOTOOLS = [
  {id:"trade", label:"Trade check", short:"Trade check", ic:"swaps", col:"#5CE1E6", sub:"Grade any offer with FFU values", attr:'data-opentool="trade"'},
  {id:"optimizer", label:"Trade optimizer", short:"Optimizer", ic:"trades", col:"#4BE3A0", sub:"Offers that lean your way", attr:'data-go="optimizer"'},
  {id:"database", label:"Trade Database", short:"Database", ic:"market", col:"#9B7BFF", sub:"Every real trade, searchable", attr:'data-href="/database"'},
  {id:"start", label:"Start / Sit", short:"Start/Sit", ic:"start", col:"#FFC15C", sub:"The call, scored for each league", attr:'data-opentool="start"'}
];
function goLive(id){
  try{
    if(id === "trade") return `Graded against ${CAL.n.toLocaleString()} real trades`;
    if(id === "optimizer"){ const n = (typeof tradeLeagues === "function" ? tradeLeagues() : cbLeagues()).filter(y => typeof tradeWin !== "function" || tradeWin(y.lg).open).length; return n ? `${n} league${n > 1 ? "s" : ""} open to trades` : "Every league is closed to trades"; }
    if(id === "start"){ const m = fixCounts().monitor; return m ? `${m} game-time call${m > 1 ? "s" : ""} to make` : "Settle any close call"; }
  }catch(_){ }
  return "";
}
function goOn(id){ const v = S.view; return id === "optimizer" ? v === "optimizer" : v === "ask" && typeof TOOL !== "undefined" && TOOL.mode === id; }
function goTilesHTML(){
  return `<section class="gotools" aria-label="Your go-to tools"><div class="lab">Your go-to tools<small>FFU originals</small></div>${GOTOOLS.map(t => `<button class="gt" style="--c:${t.col}" ${t.attr}><span class="ffu">FFU</span><i>${svgI(t.ic, 18)}</i><b>${t.label}</b><small>${t.sub}</small><em>${esc(goLive(t.id))} →</em></button>`).join("")}</section>`;
}
function goRowSync(){
  const top = $("top"), feed = $("hfeed"); if(!top || !feed) return;
  let row = $("gorow");
  if(!row){ row = document.createElement("nav"); row.id = "gorow"; row.className = "gorow"; row.setAttribute("aria-label", "Go-to tools"); feed.after(row); }
  const show = !!(S.results && S.results.length) && !["home","connect","loading"].includes(S.view);
  document.body.classList.toggle("gopage", show);
  row.hidden = !show; if(!show) return;
  const h = `<span class="gl">Go-to</span>` + GOTOOLS.map(t => `<button style="--c:${t.col}" ${t.attr}${goOn(t.id) ? ' aria-current="page"' : ""}><i>${svgI(t.ic, 16)}</i>${t.short}</button>`).join("");
  if(row.innerHTML !== h) row.innerHTML = h;
}
{ const _vh = viewHome; viewHome = function(){ const h = _vh.apply(this, arguments), at = h.indexOf("</h1></section>");
    return at < 0 ? goTilesHTML() + h : h.slice(0, at + 15) + goTilesHTML() + h.slice(at + 15); }; }
{ const _rc = renderChrome; renderChrome = function(){ const r = _rc.apply(this, arguments); try{ goRowSync(); }catch(_){ } return r; }; }

// Dec 19: links to the public pages (the trade database) open in a new tab, so the app keeps its place
document.addEventListener("click", e => { const el = e.target.closest("[data-href]"); if(!el) return;
  e.preventDefault(); try{ USE.hit("database"); }catch(_){ }
  const w = window.open(el.dataset.href, "_blank", "noopener"); if(!w) location.href = el.dataset.href; });
