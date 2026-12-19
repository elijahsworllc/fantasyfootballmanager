/* ---------- launch basics (Dec 2026): legal footer, Report a problem, Privacy and terms in Settings ---------- */
const FFU_MAIL = "hello@fantasyfootballuniverse.com";
function legalFootHTML(){
  return `<footer class="ffoot"><nav><a href="/database">Trade database</a><a href="/waitlist">Waitlist</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><button type="button" data-ffreport="1">Report a problem</button><a href="/developers.html">Data API</a></nav>
    <p>Fantasy Football Universe is independent and not affiliated with or endorsed by the NFL, NFLPA, Sleeper, ESPN or FantasyCalc.</p>
    <p class="c">© ${new Date().getFullYear()} Fantasy Football Universe</p></footer>`;
}
// the footer closes the Home layouts built on homeFoot (Week Path, Focus, Launcher, League hub; not the old Classic one)
{ const _hf = homeFoot; homeFoot = function(){ return _hf.apply(this, arguments) + legalFootHTML(); }; }
// the welcome (connect) screen gets the same footer, so Privacy and Terms are one tap away before anyone types a username
{ const _vc = viewConnect; viewConnect = function(){ return _vc.apply(this, arguments) + legalFootHTML(); }; }
// two rows at the end of Settings
{ const _rs = renderSettings; renderSettings = function(){
  const rows = `<div class="srow"><span>Something not working?</span><button class="ghost" data-ffreport="1">Report a problem</button></div>
    <div class="srow"><span>Privacy and terms</span><span class="fflinks"><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></span></div>`;
  return _rs.apply(this, arguments).replace('<p class="note">', rows + '<p class="note">'); }; }

function reportOpen(){
  const el = $("sheet"); if(!el) return;
  el.innerHTML = `<div class="sheet-bg" data-ffrx="1"></div><section class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="ffrTitle"><button class="sheet-x" data-ffrx="1" aria-label="Close">✕</button>
    <h2 id="ffrTitle" class="h2" style="font-size:24px">Report a problem</h2>
    <p class="sub">Tell us what happened. Send opens an email to the FFU team with the details below already filled in.</p>
    <textarea id="ffrText" class="ffrtext" rows="5" placeholder="What were you doing, and what went wrong?"></textarea>
    <label class="ffrchk"><input type="checkbox" id="ffrInfo" checked> Include the screen I was on, my browser and device (no passwords or Sleeper sign-in)</label>
    <div class="ffrbtns"><button class="ghost" data-ffrx="1">Cancel</button><button class="ghost tint" data-ffrsend="1">Send</button></div></section>`;
  el.dataset.who = "ffr"; el.hidden = false;
  setTimeout(()=>{ const t = $("ffrText"); if(t) t.focus(); }, 60);
}
function reportSend(){
  const text = (($("ffrText") || {}).value || "").trim(), info = ($("ffrInfo") || {}).checked;
  const lines = [text || "(no description)"];
  if(info){ let sw = ""; try{ sw = navigator.serviceWorker && navigator.serviceWorker.controller ? "yes" : "no"; }catch(_){}
    lines.push("", "----", `Screen: ${(typeof S !== "undefined" && S.view) || "home"}`, `Leagues loaded: ${(typeof S !== "undefined" && S.results ? S.results.length : 0)}`,
      `Page: ${location.pathname}${location.search}`, `Browser: ${navigator.userAgent}`, `Screen size: ${innerWidth}×${innerHeight}`, `Installed app: ${matchMedia("(display-mode: standalone)").matches ? "yes" : "no"} · offline helper: ${sw}`, `Time: ${new Date().toString()}`); }
  location.href = `mailto:${FFU_MAIL}?subject=${encodeURIComponent("FFU problem report")}&body=${encodeURIComponent(lines.join("\n"))}`;
  const sh = $("sheet"); if(sh){ sh.hidden = true; sh.innerHTML = ""; sh.dataset.who = ""; }
  try{ showToast("Opening your email app…"); }catch(_){}
}
document.addEventListener("click", e=>{ const el = e.target.closest("[data-ffreport],[data-ffrx],[data-ffrsend]"); if(!el) return;
  e.preventDefault();
  if(el.dataset.ffreport) return reportOpen();
  if(el.dataset.ffrsend) return reportSend();
  const sh = $("sheet"); if(sh){ sh.hidden = true; sh.innerHTML = ""; sh.dataset.who = ""; }
});
