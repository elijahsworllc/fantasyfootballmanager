/* =====================================================================
   Jump Deck (Dec 6, 2026). The rail and the "Jump to…" menu become one menu, approved by Elijah:
   - Your teams: top 5 (starred first, then the ones you open most), "… N more" opens the rest in place,
     with a filter once there are more than 10. Each row: lane-colored monogram, name, record and lane,
     then team info on the right (this week's win chance and opponent, or playoff odds before matchups
     post) and a quiet flag with the moves still left in that league. No "Must fix" tags.
   - Tools in two columns under each Week Path stage.
   - Counts are small flags (flag + number), not glowing dots.
   - Slim rail: five team monograms and "…" under the stages.
   - Phone (and ⌘K on desktop): the same deck in the menu sheet.
   ===================================================================== */
Object.assign(NI, { star:'<path d="m12 3.6 2.55 5.2 5.75.84-4.15 4.05.98 5.71L12 16.7l-5.13 2.7.98-5.71L3.7 9.64l5.75-.84z"/>' });
const JD = { open:false, openM:false, rq:"" };
const JD_STARS = { all(){ return store.get("teamStars", []); }, toggle(id){ const a = this.all(), i = a.indexOf(id); if(i >= 0) a.splice(i, 1); else a.unshift(id); store.set("teamStars", a); } };
const JD_USE = { all(){ return store.get("teamUse", {}); }, hit(id){ const u = this.all(); u[id] = (u[id] || 0) + 1; store.set("teamUse", u); } };
document.addEventListener("click", e => { const t = e.target.closest("[data-team]"); if(t) JD_USE.hit(t.dataset.team); }, true);

// moves still open in a league: starters who can't play, game-time calls, and a better lineup on the bench
function jdMoves(r){
  if(!r || r.sev === "off") return 0;
  return r.issues.filter(x => x.sev === "crit" || x.sev === "warn").length + (r.moves && r.gain > 0 ? 1 : 0);
}
function jdTeams(){
  const res = {}; for(const r of S.results || []) if(r.league) res[r.league.league_id] = r;
  let rows;
  try{ rows = typeof lgRows === "function" ? lgSortRows(lgRows(), "move") : null; }catch(e){ rows = null; }
  if(!rows) rows = teamList().map(x => ({x, lane: x.dir === "rebuild" ? "rebuild" : x.dir === "contend" ? "contend" : "middle", f:{}}));
  const use = JD_USE.all(), stars = JD_STARS.all();
  return rows.map((R, i) => { const r = res[R.x.id], live = r && r.match && r.sev !== "off";
    return {id:R.x.id, name:R.x.name, rec:R.x.rec, lane:R.lane, po:R.f && R.f.po, win: live ? r.match.win : null,
      opp: live && typeof mpOpp === "function" ? mpOpp(r) : null, moves:jdMoves(r), star:stars.indexOf(R.x.id), use:use[R.x.id] || 0, ord:i}; })
    .sort((a, b) => (a.star < 0 ? 1e3 : a.star) - (b.star < 0 ? 1e3 : b.star) || b.use - a.use || a.ord - b.ord);
}
const jdInit = n => { const w = n.replace(/^the\s+/i, "").split(/[\s\-_]+/).filter(x => /^[A-Za-z0-9]/.test(x)); return ((w[0] || "?")[0] + ((w[1] || w[0] || "")[w[1] ? 0 : 1] || "")).toUpperCase(); };
// the league's own Sleeper picture when it has one (Dec 21), else its initials
// Dec 21: the default person picture (Sleeper's look) for leagues without one, or when theirs fails to load
const SLP_DEF_AV = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#3A4157"/><circle cx="32" cy="25" r="11" fill="#A7B0C4"/><path d="M12 56c2-11 10-17 20-17s18 6 20 17z" fill="#A7B0C4"/></svg>');
const jdAvOr = id => jdAv(id) || SLP_DEF_AV;
const jdAv = id => { const r = (S.results || []).find(z => z.league && z.league.league_id === id), a = r && r.league.avatar; return a ? (/^https:/.test(a) ? a : `https://sleepercdn.com/avatars/thumbs/${a}`) : null; };
const jdMono = t => { const av = jdAvOr(t.id); return `<span class="jdmono${av ? " av" : ""}" style="--lc:${(LANE[t.lane] || LANE.middle).col}" aria-hidden="true">${av ? `<img src="${esc(av)}" alt="" loading="lazy" onerror="this.onerror=null;this.src=SLP_DEF_AV">` : ""}${esc(jdInit(t.name))}</span>`; };
const jdFlag = (n, lvl, tip) => n ? `<span class="jdflag${lvl ? " l-" + lvl : ""}"${tip ? ` title="${esc(tip)}"` : ""}>${n}</span>` : "";
function jdRow(t){
  const ln = LANE[t.lane] || LANE.middle, cur = currentView() === "team" && S.teamLid === t.id;
  const info = t.win != null ? `<span class="jdinfo"><b class="${t.win >= .55 ? "up" : t.win < .45 ? "dn" : ""}">${Math.round(t.win*100)}%<i> win</i></b><small>vs ${esc(t.opp || "Opponent")}</small></span>`
    : t.po != null ? `<span class="jdinfo"><b>${Math.round(t.po*100)}%</b><small>playoff odds</small></span>` : "";
  return `<div class="jdrow${t.star >= 0 ? " starred" : ""}"><button class="jdt" data-team="${esc(t.id)}"${cur ? ' aria-current="page"' : ""} title="${esc(t.name + (t.win != null ? ` · ${Math.round(t.win*100)}% to win vs ${t.opp || "opponent"}` : ""))}">${jdMono(t)}<span class="jdn"><b>${esc(t.name)}</b><small>${esc([t.rec, ln.short].filter(Boolean).join(" · "))}</small></span>${info}${jdFlag(t.moves, "", `${t.moves} move${t.moves === 1 ? "" : "s"} left this week`)}</button>`
    + `<button class="jdstar" data-jdstar="${esc(t.id)}" aria-pressed="${t.star >= 0}" aria-label="${t.star >= 0 ? "Unstar" : "Star"} ${esc(t.name)}" title="${t.star >= 0 ? "Starred: always in your top 5" : "Star to keep it in your top 5"}">${svgI("star", 15)}</button></div>`;
}
// the teams block, shared by the wide rail and the menu sheet
function jdTeamsHTML(where){
  const all = jdTeams(), top = all.slice(0, 5), rest = all.slice(5).sort((a, b) => a.name.localeCompare(b.name)), open = where === "menu" ? JD.openM : JD.open;
  let h = `<div class="nvsec jdh"><span class="cl">Your leagues</span><span class="cl jdhint">${JD_STARS.all().length ? "Starred first" : "Most opened"}</span></div>`;
  h += `<div class="jdlist">${top.map(jdRow).join("")}</div>`;
  if(rest.length){
    h += `<button class="jdmore" data-jdmore="${where}" aria-expanded="${open}"><span class="jddots">${open ? "–" : "…"}</span>${open ? "Show fewer" : `${rest.length} more team${rest.length === 1 ? "" : "s"}`}</button>`;
    if(open){ const q = JD.rq.trim().toLowerCase(), shown = q ? rest.filter(t => t.name.toLowerCase().includes(q)) : rest;
      h += `<div class="jdrest">${rest.length > 10 ? `<input class="jdfilter" data-jdfilter="1" type="search" placeholder="Filter ${rest.length} teams" value="${esc(JD.rq)}" autocomplete="off">` : ""}${shown.map(jdRow).join("") || `<p class="nvempty">No team matches.</p>`}</div>`; }
  }
  return h;
}

/* ---------- the rail ---------- */
{ const base = ccRailHTML;
  ccRailHTML = function(){
    let h = base();
    const a = h.indexOf('<div class="nvsec nvlh">'), b = h.indexOf('<div class="nvfill">');
    if(a < 0 || b < a) return h;
    let mid;
    if(RAILX.mode() === "wide") mid = jdTeamsHTML("rail");
    else { const all = jdTeams();
      mid = `<div class="nvsec"></div>` + all.slice(0, 5).map(t => `<button class="nvi jdslim" data-team="${esc(t.id)}"${currentView() === "team" && S.teamLid === t.id ? ' aria-current="page"' : ""} data-nvtip="${esc(t.name)}|${esc([t.rec, t.win != null ? Math.round(t.win*100) + "% win vs " + (t.opp || "opponent") : "", t.moves ? t.moves + " move" + (t.moves === 1 ? "" : "s") + " left" : ""].filter(Boolean).join(" · "))}">${jdMono(t)}${t.moves ? `<span class="nvb jdcount">${t.moves}</span>` : ""}</button>`).join("")
        + (all.length > 5 ? `<button class="nvi jdslim jdslimmore" data-jdslimmore="1" data-nvtip="${all.length - 5} more teams|Opens the menu with every team">…<small>${all.length - 5}</small></button>` : ""); }
    return h.slice(0, a) + mid + h.slice(b);
  }; }

/* ---------- the menu sheet (phone menu button, and ⌘K / Jump to… on desktop) ---------- */
{ const base = renderMenu;
  renderMenu = function(){
    const p = $("mpanel"); if(!p) return;
    const ae = document.activeElement, keepId = ae && (ae.id === "mq2" || ae.dataset.jdfilter) ? (ae.id || "jdfilter") : null, keep = keepId ? ae.selectionStart : null;
    const q = MENU.q.trim().toLowerCase(), defs = toolDefs(), act = ccActive(), now = weekStage();
    let h = `<div class="mgroup"><input class="search" id="mq2" type="search" placeholder="Jump to a page or team" value="${esc(MENU.q)}" autocomplete="off"></div>`;
    if(q){
      const ts = jdTeams().filter(t => t.name.toLowerCase().includes(q)).slice(0, 10);
      const tools = WSTAGES.flatMap((s, k) => s.tools.filter(id => defs[id] && (defs[id].label.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))).map(id => nvTool(id, defs, s.hue, act)));
      if(defs.money && /^(mon|due|pay|win|buy|pot|led|leag)/.test(q)) tools.unshift(nvTool("money", defs, defs.money.col, act));
      h += ts.length ? `<div class="mgroup jdm"><div class="lab">Teams</div>${ts.map(jdRow).join("")}</div>` : "";
      h += tools.length ? `<div class="mgroup jdm"><div class="lab">Pages</div><div class="jdgrid">${tools.join("")}</div></div>` : "";
      if(!ts.length && !tools.length) h += `<p class="sub" style="padding:4px 8px;margin:0">Nothing matches "${esc(MENU.q)}". Try a team name or a tool like waivers.</p>`;
    } else {
      const nw = typeof nvNow === "function" ? nvNow() : [];
      if(nw.length) h += `<div class="mgroup jdm"><div class="lab">Right now</div>${nw.map(x => `<button class="nvi nvnow l-${x.lvl}" ${x.attr}>${svgI(x.ic, 18)}<span class="cl">${esc(x.label)}</span>${x.lvl === "live" ? `<span class="nvb l-live">Live</span>` : jdFlag(x.n, x.lvl)}</button>`).join("")}</div>`;
      h += `<div class="mgroup jdm">${jdTeamsHTML("menu")}</div>`;
      if(defs.money) h += `<div class="mgroup jdm"><div class="lab">Money</div>${nvTool("money", {money: {...defs.money, label: "Dues and winnings"}}, defs.money.col, act)}</div>`;
      h += `<div class="mgroup jdm"><div class="lab">Your week</div>${WSTAGES.map((s, k) => `<div class="jdstage${k === now ? " now" : ""}" style="--h:${s.hue}"><div class="jdsh"><span class="nvgn">${k + 1}</span><b>${esc(s.name)}</b>${k === now ? `<em>Now</em>` : `<small>${esc(s.when || "")}</small>`}</div><div class="jdgrid">${s.tools.map(id => nvTool(id, defs, s.hue, act)).join("")}</div></div>`).join("")}</div>`;
    }
    const acct = !(typeof accountsOn === "function" && accountsOn()) ? "" : ACC.session ? menuItem("user", "Account", accName(), `data-acopen="account"`) : menuItem("user", "Sign in", "Save your setup and use it on every device", `data-acopen="signin"`);
    if(acct && !q) h += `<div class="mgroup">${acct}</div>`;
    h += `<div class="mfoot"><button class="ghost" id="mRefresh">${svgI("refresh",16)}Refresh</button><button class="ghost" id="mSwitch">${svgI("user",16)}Switch Sleeper user</button></div>`;
    p.innerHTML = h; p.classList.add("jdpanel");
    if(keepId){ const el = keepId === "mq2" ? $("mq2") : p.querySelector("[data-jdfilter]"); if(el){ el.focus({preventScroll:true}); try{ el.setSelectionRange(keep, keep); }catch(_){} } }
  }; }

/* ---------- events ---------- */
document.addEventListener("click", e => {
  const st = e.target.closest("[data-jdstar]");
  if(st){ e.preventDefault(); e.stopPropagation(); JD_STARS.toggle(st.dataset.jdstar); if(MENU.open) renderMenu(); try{ ccSync(); }catch(_){} return; }
  const m = e.target.closest("[data-jdmore]");
  if(m){ e.stopPropagation(); if(m.dataset.jdmore === "menu"){ JD.openM = !JD.openM; renderMenu(); } else { JD.open = !JD.open; ccSync(); } if(!JD.open && !JD.openM) JD.rq = ""; return; }
  if(e.target.closest("[data-jdslimmore]")){ e.stopPropagation(); JD.openM = true; if(typeof nvFlyHide === "function") nvFlyHide(true); openMenu(); return; }
}, true);
document.addEventListener("input", e => {
  const f = e.target.closest("[data-jdfilter]"); if(!f) return;
  JD.rq = f.value; if(f.closest("#mpanel")) renderMenu(); else { ccSync(); const n = document.querySelector("#ccrail [data-jdfilter]"); if(n){ n.focus({preventScroll:true}); try{ n.setSelectionRange(f.value.length, f.value.length); }catch(_){} } }
});
