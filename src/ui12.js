/* =====================================================================
   Sleeper moves (beta, Nov 25, 2026 · reworked Nov 28)
   Every move has two ways out, and nobody has to set anything up for the first:
   - Finish in Sleeper (default): FFU lists the exact changes and opens that league in Sleeper. Coming
     back, FFU reads the lineup from Sleeper's public API and marks it done when the changes are there.
   - One-tap moves (optional, set up once per device): FFU sends the move to Sleeper itself.
   One-tap moves go through /api/sleeper. Requests go through /api/sleeper, a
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
  const lines = [`Trade with ${them.name}`, `You send: ${TR.give.map(a => a.name).join(", ")}`, `You get: ${TR.get.map(a => a.name).join(", ")}`];
  if(TR.give.concat(TR.get).some(a => a.pk)) return {kind:"trade", blocked:"Trades with draft picks can't be sent from here yet.", lid:TR.lid, name:b.lg.name, themName:them.name, lines};
  return {kind:"trade", lid:TR.lid, name:b.lg.name, rid:b.me.rid, them:TR.partner, themName:them.name, give:TR.give.map(a => String(a.id)), get:TR.get.map(a => String(a.id)), lines};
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
function openSlp(mode, plans){ SLP.sheet = mode; SLP.msg = null; if(mode !== "connect"){ SLP.plan = plans || null; SLP.results = null; } renderSlp(); }
function closeSlp(){ if(SLP.busy) return; SLP.sheet = null; renderSlp(); }
function renderSlp(){
  const el = $("sheet"); if(!el) return;
  if(!SLP.sheet){ if(!el.hidden && el.dataset.who === "slp"){ el.classList.add("closing"); setTimeout(() => { el.hidden = true; el.classList.remove("closing"); el.innerHTML = ""; el.dataset.who = ""; }, 260); } return; }
  const keepWho = $("slpWho") ? $("slpWho").value : (SLP.user() || {}).username || S.username || "";
  const msg = SLP.msg ? `<div class="acmsg ${SLP.msgKind}" role="${SLP.msgKind === "err" ? "alert" : "status"}">${esc(SLP.msg)}</div>` : "";
  let h = `<div class="sheet-bg" data-slpx="1"></div><section class="sheet-card slpcard" role="dialog" aria-modal="true" aria-labelledby="slpTitle"><button class="sheet-x" data-slpx="1" aria-label="Close">✕</button>`;
  if(SLP.sheet === "connect"){
    const phone = typeof IS_PHONE !== "undefined" && IS_PHONE, after = SLP.plan && SLP.plan.length;
    const desk = `<ol class="slpsteps">
        <li><b>Drag this button to your bookmarks bar</b><a class="slphelper" href="${slpHelperHref()}" data-slphelpdrag="1" draggable="true">${FFU_MARK(18)} FFU Connect</a><small>No bookmarks bar? Press ${/Mac/.test(navigator.platform) ? "⌘ Shift B" : "Ctrl Shift B"} to show it.</small></li>
        <li><b>Open Sleeper, and sign in if it asks</b><button class="cbtn" type="button" data-slpopen="1">Open Sleeper ↗</button></li>
        <li><b>Click FFU Connect in your bookmarks</b><small>That's it. The Sleeper tab closes and you're back here, connected.</small></li>
      </ol>`;
    const mob = `<ol class="slpsteps">
        <li><b>Copy the setup link</b><button class="cbtn" type="button" data-slpcopyhelper="1">${SLP.copied ? "Copied ✓" : "Copy setup link"}</button></li>
        <li><b>Bookmark this page and name it FFU Connect</b><small>Then edit the bookmark and paste the setup link as its address.</small></li>
        <li><b>Open Sleeper, and sign in if it asks</b><button class="cbtn" type="button" data-slpopen="1">Open Sleeper ↗</button></li>
        <li><b>Open your bookmarks and tap FFU Connect</b><small>On Android, type FFU Connect in the address bar and tap the bookmark.</small></li>
      </ol>`;
    h += `<div class="slphead"><span class="slpbeta">Optional</span><h2 id="slpTitle" class="h2" style="font-size:24px">Let FFU make moves for you</h2>
        <p class="sub">${phone ? "Set up once per device" : "One time, about 30 seconds"}. After that, lineups, claims and trades go to Sleeper with one tap${after ? ", starting with this one" : ""}.</p></div>
      ${msg}
      ${SLP.busy ? `<div class="acmsg ok" role="status">Checking your sign-in with Sleeper…</div>` : ""}
      ${phone ? `<p class="sub slpphone">On a phone, <b>Finish in Sleeper</b> is quicker: FFU lists the changes and opens Sleeper for you. One-tap moves are easiest to set up on a computer.</p>
        <details class="slpalt" id="slpPhoneAlt"><summary>Set it up on this phone anyway</summary>${mob}</details>` : desk}
      <details class="slpalt" id="slpCodeAlt"><summary>Have a connect code?</summary>
        <form id="slpCodeForm" class="slpform"><div class="slpcode"><input class="acin" id="slpCode" aria-label="Connect code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ffu1.…"><button class="cbtn" type="submit" ${SLP.busy ? "disabled" : ""}>Connect</button></div></form></details>
      <ul class="acperks slpfine">
        <li>Your Sleeper sign-in stays on this device. FFU passes your moves to Sleeper and never stores it. Turn it off any time in Settings.</li>
        <li>Sleeper doesn't officially support outside apps making moves, so this could stop working. Finish in Sleeper always works.</li>
      </ul>
      ${after ? `<button class="ghost wide" data-slpback="1">Back to Finish in Sleeper</button>` : ""}`;
  } else if(SLP.sheet === "finish"){
    const plans = SLP.plan || [], kind = plans[0] && plans[0].kind, many = plans.length > 1;
    // the Sleeper app opens to its league list (it doesn't open a league from an outside link), so phones get the extra tap spelled out
    const ph = typeof IS_PHONE !== "undefined" && IS_PHONE, nm = esc(plans[0] ? plans[0].name : ""), pick = ph ? (many ? `Sleeper opens to your league list: tap each league, then ` : `Sleeper opens to your league list: tap <b>${nm}</b>, then `) : "";
    const how = kind === "trade" ? `${pick || "In Sleeper, "}go to <b>${esc(plans[0].themName || "their")}</b>'s team and tap <b>Trade</b>, then add these players.`
      : kind === "waiver" ? `${pick || "In Sleeper, "}tap <b>Players</b>, search for the player and tap <b>+</b>.`
      : `${pick ? pick + "<b>Team</b>, and make these changes" : "Make these changes on your <b>Team</b> page in Sleeper"}. When you come back, FFU checks Sleeper and marks ${many ? "each lineup" : "it"} done.`;
    h += `<div class="slphead"><h2 id="slpTitle" class="h2" style="font-size:24px">${kind === "trade" ? "Send this offer in Sleeper" : kind === "waiver" ? "Claim in Sleeper" : many ? `Finish ${plans.length} lineups in Sleeper` : "Finish in Sleeper"}</h2>
      <p class="sub">${how}</p></div>${msg}
      <div class="slplist">${plans.map(p => `<div class="slpitem fin"><div class="t"><b>${esc(p.name)}</b>${p.lines.map(l => `<small>${esc(l)}</small>`).join("")}</div>${many ? `<a class="ghost tint sm" href="${leagueLink(p.lid)}" target="_blank" rel="noopener">Open ${ICON.ext}</a>` : ""}</div>`).join("")}</div>
      ${many ? "" : `<a class="cbtn wide" href="${leagueLink(plans[0] ? plans[0].lid : "")}" target="_blank" rel="noopener" data-slpfin="1">Open in Sleeper ${ICON.ext}</a>`}
      <button class="ghost wide" type="button" data-slpcopy="1">${SLP.copied ? "Copied ✓" : "Copy the changes"}</button>
      ${plans.some(p => p.blocked) ? "" : `<button class="linkbtn slpup" type="button" data-slpconnect="1">${FFU_MARK(16)} Let FFU make moves for you <span>one-time setup</span></button>`}`;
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
  // keep open sections open across redraws (a copy, an error, the busy state)
  const open = [...el.querySelectorAll("details[open][id]")].map(d => d.id);
  el.dataset.who = "slp"; el.innerHTML = h; el.hidden = false;
  open.forEach(id => { const d = document.getElementById(id); if(d) d.open = true; });
}
/* ---------- entry points ---------- */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-slpx],[data-slpgo],[data-slpconnect],[data-slpout],[data-slplineup],[data-slpall],[data-slpclaim],[data-slptrade],[data-slpback],[data-slpcopy],[data-slpfin]"); if(!el) return;
  const d = el.dataset;
  if(d.slpx){ closeSlp(); return; }
  if(d.slpgo){ confirmPlans(); return; }
  if(d.slpconnect){ openSlp("connect"); return; }
  if(d.slpback){ openSlp("finish", SLP.plan); return; }
  if(d.slpfin){ setTimeout(() => { SLP.sheet = null; renderSlp(); }, 400); return; }   // the link opens Sleeper; the sheet steps aside
  if(d.slpcopy){ const t = (SLP.plan || []).map(p => [p.name].concat(p.lines).join("\n")).join("\n\n");
    const ok = () => { SLP.copied = true; renderSlp(); setTimeout(() => { SLP.copied = false; if(SLP.sheet) renderSlp(); }, 2500); };
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(ok, () => showToast("Couldn't copy here")); return; }
  if(d.slpout){ SLP.clear(); showToast("One-tap moves turned off"); render(); return; }
  let plans = null;
  if(d.slplineup){ const p = lineupPlan(S.results.find(r => r.league && r.league.league_id === d.slplineup)); if(!p){ showToast("Nothing to change in this lineup"); return; } plans = [p]; }
  else if(d.slpall) plans = slpLineupQueue().map(lineupPlan).filter(Boolean);
  else if(d.slpclaim){ const [lid, add, drop, bid] = d.slpclaim.split("|"); const p = waiverPlan(lid, add, drop || null, bid === "" ? null : bid); if(p) plans = [p]; }
  else if(d.slptrade){ const p = tradePlan(); if(p) plans = [p]; }
  if(!plans || !plans.length) return;
  // one-tap moves when this device is set up; otherwise the exact changes and a link into Sleeper
  openSlp(slpOn() && !plans.some(p => p.blocked) ? "plan" : "finish", plans);
});
// leagues whose lineup still has a real change to make, most urgent first
function slpLineupQueue(){ return S.results.filter(r => r.league && r.moves && movesFor(r).length && !isDone(r.league.league_id) && (r.sev === "crit" || r.sev === "up")).sort((a, b) => (a.sev === "crit" ? 0 : 1) - (b.sev === "crit" ? 0 : 1)); }
function slpBar(){
  if(slpOn()){ const q = slpLineupQueue(); return q.length ? `<section class="slpbar glass"><div class="t"><b>Set ${q.length === 1 ? "this lineup" : `all ${q.length} lineups`} from here</b><small>Preview every change, then confirm once. Sleeper confirms each one.</small></div><button class="primary sm" data-slpall="1">Review ${q.length} →</button></section>` : ""; }
  return "";   // without one-tap moves the game-day run below does the job; no setup prompt in anyone's way
}
function slpSettingsRow(){
  const u = SLP.user();
  return `<div class="srow"><span>One-tap Sleeper moves <small class="slpbeta">Optional</small><small style="display:block;color:var(--ink-3)">${slpOn() ? `On for @${esc(u.username || u.display_name || "")} on this device` : "Without it, FFU lists each change and opens Sleeper for you"}</small></span>${slpOn() ? `<button class="ghost sm" data-slpout="1">Turn off</button>` : `<button class="ghost tint sm" data-slpconnect="1">Set up</button>`}</div>`;
}
{ const _rs = renderSettings; renderSettings = function(){ return _rs().replace('<div class="srow"><label for="homeSel">', slpSettingsRow() + '<div class="srow"><label for="homeSel">'); }; }
function slpClaimBtn(lid, add, drop, bid, faab){
  if(!add) return "";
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
        var code = "ffu1." + t, name = esc(me.username || me.display_name), op = null;
        var showCode = function(lead){
          say(lead + ' Copy this code, switch back to FFU, and paste it under <b>Have a connect code?</b>'
            + '<textarea id="ffu-code" readonly rows="3" style="display:block;width:100%;box-sizing:border-box;margin-top:10px;padding:8px;border-radius:8px;border:0;background:#050714;color:#BFF6FF;font:12px ui-monospace,monospace;word-break:break-all">' + esc(code) + '</textarea>'
            + '<button id="ffu-copy" style="' + btn + 'background:linear-gradient(120deg,#46E6F5,#9B7BFF);color:#06111C">Copy code</button>'
            + '<div style="margin-top:8px;font-size:12px;color:#8C95B8">This code works like your Sleeper sign-in. Paste it only into FFU, and don\u2019t share it.</div>');
          document.getElementById("ffu-copy").onclick = function(){ var b = this, ta = document.getElementById("ffu-code");
            (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(function(){ b.textContent = "Copied \u2713"; }, function(){ ta.focus(); ta.select(); try{ document.execCommand("copy"); b.textContent = "Copied \u2713"; }catch(e){ b.textContent = "Select the code and copy it"; } }); };
        };
        try{ if(window.opener && !window.opener.closed) op = window.opener; }catch(e){}
        if(!op) return showCode('Found <b>@' + name + '</b>.');
        say('Found <b>@' + name + '</b>. Connecting to FFU\u2026');
        var answered = false;
        window.addEventListener("message", function(ev){
          if(ev.origin !== FFU || ev.source !== op || !ev.data || !ev.data.ffuSlpAck) return;
          answered = true; var a = ev.data.ffuSlpAck;
          if(!a.ok){ say(esc(a.msg || "FFU couldn\u2019t use that sign-in.")); return; }
          say('<span style="color:#7BE0A2">\u2713</span> Connected as <b>@' + name + '</b>. Taking you back to FFU\u2026');
          setTimeout(function(){ try{ op.focus(); }catch(e){} window.close(); setTimeout(function(){ say('<span style="color:#7BE0A2">\u2713</span> Connected as <b>@' + name + '</b>. You can close this tab and go back to FFU.'); }, 400); }, 1100);
        });
        try{ op.postMessage({ffuSlp:{tok:t, me:me}}, FFU); }catch(e){}
        setTimeout(function(){ if(!answered) showCode('Found <b>@' + name + '</b>, but the FFU tab didn\u2019t answer.'); }, 8000);
      });
    })();
  });
}
const slpHelperHref = () => "javascript:" + encodeURIComponent("(" + slpHelperFn.toString() + ")(" + JSON.stringify(location.origin) + ");void 0");
const SLP_ORIGINS = ["https://sleeper.com", "https://www.sleeper.com", "https://sleeper.app"];
window.addEventListener("message", e => {
  if(!SLP_ORIGINS.includes(e.origin)) return;
  const d = e.data && e.data.ffuSlp; if(!d || typeof d.tok !== "string") return;
  const src = e.source, origin = e.origin;
  slpUseToken(d.tok, ack => { try{ src && src.postMessage({ffuSlpAck:ack}, origin); }catch(_){} });
});
const slpParseCode = v => { const t = String(v || "").trim().replace(/\s+/g, "").replace(/^ffu1\./, ""); return /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(t) ? t : ""; };
async function slpUseToken(tok, reply){
  if(SLP.busy || !tok){ if(reply) reply({ok:false, msg:"FFU is already connecting. Try again in a moment."}); return; }
  SLP.busy = true; SLP.msg = null; if(SLP.sheet) renderSlp();
  try{
    const d = await slp("me", {}, tok), u = d && d.me;
    if(!u || !u.user_id){ SLP.msg = "Sleeper didn't recognize that sign-in. Sign in again at sleeper.com and tap FFU Connect again."; SLP.msgKind = "err"; return; }
    if(S.userId && String(u.user_id) !== String(S.userId)){ SLP.msg = `That's @${u.username || u.display_name}, but this screen shows @${S.username}. Sign in on sleeper.com with the account whose leagues you're looking at.`; SLP.msgKind = "err"; return; }
    SLP.save(tok, {user_id:String(u.user_id), username:u.username, display_name:u.display_name}); store.set("slpHelperAdded", true);
    showToast(`One-tap moves on for @${u.username || u.display_name}`); if(typeof ffuLand === "function") ffuLand();
    // pick up where they were: the move that sent them to set this up
    const next = (SLP.plan || []).filter(p => !p.blocked);
    SLP.sheet = next.length ? "plan" : null; SLP.plan = next.length ? next : null; SLP.results = null; render();
  }catch(e){ SLP.msg = e.status === 401 ? "That sign-in has expired. Sign in again at sleeper.com and tap FFU Connect again." : e.message; SLP.msgKind = "err"; }
  finally{ SLP.busy = false; if(SLP.msg && !SLP.sheet) SLP.sheet = "connect"; renderSlp();
    if(reply) reply(SLP.msg ? {ok:false, msg:SLP.msg} : {ok:true}); }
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
  if(el.dataset.slphelpdrag){ e.preventDefault(); showToast("Drag FFU Connect up to your bookmarks bar"); return; }
  if(el.dataset.slpcopyhelper){ const v = slpHelperHref();
    const ok = () => { SLP.copied = true; renderSlp(); setTimeout(() => { SLP.copied = false; if(SLP.sheet === "connect") renderSlp(); }, 4000); };
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(ok, () => { try{ const ta = document.createElement("textarea"); ta.value = v; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); ok(); }catch(_){ showToast("Couldn't copy. Try on a computer instead."); } }); }
});
// Escape closes whichever bottom sheet is open (Sleeper, Player check, ...), the same as tapping its backdrop (Dec 18)
document.addEventListener("keydown", e => { if(e.key !== "Escape") return; const sh = document.querySelector('#sheet[data-open="1"]'); const bg = sh && sh.querySelector(".sheet-bg");
  if(bg && !(SLP.sheet && SLP.busy)){ bg.click(); e.stopPropagation(); } });
