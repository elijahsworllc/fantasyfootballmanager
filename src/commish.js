/* =====================================================================
   Commissioner (Dec 29, 2026), from Elijah: "a commissioner section that makes managing a league much easier:
   league set up templates, league bylaws, dues tracking, league messages for important dates and deadlines."
   A utility: a toolbar lists the leagues you run (owner or co-owner in Sleeper); pick one and work through its
   season checklist (Off season, Rookie draft, Kickoff, Season, Playoffs) and its tools.
   - Checklist items tick themselves when FFU can see they're done (dates set, dues in, rule book shared, league renewed).
   - The rule book is half written already: Sleeper's own settings fill one part and stay current.
     House rules cover what Sleeper can't enforce. Sharing it makes a page anyone can open: /rules/<id> (rules.html).
   - Messages are copied into Sleeper's chat by hand. With alerts on, this device gets one at 9 AM Eastern on the day
     a message is due (/api/push op=commish).
   - Redraft and best ball leagues drop what doesn't apply (rookie picks, tanking, lineups).
   The year runs from the Tuesday of week 17 to the next one, so dues and drafts roll over while the final is on.
   Entries are kept under last season's league id, like Off Season: dues in the Money record "mny:<id>" (buy, link,
   from), dates in "off:<id>" (due, draft, trade), the rest in "com:<id>": rules and own rules carry over to the next
   season, and y[<year>] holds that season's messages, ticks, who is back and what was shared.
   ===================================================================== */
VIEWS.add("commish");
NI.commish = `<path d="M6 4.500h9.500L19 8v11.500H6z"/><path d="M15 4.500V8.500h4"/><path d="M9 13.500l2.200 2.200 4.300-4.700"/>`;
const CM_HUE = "#FFC15C";
const COM = {lid: null, tab: "check", ph: null, open: null, view: null, setup: false, pick: false, tick: {}, base: null, now: new Date(), Y: 0, L: [], st: 0, busy: false, err: null, watch: {}, push: null, sent: null};
/* ---------- the calendar: kickoff is the Thursday after Labor Day, weeks start on Tuesday ---------- */
const cmOpener = y => { const d = new Date(y, 8, 1); return new Date(y, 8, 1 + (8 - d.getDay()) % 7 + 3); };
const cmWeek = (y, n) => { const o = cmOpener(y); return new Date(y, o.getMonth(), o.getDate() - 2 + 7*(n - 1)); };
const cmToday = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const cmYearOf = d => d.getFullYear() + (d >= cmWeek(d.getFullYear(), 17) ? 1 : 0);
/* ---------- saved entries ---------- */
// one season's part of the "com" record; everything else in it (rules, own rules, the shared page) carries over
const CM_YR = ["msg", "tick", "back", "own", "pub", "pubAt"];
function cmGet(k, m){ const own = store.get(k + ":" + m.id, null), c = own || (m.pid && k !== "off" && store.get(k + ":" + m.pid, null)) || {};
  if(k === "com"){ const {y, ...rest} = c; return {...rest, ...((y || {})[COM.Y] || {})}; }
  return c; }
function cmSet(k, m, patch){
  if(k !== "com"){ store.set(k + ":" + m.id, {...cmGet(k, m), ...patch}); cmPlan(); return; }
  const c = store.get("com:" + m.id, null) || (m.pid && store.get("com:" + m.pid, null)) || {}, o = {...c, y: {[COM.Y]: {...((c.y || {})[COM.Y] || {})}}};
  for(const [f, v] of Object.entries(patch)) if(CM_YR.includes(f)) o.y[COM.Y][f] = v; else o[f] = v;
  store.set("com:" + m.id, o); cmPlan(); }
const cmMon = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const cmIso = s => { const p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); return p ? new Date(+p[1], p[2] - 1, +p[3]) : null; };
const cmKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const cmDay = d => `${cmMon[d.getMonth()]} ${d.getDate()}`, cmAdd = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const cmIn = d => { const n = Math.round((d - COM.now)/864e5); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n < 0 ? `${-n} days ago` : `In ${n} days`; };
const cmUSD = n => "$" + Math.round(n).toLocaleString(), cmW = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const cmRd = r => ["", "1st", "2nd", "3rd"][r] || r + "th", cmList = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const cmNm = m => m.name.replace(/\s*\(?\$\d[\d,]*\)?/g, "").replace(/[^\p{L}\p{N}\p{P}\p{Zs}]/gu, "").trim() || m.name;
const cmCk = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>`, cmDn = `<svg class="cmdn" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg>`;

/* ---------- dues ---------- */
function cmDues(m){
  const c = cmGet("mny", m), nm = /\$\s?(\d{1,3}(?:,\d{3})+|\d{1,5})/.exec(m.name), buy = c.buy != null ? c.buy : nm ? +nm[1].replace(/,/g, "") : null, got = {...((c.from || {})[COM.Y] || {})}, me = m.teams.find(t => t.me);
  if(me && (c.paid || {})[COM.Y]) got[me.rid] = 1;   // marked paid in Off Season or Money
  const left = m.teams.filter(t => !got[t.rid]), early = m.drafted ? [] : left.filter(t => t.sold.length);
  return {c, buy, got, left, early, n: m.teams.length - left.length, pot: (buy || 0)*m.N};
}
const cmAt = a => a.filter(t => !t.me && !t.orphan).map(t => "@" + t.mgr).join(" ");
const cmPay = d => d.c.link ? `\nPay here: ${d.c.link}` : "";

/* ---------- dates and the messages that go with them ---------- */
// a date from an earlier season doesn't count, so nothing has to be cleared
const cmFor = d => d && d >= new Date(COM.Y - 1, 10, 1) && d <= new Date(COM.Y, 11, 31) ? d : null;
function cmDates(m){ const o = cmGet("off", m), t = cmFor(cmIso(o.trade)); return {due: cmFor(cmIso(o.due)), draft: cmFor(cmIso(o.draft)) || cmFor(m.dt), trade: t || cmWeek(COM.Y - 1, 18), tradeSet: !!t}; }
function cmMsgs(m){
  const D = cmDates(m), d = cmDues(m), amt = d.buy ? ` are ${cmUSD(d.buy)} and` : " are", c = cmGet("com", m), out = [], add = (g, k, on, t, x, who) => out.push({g, k, on, t, x, who});
  if(m.old) add("trade", "wrap", D.trade, "Season wrap and who's back", `That's the end of the ${COM.Y - 1} season. Thanks for a great year everyone.\n\n${m.dyn ? "Trading is open again. " : ""}If you don't plan to be back in ${COM.Y} please tell me by Jan 31 so I have time to find ${m.dyn ? "a new manager for your team" : "someone for your spot"}.${D.due ? `\n\n${COM.Y} dues${amt} due ${cmDay(D.due)}.` : ""}`);
  if(D.due){
    add("due", "open", cmAdd(D.due, -30), "Dues are open", `${COM.Y} dues${amt} due ${cmDay(D.due)}.${cmPay(d)}${d.early.some(t => !t.me) ? `\n\nThese teams already traded a ${COM.Y} pick so please pay first: ${cmAt(d.early)}` : ""}`);
    add("due", "last", cmAdd(D.due, -3), "Three days left", `${COM.Y} dues are due ${cmDay(D.due)}. Still waiting on ${cmAt(d.left)}${cmPay(d)}`, d.left);
    add("due", "late", cmAdd(D.due, 1), "Dues are late", `Dues were due yesterday. Still waiting on ${cmAt(d.left)}\n\n${cmHouse(m)[0].x.replace(/^Dues are due [^.]*\.\s*/, "")}${cmPay(d)}`, d.left);
  }
  if(D.draft){
    add("draft", "vote", cmAdd(D.draft, -60), "Rule change ideas", `Want to change a rule for ${COM.Y}? Post it here by ${cmDay(cmAdd(D.draft, -45))} and we'll vote on it before the ${m.dw}.`);
    add("draft", "two", cmAdd(D.draft, -14), "Draft in two weeks", `Our ${m.dw} is ${cmDay(D.draft)}. It's ${cmW(m.rounds, "round")}. If you can't make it, set your queue in Sleeper or tell me who's picking for you.`);
    add("draft", "eve", cmAdd(D.draft, -1), "Draft is tomorrow", `The ${m.dw} is tomorrow. Check your queue tonight. All ${COM.Y} dues need to be in before the first pick.`);
  }
  const wk = n => cmWeek(COM.Y, n), dl = m.s.trade_deadline, pw = m.s.playoff_week_start, bb = m.bb;
  add("sea", "kick", cmAdd(cmOpener(COM.Y), -7), "Season starts next week", `The season starts next week. ${bb ? "Good luck everyone." : "Set your lineup before the first game."}\n\n${dl && dl < 18 ? `The trade deadline is week ${dl}. ` : ""}${pw ? `Playoffs start week ${pw} and ${m.s.playoff_teams} teams make it.` : ""}`.trim());
  if(dl && dl < 18) add("sea", "dead", wk(dl), "Trade deadline this week", `The trade deadline is this week. Get your offers in before the first game.`);
  if(pw) add("sea", "post", wk(pw), "Playoffs are here", `The playoffs start this week. Good luck to the ${m.s.playoff_teams} teams still in it.${bb ? "" : `\n\nIf your season is over please keep starting a full lineup.`}`);
  for(const [i, z] of (c.own || []).entries()) if(cmIso(z.d)) add("own", "own" + i, cmIso(z.d), z.t, z.x);
  for(const z of out){ const s = (c.msg || {})[z.k] || {}; z.sent = s.sent; if(s.x != null) z.x = s.x; z.old = !z.sent && z.on < cmAdd(COM.now, -14); }   // two weeks late: nobody needs it anymore
  return out;
}
const cmLive = m => cmMsgs(m).filter(z => !z.old && !(z.who && !z.who.length)), cmNext = m => cmLive(m).filter(z => !z.sent).sort((a, b) => a.on - b.on)[0];

/* ---------- rule book: Sleeper's settings in words, then the house rules ---------- */
const CM_SLOT = {FLEX: "Flex", WRRB_FLEX: "RB/WR", REC_FLEX: "WR/TE", SUPER_FLEX: "Superflex", IDP_FLEX: "IDP"}, CM_ORD = ["QB","RB","WR","TE","FLEX","WRRB_FLEX","REC_FLEX","SUPER_FLEX","K","DEF"];
const cmSpots = (m, skip = []) => { const n = {}; for(const p of m.pos) if(!["BN","IR","TAXI"].includes(p)) n[p] = (n[p] || 0) + 1; const at = p => { const i = CM_ORD.indexOf(p); return i < 0 ? 99 : i; };
  return Object.keys(n).filter(p => !skip.includes(p)).sort((a, b) => at(a) - at(b)).map(p => `${n[p]} ${CM_SLOT[p] || p}`).join(" · "); };
const cmBench = m => m.pos.filter(p => p === "BN").length;
function cmAuto(m){
  const s = m.s, sc = m.sc, w = s.playoff_round_type === 0 ? "Each round is one week." : s.playoff_round_type === 1 ? "The final is two weeks." : s.playoff_round_type === 2 ? "Each round is two weeks." : "";
  return [["Rosters", `${m.N} teams. Start ${cmSpots(m)}. ${cmBench(m)} bench${s.reserve_slots ? ` · ${s.reserve_slots} IR` : ""}${s.taxi_slots ? ` · ${s.taxi_slots} taxi${s.taxi_years ? ` for up to ${cmW(s.taxi_years, "year")}` : ""}` : ""}.${m.bb ? " Best ball sets every lineup for you." : ""}`],
    ["Scoring", `${sc.rec === 1 ? "Full point" : sc.rec ? `${sc.rec} points` : "No points"} per catch${sc.bonus_rec_te ? ` with ${sc.bonus_rec_te} extra for tight ends` : ""}. Passing touchdowns are ${sc.pass_td} points. Interceptions are ${sc.pass_int}.${s.league_average_match ? " Every week you also play the league median." : ""}`],
    ["Waivers", s.waiver_type === 2 ? `Blind bids from a ${cmUSD(s.waiver_budget)} budget that lasts the season.` : "Waiver priority order."],
    ["Trades", `${!s.trade_deadline || s.trade_deadline >= 18 ? "No trade deadline." : `The deadline is week ${s.trade_deadline}.`} ${m.dyn && s.pick_trading ? "Future picks can be traded. " : ""}${s.trade_review_days ? `Trades wait ${cmW(s.trade_review_days, "day")} for review.` : "Trades go through as soon as both sides accept."}`],
    s.playoff_week_start && ["Playoffs", `${s.playoff_teams} teams make it. Playoffs start week ${s.playoff_week_start}. ${w}`.trim()],
    [m.dyn ? "Rookie draft" : "Draft", `${cmW(m.rounds, "round")}.${m.draft === "auction" ? " Auction format." : m.draft === "snake" ? " Snake order." : m.draft === "linear" ? " Same order every round." : ""}`]].filter(Boolean);
}
const cmPays = [["60 / 30 / 10", [.6, .3, .1]], ["70 / 20 / 10", [.7, .2, .1]], ["50 / 30 / 20", [.5, .3, .2]], ["Champion takes it all", [1]]];
function cmHouse(m){
  const d = cmDues(m), D = cmDates(m), pot = d.pot, due = D.due ? cmDay(D.due) : m.dyn ? "before the rookie draft" : "before the draft";
  const OUT = {pick: !m.dyn, order: !m.dyn, tank: !m.dyn || m.bb, quiet: m.bb};   // rules that don't fit this kind of league
  const cash = p => pot ? p.map((v, i) => `${["1st", "2nd", "3rd"][i]} gets ${cmUSD(v*pot)}`).join(". ") + "." : p.map((v, i) => `${["1st", "2nd", "3rd"][i]} gets ${Math.round(v*100)}%`).join(". ") + ".";
  const R = [["pay", "Dues", [`Dues are due ${due}. An unpaid team can't trade until it's paid up.`, `Dues are due ${due}. A team still unpaid two weeks later goes to a new manager.`]],
    ["pick", "Trading future picks", ["Trade a future first or second and that season's dues are owed before the trade goes through.", "Trade any future pick and that season's dues are owed before the trade goes through.", "Future picks can be traded without paying early."]],
    ["cash", "Payouts", cmPays.map(p => cash(p[1]))],
    ["veto", "Trade disputes", ["No vetoes. The commissioner only reverses a trade when there's proof of collusion.", "Any manager can ask for a league vote within 24 hours. A majority reverses the trade."]],
    ["tank", "Tanking", ["Trading for the future is fine. Every team must still start a full healthy lineup every week.", "Start a full healthy lineup every week. Break that and you lose your next first round pick.", "Lineups aren't policed."]],
    ["quiet", "Inactive managers", ["Miss two weeks in a row with an empty or injured starter and the commissioner can set your lineup. A third week and the team gets a new manager.", "The commissioner can replace a manager who goes quiet for three weeks."]],
    ["order", "Rookie draft order", ["Teams that miss the playoffs pick in reverse order of max points. Playoff teams pick in reverse order of finish.", "Teams that miss the playoffs pick in reverse order of record. Playoff teams pick in reverse order of finish.", "Teams that miss the playoffs go into a lottery. Playoff teams pick in reverse order of finish."]],
    ["leave", "Leaving the league", ["Tell the commissioner before dues are due. Dues you already paid stay with the team.", "Dues you already paid are refunded if you haven't traded that year's picks."]],
    ["orphan", "Teams without a manager", ["The commissioner finds a new manager. Their first season is half price if the team finished in the bottom three.", "The commissioner finds a new manager who pays full dues.", "Two open teams at once go into a dispersal draft."].slice(m.dyn ? 0 : 1, m.dyn ? 3 : 2)],
    ["change", "Changing a rule", ["Rule changes need a two thirds vote and start the next season.", "Rule changes need a majority vote and start the next season.", "The commissioner decides after hearing from the league."]],
    ["final", "Final say", ["The commissioner settles anything these rules don't cover. If the commissioner's own team is involved the league votes.", "A three manager committee settles anything these rules don't cover."]]];
  const r = cmGet("com", m).rules || {};
  return R.filter(x => !OUT[x[0]]).map(([k, t, o]) => { const v = r[k], own = typeof v === "string"; return {k, t, o, i: own ? -1 : v || 0, x: own ? v : o[v || 0]}; });
}
// what a shared page shows. The stamp is a short fingerprint, so a change to anything on it asks to be shared again.
function cmPage(m){ const D = cmDates(m); return {league: cmNm(m), year: COM.Y, av: m.lav || "", dates: [D.due && ["Dues", cmKey(D.due)], D.draft && [m.dyn ? "Rookie draft" : "Draft", cmKey(D.draft)]].filter(Boolean), house: cmHouse(m).map(r => [r.t, r.x]).concat((cmGet("com", m).extra || []).map(r => [r.t, r.x])), sleeper: cmAuto(m)}; }
const cmStamp = m => { let h = 5381; for(const ch of JSON.stringify(cmPage(m))) h = (h*33 ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); };
function cmBook(m){ const c = cmGet("com", m); return {c, pub: c.pub && c.rb ? cmIso(c.pub) : null, dirty: !!(c.pub && c.rb) && c.pubAt !== cmStamp(m), extra: c.extra || []}; }
const cmUrl = m => { const s = cmNm(m).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40); return `fantasyfootballuniverse.com/rules/${s ? s + "-" : ""}${cmGet("com", m).rb || ""}`; };
function cmText(m){ return [`${cmNm(m)} rule book`, ...cmAuto(m).map(([a, b]) => `${a}\n${b}`), ...cmHouse(m).map(r => `${r.t}\n${r.x}`), ...cmBook(m).extra.map(r => `${r.t}\n${r.x}`)].join("\n\n"); }

/* ---------- setup templates ---------- */
const CM_FIELDS = [["N", "Teams"], ["qb", "Quarterbacks"], ["start", "Starters"], ["bench", "Bench · IR · Taxi"], ["rec", "Points per catch"], ["tep", "Tight end bonus"], ["ptd", "Passing touchdown"], ["waiv", "Waivers"], ["dead", "Trade deadline"], ["med", "Median game"], ["po", "Playoffs"], ["draft", "Rookie draft"]];
function cmShape(m){ const s = m.s, qb = m.pos.filter(p => p === "QB").length;
  return {N: m.N + "", qb: m.pos.includes("SUPER_FLEX") ? "Superflex" : qb > 1 ? "Two" : "One", start: cmSpots(m, ["QB", "SUPER_FLEX", "K", "DEF"]) || "None", bench: `${cmBench(m)} · ${s.reserve_slots || 0} · ${s.taxi_slots || 0}`, rec: m.sc.rec + "", tep: m.sc.bonus_rec_te ? "+" + m.sc.bonus_rec_te : "None", ptd: m.sc.pass_td + " points", waiv: s.waiver_type === 2 ? `${cmUSD(s.waiver_budget)} blind bids` : "Priority", dead: !s.trade_deadline || s.trade_deadline >= 18 ? "None" : "Week " + s.trade_deadline, med: s.league_average_match ? "On" : "Off", po: `${s.playoff_teams} teams from week ${s.playoff_week_start}`, draft: m.dyn ? cmW(m.rounds, "round") : "None"}; }
function cmUsual(){ const A = COM.L.map(cmShape), o = {}; for(const [k] of CM_FIELDS){ const c = {}; for(const a of A) c[a[k]] = (c[a[k]] || 0) + 1; o[k] = Object.keys(c).sort((x, y) => c[y] - c[x])[0]; } return o; }
const cmMode = a => { const c = {}; for(const v of a) c[v] = (c[v] || 0) + 1; return Object.keys(c).sort((x, y) => c[y] - c[x])[0]; }, cmTpls = () => ({...(COM.L.length > 1 ? {usual: ["Your usual", `What most of your ${COM.L.length} leagues share`, cmUsual()]} : {}),
  sf: ["Dynasty superflex", "Keep everyone and draft rookies each spring", {N: "12", qb: "Superflex", start: "2 RB · 3 WR · 1 TE · 2 Flex", bench: "14 · 4 · 4", rec: "1", tep: "+0.5", ptd: "4 points", waiv: "$100 blind bids", dead: "Week 13", med: "Off", po: "6 teams from week 15", draft: "4 rounds"}],
  keep: ["Keeper", "Keep a few players and redraft the rest", {N: "12", qb: "One", start: "2 RB · 2 WR · 1 TE · 2 Flex", bench: "7 · 2 · 0", rec: "0.5", tep: "None", ptd: "4 points", waiv: "$100 blind bids", dead: "Week 12", med: "Off", po: "6 teams from week 15", draft: "None"}],
  re: ["Redraft", "New teams every season", {N: "12", qb: "One", start: "2 RB · 2 WR · 1 TE · 1 Flex", bench: "6 · 2 · 0", rec: "0.5", tep: "None", ptd: "4 points", waiv: "$100 blind bids", dead: "Week 11", med: "Off", po: "6 teams from week 15", draft: "None"}]});

/* ---------- managers ---------- */
// quiet: no pickup or trade in over six weeks, in any league you run. The off season is quiet for everyone, so only from October to early January.
const cmQuiet = t => { const w = COM.now, mo = w.getMonth(); return !t.me && !t.orphan && t.last != null && (mo >= 9 || (mo === 0 && w.getDate() < 16)) && t.last < w - 45*864e5; };
const cmBack = (m, t) => t.me ? "in" : t.orphan ? "out" : (cmGet("com", m).back || {})[t.rid] || "";
const cmNote = (m, t) => `Hey @${t.mgr}, are you back in ${cmNm(m)} for ${COM.Y}? No problem either way. I just want time to find ${m.dyn ? "a new manager" : "someone else"} if not.`;
const cmWant = (m, t) => { const q = cmShape(m).qb, b = cmDues(m).buy, sold = [...new Set(t.sold)].sort();
  return `Looking for a new manager in ${cmNm(m)}. It's a ${m.N} team ${q === "Superflex" ? "superflex" : q === "Two" ? "two quarterback" : "one quarterback"} ${m.bb ? "best ball " : ""}${CM_KIND[m.type]} league on Sleeper.${m.dyn ? `\n\nThe team went ${t.w}-${t.l} last season${sold.length ? ` and has traded its ${COM.Y} ${cmList(sold.map(cmRd))}` : ` and owns all of its ${COM.Y} picks`}.` : "\n"}${b ? ` Dues are ${cmUSD(b)}.` : ""} Message me if you want it.`; };
const CM_KIND = ["redraft", "keeper", "dynasty"];

/* ---------- rookie draft: who picks where. The playoff half waits for the final. ---------- */
function cmOrder(m){
  const r = cmHouse(m).find(z => z.k === "order"), by = !r || !m.br ? null : r.i === 1 ? "record" : r.i === 0 ? "max points" : null; if(!by) return null;
  const A = m.teams.filter(t => !t.po).sort(by === "record" ? (a, b) => a.w - b.w || a.pf - b.pf : (a, b) => a.pp - b.pp);
  return {by, rows: A.map((t, i) => { const tr = m.trd.find(z => z[0] === 1 && z[1] === t.rid), o = tr ? m.teams.find(z => z.rid === tr[2]) : t; return {n: "1." + String(i + 1).padStart(2, "0"), t, o: o || t}; })};
}

/* ---------- the season checklist ---------- */
const CM_PH = [["off", "Off season", "#A08CFF"], ["draft", "Rookie draft", "#5FE3FF"], ["kick", "Kickoff", "#4BE3A0"], ["sea", "Season", "#FFC15C"], ["post", "Playoffs", "#FF7A93"]];
const cmPhase = m => COM.ph || cmPhaseOf(m);
function cmPhaseOf(m){ const d = cmDates(m).draft, t = COM.now, pw = m.s.playoff_week_start || 15;
  return t >= cmWeek(COM.Y, pw) ? "post" : t >= cmAdd(cmOpener(COM.Y), -2) ? "sea" : m.drafted || (d && t > d) || t >= cmAdd(cmOpener(COM.Y), -21) ? "kick" : d && t >= cmAdd(d, -35) ? "draft" : "off"; }
// {k, t, st: status, done, auto: FFU ticks it, now: act on it, h: what opens under it}
function cmItems(m, ph){
  const c = cmGet("com", m), D = cmDates(m), d = cmDues(m), M = cmMsgs(m), b = cmBook(m), H = Object.fromEntries(cmHouse(m).map(r => [r.k, r.x])), out = [], tk = c.tick || {};
  const hand = (k, t, st, h) => out.push({k, t, st: tk[k] ? "Done" : st, done: !!tk[k], h}), auto = (k, t, done, st, h, now) => out.push({k, t, done, st, h, now, auto: true});
  const msg = (k, t) => { const z = M.find(q => q.k === k); if(z && !z.old) out.push({k, t, done: !!z.sent, auto: true, msg: true, now: !z.sent && z.on <= COM.now, st: z.sent ? `Sent ${cmDay(cmIso(z.sent))}` : z.on <= COM.now ? "Send now" : cmDay(z.on), h: cmMsgEd(z)}); };
  const p = x => `<p>${x}</p>`, tool = (t, l) => `<button class="cmb" data-cmtab="${t}">${l}</button>`, act = x => `<div class="cmact">${x}</div>`;
  const all = k => COM.L.length > 1 ? `<button class="linkbtn" data-cmdall="${k}">Use for all ${COM.L.length} leagues</button>` : "", slp = `<a class="cmb" href="https://sleeper.com/leagues/${esc(m.lid)}" target="_blank" rel="noopener">Open in Sleeper</a>`;
  const date = (k, t, v, note) => auto(k, t, !!v, v ? cmDay(v) : "Not set", p(note) + `<div class="cmact"><input class="cmdate" id="cmc${k}" type="date" data-cmf="${k}" value="${v ? cmKey(v) : ""}" aria-label="${t}">${v ? all(k) : ""}</div>`);
  const over = COM.now >= cmWeek(COM.Y - 1, 18), DW = m.dyn ? "rookie draft" : "draft", needs = d.left.filter(t => !t.me);
  if(ph === "off"){
    const un = m.teams.filter(t => !cmBack(m, t)), gone = m.teams.filter(t => cmBack(m, t) === "out"), q = un.filter(cmQuiet);
    if(m.old){
      msg("wrap", "Send the season wrap");
      hand("paid", "Pay the winners", over ? "Season's over" : "After week 17", p(esc(H.cash)) + act(tool("rules", "Change payouts")));
      auto("back", "Confirm who's coming back", !un.length, `${m.teams.length - un.length} of ${m.teams.length}`, p(q.length ? `Start with ${cmList(q.map(t => `<b>${esc(t.mgr)}</b>`))}. No pickups or trades in over six weeks.` : "Mark each manager as back or out as they answer.") + act(tool("managers", "Open managers")));
    }
    if(gone.length) hand("fill", `Fill ${cmW(gone.length, "open team")}`, gone.map(t => t.mgr).join(" · "), p("A post for each open team is ready to copy.") + act(tool("managers", "Open managers")));
    if(m.old) auto("renew", "Renew the league in Sleeper", m.renewed, m.renewed ? "Renewed" : "In Sleeper", p(m.renewed ? `The ${COM.Y} league is set up in Sleeper.` : m.dyn ? `This starts ${COM.Y} and carries rosters and picks over.` : `This starts ${COM.Y} with the same managers and settings.`) + act(slp));
    date("due", "Set the dues date", D.due, "Three reminders get written around this date.");
    auto("book", "Share the rule book", !!b.pub && !b.dirty, b.dirty ? "Changed" : b.pub ? "Shared" : "Ready to check", p("Your Sleeper settings and suggested house rules are filled in.") + act(tool("rules", "Open rule book")));
    if(D.draft) msg("vote", "Ask for rule changes");
    auto("dues", "Collect dues", !d.left.length, d.buy ? `${cmUSD(d.n*d.buy)} of ${cmUSD(d.pot)}` : `${d.n} of ${m.teams.length}`, p(!d.left.length ? "Everyone has paid." : d.early.length ? `${cmW(d.early.length, "unpaid team")} already traded ${COM.Y} picks.` : `${cmW(d.left.length, "team")} left.`) + act(tool("dues", "Open dues")));
  } else if(ph === "draft"){
    date("draft", "Set the draft date", D.draft, "Schedule the same time in Sleeper so the draft room opens.");
    if(m.dyn){
      const O = cmOrder(m), lot = cmHouse(m).find(z => z.k === "order");
      hand("order", "Check the draft order", O ? `By ${O.by}` : !m.br && m.old ? "After the season" : lot.i === 2 ? "Lottery" : "House rule", O ? p("These teams missed the playoffs. Playoff teams pick after them.") + `<div class="cmord">${O.rows.map(r => `<div><b>${r.n}</b><span>${esc(r.o.mgr)}${r.o !== r.t ? `<small>from ${esc(r.t.mgr)}</small>` : ""}</span></div>`).join("")}</div>` : p(esc(lot.x)));
      auto("early", "Dues from teams that traded picks", !d.early.length, d.early.length ? `${d.early.length} unpaid` : "All in", p(d.early.length ? d.early.map(t => `<b>${esc(t.mgr)}</b>`).join(" · ") : "Every team that traded a pick has paid.") + act(tool("dues", "Open dues")));
    } else hand("order", "Set the draft order", "In Sleeper", p("Randomize it or enter it in the draft settings so managers can plan.") + act(slp));
    msg("two", "Send the two week notice"); msg("eve", "Send the day before reminder");
    if(m.drafted) auto("room", "Hold the draft", true, "Drafted", p(`The ${COM.Y} draft is done.`));
    else hand("room", "Check the draft room", "Draft day", p(`${cmW(m.rounds, "round")}. Make sure the order and the timer are right${m.dyn ? " and every traded pick shows its new owner" : ""}.`) + act(slp));
    if(!D.draft && !m.drafted) out.push({k: "wait", t: "Draft reminders", st: "Needs a date", done: false, auto: true, h: p("Set the draft date first and they're written for you.")});
  } else if(ph === "kick"){
    auto("alldues", "All dues in", !d.left.length, d.left.length ? `${d.left.length} unpaid` : "All in", p(d.left.length ? d.left.map(t => `<b>${esc(t.mgr)}</b>`).join(" · ") : "Everyone has paid.") + act(tool("dues", "Open dues")));
    hand("set", "Confirm league settings", "Before week 1", p("See this season's settings and what differs from your other leagues.") + act(tool("settings", "Open settings")));
    if(m.dyn) hand("cut", "Check roster sizes", "Before week 1", p(`${m.pos.length} roster spots with ${m.s.reserve_slots || 0} IR and ${m.s.taxi_slots || 0} taxi. Teams over the limit after the ${DW} need to cut down.`));
    msg("kick", "Send the season opener");
  } else if(ph === "sea"){
    if(!m.bb) cmLineItem(m, H, auto, p);
    msg("dead", "Announce the trade deadline");
    hand("mid", "Check in on quiet managers", "Midseason", p("Managers with no pickups or trades in six weeks are marked.") + act(tool("managers", "Open managers")));
    if(d.left.length) auto("alldues", "Dues still out", false, `${d.left.length} unpaid`, p(d.left.map(t => `<b>${esc(t.mgr)}</b>`).join(" · ")) + act(tool("dues", "Open dues")));
  } else {
    if(m.s.playoff_week_start) hand("seed", "Check the bracket", `Week ${m.s.playoff_week_start}`, p(`${m.s.playoff_teams} teams make it. Confirm seeds and tiebreakers in Sleeper before the first game.`));
    msg("post", "Announce the playoffs");
    if(!m.bb && ph === cmPhaseOf(m)) cmLineItem(m, H, auto, p);
    hand("pot", "Confirm the payouts", "Before the final", p(esc(H.cash)));
    hand("champ", "Crown the champion", "After week 17", p("Post the winner and hand over the trophy. Then the off season checklist starts again."));
  }
  return out;
}
// this week's lineups with a hole: an empty spot or a starter who can't play
function cmLineItem(m, H, auto, p){
  const W = COM.watch[m.lid], live = ["sea", "post"].includes(cmPhaseOf(m));
  if(!live || !m.live) return auto("line", "Watch for empty lineups", false, "Every week", p("Any team that starts an empty spot or a player who can't play shows up here.") + p(`House rule: ${esc(H.quiet)}`));
  if(!W) return auto("line", "Watch for empty lineups", false, "Checking", p("Reading this week's lineups."));
  if(W.none) return auto("line", "Watch for empty lineups", false, `Week ${W.wk}`, p(`Sleeper hasn't posted the week ${W.wk} games yet.`) + p(`House rule: ${esc(H.quiet)}`));
  auto("line", "Watch for empty lineups", !W.rows.length, W.rows.length ? `${cmW(W.rows.length, "team")}` : `Week ${W.wk} is set`, (W.rows.length ? `<p>Week ${W.wk} lineups with a hole:</p><div class="cmln">${W.rows.map(x => { const t = m.teams.find(z => z.rid === x.rid) || {mgr: "Team " + x.rid}, bits = [x.empty && cmW(x.empty, "empty spot"), ...x.out].filter(Boolean);
    return `<div>${poAv({name: t.mgr, av: t.av}, "sm")}<span class="t"><b>${esc(t.mgr)}</b><small class="hot">${esc(bits.join(" · "))}</small></span>${t.me || t.orphan ? "" : `<button class="linkbtn" data-copy="${esc(`Hey @${t.mgr}, your week ${W.wk} lineup in ${cmNm(m)} has ${cmList([x.empty && cmW(x.empty, "empty spot"), ...x.out.map(n => n.replace(/ · .*/, ""))].filter(Boolean))} in it. Can you fix it before kickoff?`)}">Copy note</button>`}</div>`; }).join("")}</div>` : p("Every team has a full lineup of players who can play.")) + p(`House rule: ${esc(H.quiet)}`), W.rows.length > 0);
}
const cmOpen = m => { const L = cmItems(m, cmPhaseOf(m)).filter(x => !x.done); return L.length; };

/* ---------- icons ---------- */
const cmSvg = p => `<svg class="cmi" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const CM_TOOLS = [["check", "Checklist", `<path d="M4 6.5l1.5 1.5L8 5M4 13.5L5.500 15 8 12M11.500 7H20M11.500 14H20M4 19.500h16"/>`], ["dues", "Dues", `<circle cx="12" cy="12" r="8.500"/><path d="M14.800 9.200c-.5-1-1.500-1.500-2.800-1.500-1.600 0-2.800.8-2.800 2.100 0 2.900 5.800 1.400 5.800 4.400 0 1.300-1.300 2.100-3 2.100-1.400 0-2.500-.6-3-1.700M12 6v1.700M12 16.300V18"/>`],
  ["messages", "Messages", `<path d="M5 5h14a1.500 1.500 0 011.500 1.500v9A1.500 1.500 0 0119 17h-7l-4.500 3.500V17H5a1.500 1.500 0 01-1.500-1.500v-9A1.500 1.500 0 015 5zM8 9.500h8M8 12.700h5"/>`], ["managers", "Managers", `<circle cx="9" cy="8.500" r="3.200"/><path d="M3.500 19c0-3.200 2.400-5.300 5.500-5.300s5.500 2.100 5.500 5.300M15.500 5.700a3.200 3.200 0 010 5.600M17 14.200c2.200.6 3.500 2.400 3.500 4.800"/>`],
  ["rules", "Rule book", `<path d="M6 4h12v16H6zM9 8.500h6M9 12h6M9 15.500h3.500"/>`], ["settings", "Settings", `<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>`]];
const cmBadge = (m, k) => { if(k === "check") return cmOpen(m) || ""; if(k === "dues") return `${cmDues(m).n}/${m.teams.length}`; if(k === "messages") return cmLive(m).filter(z => !z.sent && z.on <= COM.now).length || ""; if(k === "managers") return m.teams.filter(t => cmBack(m, t) === "out").length || ""; return ""; };

/* ---------- toolbar: the leagues, with the picked league's tools under it ---------- */
function cmBar(m){
  const tools = `<div class="cmtools" role="tablist" aria-label="Tools">${CM_TOOLS.map(([k, l, ic]) => { const n = m ? cmBadge(m, k) : ""; return `<button role="tab" data-cmtab="${k}" aria-selected="${COM.tab === k}">${cmSvg(ic)}<span>${l}</span>${n !== "" ? `<i${k === "messages" ? ` class="hot"` : ""}>${n}</i>` : ""}</button>`; }).join("")}</div>`;
  return `<aside class="cmbar${COM.pick ? " cmpk" : ""}">
    <button class="cmcur" data-cmpick="1" aria-expanded="${COM.pick}">${m ? poAv({name: cmNm(m), av: m.lav}) : `<span class="cmplus">+</span>`}<span class="t"><b>${m ? esc(cmNm(m)) : "New league"}</b><small>${m ? "Switch league" : "Pick a league"}</small></span>${cmDn}</button>
    <div class="cmlist"><div class="cmlab"><span>Leagues you run</span><i>${COM.L.length}</i></div>
    ${COM.L.map(z => { const on = z === m, n = cmOpen(z), nx = cmNext(z); return `<div class="cmlgw${on ? " on" : ""}"><button class="cmlg" data-cmlg="${z.id}" aria-current="${on}">${poAv({name: cmNm(z), av: z.lav})}<span class="t"><b>${esc(cmNm(z))}</b><small>${n ? `${n} to do` : "All caught up"}${nx && nx.on <= COM.now ? ` · <em>message ready</em>` : ""}</small></span></button>${on ? tools : ""}</div>`; }).join("")}
    <button class="cmlg cmnew" data-cmsetup="1" aria-current="${!!COM.setup}"><span class="cmplus">+</span><span class="t"><b>New league</b><small>Start from a template</small></span></button></div>
    ${m ? `<div class="cmstrip">${tools}</div>` : ""}</aside>`;
}

/* ---------- workspace ---------- */
const cmF = (l, h, c) => `<label class="cmf${c ? " " + c : ""}"><span>${l}</span>${h}</label>`;
const cmHead = (t, r) => `<header class="cmhd"><h2>${t}</h2>${r || ""}</header>`;
function cmMsgEd(z){ return `<textarea id="cmx${z.k}" rows="${Math.min(12, z.x.split("\n").length + 3)}" data-cmtxt="${z.k}" aria-label="${esc(z.t)}">${esc(z.x)}</textarea><div class="cmact"><button class="cmb go" data-copy="${esc(z.x)}" data-label="Copy for Sleeper chat">Copy for Sleeper chat</button><button class="linkbtn" data-cmsent="${z.k}">${z.sent ? "Not sent yet" : "Mark as sent"}</button>${z.g === "own" ? `<button class="linkbtn" data-cmdel="${z.k.slice(3)}">Delete</button>` : ""}</div>`; }
function cmCheckPane(m){
  const cur = cmPhase(m), I = cmItems(m, cur), hue = CM_PH.find(p => p[0] === cur)[2], first = I.find(x => x.now && !x.done) || I.find(x => !x.done), open = COM.open === null ? first && first.k : COM.open;
  const n = I.filter(x => x.done).length;
  return `<div class="cmph" role="tablist" aria-label="Part of the season">${CM_PH.map(([k, l, h], i) => { const A = k === cur ? I : cmItems(m, k), dn = A.filter(x => x.done).length; return `<button role="tab" style="--h:${h};--p:${dn/A.length}" data-cmph="${k}" aria-selected="${k === cur}"${dn === A.length ? ` class="full"` : ""}><i>${dn === A.length ? cmCk : i + 1}</i><span>${l}</span><small>${dn} of ${A.length}</small></button>`; }).join("")}</div>
    <div class="cmcl" style="--h:${hue}">${I.map(x => { const on = open === x.k; return `<div class="cmit${x.done ? " done" : ""}${on ? " on" : ""}${x.now && !x.done ? " now" : ""}"><div class="cmir">${x.auto ? `<span class="ck" data-on="${x.done}" title="Ticks itself">${cmCk}</span>` : `<button class="ckb" role="checkbox" aria-checked="${x.done}" aria-label="${esc(x.t)} done" data-cmhand="${x.k}"><span class="ck">${cmCk}</span></button>`}<button class="cmio" data-cmopen="${x.k}" aria-expanded="${on}"><b>${esc(x.t)}</b><small>${esc(x.st)}</small>${cmDn}</button></div>${on ? `<div class="cmib">${x.h}</div>` : ""}</div>`; }).join("")}</div>`;
}
function cmDuesPane(m){
  const d = cmDues(m), D = cmDates(m), T = m.teams.slice().sort((a, b) => !!d.got[a.rid] - !!d.got[b.rid] || b.sold.length - a.sold.length || a.mgr.localeCompare(b.mgr)), o = m.id;
  const msg = !d.left.some(t => !t.me && !t.orphan) ? "" : `${COM.Y} dues${d.buy ? ` are ${cmUSD(d.buy)}` : ""}${D.due ? ` and are due ${cmDay(D.due)}` : ""}. Still waiting on ${cmAt(d.left)}${cmPay(d)}`;
  return `<div class="cmbig"><b>${d.buy ? cmUSD(d.n*d.buy) : d.n}</b><span>${d.buy ? `of ${cmUSD(d.pot)} for ${COM.Y}` : `of ${m.teams.length} paid for ${COM.Y}`}</span>${msg ? `<button class="cmb" data-copy="${esc(msg)}" data-label="Copy reminder">Copy reminder</button>` : ""}</div><i class="cmprog" style="--p:${d.n/Math.max(1, m.teams.length)}"></i>
    <div class="cmgrid three">${cmF("Buy-in", `<span class="cmusd"><i>$</i><input id="cmb${o}" inputmode="numeric" autocomplete="off" data-cmf="buy" value="${d.buy ?? ""}" placeholder="0"></span>`)}${cmF("Due by", `<input id="cmd${o}" type="date" data-cmf="due" value="${D.due ? cmKey(D.due) : ""}">`)}${cmF("Where they pay", `<input id="cml${o}" type="url" autocomplete="off" data-cmf="link" value="${esc(d.c.link || "")}" placeholder="Paste a payment link">`, "w")}</div>
    <div class="cmlab cmrule"><span>Tap when they pay</span><i>${d.left.length ? `${d.left.length} left` : "All in"}</i></div>
    <div class="cmtwo">${T.map(t => { const p = !!d.got[t.rid]; return `<button class="cmmg${p ? " paid" : ""}" role="checkbox" aria-checked="${p}" data-cmpaid="${t.rid}">${poAv({name: t.mgr, av: t.av}, "sm")}<span class="t"><b>${esc(t.mgr)}</b>${p ? "" : !m.drafted && t.sold.length ? `<small class="hot">Traded ${COM.Y} ${cmList([...new Set(t.sold)].map(cmRd))}</small>` : ""}</span><span class="ck">${cmCk}</span></button>`; }).join("")}</div>`;
}
// alerts use the game-day alert sign-up for this device (ui20.js)
function cmAlertHTML(){ const st = COM.push;
  if(st === "on") return `<p class="cmnote">Alerts are on. This device hears from FFU at 9 AM Eastern on the day a message is due.</p>`;
  if(st === "off") return `<div class="cmact cmal"><button class="cmb" data-pushon="1"${PUSH.busy ? " disabled" : ""}>${PUSH.busy ? "Working…" : "Turn on alerts"}</button><small>${PUSH.msg ? esc(PUSH.msg) : "Hear from FFU the morning a message is due. Game-day alerts come on too."}</small></div>`;
  if(st === "install") return `<p class="cmnote">For an alert the morning a message is due, add FFU to your Home Screen and turn on alerts there.</p>`;
  if(st === "denied") return `<p class="cmnote">Notifications are blocked for FFU on this device, so check back here on send days.</p>`;
  return ""; }
function cmMsgPane(m){
  const M = cmMsgs(m).sort((a, b) => a.on - b.on), D = cmDates(m), dt = (k, l, v) => cmF(l, `<input id="cmg${k}${m.id}" type="date" data-cmf="${k}" value="${v ? cmKey(v) : ""}">`);
  let mon = "", sea = false;
  return `<div class="cmgrid three">${m.old ? dt("trade", "Season over", D.trade) : ""}${dt("due", "Dues due", D.due)}${dt("draft", m.dyn ? "Rookie draft" : "Draft", D.draft)}</div>${!D.due || !D.draft ? `<p class="cmnote">Set ${!D.due && !D.draft ? "the dues and draft dates" : !D.due ? "the dues date" : "the draft date"} to add ${!D.due && !D.draft ? "their" : "its"} reminders.</p>` : ""}
    <div class="cmtl">${M.map(z => { const on = COM.open === z.k, none = z.who && !z.who.length, st = z.sent ? `Sent ${cmDay(cmIso(z.sent))}` : z.old ? "Passed" : none ? "Everyone is paid" : z.on <= COM.now ? "Send now" : cmIn(z.on);
      const h = `${cmMon[z.on.getMonth()]}`, g = h !== mon ? (mon = h, `<div class="cmlab"><span>${["January","February","March","April","May","June","July","August","September","October","November","December"][z.on.getMonth()]}</span>${z.g === "sea" && !sea ? (sea = true, `<i>Expected dates</i>`) : ""}</div>`) : "";
      return g + `<div class="cmms${z.sent || none || z.old ? " done" : ""}${on ? " on" : ""}${!z.sent && !z.old && !none && z.on <= COM.now ? " now" : ""}"><button data-cmopen="${z.k}" aria-expanded="${on}"><span class="d">${z.on.getDate()}</span><b>${esc(z.t)}</b><small>${st}</small>${cmDn}</button>${on ? `<div class="cmib">${cmMsgEd(z)}</div>` : ""}</div>`; }).join("")}</div>
    ${COM.view === "own" ? `<div class="cmgrid cmow">${cmF("About", `<input id="cmot" autocomplete="off" placeholder="Trophy vote">`)}${cmF("Send on", `<input id="cmod" type="date" value="${cmKey(cmAdd(COM.now, 1))}">`)}${cmF("Message", `<textarea id="cmox" rows="4"></textarea>`, "w")}<div class="cmact"><button class="cmb go" data-cmsave="1">Save</button><button class="linkbtn" data-cmown="0">Cancel</button></div></div>` : `<div class="cmact"><button class="cmb" data-cmown="1">Write a message</button></div>`}
    ${cmAlertHTML()}`;
}
function cmMgrPane(m){
  const T = m.teams.filter(t => !t.me).sort((a, b) => (cmBack(m, a) ? 1 : 0) - (cmBack(m, b) ? 1 : 0) || (a.last || 0) - (b.last || 0)), n = m.teams.filter(t => cmBack(m, t) === "in").length;
  return `<p class="cmlead"><b>${n} of ${m.teams.length}</b> confirmed for ${COM.Y}</p>${T.map(t => { const s = cmBack(m, t), q = cmQuiet(t);
    return `<div class="cmmr${s === "out" ? " out" : ""}">${poAv({name: t.mgr, av: t.av}, "sm")}<span class="t"><b>${esc(t.mgr)}</b><small${q && !s ? ` class="hot"` : ""}>${[m.old && t.w + t.l ? `${t.w}-${t.l}` : "", t.orphan ? "No manager in Sleeper" : t.last ? `Last move ${cmDay(new Date(t.last))}` : t.last === 0 ? "No moves in seven weeks" : "Reading moves"].filter(Boolean).join(" · ")}</small></span>${s === "out" ? `<button class="linkbtn" data-copy="${esc(cmWant(m, t))}">Copy open team post</button>` : !s ? `<button class="linkbtn" data-copy="${esc(cmNote(m, t))}">Copy note</button>` : ""}${t.orphan ? "" : `<span class="cmsw" role="group" aria-label="${esc(t.mgr)} for ${COM.Y}">${[["in", "Back"], ["out", "Out"]].map(([k, l]) => `<button aria-pressed="${s === k}" class="${k}" data-cmback="${t.rid}" data-v="${k}">${l}</button>`).join("")}</span>`}</div>`; }).join("")}`;
}
function cmRulePane(m){
  const b = cmBook(m), rest = COM.L.filter(z => z !== m), rule = r => { const on = COM.open === r.k;
    return `<div class="cmrl${on ? " on" : ""}"><button data-cmopen="${r.k}" aria-expanded="${on}"><b>${esc(r.t)}</b><span>${esc(r.x)}</span>${cmDn}</button>${on ? `<div class="cmop" role="radiogroup" aria-label="${esc(r.t)}">${r.o.map((o, i) => `<button role="radio" aria-checked="${r.i === i}" data-cmrule="${r.k}" data-i="${i}"><i></i><span>${esc(r.k === "cash" ? cmPays[i][0] : o)}</span></button>`).join("")}<textarea id="cmr${r.k}" rows="2" data-cmrtxt="${r.k}" aria-label="Your own wording" placeholder="Or write your own">${r.i < 0 ? esc(r.x) : ""}</textarea></div>` : ""}</div>`; };
  return `<div class="cmact cma0"><button class="cmb go" data-cmview="book">${b.pub && !b.dirty ? "See what managers see" : "Check and share"}</button><button class="linkbtn" data-copy="${esc(cmText(m))}">Copy as text</button><small>${b.dirty ? "Changed since you shared it" : b.pub ? `Shared ${cmDay(b.pub)}` : "Not shared yet"}</small></div>
    <div class="cmlab cmrule"><span>House rules</span><i>Tap to change</i></div>${cmHouse(m).map(rule).join("")}
    ${b.extra.map((r, i) => `<div class="cmrl"><div class="cmrr"><b>${esc(r.t)}</b><span>${esc(r.x)}</span><button class="linkbtn" data-cmrdel="${i}">Remove</button></div></div>`).join("")}
    ${COM.view === "add" ? `<div class="cmgrid cmow">${cmF("Rule", `<input id="cmat" autocomplete="off" placeholder="Last place punishment">`, "w")}${cmF("What it says", `<textarea id="cmax" rows="3"></textarea>`, "w")}<div class="cmact"><button class="cmb go" data-cmradd="1">Add rule</button><button class="linkbtn" data-cmview="">Cancel</button></div></div>` : `<div class="cmact"><button class="cmb" data-cmview="add">Add a rule</button>${rest.length ? `<button class="linkbtn" data-cmall="1">Use these in my other ${rest.length} leagues</button>` : ""}</div>`}
    <div class="cmlab cmrule"><span>From your Sleeper settings</span><i>Updates by itself</i></div>${cmAuto(m).map(([a, x]) => `<div class="cmrl"><div class="cmrr"><b>${a}</b><span>${esc(x)}</span></div></div>`).join("")}`;
}
function cmPublic(m){
  const b = cmBook(m), pg = cmPage(m), url = cmUrl(m), p = ([a, x]) => `<div><h3>${esc(a)}</h3><p>${esc(x)}</p></div>`, live = b.pub && !b.dirty, busy = COM.pubBusy;
  return `<div class="cmshare"><button class="linkbtn" data-cmview="">Back to editing</button><small>${b.pub ? esc(url) : "Anyone with the link can read it"}</small>${live ? `<button class="cmb go" data-copy="${esc(`Our ${COM.Y} rule book: https://${url}`)}" data-label="Copy link">Copy link</button>` : `<button class="cmb go" data-cmpub="1"${busy ? " disabled" : ""}>${busy ? "Sharing…" : b.pub ? "Share the changes" : "Share with the league"}</button>`}</div>
    <article class="cmdoc"><header><h2>${esc(pg.league)}</h2><p>${COM.Y} rule book</p>${pg.dates.length ? `<dl>${pg.dates.map(([a, d]) => `<div><dt>${a}</dt><dd>${cmDay(cmIso(d))}</dd></div>`).join("")}</dl>` : ""}</header><div class="cmcols">${pg.house.map(p).join("")}${pg.sleeper.map(p).join("")}</div></article>
    ${b.pub ? `<div class="cmact"><button class="linkbtn" data-cmunpub="1"${busy ? " disabled" : ""}>Stop sharing this page</button></div>` : ""}`;
}
// sharing needs an FFU account, so only the person who shared a page can change it or take it down
async function cmShare(m, stop){
  if(COM.pubBusy) return;
  if(!ACC.session){ showToast("Sign in to FFU to share a page"); openAccount("signin"); return; }
  COM.pubBusy = true; render();
  try{
    if(ACC.session.expires_at - 60 < Date.now()/1000) await sbRefresh();
    if(!ACC.session) throw new Error("Sign in again to share this.");
    const stamp = cmStamp(m), r = await fetch("/api/app/rules", {method: "POST", headers: {"content-type": "application/json", authorization: "Bearer " + ACC.session.access_token}, body: JSON.stringify(stop ? {op: "stop", lid: m.id} : {op: "share", lid: m.id, page: cmPage(m)})}), j = await r.json().catch(() => ({}));
    if(!r.ok) throw new Error(j.error || "Couldn't share it right now. Try again in a moment.");
    cmSet("com", m, stop ? {pub: null, pubAt: null} : {rb: j.id, pub: cmKey(COM.now), pubAt: stamp});
    showToast(stop ? "The page is off" : "Rule book shared");
  }catch(e){ showToast(e.message || "Couldn't share it right now"); }
  finally{ COM.pubBusy = false; cmPaint(); }
}
function cmSetPane(m){
  const T = cmTpls(); if(!T[COM.base]) COM.base = T.usual ? "usual" : m.type ? "sf" : "re";
  const t = T[COM.base][2], s = cmShape(m), F = CM_FIELDS.filter(([f]) => !(f === "draft" && t[f] === "None")), n = F.filter(([f]) => s[f] !== t[f]).length;
  return `<div class="cmgrid"><div class="w">${cmF("Compare with", `<select id="cmbase" data-cmbase="1">${Object.entries(T).map(([k, z]) => `<option value="${k}"${k === COM.base ? " selected" : ""}>${z[0]}</option>`).join("")}</select>`)}</div></div><p class="cmlead">${n ? `<b>${cmW(n, "setting")}</b> ${n === 1 ? "differs" : "differ"}` : "<b>Every setting matches</b>"}</p>
    ${F.map(([f, l]) => `<div class="cmset"><span>${l}</span><b>${esc(s[f])}</b>${s[f] !== t[f] ? `<small class="hot">${esc(T[COM.base][0])}: ${esc(t[f])}</small>` : ""}</div>`).join("")}<div class="cmact"><a class="cmb" href="https://sleeper.com/leagues/${esc(m.lid)}" target="_blank" rel="noopener">Change in Sleeper</a></div>`;
}
function cmSetup(){
  const T = cmTpls(), k = T[COM.setup] ? COM.setup : T.usual ? "usual" : "sf", t = T[k][2], F = CM_FIELDS.filter(([f]) => t[f] !== "None" || f !== "draft"), n = F.filter(([f]) => COM.tick[k + f]).length;
  const kind = k === "usual" ? CM_KIND[cmMode(COM.L.map(z => z.type))] : k === "re" ? "redraft" : k === "keep" ? "keeper" : "dynasty";
  const inv = `I'm starting a ${t.N} team ${kind} league on Sleeper and want you in.\n\n${t.qb === "Superflex" ? "Superflex" : t.qb === "Two" ? "Two quarterbacks" : "One quarterback"} with ${t.rec === "1" ? "a full point" : t.rec + " points"} per catch. ${t.po.split(" from")[0]} make the playoffs. ${t.waiv === "Priority" ? "Waivers run on priority" : t.waiv + " on waivers"}.\n\nLet me know by Friday and I'll send the link.`;
  return cmHead("New league") + `<div class="cmtp" role="radiogroup" aria-label="Template">${Object.entries(T).map(([id, z]) => `<button role="radio" aria-checked="${id === k}" data-cmtpl="${id}"><b>${z[0]}</b><small>${z[1]}</small></button>`).join("")}</div>
    <div class="cmlab cmrule"><span>Set these in Sleeper</span><i>${n} of ${F.length}</i></div>
    <div class="cmtwo">${F.map(([f, l]) => { const on = !!COM.tick[k + f]; return `<button class="cmmg${on ? " paid" : ""}" role="checkbox" aria-checked="${on}" data-cmtick="${k + f}"><span class="t"><small>${l}</small><b>${esc(t[f])}</b></span><span class="ck">${cmCk}</span></button>`; }).join("")}</div>
    <div class="cmlab cmrule"><span>Invite</span></div><p class="cminv">${esc(inv)}</p><div class="cmact"><button class="cmb go" data-copy="${esc(inv)}" data-label="Copy invite">Copy invite</button></div>
    <p class="cmnote">Once the league is in Sleeper it joins the list with its checklist and rule book filled in.</p>`;
}

/* ---------- loading: only the leagues you run, from Sleeper ---------- */
// which leagues you run: Sleeper marks owners and co-owners on the league's member list. Remembered for the menu.
const cmRuns = () => { const r = store.get("cmRuns", null); return r && r.u === S.userId ? r : null; };
const cmIsOwner = users => (users || []).some(u => u.user_id === S.userId && u.is_owner);
const cmGetJ = p => getJSON(p).catch(() => null);
// one entry per league: this season's Sleeper league once it's renewed (B), last season's until then (A)
async function cmChains(){
  const Y = COM.Y, of = async y => (await offSeason(y)).filter(x => !x.lg.season || String(x.lg.season) === String(y)), [last, next] = await Promise.all([of(Y - 1), of(Y)]), used = new Set(), out = [];
  for(const B of next){ const A = last.find(z => z.lg.league_id === B.lg.previous_league_id) || null; if(A) used.add(A); out.push({A, B}); }
  for(const A of last) if(!used.has(A) && A.lg.status !== "pre_draft") out.push({A, B: null});
  return out;
}
function cmLoad(force){
  if(COM.busy || !S.userId || S.loading || (COM.at && !force && COM.u === S.userId && COM.at === S.loadedAt)) return;
  COM.busy = true; COM.err = null; const at = S.loadedAt;
  (async () => {
    COM.now = cmToday(); COM.Y = cmYearOf(COM.now);
    const chains = await cmChains(), run = (await pool(chains, 8, async c => { const lid = (c.B || c.A).lg.league_id, users = await cmGetJ(`/v1/league/${lid}/users`); await uiIdle(); return cmIsOwner(users) ? {...c, users} : null; })).filter(c => c && !c.error);
    const L = (await pool(run, 4, cmLeague)).filter(m => m && !m.error && m.teams.length);
    if(run.length && !L.length) throw new Error("Sleeper didn't answer");
    COM.L = L; COM.at = at; COM.u = S.userId; COM.st = 1;
    store.set("cmRuns", {u: S.userId, n: L.length});
    cmPlan(); cmMore();
  })().catch(e => { COM.err = String(e && e.message || e); COM.at = at; COM.u = S.userId; }).finally(() => { COM.busy = false; cmPaint(); if(typeof ccSync === "function" && S.results.length) ccSync(); });
}
async function cmLeague({A, B, users}){
  const X = B || A, lg = X.lg, lid = lg.league_id, pid = offHasPrev(lg) ? lg.previous_league_id : null, back = B ? (A ? A.lg.league_id : pid) : lid;   // back: last season's league
  const [ros, prev, bracket, traded, drafts] = await Promise.all([X.rosters || cmGetJ(`/v1/league/${lid}/rosters`), B && back ? (A && A.rosters) || cmGetJ(`/v1/league/${back}/rosters`) : null, back ? cmGetJ(`/v1/league/${back}/winners_bracket`) : null, cmGetJ(`/v1/league/${lid}/traded_picks`), B ? cmGetJ(`/v1/league/${lid}/drafts`) : null]);
  if(!ros) throw new Error("no rosters");
  const s = lg.settings || {}, sc = lg.scoring_settings || {}, type = s.type || 0, dyn = type > 0, U = Object.fromEntries((users || []).map(u => [u.user_id, u])), P = Object.fromEntries((B ? prev || [] : ros).map(r => [r.roster_id, r.settings || {}]));
  const inn = new Set(); for(const g of bracket || []) for(const k of ["t1", "t2"]) if(typeof g[k] === "number") inn.add(g[k]);
  const trd = (traded || []).filter(t => String(t.season) === String(COM.Y) && t.owner_id !== t.roster_id).map(t => [t.round, t.roster_id, t.owner_id]).sort((a, b) => a[0] - b[0]);
  const teams = ros.map(r => { const u = U[r.owner_id], z = P[r.roster_id] || {}, md = (u && u.metadata) || {}, av = /^https:\/\//.test(md.avatar || "") ? md.avatar : u && u.avatar ? `https://sleepercdn.com/avatars/thumbs/${u.avatar}` : "";
    return {rid: r.roster_id, uid: r.owner_id || null, mgr: u ? u.display_name : `Open team ${r.roster_id}`, orphan: !u, av, last: null, sold: dyn ? trd.filter(t => t[1] === r.roster_id).map(t => t[0]) : [], me: r.owner_id === S.userId || (r.co_owners || []).includes(S.userId),
      w: z.wins || 0, l: z.losses || 0, pf: (z.fpts || 0) + (z.fpts_decimal || 0)/100, pp: (z.ppts || 0) + (z.ppts_decimal || 0)/100, po: inn.has(r.roster_id)}; });
  // the draft that matters is the coming one: this season's once the league is renewed. Its time in Sleeper fills in the date.
  const dr = (drafts || [])[0], dt = dr && dr.start_time ? new Date(dr.start_time) : null, drafted = !!B && (dr ? dr.status === "complete" : ["in_season", "complete"].includes(lg.status));
  return {id: back || lid, pid: B ? null : pid, lid, name: lg.name || "League", N: lg.total_rosters || ros.length, lav: lg.avatar ? `https://sleepercdn.com/avatars/thumbs/${lg.avatar}` : "", type, dyn, dw: dyn ? "rookie draft" : "draft", bb: s.best_ball === 1, old: !!back, renewed: !!B, drafted, live: lgLive(lg) && !!X.rosters, br: inn.size > 0,
    dt: dt && new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()), draft: dr && (!dyn || (dr.settings || {}).rounds < 10) ? dr.type : null, rounds: dyn ? s.draft_rounds || 4 : (dr && (dr.settings || {}).rounds) || (lg.roster_positions || []).length,
    s, sc: {rec: sc.rec || 0, bonus_rec_te: sc.bonus_rec_te || 0, pass_td: sc.pass_td || 0, pass_int: sc.pass_int || 0}, pos: lg.roster_positions || [], teams, trd};
}
// after the page is up: each manager's latest pickup or trade (seven weeks back), then this week's lineups
async function cmMore(){
  const L = COM.L, wk = Math.min(18, Math.max(1, +S.nflWeek || 1)), last = {}, off = offLive(), legs = lg => off && lg.renewed ? [1] : Array.from({length: 7}, (_, i) => (off ? 18 : wk) - i).filter(w => w > 0);
  await pool(L.flatMap(m => legs(m).map(w => [m, w])), 4, async ([m, w]) => {
    for(const t of await cmGetJ(`/v1/league/${m.lid}/transactions/${w}`) || []){ if(t.type === "commissioner" || t.status === "failed") continue;
      const ids = new Set([t.creator, ...(t.consenter_ids || []).map(r => (m.teams.find(z => z.rid === r) || {}).uid)]); for(const u of ids) if(u) last[u] = Math.max(last[u] || 0, t.created || 0); } });
  for(const m of L){ for(const t of m.teams) t.last = last[t.uid] || 0; }
  cmPaint();
  await cmWatchLoad();
}
async function cmWatchLoad(){
  const wk = S.week, L = COM.L.filter(m => m.live && !m.bb && ["sea", "post"].includes(cmPhaseOf(m))); if(!wk || !L.length) return;
  await pool(L, 4, async m => { const mu = await cmGetJ(`/v1/league/${m.lid}/matchups/${wk}`); if(!mu) return;
    const rows = []; for(const t of mu){ if(t.matchup_id == null) continue; let empty = 0; const out = [];   // no game this week (eliminated, or a bye): nothing to set
      for(const id of t.starters || []){ if(!id || id === "0"){ empty++; continue; } const e = S.proj[id], p = e && e.player, st = p && p.injury_status, bye = p && p.team && Object.keys(S.sched || {}).length && !S.sched[p.team];
        if(p && (OUT_STATUSES.has(st) || bye)) out.push(`${pname(id)} · ${bye ? "Bye" : st}`); }
      if(empty || out.length) rows.push({rid: t.roster_id, empty, out}); }
    COM.watch[m.lid] = {wk, rows, none: !mu.some(t => t.matchup_id != null)}; });
  cmPaint();
}

/* ---------- alerts: this device's send days go to the server, which sends at 9 AM Eastern ---------- */
let cmPlanT = null;
function cmPlan(){ clearTimeout(cmPlanT); cmPlanT = setTimeout(cmPlanSend, 2500); }
async function cmPlanSend(){
  if(!COM.st || COM.u !== S.userId || !store.get("pushOn", false) || !PUSH.ok()) return;
  if(!PUSH.sub) await alertState(); if(!PUSH.sub) return;
  const today = cmKey(cmToday()), end = cmKey(cmAdd(cmToday(), 370));
  const items = COM.L.flatMap(m => cmLive(m).filter(z => !z.sent).map(z => ({d: cmKey(z.on), t: z.t.slice(0, 60), n: cmNm(m).slice(0, 40)}))).filter(z => z.d >= today && z.d <= end).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0).slice(0, 200);
  const sig = today + JSON.stringify(items) + PUSH.sub.endpoint.slice(-24); if(sig === COM.sent) return;
  try{ const r = await fetch("/api/push?op=commish", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({endpoint: PUSH.sub.endpoint, items})}); if(r.ok) COM.sent = sig; }catch(_){}
}
{ const base = pushPaint; pushPaint = async function(){ const r = await base.apply(this, arguments); if(S.view === "commish"){ COM.push = await alertState(); cmPaint(); cmPlan(); } return r; }; }

/* ---------- the page ---------- */
// a repaint from loading waits while you're typing in a field here
function cmPaint(){ if(S.view !== "commish") return; const a = document.activeElement;
  if(a && a.closest && a.closest(".cmwrap") && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)){ clearTimeout(COM.pt); COM.pt = setTimeout(cmPaint, 1500); return; } render(); }
function viewCommish(){
  COM.now = cmToday(); cmLoad();
  if(COM.push == null){ COM.push = ""; alertState().then(s => { COM.push = s; cmPaint(); }).catch(() => {}); }
  const head = `<section class="pagehead">${backBtn("home", "Home")}<h1 class="h1">Commissioner</h1></section>`;
  if(!COM.st || COM.u !== S.userId) return head + (COM.err ? `<div class="glass ccempty">Couldn't load your leagues (${esc(COM.err)}). Refresh to try again.</div>` : `<div class="glass poload"><span>Finding the leagues you run</span></div>`);
  if(!COM.L.length) COM.setup = COM.setup || "sf";
  if(!COM.setup && !COM.L.some(z => z.id === COM.lid)){ const w = store.get("cmLast", null); COM.lid = (COM.L.find(z => z.id === w) || COM.L[0]).id; }
  const m = COM.setup ? null : COM.L.find(z => z.id === COM.lid), pane = {check: cmCheckPane, dues: cmDuesPane, messages: cmMsgPane, managers: cmMgrPane, rules: cmRulePane, settings: cmSetPane};
  const body = !m ? (COM.L.length ? "" : `<p class="cmnote cmnone">You don't run a league in Sleeper yet. Start one here, or ask a league's owner to make you a co-owner.</p>`) + cmSetup() : COM.tab === "rules" && COM.view === "book" ? cmPublic(m) : cmHead(CM_TOOLS.find(t => t[0] === COM.tab)[1], `<small class="cmwho">${esc(cmNm(m))}</small>`) + pane[COM.tab](m);
  return head + `<div class="cmwrap"><div class="cmshell${COM.L.length ? "" : " solo"}">${COM.L.length ? cmBar(m) : ""}<section class="cmwork">${body}</section></div></div>`;
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-cmpick],[data-cmlg],[data-cmsetup],[data-cmtab],[data-cmph],[data-cmhand],[data-cmdall],[data-cmback],[data-cmpaid],[data-cmopen],[data-cmsent],[data-cmdel],[data-cmown],[data-cmsave],[data-cmview],[data-cmrule],[data-cmrdel],[data-cmradd],[data-cmall],[data-cmpub],[data-cmunpub],[data-cmtpl],[data-cmtick]"); if(!el) return;
  const d = el.dataset, m = COM.L.find(z => z.id === COM.lid), c = m && cmGet("com", m), v = id => (document.getElementById(id) || {value: ""}).value.trim();
  if(d.cmpick) COM.pick = !COM.pick;
  else if(d.cmlg){ COM.lid = d.cmlg; store.set("cmLast", d.cmlg); COM.setup = COM.pick = false; COM.view = COM.open = COM.ph = null; }
  else if(d.cmsetup){ COM.setup = "usual"; COM.pick = false; }
  else if(d.cmtab){ COM.tab = d.cmtab; COM.open = COM.view = null; COM.pick = false; }
  else if(d.cmph){ COM.ph = d.cmph; COM.open = null; }
  else if(d.cmhand){ const t = {...(c.tick || {})}; if(t[d.cmhand]) delete t[d.cmhand]; else t[d.cmhand] = 1; cmSet("com", m, {tick: t}); COM.open = null; haptic(); }
  else if(d.cmdall){ const x = cmKey(cmDates(m)[d.cmdall]); for(const z of COM.L) cmSet("off", z, {[d.cmdall]: x}); showToast(`Set to ${cmDay(cmIso(x))} in all ${COM.L.length} leagues`); }
  else if(d.cmback){ const b = {...(c.back || {})}; if(b[d.cmback] === d.v) delete b[d.cmback]; else b[d.cmback] = d.v; cmSet("com", m, {back: b}); haptic(); }
  else if(d.cmpaid){ const z = cmGet("mny", m), f = z.from || {}, y = {...(f[COM.Y] || {})}; if(y[d.cmpaid]) delete y[d.cmpaid]; else y[d.cmpaid] = 1; const mine = (m.teams.find(t => t.me) || {}).rid; if(String(mine) === d.cmpaid){ if(cmDues(m).got[mine]) delete y[mine]; else y[mine] = 1; } cmSet("mny", m, {from: {...f, [COM.Y]: y}, ...(String(mine) === d.cmpaid ? {paid: {...(z.paid || {}), [COM.Y]: !!y[mine]}} : {})}); haptic(); }
  else if(d.cmopen) COM.open = el.getAttribute("aria-expanded") === "true" ? "" : d.cmopen;
  
  else if(d.cmsent){ const s = {...(c.msg || {})}, z = {...(s[d.cmsent] || {})}; if(z.sent) delete z.sent; else { z.sent = cmKey(COM.now); z.x = cmMsgs(m).find(q => q.k === d.cmsent).x; COM.open = null; } s[d.cmsent] = z; cmSet("com", m, {msg: s}); }
  else if(d.cmdel){ const i = +d.cmdel, s = {}; for(const [k, z] of Object.entries(c.msg || {})){ const q = /^own(\d+)$/.exec(k); if(!q) s[k] = z; else if(+q[1] !== i) s["own" + (+q[1] - (+q[1] > i ? 1 : 0))] = z; } cmSet("com", m, {own: c.own.filter((_, j) => j !== i), msg: s}); COM.open = null; }
  else if(d.cmown) COM.view = d.cmown === "1" ? "own" : null;
  else if(d.cmsave){ const t = v("cmot"), x = v("cmox"), on = v("cmod"); if(!x || !cmIso(on)){ showToast(x ? "Pick a day to send it" : "Write the message first"); return; } cmSet("com", m, {own: (c.own || []).concat({t: t || "Message", x, d: on})}); COM.view = null; }
  else if("cmview" in d) COM.view = d.cmview || null;
  else if(d.cmrule) cmSet("com", m, {rules: {...(c.rules || {}), [d.cmrule]: +d.i}});
  else if(d.cmrdel) cmSet("com", m, {extra: (c.extra || []).filter((_, j) => j !== +d.cmrdel)});
  else if(d.cmradd){ const t = v("cmat"), x = v("cmax"); if(!t || !x){ showToast("Give the rule a name and some wording"); return; } cmSet("com", m, {extra: (c.extra || []).concat({t, x})}); COM.view = null; }
  else if(d.cmall){ for(const z of COM.L) if(z !== m) cmSet("com", z, {rules: c.rules || {}, extra: c.extra || []}); showToast("House rules copied to your other leagues"); }
  else if(d.cmpub || d.cmunpub){ cmShare(m, !!d.cmunpub); return; }
  else if(d.cmtpl) COM.setup = d.cmtpl;
  else if(d.cmtick) COM.tick[d.cmtick] = !COM.tick[d.cmtick];
  const sc = (document.querySelector(".cmstrip") || {}).scrollLeft || 0; render();
  const st = document.querySelector(".cmstrip"), at = st && st.querySelector('[aria-selected="true"]'); if(st){ st.scrollLeft = sc; if(d.cmtab) st.scrollLeft = at.offsetLeft - 60; }
  if(d.cmlg || d.cmsetup || d.cmtab || d.cmview === "book"){ const w = document.querySelector(".cmwrap"); const bar = document.querySelector(".top"), y = w ? w.getBoundingClientRect().top - Math.max(0, bar ? bar.getBoundingClientRect().bottom : 0) - 10 : 0; if(y < 0) window.scrollTo(0, window.scrollY + y); }
});
document.addEventListener("change", e => {
  const el = e.target, d = el.dataset, m = COM.L.find(z => z.id === COM.lid), x = el.value.trim();
  if(d.cmbase){ COM.base = x; render(); return; }
  if(!m || !(d.cmf || d.cmtxt || d.cmrtxt)) return; const c = cmGet("com", m);
  if(d.cmf === "buy") cmSet("mny", m, {buy: x === "" ? null : Math.max(0, Math.min(1e5, Math.round(+x.replace(/[$,\s]/g, "")) || 0))});
  else if(d.cmf === "link") cmSet("mny", m, {link: /^https:\/\/\S+$/i.test(x) ? x : x && !/[:\s]/.test(x) && /\.\w/.test(x) ? "https://" + x : ""});
  else if(d.cmf){ cmSet("off", m, {[d.cmf]: x}); if(COM.tab === "check") COM.open = d.cmf; }
  else if(d.cmtxt) cmSet("com", m, {msg: {...(c.msg || {}), [d.cmtxt]: {...((c.msg || {})[d.cmtxt] || {}), x}}});
  else if(x || typeof (c.rules || {})[d.cmrtxt] === "string") cmSet("com", m, {rules: {...(c.rules || {}), [d.cmrtxt]: x || 0}});
  setTimeout(render, 120);   // let a click that caused the change land first
});

/* ---------- where it lives: under Home on the toolbar and at the top of the menu, for people who run a league ---------- */
CC_TOOLS.push(["Commissioner", [["commish", "Commissioner", "commish", CM_HUE, {go: "commish"}, 1]]]);
RELATED.commish = ["offseason", "scout", "trade"];
JUMPS.push({k: "commish", icon: "commish", label: "Commissioner", detail: "Dues, messages, rule book and league setup", words: "commissioner commish league manager lm dues payment paid unpaid rules rulebook rule book bylaws constitution message announcement reminder deadline template setup set up new league start create renew orphan replace manager payout", run: () => go("commish")});
const cmOn = () => { const r = cmRuns(); return !!(r && r.n); };
{ const base = toolStatus; toolStatus = function(id){ if(id !== "commish") return base(id); const r = cmRuns(); return {t: r && r.n ? cmW(r.n, "league") + " you run" : "Start a league"}; }; }
{ const base = ccRailHTML; ccRailHTML = function(){ let h = base(); if(!cmOn()) return h; const i = h.indexOf(`<div class="nvsec">`); return i < 0 ? h : h.slice(0, i) + nvTool("commish", toolDefs(), CM_HUE, ccActive()) + h.slice(i); }; }
{ const base = renderMenu; renderMenu = function(){ base(); const p = $("mpanel"); if(!p || !cmOn() || MENU.q.trim()) return; const own = p.querySelector(".mgroup.jdm"), g = own || p.querySelector(".mgroup"); if(!g) return; const b = nvTool("commish", toolDefs(), CM_HUE, ccActive());
    if(own && own.querySelector('[data-go="offseason"]')) own.insertAdjacentHTML("beforeend", b); else g.insertAdjacentHTML("afterend", `<div class="mgroup jdm">${b}</div>`); }; }
// first visit on a device: look once, after your teams are ready, so the menu can show it (member lists are already in memory by then)
{ const base = loadBlueprints; loadBlueprints = async function(){ const r = await base.apply(this, arguments);
    if(S.userId && !COM.busy && (!cmRuns() || store.get("pushOn", false))) setTimeout(async () => { await uiIdle(); cmLoad(); }, 4000); return r; }; }
{ const qs = new URLSearchParams(typeof FFU_QS === "string" ? FFU_QS : location.search); if(qs.get("go") === "commish" && typeof ffuGoTo === "function") ffuGoTo("commish"); }
