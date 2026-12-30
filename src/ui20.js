/* =====================================================================
   Game-day alerts + week label (Nov 29, 2026)
   Alerts: phone notifications through the installed app (Web Push). A scheduled check (/api/push,
   every 3 minutes from Supabase) sends one when a starter is newly ruled Out/Doubtful before his game,
   and a heads-up about 2 hours before each kickoff slot. Turn on in Injury Watch or Settings.
   On iPhone this needs FFU added to the Home Screen (Apple only allows web notifications there).
   Week label: the week switcher is a small "Wk 12" label; tap it for the arrows.
   ===================================================================== */
const PUSH = {
  ok: () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
  ios: () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  installed: () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
  sub: null, busy: false, msg: null,
};
async function alertState(){   // was also called pushState, which replaced ui5.js's account sync (it never uploaded)
  if(!PUSH.ok()) return PUSH.ios() && !PUSH.installed() ? "install" : "unsupported";
  if(Notification.permission === "denied") return "denied";
  try{ const reg = await navigator.serviceWorker.ready; PUSH.sub = await reg.pushManager.getSubscription(); }catch(e){ PUSH.sub = null; }
  return PUSH.sub && store.get("pushOn", false) ? "on" : "off";
}
const b64ToU8 = s => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function pushOn(){
  if(PUSH.busy) return; PUSH.busy = true; PUSH.msg = null; pushPaint();
  try{
    if(!S.userId) throw new Error("Connect your Sleeper username first.");
    const perm = await Notification.requestPermission();
    if(perm !== "granted") throw new Error(perm === "denied" ? "Notifications are blocked for FFU. Turn them on in your phone's Settings, then try again." : "Notifications weren't allowed.");
    const { key } = await (await fetch("/api/push?op=key")).json();
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
    const r = await fetch("/api/push?op=subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: sub.toJSON(), user_id: S.userId, username: S.username || "" }) });
    if(!r.ok) throw new Error("FFU couldn't save this device. Try again in a moment.");
    PUSH.sub = sub; store.set("pushOn", true); showToast("✓ Game-day alerts on");
    fetch("/api/push?op=test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
  }catch(e){ PUSH.msg = e.message || "Something went wrong."; }
  finally{ PUSH.busy = false; pushPaint(); }
}
async function pushOff(){
  PUSH.busy = true; pushPaint();
  try{ const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if(sub){ await fetch("/api/push?op=unsubscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    store.set("pushOn", false); PUSH.sub = null; showToast("Game-day alerts off");
  }finally{ PUSH.busy = false; pushPaint(); }
}
async function pushTest(){
  if(!PUSH.sub) return;
  const r = await fetch("/api/push?op=test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: PUSH.sub.endpoint }) }).catch(() => null);
  showToast(r && r.ok ? "✓ Test sent: it should arrive in a few seconds" : "Couldn't send a test right now");
}
// the card (Injury Watch) and the row (Settings) fill themselves in once the state is known
function pushCard(){ return `<section class="pushcard glass" id="pushCard" aria-live="polite"><div class="pc-t"><b>Game-day alerts</b><small>Checking…</small></div></section>`; }
function pushRow(){ return `<div class="srow" id="pushRow"><span>Game-day alerts<small style="display:block;color:var(--ink-3)">Checking…</small></span></div>`; }
async function pushPaint(){
  const st = await alertState(), card = $("pushCard"), row = $("pushRow");
  const lead = {
    on: "On for this device. You'll get a notification when a starter is ruled out, and a heads-up about 2 hours before each kickoff window.",
    off: "A notification when one of your starters is ruled out before his game, and a heads-up about 2 hours before each kickoff window.",
    install: "On iPhone, add FFU to your Home Screen first: tap Share, then Add to Home Screen, and open FFU from there.",
    denied: "Notifications are blocked for FFU. Turn them on in your phone's Settings for FFU, then come back.",
    unsupported: "This browser can't show notifications from websites. Try FFU in Safari (added to the Home Screen) or Chrome."
  }[st];
  const btn = PUSH.busy ? `<button class="ghost sm" disabled>Working…</button>`
    : st === "on" ? `<button class="ghost sm" data-pushtest="1">Send a test</button><button class="ghost sm" data-pushoff="1">Turn off</button>`
    : st === "off" ? `<button class="cbtn sm" data-pushon="1">Turn on</button>` : "";
  if(card){ card.className = `pushcard glass ${st}`; card.innerHTML = `<div class="pc-t"><b>${st === "on" ? "✓ " : ""}Game-day alerts</b><small>${esc(lead)}</small>${PUSH.msg ? `<small class="pc-err">${esc(PUSH.msg)}</small>` : ""}</div><div class="pc-b">${btn}</div>`; }
  if(row){ row.innerHTML = `<span>Game-day alerts<small style="display:block;color:var(--ink-3)">${st === "on" ? "On for this device" : st === "off" ? "Starters ruled out, and kickoff heads-ups" : esc(lead)}</small>${PUSH.msg ? `<small style="display:block;color:#FF9A9D">${esc(PUSH.msg)}</small>` : ""}</span>${btn}`; }
}
document.addEventListener("click", e => { const el = e.target.closest("[data-pushon],[data-pushoff],[data-pushtest]"); if(!el) return;
  if(el.dataset.pushon) pushOn(); else if(el.dataset.pushoff) pushOff(); else pushTest(); });
// put the card on Injury Watch and the row in Settings
{ const base = viewInjuries; viewInjuries = function(){ const h = base(), i = h.indexOf(`<div class="injlive">`); setTimeout(pushPaint, 0); return i < 0 ? h + pushCard() : h.slice(0, i) + pushCard() + h.slice(i); }; }
if(typeof slpSettingsRow === "function"){ const base = slpSettingsRow; slpSettingsRow = function(){ setTimeout(pushPaint, 0); return pushRow() + base(); }; }

/* ---------- open the right screen from a notification ---------- */
function ffuGoTo(v){ if(!v || !VIEWS.has(v)) return; const t = () => { if(S.results.length) go(v); else setTimeout(t, 600); }; t(); }
var FFU_QS = location.search;   // kept for tools that load later (Leaguemate Report reads ?u=)
{ const q = new URLSearchParams(location.search).get("go"); if(q){ ffuGoTo(q); try{ history.replaceState(null, "", location.pathname + location.hash); }catch(e){} } }
// ?ask=<text>: run it through the ask bar once leagues are loaded (the trade database's "Build offer" links: "trade A for B")
{ const q = new URLSearchParams(location.search).get("ask"); if(q && q.length < 300){ try{ history.replaceState(null, "", location.pathname + location.hash); }catch(e){}
  const t = () => { if(S.results.length && typeof askFromText === "function") askFromText(q); else setTimeout(t, 600); }; t(); } }
if("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if(e.data && e.data.ffuGo) ffuGoTo(e.data.ffuGo); });

/* ---------- week label: small until you need the arrows ---------- */
(() => {
  const w = $("wkctl"), lab = $("wklabel"); if(!w || !lab) return;
  w.classList.add("wkmini"); lab.setAttribute("role", "button"); lab.setAttribute("tabindex", "0"); lab.setAttribute("aria-label", "Change week");
  let t = 0; const close = () => w.classList.remove("open");
  const open = () => { w.classList.add("open"); clearTimeout(t); t = setTimeout(close, 5000); };
  lab.addEventListener("click", () => w.classList.contains("open") ? close() : open());
  lab.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); open(); } });
  w.addEventListener("click", e => { if(e.target.closest("button")) open(); });
  document.addEventListener("click", e => { if(!w.contains(e.target)) close(); });
})();
