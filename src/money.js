/* =====================================================================
   Money (Dec 22, 2026), from Elijah: "a section called Money that calculates league dues, shows what is
   paid and what is due, projects potential winnings and pulls LeagueSafe-style dues into one place."
   Nothing here moves money. It keeps the books for every league in one place:
   - Buy-in: read from the league's name when it says so ("Dynasty League $75"), otherwise typed in once.
   - Winnings: your odds of finishing 1st, 2nd and 3rd (the playoff bracket played forward, the season sim
     before that) times each league's payouts. Payouts are 60/30/10 of the pot until you set them.
   - Dues: this season counts as paid once the league has drafted, until you say otherwise. Next season's
     dues are listed for every dynasty and keeper league, grouped by where the money is held.
   - Collecting: for leagues you run, who has paid you and a reminder to copy.
   Your entries are saved per league ("mny:<league id>") and sync with your FFU account.
   ===================================================================== */
VIEWS.add("money");
NI.money = `<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-1-1.5-1.5-2.8-1.5-1.6 0-2.8.8-2.8 2.1 0 2.9 5.8 1.4 5.8 4.4 0 1.3-1.3 2.1-3 2.1-1.4 0-2.5-.6-3-1.7M12 6v1.7M12 16.3V18"/>`;
const MNY = {tab: store.get("mnyTab", "win"), yr: null, open: null, all: {}, queued: false, models: new Map()};
const MNY_SPLIT = [.6, .3, .1], MNY_HUE = "#E9C77A";
const MNY_AT = {sleeper: "Sleeper", leaguesafe: "LeagueSafe", commish: "Commissioner", other: "Somewhere else"};
const mnyUSD = n => (n < 0 ? "−$" : "$") + Math.round(Math.abs(n)).toLocaleString();
const mnyCfg = lid => store.get("mny:" + lid, null) || {};
const mnySave = (lid, patch) => store.set("mny:" + lid, {...mnyCfg(lid), ...patch});
// "$50" or "($25 Best Ball)": the buy-in many leagues put in their name
function mnyFromName(name){ const m = /\$\s?(\d{1,4})(?![\d,]|\s?k\b)/i.exec(name || ""); return m ? +m[1] : null; }

/* ---------- odds of finishing in the money ---------- */
// {p: [1st, 2nd, 3rd], win, loss: the same after this round's result, done: nothing left to play for}
function mnyOdds(D){
  const me = D.me, rid = D.teams[me].rid, zero = () => [0, 0, 0];
  if(D.playoffsOn && D.bracket){
    const br = D.bracket, third = br.find(m => m.p === 3), n = 3000;
    const mine = br.find(m => (!m.p || m.p === 1) && m.w == null && (m.t1 === rid || m.t2 === rid));
    const T = {w: zero(), l: zero()}, meet = {w: new Map(), l: new Map()}; let nw = 0;
    const pb = poBracketSim(D, n, (W, L, fin) => {
      const k = mine && W[mine.m] !== rid ? "l" : "w"; if(k === "w") nw++;
      if(W[fin.m] === rid) T[k][0]++; else if(L[fin.m] === rid) T[k][1]++;
      else if(third){
        if(third.w != null){ if(third.w === rid) T[k][2]++; return; }
        const s = (t, f) => t != null ? t : f && f.l != null ? L[f.l] : f && f.w != null ? W[f.w] : null, a = s(third.t1, third.t1_from), b = s(third.t2, third.t2_from);
        if(a === rid || b === rid){ const o = a === rid ? b : a; meet[k].set(o, (meet[k].get(o) || 0) + 1); }
      } });
    if(!pb) return null;
    for(const k of ["w", "l"]) for(const [o, c] of meet[k]){ const j = o == null ? null : D.idx[o]; T[k][2] += c*(j == null ? 1 : Phi((pb.str[me] - pb.str[j])/Math.sqrt(pb.sd[me]**2 + pb.sd[j]**2))); }
    const nl = n - nw, p = [0, 1, 2].map(i => (T.w[i] + T.l[i])/n), open = p.some(v => v > 0 && v < 1);
    return {p, done: !open, win: mine && nw ? T.w.map(v => v/nw) : null, loss: mine && nl ? T.l.map(v => v/nl) : null};
  }
  const s = D.sim[me]; return {p: [s.title, s.second || 0, s.third || 0], done: false, win: null, loss: null};
}
// what the page needs from one league, worked out once per load
function mnyModel(x){
  const lid = x.lg.league_id, D = PO.L[lid], set = x.lg.settings || {}, bp = (S.bp || []).find(b => b.lg && b.lg.league_id === lid);
  const hit = MNY.models.get(lid); if(hit && hit.D === D && hit.bp === bp) return hit.m;
  const m = {lid, name: x.lg.name, av: typeof jdAv === "function" ? jdAv(lid) : null, season: +x.lg.season, dyn: (set.type || 0) > 0, N: x.rosters.length, ready: !!D, err: !!(D && D.err)};
  if(D && !D.err){
    const M = D.M, me = D.me, rid = D.teams[me].rid, over = !M.weeks.length, top = M.pf.indexOf(Math.max(...M.pf));
    m.o = mnyOdds(D); m.commish = !!D.commish; m.teams = D.teams.map(t => ({rid: t.rid, name: t.name, mgr: t.mgr, av: t.av})); m.me = rid;
    m.reg = over && M.stand[0] === me; m.pts = over && top === me; m.alive = !!m.o && !m.o.done && m.o.p.some(v => v > 0);
    m.rec = D.teams[me].rec;
    if(D.playoffsOn && m.alive){ const nx = (D.bracket || []).filter(b => (!b.p || b.p === 1) && b.w == null && (b.t1 === rid || b.t2 === rid))[0];
      if(nx){ const o = nx.t1 === rid ? nx.t2 : nx.t1; m.game = {round: poRoundName(D, nx.r), opp: o != null && D.idx[o] != null ? D.teams[D.idx[o]].name : null}; } }
    // your own picks in next year's draft that now belong to someone else
    if(bp && m.dyn){ const mine = bp.me.picks.filter(p => p.season === m.season + 1 && p.orig === rid), all = bp.teams.flatMap(t => t.picks).filter(p => p.season === m.season + 1 && p.orig === rid);
      m.gone = all.filter(p => !mine.some(q => q.round === p.round)).map(p => p.round).sort(); }
  }
  if(D) MNY.models.set(lid, {D, bp, m});
  return m;
}

/* ---------- one league's books ---------- */
function mnyBook(m){
  const c = mnyCfg(m.lid), nm = mnyFromName(m.name), buy = c.buy != null ? c.buy : nm, pot = (buy || 0)*m.N, yr = m.season;
  const own = Array.isArray(c.pay), pay = own ? c.pay : MNY_SPLIT.map(s => Math.round(pot*s)), reg = c.reg || 0, pts = c.pts || 0;
  const ev = p => p ? p.reduce((s, v, i) => s + v*(pay[i] || 0), 0) : 0, fixed = (m.reg ? reg : 0) + (m.pts ? pts : 0) + (c.extra || 0);
  const paid = y => (c.paid || {})[y] != null ? !!c.paid[y] : y <= yr;      // a drafted season counts as paid until you say otherwise
  const o = m.o, sure = o && o.done ? ev(o.p) : 0;
  return {m, c, buy, known: buy != null, named: c.buy == null && nm != null, pot, own, pay, reg, pts, paid, at: c.at || "", link: c.link || "",
    won: fixed + sure, exp: o && !o.done ? ev(o.p) : 0, best: m.alive ? Math.max(...pay.filter((v, i) => o.p[i] > 0), 0) : 0,
    swing: o && o.win && o.loss ? ev(o.win) - ev(o.loss) : 0};
}
const mnySum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const mnyWord = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
function mnyTotals(B){
  const P = B.filter(b => b.known && b.buy > 0), owe = P.filter(b => !b.paid(b.m.season));
  const inn = mnySum(P, b => b.buy), won = mnySum(P, b => b.won), exp = mnySum(P, b => b.exp), best = mnySum(P, b => b.best);
  const nextL = P.filter(b => b.m.dyn && !b.paid(b.m.season + 1));
  return {P, inn, won, exp, best, owe, net: won + exp - inn, nextL, next: mnySum(nextL, b => b.buy)};
}

/* ---------- pieces ---------- */
function mnyAv(m){ return poAv({name: m.name.replace(/[^A-Za-z0-9 ]/g, "").trim(), av: m.av}); }
// the season against its cost: won (solid), expected (soft), best case (outline), and where you break even
function mnyBar(t){
  const max = Math.max(t.inn, t.won + t.best, 1)*1.04, w = v => (100*v/max).toFixed(2) + "%", be = 100*t.inn/max;
  return `<div class="mnbar" role="img" aria-label="${mnyUSD(t.won)} won, ${mnyUSD(t.exp)} expected, up to ${mnyUSD(t.won + t.best)}. You break even at ${mnyUSD(t.inn)}.">
    <div class="mntrack"><i class="b" style="width:${w(t.won + t.best)}"></i><i class="e" style="width:${w(t.won + t.exp)}"></i>${t.won ? `<i class="w" style="width:${w(t.won)}"></i>` : ""}<u style="left:${be.toFixed(2)}%"></u></div>
    <span class="mnbe" style="${be > 60 ? `right:${(100 - be).toFixed(2)}%` : `left:${be.toFixed(2)}%`}">Break even ${mnyUSD(t.inn)}</span></div>`;
}
function mnyHero(t, B, wait){
  const line = (l, v, s, k) => `<div class="mnln${k ? " " + k : ""}"><span>${l}</span><small>${s}</small><b>${v}</b></div>`;
  const alive = t.P.filter(b => b.m.alive), yr = B.length ? B[0].m.season : 0;
  return `<section class="mnhero glass"><div class="mntop"><span class="lab">${yr} season, projected</span><b class="${t.net >= 0 ? "up" : ""}">${t.net > 0 ? "+" : ""}${mnyUSD(t.net)}</b>${wait ? `<small>Playing out ${wait} more leagues…</small>` : ""}</div>
    ${mnyBar(t)}
    <div class="mnlines">${line("Dues", mnyUSD(t.inn), mnyWord(t.P.length, "money league"))}
      ${t.owe.length ? line("Still owed", mnyUSD(mnySum(t.owe, b => b.buy)), mnyWord(t.owe.length, "league"), "due") : ""}
      ${line("Won", mnyUSD(t.won), t.won ? "Locked in" : "Nothing locked in yet")}
      ${alive.length ? line("Still in play", mnyUSD(t.exp), `Up to ${mnyUSD(t.best)} in ${mnyWord(alive.length, "league")}`, "play") : ""}
      ${t.nextL.length ? line(`${yr + 1} dues`, mnyUSD(t.next), mnyWord(t.nextL.length, "league")) : ""}</div></section>`;
}
function mnyNum(id, lid, k, v, ph){ return `<span class="mnin"><i>$</i><input id="${id}" inputmode="numeric" pattern="[0-9]*" autocomplete="off" data-mnf="${k}" data-lid="${esc(lid)}" value="${v == null ? "" : v}" placeholder="${ph == null ? "" : ph}"></span>`; }
// the editor under an open row
function mnyEdit(b, B){
  const {m, c, pay} = b, id = "mn" + m.lid, f = (l, h) => `<label class="mnf"><span>${l}</span>${h}</label>`;
  const same = B.filter(z => z !== b && z.known && z.buy === b.buy && z.m.N === m.N).length, tot = mnySum(pay, v => v || 0) + b.reg + b.pts;
  const off = b.own && b.pot && tot !== b.pot ? ` <em>${mnyUSD(Math.abs(b.pot - tot))} ${tot > b.pot ? "over" : "under"} the pot</em>` : "";
  return `<div class="mnedit"><div class="mngrid">${f("Buy-in", mnyNum(id + "b", m.lid, "buy", b.buy))}
      ${["1st", "2nd", "3rd"].map((l, i) => f(l, mnyNum(id + "p" + i, m.lid, "pay" + i, pay[i] || (b.own ? pay[i] : null), "0"))).join("")}
      ${f("Best record", mnyNum(id + "r", m.lid, "reg", b.reg || null, "0"))}${f("Most points", mnyNum(id + "t", m.lid, "pts", b.pts || null, "0"))}
      ${f("Other winnings", mnyNum(id + "x", m.lid, "extra", c.extra || null, "0"))}
      ${f("Held by", `<select id="${id}a" data-mnf="at" data-lid="${esc(m.lid)}"><option value="">Not set</option>${Object.entries(MNY_AT).map(([k, v]) => `<option value="${k}"${b.at === k ? " selected" : ""}>${v}</option>`).join("")}</select>`)}</div>
    ${f("Payment link", `<input class="mnurl" id="${id}u" type="url" autocomplete="off" data-mnf="link" data-lid="${esc(m.lid)}" value="${esc(b.link)}" placeholder="Paste the league's dues page">`)}
    <p class="mnnote">${b.pot ? `The pot is ${mnyUSD(b.pot)} from ${m.N} teams.${b.own ? off : " Payouts are a 60/30/10 guess until you set them."}` : "Enter the buy-in to see the pot. Use 0 for a free league."}</p>
    ${b.won > 0 ? `<button class="ghost sm${c.got ? " on" : ""}" role="checkbox" aria-checked="${!!c.got}" data-mngot="${esc(m.lid)}">${c.got ? "Paid to you" : `Mark ${mnyUSD(b.won)} as paid to you`}</button>` : ""}
    ${same && b.buy ? `<button class="ghost sm" data-mnsame="${esc(m.lid)}">Use these payouts for ${same === 1 ? "the other" : `all ${same} other`} ${mnyUSD(b.buy)} league${same === 1 ? "" : "s"}</button>` : ""}</div>`;
}
function mnyRow(b, B, sub, val, vs, cls){
  const on = MNY.open === b.m.lid;
  return `<div class="mnrow${on ? " on" : ""}${cls ? " " + cls : ""}"><button class="mnr" data-mnopen="${esc(b.m.lid)}" aria-expanded="${on}">${mnyAv(b.m)}<span class="t"><b>${esc(b.m.name)}</b><small>${sub}</small></span><span class="v"><b>${val}</b><small>${vs}</small></span></button>${on ? mnyEdit(b, B) : ""}</div>`;
}
function mnyGroup(k, title, note, rows, cap){
  if(!rows.length) return ""; const all = MNY.all[k] || rows.length <= cap + 1, show = all ? rows : rows.slice(0, cap);
  return `<section class="mngrp"><div class="mngh"><h2>${title}</h2><small>${note}</small></div>${show.map(f => f()).join("")}${all ? "" : `<button class="linkbtn mnmore" data-mnall="${k}">Show all ${rows.length}</button>`}</section>`;
}

/* ---------- winnings ---------- */
function mnyWinPane(B, t){
  const live = t.P.filter(b => b.m.alive).sort((a, b) => b.exp - a.exp), cash = t.P.filter(b => b.won > 0 && !b.m.alive).sort((a, b) => b.won - a.won);
  const out = t.P.filter(b => b.m.ready && !b.m.alive && !(b.won > 0)), un = B.filter(b => !b.known).sort((a, b) => b.m.alive - a.m.alive);
  let h = mnyGroup("live", "Still in play", "Expected winnings", live.map(b => () => { const g = b.m.game;
    return mnyRow(b, B, [g ? esc(g.round) + (g.opp ? " vs " + esc(g.opp) : "") : esc(b.m.rec || ""), b.swing >= 1 ? `A win is worth <em>${mnyUSD(b.swing)}</em>` : ""].filter(Boolean).join("</small><small>"), mnyUSD(b.won + b.exp), `up to ${mnyUSD(b.won + b.best)}`, "live"); }), 8);
  if(live.some(b => !b.own)) h += `<p class="mnnote mntight">Payouts are a 60/30/10 split of the pot until you open a league and set its own.</p>`;
  h += mnyGroup("cash", "Won", mnyUSD(mnySum(cash, b => b.won)), cash.map(b => () => mnyRow(b, B, b.c.got ? "Paid to you" : "Waiting on the payout", mnyUSD(b.won), `${mnyUSD(b.buy)} in`)), 8);
  h += mnyGroup("un", "Add a buy-in", `${mnyWord(un.length, "league")} not counted yet`, un.map(b => () => `<div class="mnrow"><div class="mnr">${mnyAv(b.m)}<span class="t"><b>${esc(b.m.name)}</b><small>${b.m.alive ? "<em>Still alive for a title</em>" : `${b.m.N} teams`}</small></span><button class="linkbtn" data-mnfree="${esc(b.m.lid)}">Free</button>${mnyNum("mq" + b.m.lid, b.m.lid, "buy", null, "0")}</div></div>`), 5);
  h += mnyGroup("out", "Out of the money", `${mnyUSD(mnySum(out, b => b.buy))} in dues`, out.map(b => () => mnyRow(b, B, esc(b.m.rec || ""), mnyUSD(-b.buy), "")), 3);
  return h;
}

/* ---------- dues ---------- */
function mnyDuesPane(B, t){
  const y0 = B.length ? B[0].m.season : 0, yr = MNY.yr || y0 + 1, L = t.P.filter(b => yr === y0 || b.m.dyn), due = L.filter(b => !b.paid(yr)), paid = L.filter(b => b.paid(yr));
  const early = b => yr > y0 && (b.m.gone || []).length, rd = r => ["", "1st", "2nd", "3rd"][r] || r + "th";
  const row = b => () => { const p = b.paid(yr), sub = p ? "Paid" : early(b) ? `<em>Traded ${yr} ${b.m.gone.map(rd).join(" and ")}</em>` : "Due";
    const on = MNY.open === b.m.lid;
    return `<div class="mnrow${on ? " on" : ""}${p ? " paid" : ""}"><div class="mnr"><button class="mnck" role="checkbox" aria-checked="${p}" data-mnpaid="${esc(b.m.lid)}" data-yr="${yr}" aria-label="${esc(b.m.name)} ${yr} dues paid"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>
      <button class="mnrb" data-mnopen="${esc(b.m.lid)}" aria-expanded="${on}">${mnyAv(b.m)}<span class="t"><b>${esc(b.m.name)}</b><small>${sub}</small></span><span class="v"><b>${mnyUSD(b.buy)}</b></span></button>${!p && b.link ? `<a class="ghost sm" href="${esc(b.link)}" target="_blank" rel="noopener">Pay</a>` : ""}</div>${on ? mnyEdit(b, B) : ""}</div>`; };
  let h = `<div class="mnyr"><div class="seg sm" style="--n:2;--i:${yr === y0 ? 0 : 1}" role="tablist" aria-label="Season"><i></i>${[y0, y0 + 1].map(y => `<button role="tab" data-mnyr="${y}" aria-selected="${y === yr}">${y}</button>`).join("")}</div>
    <span><b>${mnyUSD(mnySum(due, b => b.buy))}</b> due${paid.length ? ` · ${mnyUSD(mnySum(paid, b => b.buy))} paid` : ""}</span>${due.length ? `<button class="linkbtn" data-mnallpaid="${yr}">Mark all paid</button>` : ""}</div>`;
  const by = {}; for(const b of due) (by[b.at || "none"] ||= []).push(b);
  for(const k of [...Object.keys(MNY_AT), "none"]) if(by[k]){ const g = by[k].sort((a, b) => (early(b) ? 1 : 0) - (early(a) ? 1 : 0) || b.buy - a.buy || a.m.name.localeCompare(b.m.name));
    h += mnyGroup("due" + k, k === "none" ? "Due" : `Due through ${k === "other" ? "another service" : k === "commish" ? "the commissioner" : MNY_AT[k]}`, `${mnyUSD(mnySum(g, b => b.buy))} in ${mnyWord(g.length, "league")}`, g.map(row), 8); }
  if(!due.length) h += `<p class="mnnote mnall">Every ${yr} buy-in is paid.</p>`;
  h += mnyGroup("paid", "Paid", mnyUSD(mnySum(paid, b => b.buy)), paid.map(row), 3);
  if(yr === y0 && paid.some(b => (b.c.paid || {})[yr] == null)) h += `<p class="mnnote">A league that has drafted counts as paid. Tap the check if you still owe one.</p>`;
  return h + (yr > y0 && due.some(early) ? `<p class="mnnote">Leagues where you traded a ${yr} pick come first. Many commissioners ask for that year's dues before the trade goes through.</p>` : "");
}

/* ---------- collecting: leagues you run ---------- */
function mnyRunPane(R, B){
  const y0 = R[0].m.season, yr = MNY.yr || y0 + 1;
  let h = `<div class="mnyr"><div class="seg sm" style="--n:2;--i:${yr === y0 ? 0 : 1}" role="tablist" aria-label="Season"><i></i>${[y0, y0 + 1].map(y => `<button role="tab" data-mnyr="${y}" aria-selected="${y === yr}">${y}</button>`).join("")}</div><span>Tap a manager when they pay you</span></div>`;
  for(const b of R){ const got = ((b.c.from || {})[yr]) || {}, T = b.m.teams, n = T.filter(t => got[t.rid]).length, late = T.filter(t => !got[t.rid] && t.rid !== b.m.me);
    const msg = `${yr} dues for ${b.m.name}${b.buy ? ` are ${mnyUSD(b.buy)}` : " are due"}. Still waiting on ${late.map(t => "@" + (t.mgr || t.name)).join(" ")}${b.link ? `\nPay here: ${b.link}` : ""}`;
    h += `<section class="mngrp mnrun"><div class="mngh"><h2>${esc(b.m.name)}</h2><small>${b.known ? `${mnyUSD(n*b.buy)} of ${mnyUSD(b.pot)} in` : `${n} of ${T.length} paid`}</small></div>
      <i class="mnprog" style="--p:${(n/T.length).toFixed(3)}"></i>
      <div class="mnmgr">${T.map(t => `<button role="checkbox" aria-checked="${!!got[t.rid]}" data-mnfrom="${esc(b.m.lid)}" data-rid="${t.rid}" data-yr="${yr}">${poAv(t, "sm")}<span>${esc(t.mgr || t.name)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>`).join("")}</div>
      <div class="mnact">${b.known ? "" : `<label class="mnf"><span>Buy-in</span>${mnyNum("mr" + b.m.lid, b.m.lid, "buy", null, "0")}</label>`}${late.length ? `<button class="ghost sm" data-copy="${esc(msg)}">Copy reminder for ${late.length}</button>` : `<p class="mnnote">Everyone is paid.</p>`}</div></section>`; }
  return h;
}

/* ---------- the page ---------- */
function mnyBooks(){ return poLeagues().map(x => mnyBook(mnyModel(x))); }
function mnyEnsure(lgs){ if(!S.bp && !S.bpLoading && typeof loadBlueprints === "function") loadBlueprints();
  if(MNY.queued) return; MNY.queued = true; setTimeout(() => poQueue(lgs, () => mnySoon()), 60); }
function mnySoon(){ if(MNY.rs) return; MNY.rs = setTimeout(() => { MNY.rs = null; if(S.view === "money") render(); }, 700); }
function viewMoney(){
  const lgs = poLeagues(), head = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Money</h1><div class="sub">What you put in, what you owe and what you can still win.</div></section>`;
  if(!lgs.length) return head + `<div class="glass ccempty">None of your leagues has a season in progress.</div>`;
  mnyEnsure(lgs);
  return head + mnyPage(mnyBooks());
}
function mnyPage(B){
  const t = mnyTotals(B), R = B.filter(b => b.m.commish), tabs = [["win", "Winnings"], ["dues", "Dues"]].concat(R.length ? [["run", "Collecting"]] : []);
  const tab = tabs.some(x => x[0] === MNY.tab) ? MNY.tab : "win", i = tabs.findIndex(x => x[0] === tab), wait = B.filter(b => !b.m.ready).length;
  return `<div class="mnshell"><div class="mnside">${mnyHero(t, B, wait)}</div><div class="mnmain">
    <div class="seg mntabs" style="--n:${tabs.length};--i:${i}" role="tablist" aria-label="Show"><i></i>${tabs.map(([k, l]) => `<button role="tab" data-mntab="${k}" aria-selected="${k === tab}">${l}</button>`).join("")}</div>
    ${tab === "dues" ? mnyDuesPane(B, t) : tab === "run" ? mnyRunPane(R, B) : mnyWinPane(B, t)}</div></div>`;
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-mntab],[data-mnopen],[data-mnall],[data-mnyr],[data-mnpaid],[data-mnallpaid],[data-mnfrom],[data-mnfree],[data-mnsame],[data-mngot]"); if(!el) return;
  const d = el.dataset;
  if(d.mntab){ MNY.tab = d.mntab; MNY.open = null; store.set("mnyTab", d.mntab); }
  else if(d.mnopen) MNY.open = MNY.open === d.mnopen ? null : d.mnopen;
  else if(d.mnall) MNY.all[d.mnall] = true;
  else if(d.mnyr) MNY.yr = +d.mnyr;
  else if(d.mnpaid){ const b = mnyBooks().find(z => z.m.lid === d.mnpaid); if(b) mnySave(d.mnpaid, {paid: {...(b.c.paid || {}), [d.yr]: !b.paid(+d.yr)}}); try{ haptic(); }catch(_){} }
  else if(d.mnallpaid){ const y = +d.mnallpaid, B = mnyBooks(); for(const b of mnyTotals(B).P) if((y === b.m.season || b.m.dyn) && !b.paid(y)) mnySave(b.m.lid, {paid: {...(b.c.paid || {}), [y]: true}}); }
  else if(d.mnfrom){ const c = mnyCfg(d.mnfrom), f = c.from || {}, y = {...(f[d.yr] || {})}; if(y[d.rid]) delete y[d.rid]; else y[d.rid] = 1; mnySave(d.mnfrom, {from: {...f, [d.yr]: y}}); try{ haptic(); }catch(_){} }
  else if(d.mngot) mnySave(d.mngot, {got: !mnyCfg(d.mngot).got});
  else if(d.mnfree) mnySave(d.mnfree, {buy: 0});
  else if(d.mnsame){ const B = mnyBooks(), b = B.find(z => z.m.lid === d.mnsame); if(b) for(const z of B) if(z !== b && z.known && z.buy === b.buy && z.m.N === b.m.N) mnySave(z.m.lid, {pay: b.pay.slice(), reg: b.reg, pts: b.pts}); if(typeof toast === "function") toast("Payouts copied"); }
  render();
});
document.addEventListener("change", e => {
  const el = e.target.closest("[data-mnf]"); if(!el) return; const k = el.dataset.mnf, lid = el.dataset.lid, raw = el.value.trim();
  if(k === "at") mnySave(lid, {at: raw});
  else if(k === "link") mnySave(lid, {link: /^https:\/\/\S+$/i.test(raw) ? raw : raw && !/:/.test(raw) && /\.\w/.test(raw) ? "https://" + raw : ""});   // web links only
  else { const n = raw === "" ? null : Math.max(0, Math.min(1e6, Math.round(+raw.replace(/[$,\s]/g, "")) || 0));
    if(/^pay/.test(k)){ const b = mnyBooks().find(z => z.m.lid === lid), p = b.pay.slice(); p[+k.slice(3)] = n || 0; mnySave(lid, {pay: p}); }
    else mnySave(lid, {[k]: n}); }
  render();
});

/* ---------- where it lives: its own place under Home on the toolbar and at the top of the menu ---------- */
CC_TOOLS.push(["Money", [["money", "Money", "money", MNY_HUE, {go: "money"}, 1]]]);
JUMPS.push({k: "money", icon: "money", label: "Money", detail: "Dues, payouts and projected winnings", words: "money dues due paid pay owe owed buy-in buyin buy in entry fee payout payouts winnings winning prize prizes pot leaguesafe league safe collect collecting break even profit cash", run: () => go("money")});
RELATED.money = ["playoffs", "matchups", "teams"];
{ const base = toolStatus; toolStatus = function(id){ return id === "money" ? {t: "Dues and winnings"} : base(id); }; }
{ const base = loadAll; loadAll = async function(){ const r = await base.apply(this, arguments); if(!FAST && !S.error){ MNY.queued = false; if(S.view === "money") render(); } return r; }; }
