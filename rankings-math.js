// FFU Rankings Desk: the rules, in one place. Used by the desk page (admin.html), the owner API (api/_lib/app/desk.js)
// and the nightly upkeep (backend/ranks.mjs), so all three always agree.
//
//   FFU value = base × position dial × player call
//   base      market price × the in-house factor (what trades in the FFU database pay). Rebuilt every night, never edited.
//   call      the owner's view on one player or pick, as a factor, with a reason, a basis and a review date
//   dial      the owner's view on a whole position in one format
//
// Calls never feed back into the base, the FFU Index or the trade database: those stay pure trade evidence, which is
// what each call is graded against.
//
// How a call ages (so an old opinion can't sit in the values unnoticed):
//   catching up  the base moves toward the call → the call shrinks by the same amount, so the edge isn't counted twice
//   holding      the base moves away → the call stays at the size it was signed at, never larger
//   fading       past its review date without being renewed → shrinks to nothing over FADE_DAYS
"use strict";
(function (root, make) { const m = make(); if (typeof module === "object" && module.exports) module.exports = m; else root.RANKS = m; })(typeof self !== "undefined" ? self : this, function () {
  const DAY = 864e5, SHAPES = ["sf", "oneqb"], POS = ["QB", "RB", "WR", "TE", "PICK"];
  const RULES = { maxCall: 0.40, maxDial: 0.10, maxTotal: 0.45, minWhy: 12, maxWhy: 240, maxNote: 600, reviewDays: 30, maxReviewDays: 60, fadeDays: 7,
    gradeDays: 14, gradeMove: 0.03, quietDays: 14, tierMax: 14 };
  const DEFAULT_WHY = "FFU ranking: where our team values him right now.", TIERS = "SABCDEFGHIJKLM";   // tier 1 = S, 2 = A ...
  const tierName = t => TIERS[t - 1] || String(t);
  const BASIS = { ranking: "FFU ranking", role: "Role or usage change", production: "Production vs price", injury: "Injury or return", situation: "Team, QB or coaching change", age: "Age curve or contract", trades: "Trades disagree with price", film: "Talent evaluation", market: "Market overreaction" };
  const BY = { trades: "Recent trades", index: "Trades alone", experts: "Experts", news: "News and role", trend: "30-day trend", own: "Your own moves" };   // where the size of a change came from
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), num = x => typeof x === "number" && isFinite(x);
  const dayOf = t => new Date(t).toISOString().slice(0, 10), addDays = (day, n) => dayOf(Date.parse(day) + n * DAY), daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
  const median = a => { const s = a.filter(num).sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
  const isPick = id => /^20\d\d-\d$/.test(id);
  const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) && !isNaN(Date.parse(d));

  function rankMap(rows, sh, f) {
    const both = rows.filter(o => o.mk[sh] > 0 && f(o) > 0); if (both.length < 40) return () => null;   // too few to compare
    const xs = both.map(f).sort((a, b) => a - b), ys = both.map(o => o.b[sh]).sort((a, b) => a - b), n = xs.length;
    return d => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m] < d) lo = m + 1; else hi = m; }
      if (lo <= 0) return Math.round(ys[0] * d / xs[0]); if (lo >= n) return Math.round(ys[n - 1] * d / xs[n - 1]);
      return Math.round(ys[lo - 1] + (d - xs[lo - 1]) / ((xs[lo] - xs[lo - 1]) || 1) * (ys[lo] - ys[lo - 1])); };
  }
  // ---------- the board: every asset with its base value and the evidence around it
  // files: the store's own JSON (market-only values, in-house factors, signals, experts, names)
  function buildBoard({ values, inhouse, signals, dp, names, news }) {
    values = values || {}; inhouse = inhouse || { players: {}, picks: {} }; signals = signals || {}; const exp = (dp && dp.players) || {}, nm = (names && names.p) || {};
    const rows = {}, mid = {};
    for (const sh of SHAPES) {
      const V = values[sh] || {};
      for (const [id, r] of Object.entries(V)) {
        if (/^20\d\d-\d-/.test(id)) continue;                              // tiered picks follow their round
        const pick = isPick(id), market = r[1], ih = ((pick ? inhouse.picks : inhouse.players) || {})[id];
        const base = market > 0 ? market * (ih ? (sh === "oneqb" ? ih.f1 ?? ih.f : ih.f) : 1) : r[4] === "experts" ? r[0] : 0; if (!(base > 0)) continue;   // the app's own price: see fcValues / adjPlayer
        const e = exp[id] || [], n = nm[id] || [], pos = pick ? "PICK" : n[1] || e[5];
        if (!POS.includes(pos)) continue;
        const o = rows[id] ||= { id, name: pick ? `${id.slice(0, 4)} ${["1st", "2nd", "3rd", "4th", "5th"][+id.slice(5) - 1] || "R" + id.slice(5)}` : n[0] || e[6] || `Player ${id}`, pos, team: n[2] || null, age: num(e[7]) ? e[7] : n[3] || null, b: {}, mk: {}, ...(news && news.p && news.p[id] ? { news: news.p[id] } : {}), src: market > 0 ? "market" : "experts" };
        o.b[sh] = Math.round(base); o.mk[sh] = market || null;
      }
      const top = Object.values(rows).map(o => o.b[sh]).filter(num).sort((a, b) => b - a).slice(0, 150);
      mid[sh] = median(top) || 1;
      // evidence, each put on the base's scale by rank (the app does the same for expert values, dpScale): the sources spread
      // value differently from top to bottom, so one flat ratio would invent gaps at both ends
      const S = signals[sh] || {}, j = sh === "sf" ? 1 : 0;
      const kI = rankMap(Object.values(rows), sh, o => (S[o.id] || [])[0]), kE = rankMap(Object.values(rows), sh, o => (exp[o.id] || [])[j]);
      for (const o of Object.values(rows)) { if (!o.b[sh]) continue; const s = S[o.id], x = (exp[o.id] || [])[j];
        (o.ev ||= {})[sh] = { idx: s && s[0] > 0 ? kI(s[0]) : null, trend: s && num(s[1]) ? s[1] : null, n30: s ? s[2] || 0 : 0, comps: s && num(s[3]) ? s[3] : null, compsN: s ? s[4] || 0 : 0, exp: x > 0 ? kE(x) : null }; }
    }
    return { rows, mid };
  }

  // ---------- how much of a call or dial is in force today
  const fadeAt = (review, today) => { const late = daysBetween(review, today); return late <= 0 ? 1 : clamp(1 - late / RULES.fadeDays, 0, 1); };
  // how far the base has moved since the call was signed, after taking out the move of the whole board
  function relMove(call, sh, board) {
    const o = board.rows[call.id], now = o && o.b[sh], then = (call.from || {})[sh], m0 = (call.mid || {})[sh], m1 = board.mid[sh];
    return now > 0 && then > 0 && m0 > 0 && m1 > 0 ? (now / then) / (m1 / m0) : 1;
  }
  function callEffect(call, sh, board, today) {
    if (call.scope && call.scope !== "all" && call.scope !== sh) return { f: 1, state: "other" };
    const f0 = clamp(call.f, 1 - RULES.maxCall, 1 + RULES.maxCall), rel = relMove(call, sh, board);
    let f = f0 >= 1 ? Math.min(f0, Math.max(1, f0 / rel)) : Math.max(f0, Math.min(1, f0 / rel));
    const landed = Math.abs(f - 1) < Math.min(.01, Math.abs(f0 - 1) * .1),   // the market covered 90% of it (a small change isn't "landed" from the start)
      fade = fadeAt(call.review, today);
    const state = landed ? "landed" : fade === 0 ? "expired" : fade < 1 ? "fading" : Math.abs(f - 1) < Math.abs(f0 - 1) - 0.005 ? "catching" : (f0 >= 1 ? rel <= 0.95 : rel >= 1.05) ? "against" : "live";
    f = landed ? 1 : Math.exp(Math.log(f) * fade);
    return { f, state, rel };
  }
  const dialEffect = (d, today) => d ? Math.exp(Math.log(clamp(d.f, 1 - RULES.maxDial, 1 + RULES.maxDial)) * fadeAt(d.review, today)) : 1;

  // final value of every asset in one format, best first, with overall and position ranks
  function rank(state, sh, board, today) {
    const byId = {}; for (const c of state.calls || []) byId[c.id] = c;
    const D = (state.dials || {})[sh] || {};
    const list = Object.values(board.rows).filter(o => o.b[sh] > 0).map(o => { const c = byId[o.id], e = c ? callEffect(c, sh, board, today) : null, d = dialEffect(D[o.pos], today);
      const f = clamp((e ? e.f : 1) * d, 1 - RULES.maxTotal, 1 + RULES.maxTotal);
      return { id: o.id, o, base: o.b[sh], f, v: Math.round(o.b[sh] * f), call: c || null, state: e ? e.state : null, dial: d }; });
    const ranks = (key, a, b) => { const n = {}; list.slice().sort((x, y) => y[key] - x[key] || (x.id < y.id ? -1 : 1)).forEach((r, i) => { r[a] = i + 1; r[b] = n[r.o.pos] = (n[r.o.pos] || 0) + 1; }); };
    ranks("base", "br", "bpr"); ranks("v", "r", "pr");
    return list.sort((x, y) => x.r - y.r);
  }

  // ---------- tiers: floors in value, so a player changes tier by himself when his value does. No floors set = automatic
  function autoFloors(values) {   // same rule as the app's Rankings screen (tiersFor in src/ui4.js)
    const gaps = []; for (let i = 1; i < Math.min(values.length, 80); i++) gaps.push((values[i - 1] - values[i]) / Math.max(values[i - 1], 1));
    const cut = Math.max(.045, (gaps.length ? gaps.slice().sort((a, b) => a - b)[gaps.length >> 1] : 0) * 3.2), out = []; let size = 0;
    values.forEach((v, i) => { if (i && (((values[i - 1] - v) / Math.max(values[i - 1], 1) >= cut && size >= 2) || size >= (out.length < 2 ? 8 : 14))) { out.push((values[i - 1] + v) / 2); size = 0; } size++; });
    return out.slice(0, RULES.tierMax - 1);
  }
  const tierFloors = (state, sh, key, board) => { const t = ((state.tiers || {})[sh] || {})[key]; return t && t.floors && t.floors.length ? t.floors.map(x => x * (t.mid > 0 ? board.mid[sh] / t.mid : 1)) : null; };
  const tierOf = (v, floors) => { let t = 1; for (const f of floors) { if (v >= f) break; t++; } return t; };

  // ---------- turning a move into a call: the factor that puts him at a given spot among everyone else's final values
  function factorForSpot(list, id, spot) {   // list: rank() output, filtered to what's on screen; spot is 1-based
    const me = list.find(r => r.id === id), rest = list.filter(r => r.id !== id); if (!me || !rest.length) return null;
    const k = clamp(spot, 1, rest.length + 1), up = rest[k - 2], dn = rest[k - 1];
    const want = up && dn ? (up.v + dn.v) / 2 : up ? up.v * 0.99 : dn.v * 1.01;
    const raw = want / (me.base * me.dial), f = clamp(raw, 1 - RULES.maxCall, 1 + RULES.maxCall);
    return { f: Math.round(f * 1e4) / 1e4, capped: Math.abs(raw - f) > 0.002 };
  }
  // a full list in the owner's order: the same values, handed out in that order (a rank map), so the scale stays the market's
  function factorsForOrder(list, ids) {
    const by = {}; for (const r of list) by[r.id] = r;
    const have = ids.filter(id => by[id]), vals = have.map(id => by[id].base * by[id].dial).sort((a, b) => b - a);
    return have.map((id, i) => { const raw = vals[i] / (by[id].base * by[id].dial), f = clamp(raw, 1 - RULES.maxCall, 1 + RULES.maxCall); return { id, f: Math.round(f * 1e4) / 1e4, capped: Math.abs(raw - f) > 0.002 }; });
  }

  // ---------- checks before anything goes out
  function problems(state, today) {
    const out = [], bad = (id, msg) => out.push({ id, msg });
    const text = (x, id) => { const w = String(x.why || "").trim(); if (w.length < RULES.minWhy) bad(id, "Needs a reason"); if (!BASIS[x.basis]) bad(id, "Needs a basis"); };
    for (const c of state.calls || []) { text(c, c.id);
      if (!num(c.f) || Math.abs(c.f - 1) > RULES.maxCall + 1e-6) bad(c.id, `Over the ${RULES.maxCall * 100}% limit`);
      if (!isDay(c.review)) bad(c.id, "Needs a review date"); else { const d = daysBetween(today, c.review), max = RULES.maxReviewDays;
        if (d < 1) bad(c.id, "Review date has passed: renew it or remove the call"); else if (d > max) bad(c.id, `Review within ${max} days`); } }
    for (const sh of SHAPES) for (const [pos, d] of Object.entries((state.dials || {})[sh] || {})) { const id = `${sh}:${pos}`; text(d, id);
      if (!num(d.f) || Math.abs(d.f - 1) > RULES.maxDial + 1e-6) bad(id, `Over the ${RULES.maxDial * 100}% limit`);
      if (!isDay(d.review) || daysBetween(today, d.review) < 1) bad(id, "Needs a future review date"); else if (daysBetween(today, d.review) > RULES.maxReviewDays) bad(id, `Review within ${RULES.maxReviewDays} days`); }
    return out;
  }
  // what changed for him lately, in plain words, newest facts only (backend/news.mjs). w = how much it matters, dir = which way it points
  function newsOf(o, today) {
    const n = o.news, out = []; if (!n) return out; const ago = k => n.since && n.since[k] ? daysBetween(n.since[k], today) : 99, add = (w, day, dir, msg) => out.push({ w, day, dir, msg });
    const hurt = ["Out", "IR", "PUP", "Sus", "Doubtful"].includes(n.inj);
    if (ago("team") <= 14) add(.5, n.since.team, 0, `New team: ${n.was.team || "free agent"} to ${n.team || "free agent"}`);
    if (ago("inj") <= 7) add(hurt ? .35 : .12, n.since.inj, n.inj ? -1 : 1, n.inj ? `Injury status is now ${n.inj}` : "Off the injury report");
    if (ago("dc") <= 7 && n.dc && n.was.dc && Math.min(n.dc, n.was.dc) <= 2) add(.25, n.since.dc, Math.sign(n.was.dc - n.dc), `Depth chart: No. ${n.was.dc} to No. ${n.dc}`);
    if (n.last3 != null && n.ppg > 0 && Math.abs(n.last3 - n.ppg) >= 5 && Math.abs(n.last3 / n.ppg - 1) >= .35) add(.2, null, Math.sign(n.last3 - n.ppg), `Last 3 games: ${n.last3} points a game, season ${n.ppg}`);
    if (n.snap3 != null && Math.abs(n.snap3 - n.snap) >= 18) add(.2, null, Math.sign(n.snap3 - n.snap), `Snaps: ${n.snap3}% in his last 3 games, season ${n.snap}%`);
    return out;
  }
  const sign = (x, d = 0) => { const p = Math.abs(x * 100), t = p.toFixed(d); return +t === 0 ? "0%" : (x > 0 ? "+" : "\u2212") + t + "%"; }, tell = x => Math.round(x).toLocaleString("en-US");
  // everything we hold on his price, each with the way it points: the raw material of the options and the private notes
  function facts(o, sh, today) {
    const e = (o.ev || {})[sh] || {}, b = o.b[sh], out = [], add = (k, dir, txt) => out.push({ k, dir, txt });
    if (e.comps != null && e.compsN >= 4) add("trades", Math.abs(e.comps - 1) < .05 ? 0 : Math.sign(e.comps - 1), Math.abs(e.comps - 1) < .05 ? `${e.compsN} recent trades paid about his value` : `${e.compsN} recent trades paid ${Math.round(Math.abs(e.comps - 1) * 100)}% ${e.comps > 1 ? "more" : "less"}`);
    if (e.idx && e.n30 >= 10 && Math.abs(e.idx / b - 1) >= .08) add("index", Math.sign(e.idx - b), `trades alone say ${tell(e.idx)}`);
    if (e.exp && Math.abs(e.exp / b - 1) >= .1) add("experts", Math.sign(e.exp - b), `experts say ${tell(e.exp)}`);
    if (e.trend != null && Math.abs(e.trend) >= .05) add("trend", Math.sign(e.trend), `${e.trend > 0 ? "up" : "down"} ${Math.round(Math.abs(e.trend) * 100)}% in 30 days`);
    for (const x of newsOf(o, today)) add("news", x.dir, x.msg.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()));
    return out;
  }
  // two or three sizes to choose from, each a real target with its reason: what trades paid, what trades alone say, the experts,
  // or the next player up or down when the reason is news (news has no price of its own, so the sizes are at least 1.5%, 6.5% and 11.5%, each set just past a real player).
  // f = the factor to store, v = his new value, pr = his new position rank, d = the change from where he is now
  const OPT = { cap: .25, gap: .015, apart: .03, max: 3, news: [.015, .065, .115] };
  function options(state, id, sh, board, today, list) {
    list = list || rank(state, sh, board, today); const me = list.find(r => r.id === id); if (!me) return [];
    const o = me.o, e = (o.ev || {})[sh] || {}, k = me.base * me.dial, cur = me.v, peers = list.filter(r => r.o.pos === o.pos && r.id !== id), all = [];
    const add = (by, want, why) => { if (!(want > 0)) return; let raw = want / cur, held = false; if (raw > 1 + OPT.cap) raw = 1 + OPT.cap, held = true; if (raw < 1 - OPT.cap) raw = 1 - OPT.cap, held = true;
      const f = Math.round(clamp(cur * raw / k, 1 - RULES.maxCall, 1 + RULES.maxCall) * 1e4) / 1e4, v = Math.round(k * f), d = v / cur - 1; if (Math.abs(d) < OPT.gap) return;
      all.push({ by, f, v, d, pr: peers.filter(r => r.v > v).length + 1, why: held ? `Toward ${why.toLowerCase().startsWith("match ") ? why.slice(6) : why}, held to ${OPT.cap * 100}%` : why }); };
    const part = (r, p) => me.base * me.dial * Math.exp(Math.log(r) * p), n = e.compsN || 0, tr = e.comps != null && n >= 4 && Math.abs(e.comps - 1) >= .06, ix = e.idx && e.n30 >= 10 ? e.idx / me.base : 0, ex = e.exp ? e.exp / me.base : 0;
    const news = newsOf(o, today), top = news.filter(x => x.dir).sort((a, b) => b.w - a.w)[0], team = !top && news.find(x => !x.dir);
    const ahead = peers.filter(r => r.v >= cur).sort((a, b) => a.v - b.v), behind = peers.filter(r => r.v < cur).sort((a, b) => b.v - a.v);
    const spot = (dir, min, msg) => { const L = dir > 0 ? ahead : behind, at = i => L[i + 1] ? (L[i].v + L[i + 1].v) / 2 : L[i].v * (dir > 0 ? 1.02 : .98), i = L.findIndex((_, i) => Math.abs(at(i) / cur - 1) >= min), x = L[i]; if (!x) return; add("news", at(i), `${msg}: ${dir > 0 ? "ahead of" : "behind"} ${x.o.name}`); };
    if (tr) add("trades", part(e.comps, .5), `Halfway to what ${n} recent trades paid`);
    if (top) spot(top.dir, OPT.news[0], top.msg); else if (team) { spot(1, OPT.news[1], team.msg); spot(-1, OPT.news[1], team.msg); }
    if (Math.abs(ix - 1) >= .08 && ix) add("index", part(ix, 1), `Match what trades alone say (${tell(e.idx)})`);
    if (tr) add("trades", part(e.comps, 1), `Match what ${n} recent trades paid`);
    if (ex && Math.abs(ex - 1) >= .15) add("experts", part(ex, .5), `Halfway to the expert value (${tell(e.exp)})`);
    if (top) { spot(top.dir, OPT.news[1], top.msg); spot(top.dir, OPT.news[2], top.msg); }
    if (ix && Math.abs(ix - 1) >= .08) add("index", part(ix, .5), `Halfway to what trades alone say (${tell(e.idx)})`);
    if (ex && Math.abs(ex - 1) >= .15) add("experts", part(ex, .25), `A quarter of the way to the expert value (${tell(e.exp)})`);
    if (e.trend != null && Math.abs(e.trend) >= .15 && e.trend > -.9) { const g = 1 + e.trend, up = e.trend > 0; add("trend", cur * Math.exp(-Math.log(g) * .5), `Take back half of his 30-day ${up ? "rise" : "drop"}, if it went too far`); add("trend", cur * Math.exp(Math.log(g) * .25), `Go a bit further, if the ${up ? "rise" : "drop"} isn't over`); }
    const out = []; for (const g of [OPT.apart, OPT.gap]) if (out.length < 2) for (const x of all) if (out.length < OPT.max && out.every(y => Math.abs(y.d - x.d) >= g)) out.push(x);   // clearly different sizes first
    // one is marked as suggested only when enough trades back it and the experts don't point clearly the other way
    const best = n >= 8 && tr && Math.abs(e.comps - 1) >= .1 && !(ex && Math.abs(ex - 1) >= .15 && Math.sign(ex - 1) !== Math.sign(e.comps - 1)) && out.find(x => x.by === "trades"); if (best) best.best = true;
    return out.sort((a, b) => out.every(x => x.d * out[0].d > 0) ? Math.abs(a.d) - Math.abs(b.d) : a.d - b.d);   // small to large, or down to up when they point both ways
  }
  // the owner's private note on a change: from where to where, why, and what we knew for and against it that day. Never in the public file
  function noteFor(state, id, sh, board, today, why, list) {
    const c = (state.calls || []).find(x => x.id === id), o = board.rows[id]; if (!c || !o) return ""; if (!o.b[sh]) sh = sh === "sf" ? "oneqb" : "sf";
    const r = (list || rank(state, sh, board, today)).find(x => x.id === id); if (!r) return "";
    const F = facts(o, sh, today), f = r.f / r.dial, dir = Math.sign(f - 1), yes = F.filter(x => x.dir && x.dir === dir).map(x => x.txt), no = F.filter(x => x.dir && x.dir === -dir).map(x => x.txt), p = o.pos === "PICK" ? "Pick " : o.pos;
    return [`${sign(f - 1, Math.abs(f - 1) < .095 ? 1 : 0)}, ${r.bpr === r.pr ? `stays ${p}${r.pr}` : `${p}${r.bpr} to ${p}${r.pr}`}.`, `${why || "Your own move"}.`, yes.length ? `For it: ${yes.join("; ")}.` : "", no.length ? `Against it: ${no.join("; ")}.` : "", yes.length || no.length ? "" : "Nothing in trades or news points either way."].filter(Boolean).join(" ").slice(0, RULES.maxNote);
  }

  // ---------- the review queue: what needs a decision, most important first
  function queue(state, board, today, sh = "sf") {
    const out = [], reviewed = state.reviewed || {}, byId = {}; for (const c of state.calls || []) byId[c.id] = c;
    const list = rank(state, sh, board, today);
    for (const c of state.calls || []) { const o = board.rows[c.id], s2 = c.scope === "oneqb" ? "oneqb" : sh, e = callEffect(c, s2, board, today), left = daysBetween(today, c.review), v = o ? o.b[s2] || 0 : 0;
      if (!o || !v) { out.push({ id: c.id, k: "gone", score: 5000, msg: "No longer traded. Remove the change" }); continue; }
      if (e.state === "landed") out.push({ id: c.id, k: "landed", score: 3000 + v / 10, msg: "The market caught up to you. Nothing left to adjust" });
      else if (left <= 0) out.push({ id: c.id, k: "due", score: 9000 + v / 10, msg: left <= -RULES.fadeDays ? "Your change has expired" : "Your change is fading out. Keep it?" });
      else if (left <= 3) out.push({ id: c.id, k: "due", score: 8000 + v / 10, msg: `Your change expires in ${left} day${left === 1 ? "" : "s"}` });
      else if (e.state === "against" && Math.abs(e.rel - 1) >= .08) out.push({ id: c.id, k: "against", score: 7000 + v / 10, msg: `Trades moved ${Math.round(Math.abs(e.rel - 1) * 100)}% the other way since your change` }); }
    for (const D of SHAPES) for (const [pos, d] of Object.entries((state.dials || {})[D] || {})) { const left = daysBetween(today, d.review); if (left <= 3) out.push({ id: `${D}:${pos}`, k: "due", dial: true, score: 9500, msg: left <= 0 ? "Position dial past review: fading out" : `Position dial due in ${left} day${left === 1 ? "" : "s"}` }); }
    for (const r of list) { if (r.r > 200 || r.o.pos === "PICK") continue;
      const e = (r.o.ev || {})[sh] || {}, w = r.base / 10, rv = reviewed[r.id];
      const quiet = !!rv && daysBetween(rv.day, today) < RULES.quietDays && Math.abs(r.base / (rv.b || r.base) - 1) < .1;
      if (quiet && !newsOf(r.o, today).some(x => x.day && x.day > rv.day)) continue;   // signed off, and nothing has changed since
      const why = newsOf(r.o, today).filter(x => !rv || !x.day || x.day > rv.day || quiet === false).map(x => [x.w, x.msg]);
      if (r.call) { if (why.length && !(rv && quiet)) out.push({ id: r.id, k: "look", score: w * (1 + 3 * why[0][0]), msg: why.map(x => x[1]).join(" · ") }); continue; }
      if (e.idx && e.n30 >= 10 && Math.abs(e.idx / r.base - 1) >= .18) why.push([Math.abs(e.idx / r.base - 1), `Trades alone say ${e.idx.toLocaleString("en-US")}`]);
      if (e.comps != null && e.compsN >= 8 && Math.abs(e.comps - 1) >= .15) why.push([Math.abs(e.comps - 1), `${e.compsN} recent trades paid ${Math.round(Math.abs(e.comps - 1) * 100)}% ${e.comps > 1 ? "more" : "less"}`]);
      if (e.trend != null && Math.abs(e.trend) >= .2) why.push([Math.abs(e.trend), `${e.trend > 0 ? "Up" : "Down"} ${Math.round(Math.abs(e.trend) * 100)}% in 30 days`]);
      if (e.exp && Math.abs(e.exp / r.base - 1) >= .4) why.push([Math.abs(e.exp / r.base - 1) / 3, `Experts say ${e.exp.toLocaleString("en-US")}`]);
      if (why.length) out.push({ id: r.id, k: "look", score: w * (1 + 3 * Math.max(...why.map(x => x[0])) + .5 * (why.length - 1)), msg: why.sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]).join(" · ") }); }
    const looks = out.filter(x => x.k === "look").sort((a, b) => b.score - a.score).slice(0, 20);
    return out.filter(x => x.k !== "look").sort((a, b) => b.score - a.score).concat(looks);
  }

  // ---------- grading: did the trade-built base move toward the call, after taking out the whole board's move?
  function grade(call, board, today, sh) {
    sh = sh || (call.scope === "oneqb" ? "oneqb" : "sf");
    const o = board.rows[call.id]; if (!o || !(o.b[sh] > 0) || !(call.from || {})[sh]) return null;
    const days = daysBetween(call.at, today), move = (relMove(call, sh, board) - 1) * Math.sign(call.f - 1);
    return { days, move: Math.round(move * 1000) / 1000, result: days < RULES.gradeDays ? "early" : move >= RULES.gradeMove ? "right" : move <= -RULES.gradeMove ? "wrong" : "flat" };
  }
  function scorecard(live, log, board, today) {
    const all = (live.calls || []).map(c => ({ by: c.by, g: grade(c, board, today) })).concat((log || []).map(x => ({ by: x.by, g: x.grade }))).filter(x => x.g && x.g.result !== "early"), g = all.map(x => x.g), by = {};
    for (const x of all) if (x.g.result !== "flat") { const t = by[BY[x.by] ? x.by : "own"] ||= [0, 0]; t[1]++; if (x.g.result === "right") t[0]++; }
    const n = k => g.filter(x => x.result === k).length, right = n("right"), wrong = n("wrong");
    return { graded: g.length, right, wrong, flat: n("flat"), hit: right + wrong ? right / (right + wrong) : null, median: median(g.map(x => x.move)), by };
  }

  // ---------- what the app downloads: only factors in force, the reason shown to users and any tier floors
  function publicFeed(live, board, today) {
    const out = { v: live.v || 0, at: live.at || null, asOf: today }, r3 = x => Math.round(x * 1e4) / 1e4;
    for (const sh of SHAPES) { const p = {}, pos = {}, D = (live.dials || {})[sh] || {};
      for (const [k, d] of Object.entries(D)) { const f = dialEffect(d, today); if (Math.abs(f - 1) >= .002) pos[k] = [r3(f), d.why]; }
      for (const c of live.calls || []) { const o = board.rows[c.id]; if (!o) continue; const e = callEffect(c, sh, board, today); if (Math.abs(e.f - 1) < .0002) continue;
        const total = clamp(e.f * dialEffect(D[o.pos], today), 1 - RULES.maxTotal, 1 + RULES.maxTotal); p[c.id] = [r3(total), c.why, c.at]; }
      const tiers = {}; for (const k of Object.keys((live.tiers || {})[sh] || {})) { const f = tierFloors(live, sh, k, board); if (f) tiers[k] = f.map(Math.round); }
      out[sh] = { p, pos, tiers }; }
    return out;
  }

  // the calls on the trade database's value rows ([asset, value, trend, trades, trades in 30 days, sparkline]): the value
  // becomes FFU's, and the trade-built number and the reason are added after it, so the page can tell the two apart
  const feedFactor = (feed, sh, id, pos) => { const b = feed && feed[sh]; return b ? (b.p || {})[id] || (b.pos || {})[pos] || null : null; };
  function withCalls(rows, sh, feed, posOf) {
    return rows.map(r => { const pick = /^K\d{4}-/.test(r[0]), id = pick ? r[0].slice(1) : r[0], c = feedFactor(feed, sh, id, pick ? "PICK" : posOf(id));
      return c ? [r[0], Math.round(r[1] * c[0]), r[2], r[3], r[4], r[5], r[1], c[1]] : r; });
  }

  return { DEFAULT_WHY, tierName, BY, newsOf, facts, options, noteFor, feedFactor, withCalls, RULES, BASIS, SHAPES, POS, DAY, clamp, median, isPick, isDay, dayOf, addDays, daysBetween, buildBoard, callEffect, dialEffect, relMove, rank, autoFloors, tierFloors, tierOf, factorForSpot, factorsForOrder, problems, queue, grade, scorecard, publicFeed };
});
