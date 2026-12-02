/* =====================================================================
   Market signals and self-checks (Dec 2, 2026)
   The engine checks its own calls against the market before a manager sees them.
   - Market signal per player: the market's 30-day value change (FantasyCalc), the FFU Index's 30-day trend
     (fitted only on real trades) and recent comparable trades in the FFU database (what managers actually paid,
     relative to our value). "Sell high" and "Buy low" are only shown when this evidence backs them.
   - Self-checks on every first move: direction changed by trades, selling into a dip, buying after a run,
     offers priced off recent trades, injured players priced at zero by the sim, our value far from the market.
   - Anything that fails a check is shown as "Flagged for review" and logged to /api/app/flags (no names,
     league id and player ids only) for the weekly audit (backend/audit.mjs).
   Data: /api/app/signals, built nightly by backend/market-signals.mjs.
   ===================================================================== */
const SIG = {data:null, p:null, sent:null};
const SIG_UP = 0.08, SIG_COMPS = 0.10, SIG_MIN_N = 4;   // thresholds; the weekly audit reviews how often each fires
function loadSignals(){
  return SIG.p ||= fetch(FFU_API + "/api/app/signals").then(r => r.ok ? r.json() : null).catch(() => null)
    .then(x => { SIG.data = x; if(x && currentView() === "home") render(); return x; });
}
const sigShape = lg => (lg.roster_positions || []).filter(p => p === "QB" || p === "SUPER_FLEX").length >= 2 ? "sf" : "oneqb";
// rows: [indexValue, indexTrend30, trades30, compsRatio, compsN, vsMarket]
function sigRow(id, lg){ const d = SIG.data; return d && d[sigShape(lg)] && d[sigShape(lg)][id] || null; }
function mktSig(p, lg){
  const out = {dir:"steady", ev:[], short:"", mk:null, ix:null, comps:null, vsMkt:null};
  if(!p || p.pos === "PICK") return out;
  const base = (p.mv || p.v || 0) - (p.trend || 0);
  if(p.trend && base > 0) out.mk = p.trend/base;
  const r = sigRow(p.id, lg);
  if(r){ out.ix = r[1]; if(r[4] >= SIG_MIN_N) out.comps = {ratio:r[3], n:r[4]}; out.vsMkt = r[5]; }
  let up = 0, dn = 0; const votes = [], sg = x => `${x > 0 ? "+" : "−"}${Math.round(Math.abs(x)*100)}%`;
  const vote = (x, t, lab, short) => { if(x == null || Math.abs(x) < t) return; x > 0 ? up++ : dn++; out.ev.push(`${lab} ${sg(x)}`); votes.push({x, short:short(x)}); };
  vote(out.mk, SIG_UP, "Market 30d", x => `${sg(x)} 30d`);
  vote(out.ix, SIG_UP, "FFU Index 30d", x => `${sg(x)} 30d`);
  if(out.comps) vote(out.comps.ratio - 1, SIG_COMPS, `Recent trades vs our value (${out.comps.n})`, x => `trades ${sg(x)}`);
  out.dir = up && dn ? "mixed" : up ? "up" : dn ? "down" : "steady";
  // the chip shows the number that earned the label (the biggest signal), or the market's own move when nothing fired
  const m = out.mk != null ? out.mk : out.ix;
  out.short = votes.length ? votes.sort((a, c) => Math.abs(c.x) - Math.abs(a.x))[0].short : m != null && Math.abs(m) >= 0.03 ? `${sg(m)} 30d` : "";
  return out;
}
// the label a sellable veteran earns from the market (never "Sell high" without evidence)
function sigLabel(sig){
  return !sig ? "Aging starter" : sig.dir === "up" ? "Sell high" : sig.dir === "down" ? "Dipped · hold" : sig.dir === "mixed" ? "Aging starter · mixed market" : "Aging starter";
}

/* ---------- self-checks on the first moves ---------- */
const FLAG_TXT = {
  direction:"Direction changed once trades were tested",
  dip:"Selling after a value drop",
  run:"Buying after a value run",
  cheap:"Offer is below recent trades",
  rich:"Paying above recent trades",
  injured:"Injured player priced at zero by the sim",
  value:"Our value and the market disagree",
  close:"Both paths are nearly even"
};
const mainOf = (ev, mode) => (mode === "sell" ? ev.give : ev.get).slice().sort((a, c) => (c.v || 0) - (a.v || 0))[0];
function selfCheck(L, D){
  const flags = [], lg = L.lg, me = L.me, d = me.dv2;
  if(d && d.changed) flags.push({k:"direction", msg:`Odds alone said ${DIR[d.from].label}; the best real trades say ${DIR[d.to].label} (buy ${eqTxt(d.eb)} vs sell ${eqTxt(d.es)} title equity).`, x:{from:d.from, to:d.to, eb:+d.eb.toFixed(4), es:+d.es.toFixed(4)}});
  else if(d && (d.eb || d.es) && d.margin < 0.002) flags.push({k:"close", msg:`The best buy and the best sale are within ${eqTxt(d.margin).slice(1)} title equity: a judgment call.`, x:{eb:+d.eb.toFixed(4), es:+d.es.toFixed(4)}});
  for(const [ev, mode] of [[d && d.bb, "buy"], [d && d.bs, "sell"]]){
    if(!ev) continue;
    const a = mainOf(ev, mode); if(!a) continue;
    const pl = (me.bp.pl.concat(ev.them.bp.pl)).find(p => p.id === a.id) || a, sig = mktSig(pl, lg), nm = a.name.replace(" (via trade)", "");
    if(mode === "sell" && sig.dir === "down") flags.push({k:"dip", pid:a.id, msg:`Selling ${nm} after a drop (${sig.ev.join(", ")}). His price may recover; consider holding.`});
    if(mode === "buy" && sig.dir === "up" && Math.max(sig.mk || 0, sig.ix || 0) >= 0.15) flags.push({k:"run", pid:a.id, msg:`Buying ${nm} after a run (${sig.ev.join(", ")}). You may be paying the peak.`});
    if(sig.comps && a.v > 0){
      const paid = mode === "sell" ? ev.getV/a.v : ev.giveV/a.v, r = sig.comps.ratio;
      if(mode === "sell" && paid < 0.85*r) flags.push({k:"cheap", pid:a.id, msg:`This offer returns ${Math.round(paid*100)}% of ${nm}'s value; his last ${sig.comps.n} trades went for about ${Math.round(r*100)}%. Ask for more.`, x:{paid:+paid.toFixed(3), comps:r}});
      if(mode === "buy" && paid > 1.15*r) flags.push({k:"rich", pid:a.id, msg:`You'd pay ${Math.round(paid*100)}% of ${nm}'s value; his last ${sig.comps.n} trades went for about ${Math.round(r*100)}%.`, x:{paid:+paid.toFixed(3), comps:r}});
    }
    if(sig.vsMkt != null && Math.abs(sig.vsMkt) >= 0.35) flags.push({k:"value", pid:a.id, msg:`The FFU Index has ${nm} ${Math.round(Math.abs(sig.vsMkt)*100)}% ${sig.vsMkt > 0 ? "above" : "below"} the market price. Check the price before sending.`, x:{vsMkt:sig.vsMkt}});
    for(const g of ev.give) if(g.inj && (g.v || 0) >= 1500) flags.push({k:"injured", pid:g.id, msg:`${g.name} is ${g.inj}, so the season sim counts few or none of his points. Giving him away looks cheaper than it is if he returns soon.`});
  }
  const seen = new Set(), out = flags.filter(f => { const k = f.k + (f.pid || ""); if(seen.has(k)) return false; seen.add(k); return true; });
  if(out.length) flagLog(L, out);
  return out;
}

/* ---------- the flag log for the weekly audit: one post per league per day per flag ---------- */
function flagLog(L, flags){
  const day = new Date().toISOString().slice(0, 10), lid = L.lg.league_id;
  const sent = SIG.sent ||= store.get("flagSent", {});
  for(const k in sent) if(Date.parse(sent[k]) < Date.now() - 8*864e5) delete sent[k];
  const fresh = flags.filter(f => { const key = `${lid}|${f.k}|${f.pid || ""}`; if(sent[key] === day) return false; sent[key] = day; return true; });
  if(!fresh.length) return;
  store.set("flagSent", sent);
  const me = L.me, body = {v:"dir2", lid, season:+L.lg.season, week:S.week || null, shape:sigShape(L.lg), type:(L.lg.settings || {}).type,
    team:{po:+me.odds.po.toFixed(3), title:+me.odds.title.toFixed(3), fut:me.bp.futRank, n:L.N, dir:me.dir},
    flags:fresh.map(f => ({k:f.k, pid:f.pid || null, x:f.x || null}))};
  try{ fetch(FFU_API + "/api/app/flags", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body), keepalive:true}).catch(() => {}); }catch(e){}
}
function flagsHTML(flags){
  if(!flags || !flags.length) return "";
  return `<div class="lgflags"><span class="lgml">Flagged for review</span><ul>${flags.map(f => `<li><b>${esc(FLAG_TXT[f.k] || f.k)}.</b> ${esc(f.msg)}</li>`).join("")}</ul></div>`;
}

/* ---------- the weekly audit, owner only: open the site with #audit (the phone alert links here) ---------- */
function mdLite(md){
  const out = [], lines = String(md || "").split("\n"); let i = 0;
  const inl = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/_(.+?)_/g, "<i>$1</i>");
  while(i < lines.length){
    const l = lines[i];
    if(/^#{1,3} /.test(l)){ const n = l.match(/^#+/)[0].length; out.push(`<h${n + 2} class="adh">${inl(l.replace(/^#+ /, ""))}</h${n + 2}>`); i++; continue; }
    if(l.startsWith("|")){ const rows = []; while(i < lines.length && lines[i].startsWith("|")){ if(!/^\|[-| ]+\|$/.test(lines[i])) rows.push(lines[i].slice(1, -1).split(" | ").map(c => c.trim())); i++; }
      out.push(`<div class="adtw"><table class="adt">${rows.map((r, k) => `<tr>${r.map(c => k ? `<td>${inl(c)}</td>` : `<th>${inl(c)}</th>`).join("")}</tr>`).join("")}</table></div>`); continue; }
    if(l.startsWith("- ")){ const items = []; while(i < lines.length && lines[i].startsWith("- ")) items.push(lines[i++].slice(2)); out.push(`<ul class="adl">${items.map(x => `<li>${inl(x)}</li>`).join("")}</ul>`); continue; }
    if(l.trim()) out.push(`<p class="sub">${inl(l)}</p>`);
    i++;
  }
  return out.join("");
}
function auditOpen(msg){
  const el = $("sheet"); if(!el) return;
  const shell = inner => { el.innerHTML = `<div class="sheet-bg" data-adx="1"></div><section class="sheet-card slpcard adcard" role="dialog" aria-modal="true" aria-labelledby="adTitle"><button class="sheet-x" data-adx="1" aria-label="Close">✕</button><h2 id="adTitle" class="h2" style="font-size:24px">Weekly audit</h2>${inner}</section>`; el.dataset.who = "ad"; el.hidden = false; };
  const key = store.get("auditKey", "");
  if(!key){ shell(`<p class="sub">${msg ? `<b>${esc(msg)}</b> ` : ""}Owner only. Paste your internal FFU API key once; it stays on this device.</p>
    <input id="adkey" class="adin" type="password" autocomplete="off" placeholder="Internal API key" aria-label="Internal API key"><button class="ghost tint wide" data-adkey="1">Open the audit</button>`); return; }
  shell(`<p class="sub"><i class="lgspin" aria-hidden="true"></i> Loading this week's report…</p>`);
  fetch(FFU_API + "/api/app/audit", {headers:{"x-api-key":key}}).then(async r => {
    if(r.status === 401){ store.set("auditKey", ""); return auditOpen("That key isn't an internal key."); }
    const x = r.ok ? await r.json() : null;
    if(!x) return shell(`<p class="sub">No audit yet. The first one runs Tuesday morning (or run "Weekly audit" in GitHub Actions).</p>`);
    shell(`<p class="sub">Built ${esc(new Date(x.built).toLocaleString())}. Review it, then tell Claude what to change: thresholds, age curves or values.</p><div class="admd">${mdLite(x.md)}</div>
      <button class="ghost sm" data-adforget="1">Forget the key on this device</button>`);
  }).catch(() => shell(`<p class="sub">Couldn't reach the audit. Try again in a minute.</p>`));
}
addEventListener("hashchange", () => { if(location.hash === "#audit") auditOpen(); });
if(location.hash === "#audit") setTimeout(auditOpen, 800);
document.addEventListener("click", e => {
  const el = e.target.closest("[data-adx],[data-adkey],[data-adforget]"); if(!el) return;
  if(el.dataset.adkey){ const v = ($("adkey") || {}).value || ""; if(v.trim()){ store.set("auditKey", v.trim()); auditOpen(); } return; }
  if(el.dataset.adforget){ store.set("auditKey", ""); auditOpen(); return; }
  const sh = $("sheet"); if(sh){ sh.hidden = true; sh.innerHTML = ""; sh.dataset.who = ""; } try{ history.replaceState(null, "", location.pathname + location.search); }catch(_){}
});
