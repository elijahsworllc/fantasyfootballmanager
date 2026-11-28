/* =====================================================================
   Sign in with Sleeper (beta, Nov 25, 2026)
   Make lineup, waiver and trade moves from the Command Center. Requests go through /api/sleeper, a
   pass-through to Sleeper's own GraphQL (the same calls sleeper.com makes). The Sleeper session stays
   on this device only (localStorage "ffu:slp*", never synced to an FFU account). Every move:
   preview → confirm → send → read back from Sleeper → marked done only when the read-back matches.
   ===================================================================== */
const SLP = {
  tok(){ try{ return localStorage.getItem("ffu:slpTok") || ""; }catch(e){ return ""; } },
  user(){ try{ return JSON.parse(localStorage.getItem("ffu:slpUser") || "null"); }catch(e){ return null; } },
  save(tok, user){ try{ localStorage.setItem("ffu:slpTok", tok); localStorage.setItem("ffu:slpUser", JSON.stringify(user)); }catch(e){} },
  clear(){ try{ localStorage.removeItem("ffu:slpTok"); localStorage.removeItem("ffu:slpUser"); }catch(e){} },
  sheet:null, busy:false, msg:null, msgKind:"err", plan:null, results:null
};
// moves only go out for the Sleeper account this screen is showing
function slpOn(){ const u = SLP.user(); return !!(SLP.tok() && u && S.userId && String(u.user_id) === String(S.userId)); }
async function slp(op, variables, tokOverride){
  const ctl = typeof AbortController === "function" ? new AbortController() : null, tm = ctl && setTimeout(() => ctl.abort(), 25000);
  const headers = {"Content-Type":"application/json"}, tk = tokOverride || SLP.tok(); if(tk) headers["x-sleeper-token"] = tk;
  let r;
  try{ r = await fetch(FFU_API + "/api/sleeper", {method:"POST", headers, body:JSON.stringify({op, variables}), signal: ctl ? ctl.signal : undefined, cache:"no-store"}); }
  catch(e){ throw Object.assign(new Error(e.name === "AbortError" ? "Sleeper didn't answer in time. Try again in a minute." : `Couldn't reach the FFU server (${e.message || e.name}). Check your connection and try again.`), {code:"network"}); }
  finally{ if(tm) clearTimeout(tm); }
  const j = await r.json().catch(()=>({}));
  if(r.status === 401 && op !== "login" && !tokOverride){ SLP.clear(); render(); }
  if(!r.ok) throw Object.assign(new Error(j.error || `Sleeper request failed (${r.status})`), {code:j.code, status:r.status});
  return j.data;
}
const norm = a => (a || []).map(x => x == null || x === "" ? "0" : String(x));
const same = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

/* ---------- plans: what would be sent, in words and as the exact request ---------- */
function lineupPlan(r){
  if(!r || !r.moves || !r.opt || !r.roster) return null;
  const mv = movesFor(r); if(!mv.length) return null;
  return {kind:"lineup", lid:r.league.league_id, name:r.league.name, rid:r.roster.roster_id, round:S.week, current:r.current.slice(), starters:norm(r.opt),
    lines:mv.map(m => m.a ? `${m.slot}: start ${m.a.full}${m.b ? ` for ${m.b.full}` : ""}` : `Bench ${m.b ? m.b.full : ""}`)};
}
function waiverPlan(lid, add, drop, bid){
  const x = (S.raw || []).find(z => z.lg && z.lg.league_id === lid); if(!x || !x.mine) return null;
  const faab = (x.lg.settings || {}).waiver_type === 2;
  return {kind:"waiver", lid, name:x.lg.name, rid:x.mine.roster_id, add, drop:drop || null, bid:faab && bid != null ? Math.max(0, Math.round(+bid)) : null,
    lines:[`Claim ${pname(add)}`].concat(drop ? [`Drop ${pname(drop)}`] : []).concat(faab && bid != null ? [`Bid $${Math.round(+bid)}`] : faab ? ["Bid $0"] : ["Uses your waiver priority"])};
}
function tradePlan(){
  const b = (S.bp || []).find(z => z.lg.league_id === TR.lid); if(!b || TR.partner == null) return null;
  const them = b.teams.find(t => t.rid === TR.partner); if(!them) return null;
  if(TR.give.concat(TR.get).some(a => a.pk)) return {kind:"trade", blocked:"Trades with draft picks can't be sent from here yet. Open the league in Sleeper to send this one.", lid:TR.lid, name:b.lg.name, lines:[]};
  return {kind:"trade", lid:TR.lid, name:b.lg.name, rid:b.me.rid, them:TR.partner, themName:them.name, give:TR.give.map(a => String(a.id)), get:TR.get.map(a => String(a.id)),
    lines:[`You send: ${TR.give.map(a => a.name).join(", ")}`, `You get: ${TR.get.map(a => a.name).join(", ")}`, `To: ${them.name}`]};
}
function planVars(p){
  if(p.kind === "waiver"){ const v = {league_id:p.lid, k_adds:[p.add], v_adds:[p.rid]};
    if(p.drop){ v.k_drops = [p.drop]; v.v_drops = [p.rid]; }
    if(p.bid != null){ v.k_settings = ["waiver_bid"]; v.v_settings = [p.bid]; }
    return v; }
  if(p.kind === "trade"){ const adds = {}, drops = {};
    for(const id of p.get){ adds[id] = p.rid; drops[id] = p.them; }      // add: where it goes · drop: where it leaves from
    for(const id of p.give){ adds[id] = p.them; drops[id] = p.rid; }
    return {league_id:p.lid, k_adds:Object.keys(adds), v_adds:Object.values(adds), k_drops:Object.keys(drops), v_drops:Object.values(drops), draft_picks:null, waiver_budget:null}; }
  return null;
}

/* ---------- running a plan ---------- */
async function runLineup(p){
  const legs = await slp("matchup_legs", {league_id:p.lid, round:p.round});
  const mine = (legs || []).find(l => l.roster_id === p.rid);
  if(!mine) throw new Error("No matchup this week in this league.");
  if(same(mine.starters, p.starters)) return "Already set in Sleeper.";
  if(!same(mine.starters, p.current)) throw new Error("Your lineup changed in Sleeper since this screen loaded. Refresh, then try again.");
  await slp("update_matchup_leg", {league_id:p.lid, roster_id:p.rid, round:p.round, leg:mine.leg || p.round, starters:p.starters});
  const back = ((await slp("matchup_legs", {league_id:p.lid, round:p.round})) || []).find(l => l.roster_id === p.rid);
  if(!back || !same(back.starters, p.starters)) throw new Error("Sleeper accepted the change but shows a different lineup. Open the league in Sleeper to check.");
  store.set(doneKey(p.lid), true);
  return "Set and confirmed in Sleeper.";
}
async function runPlan(p){
  if(p.kind === "lineup") return runLineup(p);
  if(p.kind === "waiver"){ const t = await slp("submit_waiver_claim", planVars(p)); if(!t || !t.transaction_id) throw new Error("Sleeper didn't return the claim."); return `Claim submitted (${(t.status || "pending").replace(/_/g, " ")}).`; }
  if(p.kind === "trade"){ const t = await slp("propose_trade", planVars(p)); if(!t || !t.transaction_id) throw new Error("Sleeper didn't return the offer."); return "Offer sent in Sleeper."; }
  throw new Error("Unknown move.");
}
async function confirmPlans(){
  const plans = SLP.plan || []; SLP.busy = true; SLP.results = plans.map(() => ({state:"wait"})); renderSlp();
  for(let i = 0; i < plans.length; i++){
    SLP.results[i] = {state:"run"}; renderSlp();
    try{ SLP.results[i] = {state:"ok", msg:await runPlan(plans[i])}; if(navigator.vibrate && !reduceMotion()) try{ navigator.vibrate(12); }catch(_){} }
    catch(e){ SLP.results[i] = {state:"err", msg:e.message}; if(e.status === 401) break; }
    renderSlp();
  }
  SLP.busy = false; renderSlp();
  const ok = SLP.results.filter(r => r.state === "ok").length;
  if(ok){ showToast(ok === plans.length ? (plans.length > 1 ? `All ${ok} done in Sleeper` : "Done in Sleeper") : `${ok} of ${plans.length} done in Sleeper`); SKY.pulse(false); ffuLand();
    if(plans.some(p => p.kind === "lineup")) setTimeout(() => { try{ loadAll(S.week, {quiet:true}); }catch(_){} }, 1500); }
  render();
}

/* ---------- the sheet: connect, preview, results ---------- */
function openSlp(mode, plans){ SLP.sheet = mode; SLP.msg = null; SLP.plan = plans || null; SLP.results = null; renderSlp(); }
function closeSlp(){ if(SLP.busy) return; SLP.sheet = null; renderSlp(); }
function renderSlp(){
  const el = $("sheet"); if(!el) return;
  if(!SLP.sheet){ if(!el.hidden && el.dataset.who === "slp"){ el.classList.add("closing"); setTimeout(() => { el.hidden = true; el.classList.remove("closing"); el.innerHTML = ""; el.dataset.who = ""; }, 260); } return; }
  const keepWho = $("slpWho") ? $("slpWho").value : (SLP.user() || {}).username || S.username || "";
  const msg = SLP.msg ? `<div class="acmsg ${SLP.msgKind}" role="${SLP.msgKind === "err" ? "alert" : "status"}">${esc(SLP.msg)}</div>` : "";
  let h = `<div class="sheet-bg" data-slpx="1"></div><section class="sheet-card slpcard" role="dialog" aria-modal="true" aria-labelledby="slpTitle"><button class="sheet-x" data-slpx="1" aria-label="Close">✕</button>`;
  if(SLP.sheet === "connect"){
    const phone = typeof IS_PHONE !== "undefined" && IS_PHONE, added = store.get("slpHelperAdded", false);
    const desk = `<p class="slpstep-t">Drag this button to your bookmarks bar:</p><a class="slphelper" href="${slpHelperHref()}" data-slphelpdrag="1" draggable="true">${FFU_MARK(18)} FFU Connect</a>`;
    const mob = `<button class="ghost tint sm" type="button" data-slpcopyhelper="1">${SLP.copied ? "Copied ✓" : "Copy the helper"}</button>
        <ol class="slpmini"><li>Bookmark this page (Share → Add Bookmark, or the ☆ in Chrome) and name it <b>FFU Connect</b>.</li><li>Edit that bookmark and replace its address with what you copied.</li></ol>`;
    h += `<div class="slphead"><span class="slpbeta">Beta</span><h2 id="slpTitle" class="h2" style="font-size:24px">Connect your Sleeper account</h2>
        <p class="sub">Sleeper asks for a quick human check when you sign in, and that check only works on Sleeper's own site. So you sign in there, and a small FFU helper hands that sign-in back to this screen.</p></div>
      ${msg}
      ${SLP.busy ? `<div class="acmsg ok" role="status">Checking your sign-in with Sleeper…</div>` : ""}
      <ol class="slpsteps">
        <li><b>Add the FFU Connect helper</b> <small>${added ? "Done once, works from now on." : "One time only."}</small>
          ${phone ? mob + `<details class="slpalt"><summary>On a computer?</summary>${desk}</details>` : desk + `<details class="slpalt"><summary>On a phone?</summary>${mob}</details>`}</li>
        <li><b>Sign in at sleeper.com</b> <small>Use the website, not the app, and finish Sleeper's human check there.</small>
          <button class="cbtn" type="button" data-slpopen="1">Open sleeper.com ↗</button></li>
        <li><b>Tap FFU Connect while you're on sleeper.com</b> <small>${phone ? "Open your bookmarks and tap it. On Android, type FFU Connect in the address bar and pick the bookmark." : "Click it in your bookmarks bar."} It finds your sign-in, checks it with Sleeper and sends it here. If this screen doesn't connect by itself, it shows a code to paste below.</small></li>
      </ol>
      <form id="slpCodeForm" class="slpform">
        <label class="lab" for="slpCode">Connect code (only if asked)</label>
        <div class="slpcode"><input class="acin" id="slpCode" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ffu1.…"><button class="cbtn" type="submit" ${SLP.busy ? "disabled" : ""}>Connect</button></div>
      </form>
      <ul class="acperks slpfine">
        <li>The helper runs only when you tap it, only on sleeper.com, and only talks to Sleeper and this screen.</li>
        <li>Your Sleeper sign-in stays on this device. FFU's server passes your moves to Sleeper and never stores it. Disconnect any time in Settings.</li>
        <li>Sleeper doesn't officially support outside apps making moves, so this can stop working without notice. The Open in Sleeper buttons always work.</li>
      </ul>
      <details class="slpalt" id="slpPwAlt"><summary>Sign in with your password instead</summary>
        <p class="sub" style="font-size:13px">Sleeper usually asks for its human check here too, which only works on its own site, so this rarely gets through.</p>
        <form id="slpForm" class="slpform" autocomplete="on">
          <label class="lab" for="slpWho">Sleeper username, email or phone</label><input class="acin" id="slpWho" name="username" autocomplete="username" value="${esc(keepWho)}" required>
          <label class="lab" for="slpPw">Sleeper password</label><input class="acin" id="slpPw" name="password" type="password" autocomplete="current-password" required>
          <button class="ghost wide" type="submit" ${SLP.busy ? "disabled" : ""}>${SLP.busy ? "Connecting…" : "Sign in"}</button>
        </form></details>`;
  } else if(SLP.sheet === "plan"){
    const plans = SLP.plan || [], R = SLP.results, done = R && !SLP.busy;
    const kinds = new Set(plans.map(p => p.kind)), trade = kinds.has("trade");
    const title = trade ? "Send this trade offer?" : kinds.has("waiver") ? "Submit this claim?" : plans.length > 1 ? `Set ${plans.length} lineups?` : "Set this lineup?";
    h += `<div class="slphead"><span class="slpbeta">Beta</span><h2 id="slpTitle" class="h2" style="font-size:24px">${done ? "Done" : title}</h2>
      <p class="sub">${done ? "Here's what Sleeper confirmed." : `As <b style="color:var(--ink)">@${esc((SLP.user() || {}).username || "")}</b> in Sleeper. ${trade ? "They'll see it right away." : "Nothing changes until you confirm."}`}</p></div>${msg}
      <div class="slplist">${plans.map((p, i) => { const r = R && R[i];
        const st = !r ? "" : r.state === "ok" ? `<span class="slpst ok">✓</span>` : r.state === "err" ? `<span class="slpst err">!</span>` : r.state === "run" ? `<span class="slpst run" aria-label="Working"></span>` : `<span class="slpst wait"></span>`;
        return `<div class="slpitem">${st}<div class="t"><b>${esc(p.name)}</b>${p.lines.map(l => `<small>${esc(l)}</small>`).join("")}${r && r.msg ? `<small class="${r.state === "err" ? "e" : "o"}">${esc(r.msg)}</small>` : ""}${r && r.state === "err" ? `<a class="linkb" href="${leagueLink(p.lid)}" target="_blank" rel="noopener">Open in Sleeper ${ICON.ext}</a>` : ""}</div></div>`; }).join("")}</div>
      ${done ? `<button class="cbtn wide" data-slpx="1">Close</button>` : `<button class="cbtn wide" data-slpgo="1" ${SLP.busy ? "disabled" : ""}>${SLP.busy ? "Working…" : trade ? "Send offer in Sleeper" : "Confirm in Sleeper"}</button>
      <button class="ghost wide" data-slpx="1" ${SLP.busy ? "disabled" : ""}>Cancel</button>`}`;
  }
  h += `</section>`;
  el.dataset.who = "slp"; el.innerHTML = h; el.hidden = false;
}
async function slpConnect(who, pw){
  SLP.busy = true; SLP.msg = null; renderSlp();
  try{
    const u = await slp("login", {who:who.trim(), password:pw});
    if(!u || !u.token){ SLP.msg = u && u.verification ? "Sleeper wants extra verification for this sign-in (a code or a captcha). Sign in once in the Sleeper app or at sleeper.com, then try again here." : "Sleeper didn't accept that sign-in. Check the username and password."; SLP.msgKind = "err"; return; }
    if(S.userId && String(u.user_id) !== String(S.userId)){ SLP.msg = `That's @${u.username || u.display_name}, but this screen shows @${S.username}. Sign in with the account whose leagues you're looking at.`; SLP.msgKind = "err"; return; }
    SLP.save(u.token, {user_id:String(u.user_id), username:u.username, display_name:u.display_name});
    SLP.sheet = null; showToast(`Connected to Sleeper as @${u.username || u.display_name}`); render();
  }catch(e){ SLP.msg = /human|captcha|verif/i.test(e.message || "") ? "Sleeper wants its human check for this sign-in, and that only works on sleeper.com. Use the three steps above instead: sign in on Sleeper's site, then tap FFU Connect." : e.message; SLP.msgKind = "err"; }
  finally{ SLP.busy = false; renderSlp(); }
}
document.addEventListener("submit", e => { if(e.target.id !== "slpForm") return; e.preventDefault(); slpConnect($("slpWho").value, $("slpPw").value); });

/* ---------- entry points ---------- */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-slpx],[data-slpgo],[data-slpconnect],[data-slpout],[data-slplineup],[data-slpall],[data-slpclaim],[data-slptrade],[data-slphide]"); if(!el) return;
  const d = el.dataset;
  if(d.slpx){ closeSlp(); return; }
  if(d.slpgo){ confirmPlans(); return; }
  if(d.slpconnect){ openSlp("connect"); return; }
  if(d.slpout){ SLP.clear(); showToast("Disconnected from Sleeper"); render(); return; }
  if(d.slphide){ store.set("slpNudge", false); render(); return; }
  if(!slpOn()){ openSlp("connect"); return; }
  if(d.slplineup){ const p = lineupPlan(S.results.find(r => r.league && r.league.league_id === d.slplineup)); if(p) openSlp("plan", [p]); else showToast("Nothing to change in this lineup"); return; }
  if(d.slpall){ const plans = slpLineupQueue().map(lineupPlan).filter(Boolean); if(plans.length) openSlp("plan", plans); return; }
  if(d.slpclaim){ const [lid, add, drop, bid] = d.slpclaim.split("|"); const p = waiverPlan(lid, add, drop || null, bid === "" ? null : bid); if(p) openSlp("plan", [p]); return; }
  if(d.slptrade){ const p = tradePlan(); if(!p) return; if(p.blocked){ showToast(p.blocked); return; } openSlp("plan", [p]); return; }
});
// leagues whose lineup still has a real change to make, most urgent first
function slpLineupQueue(){ return S.results.filter(r => r.league && r.moves && movesFor(r).length && !isDone(r.league.league_id) && (r.sev === "crit" || r.sev === "up")).sort((a, b) => (a.sev === "crit" ? 0 : 1) - (b.sev === "crit" ? 0 : 1)); }
function slpBar(){
  if(slpOn()){ const q = slpLineupQueue(); return q.length ? `<section class="slpbar glass"><div class="t"><b>Set ${q.length === 1 ? "this lineup" : `all ${q.length} lineups`} from here</b><small>Preview every change, then confirm once. Sleeper confirms each one.</small></div><button class="primary sm" data-slpall="1">Review ${q.length} →</button></section>` : ""; }
  if(store.get("slpNudge", true) === false) return "";
  return `<section class="slpbar glass"><div class="t"><b>Skip the trip to Sleeper</b><small>Connect your Sleeper account (beta) to set lineups, claim players and send trades right here.</small></div><button class="ghost tint sm" data-slpconnect="1">Connect</button><button class="iconbtn sm" data-slphide="1" aria-label="Hide this">✕</button></section>`;
}
function slpSettingsRow(){
  const u = SLP.user();
  return `<div class="srow"><span>Sleeper moves <small class="slpbeta">Beta</small><small style="display:block;color:var(--ink-3)">${slpOn() ? `Connected as @${esc(u.username || u.display_name || "")} on this device` : "Set lineups, claim players and send trades from here"}</small></span>${slpOn() ? `<button class="ghost sm" data-slpout="1">Disconnect</button>` : `<button class="ghost tint sm" data-slpconnect="1">Connect</button>`}</div>`;
}
{ const _rs = renderSettings; renderSettings = function(){ return _rs().replace('<div class="srow"><label for="homeSel">', slpSettingsRow() + '<div class="srow"><label for="homeSel">'); }; }
function slpClaimBtn(lid, add, drop, bid, faab){
  if(!slpOn() || !add) return "";
  return ` <button class="ghost tint sm slpclaim" data-slpclaim="${esc(lid)}|${esc(add)}|${esc(drop || "")}|${faab && bid != null ? Math.round(bid) : ""}">Claim${faab && bid != null ? ` $${Math.round(bid)}` : ""}</button>`;
}

// the FFU mark gives one quick turn when a move lands in Sleeper
function ffuLand(){
  if(reduceMotion()) return;
  document.querySelectorAll("#markBtn .hm, .ccrail .jrhome .ffum").forEach(el => {
    el.classList.remove("spin", "land"); void el.getBoundingClientRect(); el.classList.add("land");
    setTimeout(() => el.classList.remove("land"), 950);
  });
}

/* ---------- FFU Connect: sign in on sleeper.com (where Sleeper's human check runs), then hand the session back ----------
   The helper is a bookmarklet. When tapped on sleeper.com it looks for Sleeper's sign-in in that page's own storage,
   asks Sleeper's /graphql who it belongs to, and passes it to this screen with postMessage (only to this site's origin).
   If this tab can't be reached, it shows a "ffu1." code to paste instead. It never sends anything anywhere else. */
function slpHelperFn(FFU){
  var esc = function(x){ return String(x == null ? "" : x).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };
  if(!/(^|\.)sleeper\.(com|app)$/.test(location.hostname)){ alert("FFU Connect works on sleeper.com. Open sleeper.com, sign in, then tap FFU Connect again."); return; }
  var old = document.getElementById("ffu-connect"); if(old) old.remove();
  var box = document.createElement("div"); box.id = "ffu-connect";
  box.setAttribute("style", "position:fixed;z-index:2147483647;left:50%;top:14px;transform:translateX(-50%);width:min(92vw,430px);box-sizing:border-box;padding:18px 18px 16px;border-radius:16px;background:#0B1030;color:#EAF0FF;font:15px/1.45 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;text-align:left;box-shadow:0 20px 60px rgba(0,0,0,.6),inset 0 0 0 1px rgba(160,140,255,.45)");
  var btn = "display:inline-block;margin-top:10px;padding:9px 14px;border-radius:10px;border:0;font:600 14px system-ui,sans-serif;cursor:pointer;";
  var say = function(html){ box.innerHTML = '<b style="display:block;font-size:16px;margin:0 26px 6px 0">FFU Connect</b>' + html + '<button id="ffu-x" aria-label="Close" style="position:absolute;top:8px;right:10px;background:none;border:0;color:#9AA3C7;font-size:20px;cursor:pointer">\u2715</button>'; document.getElementById("ffu-x").onclick = function(){ box.remove(); }; };
  document.body.appendChild(box); say("Looking for your Sleeper sign-in\u2026");
  var re = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, found = [], keys = [];
  var add = function(v){ if(typeof v !== "string") return; var m = v.match(re); if(m) m.forEach(function(t){ if(found.indexOf(t) < 0) found.push(t); }); };
  [window.localStorage, window.sessionStorage].forEach(function(st){ try{ for(var i = 0; i < st.length; i++){ var k = st.key(i); keys.push(k); add(st.getItem(k)); } }catch(e){} });
  try{ add(document.cookie); }catch(e){}
  var idb = function(){ return new Promise(function(done){ try{ if(!indexedDB.databases) return done(); indexedDB.databases().then(function(list){
      var i = 0; (function next(){ if(i >= list.length) return done(); var d = list[i++]; if(!d || !d.name) return next(); keys.push("idb:" + d.name);
        var rq = indexedDB.open(d.name); rq.onerror = next; rq.onblocked = next;
        rq.onsuccess = function(){ var db = rq.result, names = [].slice.call(db.objectStoreNames); if(!names.length){ db.close(); return next(); }
          try{ var tx = db.transaction(names, "readonly"), left = names.length;
            names.forEach(function(n){ var g = tx.objectStore(n).getAll(); g.onsuccess = function(){ try{ add(JSON.stringify(g.result)); }catch(e){} if(--left === 0){ db.close(); next(); } }; g.onerror = function(){ if(--left === 0){ db.close(); next(); } }; });
          }catch(e){ db.close(); next(); } };
      })(); }, function(){ done(); }); }catch(e){ done(); } }); };
  var who = function(t){ return fetch("/graphql", {method:"POST", credentials:"include", headers:{"content-type":"application/json", "authorization":t, "x-sleeper-graphql-op":"me"}, body:JSON.stringify({operationName:"me", variables:{}, query:"query me { me { user_id username display_name } }"})})
    .then(function(r){ return r.json(); }).then(function(j){ return j && j.data && j.data.me && j.data.me.user_id ? j.data.me : null; }).catch(function(){ return null; }); };
  idb().then(function(){
    var i = 0;
    (function tryNext(){
      if(i >= found.length){
        say('Couldn\u2019t find a Sleeper sign-in on this page. Make sure you\u2019re signed in on sleeper.com (you can see your leagues), then tap FFU Connect again.'
          + '<div style="margin-top:10px;font-size:13px;color:#B7C1E3">Still stuck? Copy these details (storage names only, nothing private) and send them to FFU.</div>'
          + '<button id="ffu-diag" style="' + btn + 'background:#27305A;color:#EAF0FF">Copy details</button>');
        var dg = "FFU Connect: no sign-in found on " + location.host + ". Checked " + found.length + " candidates. Storage: " + keys.join(", ");
        document.getElementById("ffu-diag").onclick = function(){ var b = this; (navigator.clipboard ? navigator.clipboard.writeText(dg) : Promise.reject()).then(function(){ b.textContent = "Copied"; }, function(){ prompt("Copy these details:", dg); }); };
        return;
      }
      var t = found[i++];
      who(t).then(function(me){
        if(!me) return tryNext();
        var sent = false;
        try{ if(window.opener && !window.opener.closed){ window.opener.postMessage({ffuSlp:{tok:t, me:me}}, FFU); sent = true; } }catch(e){}
        var code = "ffu1." + t;
        say('Found <b>@' + esc(me.username || me.display_name) + '</b>. '
          + (sent ? 'Switch back to the FFU tab: it should already say <b>Connected</b>.' : 'Copy this code, switch back to FFU, and paste it into the Connect screen.')
          + (sent ? '<details style="margin-top:10px"><summary style="cursor:pointer;color:#B7C1E3;font-size:13px">FFU didn\u2019t connect? Show the code</summary>' : '<div>')
          + '<textarea id="ffu-code" readonly rows="3" style="display:block;width:100%;box-sizing:border-box;margin-top:10px;padding:8px;border-radius:8px;border:0;background:#050714;color:#BFF6FF;font:12px ui-monospace,monospace;word-break:break-all">' + esc(code) + '</textarea>'
          + '<button id="ffu-copy" style="' + btn + 'background:linear-gradient(120deg,#46E6F5,#9B7BFF);color:#06111C">Copy code</button>'
          + '<div style="margin-top:8px;font-size:12px;color:#8C95B8">This code works like your Sleeper sign-in. Paste it only into FFU, and don\u2019t share it.</div>'
          + (sent ? '</details>' : '</div>'));
        document.getElementById("ffu-copy").onclick = function(){ var b = this, ta = document.getElementById("ffu-code");
          (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(function(){ b.textContent = "Copied \u2713"; }, function(){ ta.focus(); ta.select(); try{ document.execCommand("copy"); b.textContent = "Copied \u2713"; }catch(e){ b.textContent = "Select the code and copy it"; } }); };
      });
    })();
  });
}
const slpHelperHref = () => "javascript:" + encodeURIComponent("(" + slpHelperFn.toString() + ")(" + JSON.stringify(location.origin) + ");void 0");
const SLP_ORIGINS = ["https://sleeper.com", "https://www.sleeper.com", "https://sleeper.app"];
window.addEventListener("message", e => {
  if(!SLP_ORIGINS.includes(e.origin)) return;
  const d = e.data && e.data.ffuSlp; if(!d || typeof d.tok !== "string") return;
  slpUseToken(d.tok);
});
const slpParseCode = v => { const t = String(v || "").trim().replace(/\s+/g, "").replace(/^ffu1\./, ""); return /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(t) ? t : ""; };
async function slpUseToken(tok){
  if(SLP.busy || !tok) return;
  SLP.busy = true; SLP.msg = null; if(SLP.sheet) renderSlp();
  try{
    const d = await slp("me", {}, tok), u = d && d.me;
    if(!u || !u.user_id){ SLP.msg = "Sleeper didn't recognize that sign-in. Sign in again at sleeper.com and tap FFU Connect again."; SLP.msgKind = "err"; return; }
    if(S.userId && String(u.user_id) !== String(S.userId)){ SLP.msg = `That's @${u.username || u.display_name}, but this screen shows @${S.username}. Sign in on sleeper.com with the account whose leagues you're looking at.`; SLP.msgKind = "err"; return; }
    SLP.save(tok, {user_id:String(u.user_id), username:u.username, display_name:u.display_name}); store.set("slpHelperAdded", true);
    SLP.sheet = null; showToast(`Connected to Sleeper as @${u.username || u.display_name}`); render(); if(typeof ffuLand === "function") ffuLand();
  }catch(e){ SLP.msg = e.status === 401 ? "That sign-in has expired. Sign in again at sleeper.com and tap FFU Connect again." : e.message; SLP.msgKind = "err"; }
  finally{ SLP.busy = false; if(SLP.msg && !SLP.sheet) SLP.sheet = "connect"; renderSlp(); }
}
document.addEventListener("submit", e => {
  if(e.target.id !== "slpCodeForm") return; e.preventDefault();
  const t = slpParseCode($("slpCode").value);
  if(!t){ SLP.msg = "That doesn't look like an FFU connect code. Copy the whole code the helper showed (it starts with ffu1.)."; SLP.msgKind = "err"; renderSlp(); return; }
  slpUseToken(t);
});
document.addEventListener("click", e => {
  const el = e.target.closest("[data-slpopen],[data-slpcopyhelper],[data-slphelpdrag]"); if(!el) return;
  if(el.dataset.slpopen){ e.preventDefault(); window.open("https://sleeper.com/login", "_blank"); return; }   // keep the opener so the helper can answer this tab
  if(el.dataset.slphelpdrag){ e.preventDefault(); showToast("Drag FFU Connect to your bookmarks bar, then use it on sleeper.com"); return; }
  if(el.dataset.slpcopyhelper){ const v = slpHelperHref();
    const ok = () => { SLP.copied = true; renderSlp(); setTimeout(() => { SLP.copied = false; if(SLP.sheet === "connect") renderSlp(); }, 4000); };
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(ok, () => { try{ const ta = document.createElement("textarea"); ta.value = v; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); ok(); }catch(_){ showToast("Couldn't copy. Try on a computer instead."); } }); }
});
