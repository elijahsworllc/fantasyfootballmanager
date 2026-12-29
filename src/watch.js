/* =====================================================================
   Game-day scoreboard (Dec 29, 2026): one matchup beside the game. overlay.html does the work; this opens it.
   Chrome, Edge and Firefox on a computer: a small window that stays on top of everything (Document Picture-in-Picture).
   It lives as long as this tab does. Elsewhere: a normal window or tab.
   ===================================================================== */
const OVL = {win:null};
const ovlPip = () => "documentPictureInPicture" in window;
const ovlURL = (lid, pop) => new URL(`overlay.html?u=${encodeURIComponent(S.userId || S.username || "")}${lid ? "&l=" + encodeURIComponent(lid) : ""}${pop ? "&pop=1" : ""}`, location.href.split(/[?#]/)[0]).href;
async function ovlOpen(lid){
  if(ovlPip()) try{
    const w = await documentPictureInPicture.requestWindow({width:380, height:580}), d = w.document, f = d.createElement("iframe");
    d.title = "FFU scoreboard"; d.body.style.cssText = "margin:0;background:#070A1A;overflow:hidden"; d.documentElement.style.height = d.body.style.height = "100%";
    f.title = "Game-day scoreboard"; f.style.cssText = "border:0;width:100%;height:100%;display:block"; f.src = ovlURL(lid, true); d.body.append(f);
    OVL.win = w; w.addEventListener("pagehide", () => { if(OVL.win === w) OVL.win = null; }); return;
  }catch(_){}
  const w = window.open(ovlURL(lid, true), "ffuscore", "popup,width=380,height=620"); OVL.win = w; if(!w) location.href = ovlURL(lid);
}
// while the scoreboard is open with a delay, the app keeps its scoring pop-ups quiet: they'd give the play away
function ovlHush(){ if(!OVL.win || OVL.win.closed) return false; try{ return (JSON.parse(localStorage.getItem("ffu-overlay")) || {}).d > 0; }catch(_){ return false; } }
function ovlCard(r){
  return `<section class="glass ovlcard"><div class="t"><b>Watch with your scoreboard</b><small>${ovlPip() ? "A small window that stays on top of the game while this tab is open." : "Your matchup on its own page, beside the game."} Set the delay to match your stream so scores never spoil a play. On a TV browser, go to ${esc(location.host.replace(/^www\./, ""))}/overlay.</small></div>
    <div class="b"><button class="cbtn sm" data-ovl="${r.lid}">${ovlPip() ? "Pop out scoreboard" : "Open scoreboard"}</button><button class="ghost sm" data-ovltv="${r.lid}">Big-screen view</button></div></section>`;
}
document.addEventListener("click", e => { const t = e.target.closest("[data-ovl],[data-ovltv]"); if(!t) return;
  if(t.dataset.ovl) ovlOpen(t.dataset.ovl); else window.open(ovlURL(t.dataset.ovltv), "_blank"); });
