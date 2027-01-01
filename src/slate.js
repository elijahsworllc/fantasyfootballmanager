/* =====================================================================
   Fantasy news + the game slate (Dec 10, 2026)
   - Fantasy news: ESPN's public NFL news feed, your rostered players first, at the top of the right panel
     (in place of Biggest exposures, which lives in Player Exposure).
   - The banner under the ask bar is the week's slate: live games first with scores and the clock, then
     the next kickoffs, then finals. Tap a game for its box score (quarters and leaders).
   ===================================================================== */
const NEWS = {items:store.get("newsSnap", null), at:0, busy:false};   // the last headlines show at once; fresh ones replace them
async function newsLoad(){
  if(NEWS.busy || Date.now() - NEWS.at < 10 * 60e3) return; NEWS.busy = true;
  try{
    const r = await fetch("https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=40"), j = await r.json();
    NEWS.items = (j.articles || []).filter(a => a.headline && a.links && a.links.web && a.links.web.href).map(a => {
      const cats = a.categories || [];
      return {h:a.headline, t:Date.parse(a.published) || 0, url:a.links.web.href,
        who:cats.filter(c => c.type === "athlete" && c.description).map(c => c.description),
        team:(cats.find(c => c.type === "team" && c.description) || {}).description || "",
        fantasy:cats.some(c => /fantasy/i.test(c.description || ""))};
    });
    NEWS.at = Date.now(); store.set("newsSnap", NEWS.items.slice(0, 40));
  }catch(_){ NEWS.at = Date.now() - 8 * 60e3; }   // try again in a couple of minutes
  NEWS.busy = false;
  try{ if(document.body.classList.contains("cc-ready")) ccSync(); }catch(_){ }
}
const agoShort = t => { const m = Math.max(1, Math.round((Date.now() - t) / 60e3)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
function newsHTML(){
  if(!NEWS.items){ newsLoad(); return `<section class="glass ccs plcard ffnews"><div class="plh"><h2>Fantasy news</h2></div><p class="plsub"><i class="lgspin" aria-hidden="true"></i>Pulling the latest…</p></section>`; }
  if(Date.now() - NEWS.at > 10 * 60e3) newsLoad();
  let mine = new Set(); try{ mine = new Set(exposure().map(e => e.f.full)); }catch(_){ }
  const rank = n => (n.who.some(w => mine.has(w)) ? 2 : 0) + (n.fantasy ? 1 : 0);
  const list = NEWS.items.slice().sort((a, b) => rank(b) - rank(a) || b.t - a.t).slice(0, 5);
  if(!list.length) return "";
  return `<section class="glass ccs plcard ffnews"><div class="plh"><h2>Fantasy news</h2><span class="plcd"><i class="nwlive"></i>Live</span></div>
    ${list.map(n => { const yours = n.who.find(w => mine.has(w));
      return `<a class="nwi" href="${esc(n.url)}" target="_blank" rel="noopener"><b>${esc(n.h)}</b><small>${yours ? `<em>Your player · ${esc(yours)}</em>` : n.who[0] ? esc(n.who[0]) : esc(n.team || "NFL")} · ${agoShort(n.t)}</small></a>`; }).join("")}</section>`;
}
if(typeof plExposureHTML === "function") plExposureHTML = () => "";
{ const _cs = ccSideHTML; ccSideHTML = function(){ let n = ""; try{ n = newsHTML(); }catch(_){ } return n + _cs.apply(this, arguments); }; }

/* ---------- the slate ---------- */
const SLATE = {games:null, wk:0, at:0, busy:false, t:0, anyLive:false, open:null, fail:0};
async function slateLoad(){
  if(SLATE.busy || !S.season) return; SLATE.busy = true;
  const wk = S.nflWeek || S.week;
  try{
    const j = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${S.season}&seasontype=2&week=${wk}`, {cache:"network"});
    const fx = a => ESPN_FIX[a] || a;
    SLATE.games = (j.events || []).map(ev => { const c = (ev.competitions || [])[0] || {}, st = c.status || ev.status || {}, ty = st.type || {};
      const side = k => { const t = (c.competitors || []).find(x => x.homeAway === k) || {}; return {a:fx((t.team || {}).abbreviation || ""), s:t.score, ls:(t.linescores || []).map(l => l.value), rec:((t.records || [])[0] || {}).summary || ""}; };
      return {id:ev.id, ts:Date.parse(ev.date), state:ty.state || "pre", detail:ty.shortDetail || "", away:side("away"), home:side("home"),
        poss:(c.situation || {}).possession || "", down:(c.situation || {}).downDistanceText || "", tv:((c.broadcasts || [])[0] || {}).names ? c.broadcasts[0].names.join(" ") : "",
        leaders:(c.leaders || []).map(L => { const l = (L.leaders || [])[0]; return l ? {cat:L.shortDisplayName || L.displayName, who:(l.athlete || {}).shortName || "", line:l.displayValue || "", team:fx(((l.team || {}).abbreviation) || "")} : null; }).filter(Boolean),
        teamIds:Object.fromEntries((c.competitors || []).map(x => [ (x.team || {}).id, fx((x.team || {}).abbreviation || "") ]))};
    });
    SLATE.wk = wk; SLATE.at = Date.now(); SLATE.anyLive = SLATE.games.some(g => g.state === "in"); SLATE.fail = 0;
  }catch(_){ SLATE.fail = Date.now(); }
  SLATE.busy = false;
  clearTimeout(SLATE.t);
  const next = (SLATE.games || []).filter(g => g.state === "pre").map(g => g.ts).sort((a, b) => a - b)[0];
  const wait = SLATE.fail ? 2 * 60e3 : SLATE.anyLive ? 30e3 : next && next - Date.now() < 20 * 60e3 ? 60e3 : 10 * 60e3;
  SLATE.t = setTimeout(slateLoad, wait);
  HB.feedKey = ""; hbFeed(); slateBoxSync();
}
const slDay = ts => { const d = ET(ts), now = ET(Date.now()); const t = d.toLocaleTimeString("en-US", {hour:"numeric", minute:"2-digit"}).replace(":00", "").replace(" ", "");
  return (d.toDateString() === now.toDateString() ? "Today" : d.toLocaleDateString("en-US", {weekday:"short"})) + " " + t; };
function slateCell(g){
  const live = g.state === "in", fin = g.state === "post", sc = live || fin;
  const win = s => fin && +g.away.s !== +g.home.s && ((s === "a" && +g.away.s > +g.home.s) || (s === "h" && +g.home.s > +g.away.s));
  const row = (t, k) => `<span class="slt${win(k) ? " w" : ""}"><b>${t.a ? `<img class="sllogo" src="https://sleepercdn.com/images/team_logos/nfl/${esc(t.a.toLowerCase())}.png" alt="" loading="lazy" onerror="this.remove()">` : ""}${esc(t.a)}${live && g.poss && g.teamIds[g.poss] === t.a ? '<i class="slpos" aria-label="has the ball"></i>' : ""}</b>${sc ? `<em>${esc(t.s)}</em>` : ""}</span>`;
  const st = live ? g.detail : fin ? "Final" : slDay(g.ts);
  return `<button class="slg ${g.state}${SLATE.open === g.id ? " on" : ""}" data-slg="${esc(g.id)}" aria-label="${esc(g.away.a)} at ${esc(g.home.a)}, ${esc(st)}. Box score">${row(g.away, "a")}${row(g.home, "h")}<small>${live ? '<i class="sldot"></i>' : ""}${esc(st)}</small></button>`;
}
{ const _hf = hbFeed; hbFeed = function(){
    const el = $("hfeed"); if(!el) return;
    if(!S.results.length || !S.season) return _hf.apply(this, arguments);
    if(!SLATE.games){ if(!SLATE.busy && !SLATE.fail) slateLoad(); return _hf.apply(this, arguments); }   // the old feed until the slate arrives (or if ESPN is down)
    // scores that arrive while the ball is flying in wait for it to land, then fade up
    const first = !el.classList.contains("slx"), jump = document.body.classList.contains("ffuhyper");
    if(first && !jump && INTRO.busy()){ if(!SLATE.held) SLATE.held = INTRO.later(() => { SLATE.held = false; HB.feedKey = ""; hbFeed(); }); return; }
    if(first && !SLATE.games.length) return _hf.apply(this, arguments);   // a week with no games keeps the old feed, so the page doesn't move up either
    const order = {in:0, pre:1, post:2};
    const gs = SLATE.games.slice().sort((a, b) => order[a.state] - order[b.state] || (a.state === "post" ? b.ts - a.ts : a.ts - b.ts));
    const key = "sl:" + gs.map(g => g.id + g.state + g.away.s + g.home.s + g.detail + (SLATE.open === g.id)).join("|");
    if(key === HB.feedKey) return; HB.feedKey = key;
    const n = SLATE.games.filter(g => g.state === "in").length;
    el.hidden = !gs.length; el.classList.remove("hfx"); el.classList.add("slx"); if(first && !jump){ el.classList.add("slnew"); setTimeout(() => el.classList.remove("slnew"), 900); }
    const row = el.querySelector(".slrow"), sl = row ? row.scrollLeft : 0;
    el.innerHTML = `<span class="slsig${n ? " on" : ""}"><i></i>${n ? `Live · ${n}` : `Week ${SLATE.wk}`}</span><div class="slrow" role="list">${gs.map(slateCell).join("")}</div>`;
    const r2 = el.querySelector(".slrow"); if(r2 && sl) r2.scrollLeft = sl;
    if(typeof hbTuck === "function") hbTuck();
  }; }
// box score: quarters and leaders, under the banner
function slateBoxSync(){
  let box = $("slbox"); const g = SLATE.open && (SLATE.games || []).find(x => x.id === SLATE.open);
  if(!g){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement("div"); box.id = "slbox"; box.className = "slbox"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Box score"); document.body.appendChild(box); }
  const q = Math.max(4, g.away.ls.length, g.home.ls.length), cols = Array.from({length:q}, (_, i) => i < 4 ? `Q${i + 1}` : "OT");
  const line = t => `<tr><th>${esc(t.a)}${t.rec ? `<small>${esc(t.rec)}</small>` : ""}</th>${cols.map((_, i) => `<td>${t.ls[i] != null ? t.ls[i] : "–"}</td>`).join("")}<td class="tot">${g.state === "pre" ? "–" : esc(t.s)}</td></tr>`;
  box.innerHTML = `<div class="slbh"><b>${esc(g.away.a)} at ${esc(g.home.a)}</b><span>${g.state === "in" ? '<i class="sldot"></i>' : ""}${esc(g.state === "pre" ? slDay(g.ts) : g.detail)}${g.tv ? ` · ${esc(g.tv)}` : ""}</span><button class="slx-x" data-slclose aria-label="Close">✕</button></div>
    <table class="slls"><thead><tr><th></th>${cols.map(c => `<th>${c}</th>`).join("")}<th>T</th></tr></thead><tbody>${line(g.away)}${line(g.home)}</tbody></table>
    ${g.down && g.state === "in" ? `<p class="sldn">${esc(g.down)}</p>` : ""}
    ${g.leaders.length ? `<div class="slld">${g.leaders.slice(0, 3).map(l => `<div><small>${esc(l.cat)}</small><b>${esc(l.who)}</b><span>${esc(l.line)}</span></div>`).join("")}</div>` : `<p class="sldn">Leaders appear once the game starts.</p>`}`;
  const top = $("hfeed"), r = top && top.getBoundingClientRect();
  if(r) box.style.top = Math.round(r.bottom + 8) + "px";
}
document.addEventListener("click", e => {
  const g = e.target.closest("[data-slg]");
  if(g){ SLATE.open = SLATE.open === g.dataset.slg ? null : g.dataset.slg; HB.feedKey = ""; hbFeed(); slateBoxSync(); return; }
  if(e.target.closest("[data-slclose]") || (SLATE.open && !e.target.closest("#slbox"))){ if(SLATE.open){ SLATE.open = null; HB.feedKey = ""; hbFeed(); slateBoxSync(); } }
});
document.addEventListener("keydown", e => { if(e.key === "Escape" && SLATE.open){ SLATE.open = null; HB.feedKey = ""; hbFeed(); slateBoxSync(); } });
addEventListener("scroll", () => { if(SLATE.open) slateBoxSync(); }, {passive:true});
// a mouse wheel scrolls the slate sideways
document.addEventListener("wheel", e => { const r = e.target.closest && e.target.closest(".slrow"); if(!r || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; r.scrollLeft += e.deltaY; e.preventDefault(); }, {passive:false});
