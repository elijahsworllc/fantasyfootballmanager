// The next rookie class for Off Season (src/rookies.js): who's in it, this season's college numbers, how each prospect
// compares with every FBS player at his position, and recent headlines about him.
//   node backend/rookies.mjs [out.json]      reads backend/rookies-board.json, writes rookies-<year>.json
// The order blends where the scouting market has a prospect (the board file, checked by hand) with his production.
// The board file is the part to edit when a player declares, goes back to school or moves; the numbers refresh by themselves.
import { readFileSync, writeFileSync } from "node:fs";
const B = JSON.parse(readFileSync(new URL("./rookies-board.json", import.meta.url), "utf8")), SEASON = B.year - 1;
const OUT = process.argv[2] || new URL(`../rookies-${B.year}.json`, import.meta.url), API = "https://site.api.espn.com/apis";
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(u, n = 0) { try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return await r.json(); } catch (e) { if (n > 2) { console.log("skipped", u, e.message); return null; } await sleep(800 * (n + 1)); return get(u, n + 1); } }
async function pool(list, k, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: k }, async () => { while (i < list.length) { const j = i++; out[j] = await fn(list[j], j); } })); return out; }

/* ---------- every FBS passer, runner and receiver this season ---------- */
const P = new Map();
for (const [cat, sort] of [["passing", "passingYards"], ["rushing", "rushingYards"], ["receiving", "receivingYards"]])
  for (let page = 1, pages = 1; page <= pages; page++) {
    const d = await get(`${API}/common/v3/sports/football/college-football/statistics/byathlete?season=${SEASON}&seasontype=2&limit=250&page=${page}&category=offense%3A${cat}&sort=${cat}.${sort}%3Adesc`);
    if (!d) throw new Error("no season stats: nothing written"); pages = d.pagination.pages;
    const names = Object.fromEntries(d.categories.map(c => [c.name, c.names]));
    for (const a of d.athletes) { const s = {}; for (const c of a.categories) (names[c.name] || []).forEach((n, i) => { s[`${c.name}.${n}`] = c.values[i]; });
      const t = (a.athlete.teams || [])[0] || {}; const q = P.get(a.athlete.id) || { id: a.athlete.id, n: a.athlete.displayName, pos: (a.athlete.position || {}).abbreviation, tid: t.id, school: t.nickname, s: {} }; Object.assign(q.s, Object.fromEntries(Object.entries(s).filter(([, v]) => v != null))); P.set(q.id, q); }
  }
const all = [...P.values()], v = (p, k) => p.s[k] || 0, gp = p => Math.max(1, v(p, "general.gamesPlayed"));
const team = {}; for (const p of all) team[p.tid] = (team[p.tid] || 0) + v(p, "passing.passingYards");

/* ---------- how a player compares with his position ---------- */
const R = "receiving.", U = "rushing.", A = "passing.", div = (a, b) => b ? a / b : 0;
const M = {   // label, weight, value, how it's written, lower is better
  QB: [["Yards per attempt", .28, p => v(p, A + "yardsPerPassAttempt"), 1], ["Passing yards a game", .16, p => v(p, A + "passingYards") / gp(p), 0], ["Completion rate", .12, p => v(p, A + "completionPct"), "%"], ["Touchdowns per interception", .18, p => div(v(p, A + "passingTouchdowns"), Math.max(1, v(p, A + "interceptions"))), 1], ["Rushing yards a game", .16, p => v(p, U + "rushingYards") / gp(p), 0], ["Sack rate", .1, p => 100 * div(v(p, A + "sacks"), v(p, A + "sacks") + v(p, A + "passingAttempts")), "%", 1]],
  RB: [["Rushing yards a game", .32, p => v(p, U + "rushingYards") / gp(p), 0], ["Yards per carry", .22, p => v(p, U + "yardsPerRushAttempt"), 1], ["Receiving yards a game", .22, p => v(p, R + "receivingYards") / gp(p), 0], ["Touchdowns a game", .14, p => (v(p, U + "rushingTouchdowns") + v(p, R + "receivingTouchdowns")) / gp(p), 1], ["First down rate", .1, p => 100 * div(v(p, U + "rushingFirstDowns"), v(p, U + "rushingAttempts")), "%"]],
  WR: [["Share of team receiving yards", .32, p => 100 * div(v(p, R + "receivingYards"), team[p.tid]), "%"], ["Receiving yards a game", .28, p => v(p, R + "receivingYards") / gp(p), 0], ["Yards per catch", .14, p => v(p, R + "yardsPerReception"), 1], ["Yards after catch per catch", .12, p => div(v(p, R + "receivingYardsAfterCatch"), v(p, R + "receptions")), 1], ["Touchdowns a game", .14, p => v(p, R + "receivingTouchdowns") / gp(p), 1]] };
M.TE = M.WR;
const enough = { QB: p => v(p, A + "passingAttempts") >= 150, RB: p => v(p, U + "rushingAttempts") >= 80, WR: p => v(p, R + "receptions") >= 20, TE: p => v(p, R + "receptions") >= 15 };
const base = {}; for (const pos in M) { const g = all.filter(p => p.pos === pos && enough[pos](p)); base[pos] = M[pos].map(([, , f]) => g.map(f).sort((a, b) => a - b)); console.log(pos, g.length, "qualified"); }
const pctl = (arr, x) => { let n = 0; for (const y of arr) if (y < x) n++; return Math.round(99 * n / Math.max(1, arr.length - 1)); };
function rate(p, pos) { if (!M[pos] || !enough[pos](p)) return null;
  const m = M[pos].map(([l, w, f, k, low], i) => { const x = f(p), q = Math.min(99, pctl(base[pos][i], x)); return { l, w, x: +x.toFixed(k === 0 ? 0 : 1), u: k === "%" ? "%" : "", q: low ? 99 - q : q }; });
  return { score: m.reduce((s, z) => s + z.w * z.q, 0), m: m.map(({ w, ...z }) => z) }; }

/* ---------- the class ---------- */
const byName = new Map(all.map(p => [p.n + "|" + p.pos, p])), roster = new Map();
const need = new Set(); const L = B.p.map(([n, pos, school, sf, st]) => { const p = byName.get(n + "|" + pos); if (p) need.add(p.tid); return { n, pos, school: school || (p && p.school) || "", sf, st, p }; });
// strong producers the boards don't have yet: third-year players and up, added at the back
const extra = all.filter(p => M[p.pos] && !L.some(z => z.p === p)).map(p => ({ p, r: rate(p, p.pos) })).filter(z => z.r && z.r.score >= 74).sort((a, b) => b.r.score - a.r.score).slice(0, 60);
for (const z of extra) need.add(z.p.tid);
const tms = await get(`${API}/site/v2/sports/football/college-football/teams?limit=1000`);
for (const z of L) if (!z.p) { const t = tms && tms.sports[0].leagues[0].teams.map(x => x.team).find(t => t.location === z.school); if (t) { z.tid = t.id; need.add(t.id); } }
await pool([...need], 6, async id => { const d = await get(`${API}/site/v2/sports/football/college-football/teams/${id}/roster`); for (const g of (d && d.athletes) || []) for (const a of g.items) roster.set(a.id, a); });
for (const z of L) if (!z.p) { const a = [...roster.values()].find(a => a.fullName === z.n && a.college && a.college.id === z.tid); if (a) z.p = { id: a.id, n: z.n, pos: z.pos, tid: z.tid, school: z.school, s: {} }; else console.log("not found:", z.n); }
const yr = a => ((a || {}).experience || {}).years || 0;
for (const z of extra) if (L.length < B.p.length + 30 && yr(roster.get(z.p.id)) >= 3) L.push({ n: z.p.n, pos: z.p.pos, school: z.p.school, sf: null, st: null, p: z.p });

const mk = r => 100 * Math.exp(-(r - 1) / 26);
// what he has decided, read from headlines about him (newest first); the board file's own entry wins
const IN = /\bdeclar|enter(s|ing)?\b.{0,20}\bdraft|forgo/i, BACK = /\breturn(s|ing)?\b.{0,60}\b(20\d\d|next season)|\bre-signs?\b|\bto return to\b|\breturning (QB|RB|WR|TE)\b/i, MAYBE = /weigh|could|if he|mull/i;
const said = news => { for (const x of news) { if (MAYBE.test(x.headline)) continue; if (BACK.test(x.headline)) return "back"; if (IN.test(x.headline)) return "in"; } return null; };
const cutoff = Date.now() - 45 * 864e5;
const out = await pool(L, 5, async z => { if (!z.p) return null;
  const a = roster.get(z.p.id) || {}, r = rate(z.p, z.pos), o = await get(`${API}/common/v3/sports/football/college-football/athletes/${z.p.id}/overview`), s = o && o.statistics;
  const last = z.n.replace(/\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, "").split(" ").pop();
  const about = ((o && o.news) || []).filter(x => x.headline && x.links && x.links.web && x.published && new Date(x.published) > cutoff && x.headline.includes(last)).sort((a, b) => new Date(b.published) - new Date(a.published));
  const st = z.st || said(about), news = about.filter(x => !/\bTDs?\b|touchdown|end zone|highlights|\bdart\b|pylon|breaks (loose|free)|punches|pay dirt|goal line|hauls in|gives .+ (a|the) lead|\bconnects?\b|sets up|\bTDeo\b|calls his own number|ties? (the|it|up)|tie game|takes it|scores? |-yard|one-handed|\bruns? (it )?in\b|rumbles|finds /i.test(x.headline)).slice(0, 4)   // stories, not single-play clips
    .map(x => ({ h: x.headline, t: x.published, u: x.links.web.href.replace(/^http:/, "https:"), d: (x.description || "").slice(0, 220) }));
  const grade = z.sf == null ? 8 + .1 * r.score : .78 * mk(z.sf) + .22 * (r ? r.score : 45);
  return { id: z.p.id, n: z.n, pos: z.pos, school: z.school, tid: z.p.tid, st, mkt: z.sf, g: +grade.toFixed(1), prod: r ? Math.round(r.score) : null, m: r ? r.m : null, gp: v(z.p, "general.gamesPlayed") || null,
    cls: ((a.experience || {}).displayValue) || null, ht: a.displayHeight || null, wt: a.weight || null, img: a.headshot ? a.headshot.href : null,
    yrs: s && s.splits ? { l: s.labels, c: (s.categories || []).map(c => [c.displayName, c.count]), s: s.splits.slice(0, 5).map(x => [x.displayName, x.stats]) } : null, news }; });
const seen = out.filter(Boolean), back = seen.filter(p => p.st === "back" && p.mkt != null).sort((a, b) => a.mkt - b.mkt).map(p => ({ n: p.n, pos: p.pos, school: p.school }));
let more = 0; const list = seen.filter(p => p.st !== "back" && (p.mkt != null || ++more <= 10)).sort((a, b) => b.g - a.g);
// 1QB drafts: a passer is worth far less, so the same grades re-sorted with quarterbacks marked down
list.forEach((p, i) => { p.sf = i + 1; }); list.slice().sort((a, b) => b.g * (b.pos === "QB" ? .68 : 1) - a.g * (a.pos === "QB" ? .68 : 1)).forEach((p, i) => { p.q1 = i + 1; });
if (list.length < B.p.length * .8) throw new Error(`only ${list.length} prospects read: nothing written`);
writeFileSync(OUT, JSON.stringify({ year: B.year, built: new Date().toISOString(), asOf: B.asOf, events: B.events, back, p: list }));
console.log(list.length, "prospects;", list.filter(p => p.news.length).length, "with news");
