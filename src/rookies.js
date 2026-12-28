/* The next rookie class inside Off Season (Elijah, Dec 28): rankings, player data, mock drafts and news.
   - Data: /api/app/rookies (backend/rookies.mjs, nightly), or the copy shipped with the site when that isn't there yet.
   - A grade blends where the scouting market has a prospect with how his season compares with his position.
   - A mock uses one of your own leagues: its real draft order, who owns each pick now, and what each team needs. */
const ROOK = {data: null, p: null, fail: false, tab: "rank", fmt: null, pos: "ALL", open: null, all: {}, mock: null};
const RK_POS = ["QB", "RB", "WR", "TE"];
function rookLoad(){
  return ROOK.p ||= (async () => { const get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null), good = d => d && Array.isArray(d.p) && d.p.length > 20 && d.year === offYear();
    let d = typeof FFU_API === "string" ? await get(FFU_API + "/api/app/rookies") : null; if(!good(d)) d = await get(`rookies-${offYear()}.json`);
    if(good(d)) ROOK.data = d; else ROOK.fail = true; if(S.view === "offseason") render(); })(); }
const rkFmt = () => ROOK.fmt || (OFF.M && OFF.M.L.filter(m => m.mock && m.mock.sf).length*2 < OFF.M.L.length ? "q1" : "sf");
const rkList = f => ROOK.data ? ROOK.data.p.slice().sort((a, c) => a[f] - c[f]) : [];
const rkNo = (m, p) => p.slot ? (p.round - 1)*m.N + p.slot : null;
// prospects usually gone right around one of your picks
function rookNear(m, p){ const n = rkNo(m, p); if(!n || !ROOK.data || p.season !== ROOK.data.year) return ""; const l = rkList(offSF(m.lg) ? "sf" : "q1").slice(n - 1, n + 1); return l.length ? `near ${l.map(z => esc(offLast(z.n))).join(" or ")}` : ""; }
const rookMockable = m => !!(ROOK.data && m.mock && m.mock.own.length >= m.N);
// your picks that fall where this prospect should go
function rkYours(z){ const M = OFF.M; if(!M) return []; return M.L.flatMap(m => { const r = z[offSF(m.lg) ? "sf" : "q1"]; return m.picks.filter(p => p.season === ROOK.data.year).map(p => ({m, p, d: rkNo(m, p) - r})).filter(x => x.p.slot && x.d >= -2 && x.d <= 1); }).sort((a, c) => Math.abs(a.d) - Math.abs(c.d)); }

/* ---------- rankings ---------- */
const RK_ST = {in: "Declared", back: "Returning"};
const rkAv = z => `<span class="rkav" aria-hidden="true">${esc(z.n.split(" ").map(w => w[0]).join("").slice(0, 2))}${z.img ? `<img src="${esc(z.img)}" alt="" loading="lazy" onload="this.className='ok'" onerror="this.remove()">` : ""}</span>`;
function rkRead(z){
  if(!z.m) return z.gp ? `Hasn't played enough this season to compare with other ${z.pos}s. His rank comes from scouting alone.` : `No college numbers this season. His rank comes from scouting alone.`;
  const low = x => x.l[0].toLowerCase() + x.l.slice(1), s = z.m.slice().sort((a, c) => c.q - a.q), hi = s.filter(x => x.q >= 80).slice(0, 2), lo = s.filter(x => x.q <= 40).slice(-1), gap = z.mkt != null && z.prod != null ? z.prod >= 85 && z.mkt > 20 ? " His numbers are better than his draft stock." : z.prod < 50 && z.mkt <= 15 ? " Scouts like him more than his numbers do." : "" : "";
  return `${hi.length ? `Stands out in ${hi.map(low).join(" and ")}.` : "No single number stands out."}${lo.length ? ` Trails most ${z.pos}s in ${low(lo[0])}.` : ""}${gap}`; }
function rkStats(z){
  const y = z.yrs; if(!y || !y.s.length) return ""; let at = 0; const want = z.pos === "QB" ? ["Passing", "Rushing"] : z.pos === "RB" ? ["Rushing", "Receiving"] : ["Receiving"], pick = {Passing: ["YDS", "CMP%", "TD", "INT"], Rushing: ["CAR", "YDS", "AVG", "TD"], Receiving: ["REC", "YDS", "AVG", "TD"]};
  const cats = y.c.map(([n, k]) => { const c = {n, at, l: y.l.slice(at, at + k)}; at += k; return c; }), cols = want.flatMap(w => { const c = cats.find(q => q.n === w); return c ? pick[w].filter(l => c.l.includes(l)).map(l => ({g: w, l, i: c.at + c.l.indexOf(l)})) : []; });
  if(!cols.length) return ""; const gs = want.filter(w => cols.some(c => c.g === w));
  return `<div class="rktb"><table><thead><tr><th></th>${gs.map(g => `<th colspan="${cols.filter(c => c.g === g).length}">${g}</th>`).join("")}</tr><tr><th>Season</th>${cols.map(c => `<th>${({YDS: "Yds", REC: "Rec", CAR: "Car", AVG: "Avg", INT: "Int", "CMP%": "Comp %"})[c.l] || c.l}</th>`).join("")}</tr></thead><tbody>${y.s.filter(([, v]) => cols.some(c => parseFloat(v[c.i]) > 0)).map(([l, v]) => `<tr><th>${esc(l)}</th>${cols.map(c => `<td>${esc(v[c.i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
const rkWhen = t => { const d = Math.floor((Date.now() - new Date(t))/864e5); return d < 1 ? "Today" : d === 1 ? "Yesterday" : d < 7 ? `${d} days ago` : offDay(+new Date(t)); };
const rkUrl = u => /^https:\/\//.test(u || "") ? esc(u) : "#";
const rkStory = (x, z) => `<a class="rkn" href="${rkUrl(x.u)}" target="_blank" rel="noopener noreferrer"><b>${esc(x.h)}</b><small>${z ? `<i class="p-${z.pos}">${z.pos}</i> ${esc(z.n)} · ` : ""}${rkWhen(x.t)}</small></a>`;
function rkRow(z, f){
  const on = ROOK.open === z.id, size = [z.ht && z.ht.replace(/\s/g, ""), z.wt && `${z.wt} lb`].filter(Boolean).join(" "), mine = on ? rkYours(z) : [];
  return `<div class="rkr${on ? " on" : ""}"><button data-rkopen="${esc(z.id)}" aria-expanded="${on}"><b class="n">${z[f]}</b>${rkAv(z)}<span class="t"><b>${esc(z.n)}</b><small><i class="p-${z.pos}">${z.pos}</i> ${esc(z.school)}${z.cls ? ` · ${esc(z.cls)}` : ""}<span class="sz">${size ? ` · ${esc(size)}` : ""}</span></small></span>${z.st === "in" ? `<i class="oftag">Declared</i>` : ""}<span class="g"><b>${Math.round(z.g)}</b><small>grade</small></span></button>
    ${on ? `<div class="rkx"><div><p class="rd">${rkRead(z)}</p>${z.m ? `<div class="ofsh"><span>Against every college ${z.pos}</span><small>percentile</small></div>${z.m.map(x => `<div class="rkb"><span>${esc(x.l)}</span><b>${x.x}${x.u}</b><i style="--w:${x.q}%"></i><em>${x.q}</em></div>`).join("")}` : ""}</div>
      <div>${rkStats(z)}<p class="ofln">${[size, z.mkt != null ? `Scouts have him around ${Math.round(z.mkt)} in superflex` : "Not on most scouting boards yet", z.st === "in" ? "Declared for the draft" : "Hasn't announced a draft decision"].filter(Boolean).join(". ")}.</p>
      ${mine.length ? `<p class="ofln">In range for your ${mine.slice(0, 4).map(({m, p}) => `<b>${offSlot(p)}</b> in ${esc(m.name)}`).join(", ")}${mine.length > 4 ? ` and ${mine.length - 4} more` : ""}.</p>` : ""}${z.news.length ? `<div class="ofsh"><span>News</span></div>${z.news.map(x => rkStory(x)).join("")}` : ""}</div></div>` : ""}</div>`; }
function rkRankHTML(){
  const f = rkFmt(), all = rkList(f), board = all.filter(z => z.mkt != null), more = all.filter(z => z.mkt == null), pos = ROOK.pos, fit = l => pos === "ALL" ? l : l.filter(z => z.pos === pos), list = fit(board), show = ROOK.all.rank ? list : list.slice(0, 12), D = ROOK.data, dec = board.filter(z => z.st === "in").length;
  const top = board.slice(0, 24), sw = (k, v, l) => `<button data-${k}="${v}" aria-pressed="${(k === "rkfmt" ? f : pos) === v}">${l}</button>`;
  return `<div class="rkbar"><span class="ofsw">${sw("rkfmt", "sf", "Superflex")}${sw("rkfmt", "q1", "1QB")}</span><span class="ofsw">${sw("rkpos", "ALL", "All")}${RK_POS.map(p => sw("rkpos", p, p)).join("")}</span></div>
    ${pos === "ALL" ? `<div class="rkcls" role="img" aria-label="Positions of the top 24 prospects in order">${top.map(z => `<i class="b-${z.pos}"></i>`).join("")}</div><p class="ofnx">Top 24: ${RK_POS.map(p => `<b class="p-${p}">${top.filter(z => z.pos === p).length} ${p}</b>`).join(" ")}. ${dec} of ${board.length} have declared so far.</p>` : ""}
    ${show.map(z => rkRow(z, f)).join("")}${rkMore("rank", list.length, 12)}
    ${ROOK.all.rank && fit(more).length ? `<div class="ofsh"><span>Big seasons, not on most boards yet</span></div>${fit(more).map(z => rkRow(z, f)).join("")}` : ""}
    ${D.back.length ? `<p class="ofnote">Going back to school: ${D.back.map(z => `${esc(z.n)} (${z.pos}, ${esc(z.school)})`).join(", ")}.</p>` : ""}<p class="ofnote">Grades are mostly scouting rank plus college production. They'll move with draft decisions, the combine and the NFL Draft.</p>`; }
const rkMore = (k, n, cap) => n > cap ? `<button class="linkbtn ofmore" data-rkall="${k}">${ROOK.all[k] ? "Show fewer" : `Show all ${n}`}</button>` : "";

/* ---------- news ---------- */
function rkNewsHTML(){
  const seen = new Set(), l = ROOK.data.p.flatMap(z => z.news.map(x => ({x, z}))).sort((a, c) => new Date(c.x.t) - new Date(a.x.t)).filter(({x}) => !seen.has(x.u) && seen.add(x.u));
  return l.length ? (ROOK.all.news ? l : l.slice(0, 10)).map(({x, z}) => rkStory(x, z)).join("") + rkMore("news", l.length, 10) : `<p class="ofnx">No recent stories about this class.</p>`; }

/* ---------- mock drafts ---------- */
const rkVal = (z, sf) => z.g*(!sf && z.pos === "QB" ? .68 : 1);
const rkRounds = m => Math.min(4, Math.max(...m.mock.own.map(o => o[0])), Math.floor((ROOK.data.p.length - 4)/m.N));   // as deep as the ranked class goes
function rkStart(m){
  const K = m.mock, rounds = rkRounds(m), by = {}; for(const [r, s, rid] of K.own) by[(r - 1)*m.N + s] = rid;
  const order = []; for(let i = 1; i <= rounds*m.N; i++) if(by[i] != null) order.push({n: i, rid: by[i], z: null});
  ROOK.mock = {id: m.id, sf: K.sf, N: m.N, order, i: 0, need: Object.fromEntries(K.teams.map(t => [t.rid, t.need.slice()])), T: Object.fromEntries(K.teams.map(t => [t.rid, t])), seen: null};
  rkRun(); }
const rkLeft = K => { const g = new Set(K.order.map(o => o.z && o.z.id)); return ROOK.data.p.filter(z => !g.has(z.id)).sort((a, c) => rkVal(c, K.sf) - rkVal(a, K.sf)); };
// how much a team wants a player: his grade, nudged by how thin the team is at his position
const rkWant = (K, rid, z) => rkVal(z, K.sf)*(1 + .14*(K.need[rid][RK_POS.indexOf(z.pos)] - .5));
function rkTake(K, z){ const o = K.order[K.i++], j = RK_POS.indexOf(z.pos); o.z = z; o.rank = z[K.sf ? "sf" : "q1"]; K.need[o.rid][j] *= z.pos === "QB" || z.pos === "TE" ? .3 : .65; }
function rkCpu(K, wild){ const o = K.order[K.i], l = rkLeft(K).slice(0, 7); if(!l.length){ K.i = K.order.length; return; }
  let best = l[0], bv = -1; for(const z of l){ const v = rkWant(K, o.rid, z)*(1 + (wild ? (Math.random() + Math.random() - 1)*.1 : 0)); if(v > bv){ bv = v; best = z; } } rkTake(K, best); }
function rkRun(all){ const K = ROOK.mock; while(K.i < K.order.length && (all || !K.T[K.order[K.i].rid].me)) rkCpu(K, !K.T[K.order[K.i].rid].me); }
const rkPk = (K, n) => `${Math.ceil(n/K.N)}.${String((n - 1)%K.N + 1).padStart(2, "0")}`;
function rkMockHTML(M){
  const L = M.L.filter(rookMockable).sort((a, c) => c.picks.length - a.picks.length || a.name.localeCompare(c.name)), K = ROOK.mock; if(!L.length) return `<p class="ofnx">A mock draft opens once one of your leagues has a rookie draft order to read.</p>`;
  const cur = K && K.id || (L.find(m => m.id === ROOK.sel) || L[0]).id, sel = `<label class="rksel"><span>League</span><select id="rksel" data-rksel>${L.map(m => `<option value="${esc(m.id)}"${m.id === cur ? " selected" : ""}>${esc(m.name)} (${offN(m.picks.length, "pick")})</option>`).join("")}</select></label>`;
  if(!K){ const m = L.find(z => z.id === cur); return `${sel}<p class="ofnx">Uses this league's ${m.order.set ? "" : "projected "}draft order, who owns each pick today and what each team needs. You make your own picks.${rkRounds(m) < Math.max(...m.mock.own.map(o => o[0])) ? ` It covers the first ${rkRounds(m)} rounds.` : ""}</p><p class="ofnx">${m.picks.length ? `You're up at ${m.picks.map(p => `<b>${offSlot(p)}</b>`).join(" ")}` : "You have no picks here, so you'd just watch it play out."}</p><button class="primary sm" data-rkgo="${esc(cur)}">Start the mock</button>`; }
  const done = K.i >= K.order.length, o = K.order[K.i], me = o && K.T[o.rid].me, left = done ? [] : rkLeft(K), mine = K.order.filter(z => K.T[z.rid].me);
  const best = me ? left.slice(0, 10).sort((a, c) => rkWant(K, o.rid, c) - rkWant(K, o.rid, a))[0] : null, opts = me ? [best, ...left.filter(z => z !== best)].slice(0, ROOK.all.pool ? 20 : 6) : [];
  const why = z => { const w = K.need[o.rid][RK_POS.indexOf(z.pos)], d = o.n - z[K.sf ? "sf" : "q1"]; return [w >= .66 ? `you're thin at ${z.pos}` : "", d >= 2 ? `ranked ${d} spots higher` : ""].filter(Boolean).join(" and ") || "highest grade left for your roster"; };
  const made = K.order.slice(0, K.i), show = done || ROOK.all.log ? made : made.slice(-6);
  const line = p => `<div class="rkp${K.T[p.rid].me ? " me" : ""}"><b>${rkPk(K, p.n)}</b><span class="t"><b>${p.z ? `${esc(p.z.n)} <i class="p-${p.z.pos}">${p.z.pos}</i>` : "No pick"}</b><small>${K.T[p.rid].me ? "You" : esc(K.T[p.rid].name)}</small></span></div>`;
  const got = mine.filter(p => p.z), gain = got.reduce((s, p) => s + p.n - p.rank, 0);
  return `${sel}${me ? `<div class="rkclk"><small>${rkPk(K, o.n)}, pick ${o.n} of ${K.order.length}</small><b>You're on the clock</b></div>${opts.map((z, i) => `<div class="rkc">${rkAv(z)}<span class="t"><b>${esc(z.n)} <i class="p-${z.pos}">${z.pos}</i></b><small>${i ? `${esc(z.school)} · ranked ${z[K.sf ? "sf" : "q1"]}` : `Best fit: ${why(z)}`}</small></span><button class="${i ? "ghost" : "primary"} sm" data-rkpick="${esc(z.id)}">Draft</button></div>`).join("")}<button class="linkbtn ofmore" data-rkall="pool">${ROOK.all.pool ? "Show fewer" : "More players"}</button>` : ""}
    ${done ? `<div class="rkclk"><small>Draft complete</small><b>${got.length ? `You got ${offN(got.length, "player")}` : "You had no picks"}</b></div>${got.map(p => `<div class="rkp me"><b>${rkPk(K, p.n)}</b><span class="t"><b>${esc(p.z.n)} <i class="p-${p.z.pos}">${p.z.pos}</i></b><small>${p.n - p.rank >= 2 ? `A steal, ranked ${p.rank}` : p.rank - p.n >= 3 ? `A reach, ranked ${p.rank}` : `Right at his rank of ${p.rank}`}</small></span></div>`).join("")}${got.length ? `<p class="ofnx">${gain > 0 ? `Your picks fell ${gain} spots past their rank in total.` : gain < 0 ? `You took your players ${-gain} spots ahead of their rank in total.` : "You drafted right along with the rankings."}</p>` : ""}` : ""}
    <div class="ofact">${done ? "" : `<button class="linkbtn" data-rkall="auto">Finish it for me</button>`}<button class="linkbtn" data-rkgo="${esc(K.id)}">${done ? "Run it again" : "Start over"}</button></div>
    ${made.length ? `<div class="ofsh"><span>${done ? "Every pick" : "Picks so far"}</span>${!done && made.length > 6 ? `<button class="linkbtn" data-rkall="log">${ROOK.all.log ? "Show latest" : `Show all ${made.length}`}</button>` : ""}</div><div class="rkps">${(done || ROOK.all.log ? show : show.slice().reverse()).map(line).join("")}</div>` : ""}`; }

/* ---------- the section ---------- */
function rookHTML(M){
  rookLoad(); const D = ROOK.data, t = (k, l) => `<button data-rktab="${k}" aria-pressed="${ROOK.tab === k}">${l}</button>`;
  return `<section class="ofsec rk" id="rk"><div class="ofh"><h2>${M.Y} rookies</h2><span class="ofsw">${t("rank", "Rankings")}${t("mock", "Mock draft")}${t("news", "News")}</span></div>
    ${D ? ROOK.tab === "mock" ? rkMockHTML(M) : ROOK.tab === "news" ? rkNewsHTML() : rkRankHTML() : `<p class="ofnx">${ROOK.fail ? "The rookie class didn't load. Refresh to try again." : "Loading the rookie class…"}</p>`}</section>`; }
document.addEventListener("click", e => { const el = e.target.closest("[data-rktab],[data-rkfmt],[data-rkpos],[data-rkopen],[data-rkall],[data-rkgo],[data-rkpick],[data-rkmock]"); if(!el || !ROOK.data || !OFF.M) return; const d = el.dataset, K = ROOK.mock, start = id => { const m = OFF.M.L.find(z => z.id === id); if(m && rookMockable(m)) rkStart(m); };
  if(d.rktab) ROOK.tab = d.rktab;
  else if(d.rkfmt) ROOK.fmt = d.rkfmt;
  else if(d.rkpos) ROOK.pos = d.rkpos;
  else if(d.rkopen) ROOK.open = ROOK.open === d.rkopen ? null : d.rkopen;
  else if(d.rkall === "auto"){ if(K) rkRun(true); }
  else if(d.rkall) ROOK.all[d.rkall] = !ROOK.all[d.rkall];
  else if(d.rkgo) start(d.rkgo);
  else if(d.rkpick){ const z = K && K.i < K.order.length && rkLeft(K).find(x => x.id === d.rkpick); if(z){ rkTake(K, z); rkRun(); } }
  else if(d.rkmock){ ROOK.tab = "mock"; start(d.rkmock); setTimeout(() => { const t = $("rk"); if(t) t.scrollIntoView({block: "start", behavior: reduceMotion() ? "auto" : "smooth"}); }, 30); }
  try{ haptic(); }catch(_){}
  render(); });
document.addEventListener("change", e => { const el = e.target.closest("[data-rksel]"); if(!el) return; ROOK.sel = el.value; ROOK.mock = null; render(); });
