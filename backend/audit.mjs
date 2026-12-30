// Weekly audit (Dec 2, 2026): everything the engine flagged as an outlier in the last 7 days, and how its earlier
// calls turned out, in one report. Back end only: the owner gets a private link in the phone alert.
//   1. Self-check flags from the app (table ffu_flags): directions changed by trades, sales into a dip, buys after a
//      run, offers below recent trades, injured players priced at zero, our value far from the market.
//   2. Value and trade outliers from the nightly market signals (market-signals.json).
//   3. Grades of the engine's earlier calls (engine-outcomes.json): first moves, labels, checks, accept odds.
// Writes audit-latest.json / audit-latest.md and audits/<day>.json to the private store, and sends a short summary
// to the owner's phone (ntfy) with a private link: /api/app/report?d=<day>&t=<HMAC of the day> (api/_lib/app/report.js).
//
// What the review decides feeds back into the thresholds in src/signals.js, the age curves in src/engine-v1.html
// and the Index settings: the audit is how the model is maintained between calibrations.
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { SB_URL, dbOn, readJSON } from "./db.mjs";
import { getObj } from "./store.mjs";

const DIR = process.env.DATA_DIR || process.argv[2] || "data-branch";
const TOPIC = process.env.NTFY_TOPIC || "", APP_URL = process.env.APP_URL || "https://fantasyfootballuniverse.com/";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const DAY = 864e5, now = Date.now(), day = new Date(now).toISOString().slice(0, 10), since = new Date(now - 7 * DAY).toISOString().slice(0, 10);
const KIND = { direction: "Direction changed by trades", close: "Both paths nearly even", dip: "Selling after a value drop", run: "Buying after a value run",
  cheap: "Offer below recent trades", rich: "Paying above recent trades", injured: "Injured player priced at zero", value: "Our value far from the market" };

// ---- 1. flags from the app
let flags = [], flagErr = null;
if (dbOn) {
  try {
    for (let from = 0; from < 20000; from += 1000) {
      const h = { apikey: KEY, Range: `${from}-${from + 999}`, "Range-Unit": "items" }; if (!KEY.startsWith("sb_secret_")) h.Authorization = `Bearer ${KEY}`;
      const r = await fetch(`${SB_URL}/rest/v1/ffu_flags?select=day,lid,k,pid,shape,league_type,team,x&day=gte.${since}&order=day.desc`, { headers: h });
      if (!r.ok) throw new Error(`ffu_flags ${r.status}: ${(await r.text()).slice(0, 160)}`);
      const all = await r.json(), raw = all.length, page = all.filter(f => !f.k.startsWith("rec-") && f.k !== "label");   // first moves and labels are graded, not flags
      flags.push(...page); if (raw < 1000) break;
    }
  } catch (e) { flagErr = e.message; console.log("flags unavailable:", e.message); }
}
const sig = readJSON(DIR, "market-signals.json", null), O = sig && sig.outliers || null;
const G = readJSON(DIR, "engine-outcomes.json", null);
const names = {}; for (const list of Object.values(O || {})) if (Array.isArray(list)) for (const r of list) if (r && r.id) names[r.id] = r.name;
const byKind = {}; for (const f of flags) (byKind[f.k] ||= []).push(f);
const leagues = new Set(flags.map(f => f.lid));
// players flagged in more than one league are the strongest signal that a value or label needs a look
const byPlayer = {}; for (const f of flags) if (f.pid) { const p = byPlayer[f.pid] ||= { pid: f.pid, n: 0, kinds: {}, leagues: new Set() }; p.n++; p.kinds[f.k] = (p.kinds[f.k] || 0) + 1; p.leagues.add(f.lid); }
const repeat = Object.values(byPlayer).filter(p => p.leagues.size >= 2).sort((a, b) => b.n - a.n).slice(0, 20)
  .map(p => ({ pid: p.pid, name: names[p.pid] || null, flags: p.n, leagues: p.leagues.size, kinds: p.kinds }));
const dirs = (byKind.direction || []).map(f => `${(f.x || {}).from || "?"}→${(f.x || {}).to || "?"}`), dirCount = {}; for (const d of dirs) dirCount[d] = (dirCount[d] || 0) + 1;

const report = {
  day, since, built: now,
  flags: { total: flags.length, leagues: leagues.size, error: flagErr, byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, v.length])), directionChanges: dirCount, repeatPlayers: repeat,
    recent: flags.slice(0, 60).map(f => ({ day: f.day, lid: f.lid, k: f.k, pid: f.pid || null, name: names[f.pid] || null, x: f.x, team: f.team })) },
  market: O, signalsBuilt: sig ? sig.built : null, outcomes: G,
  questions: []
};
// the review questions this week's numbers raise (the decisions go back into the model)
const q = report.questions, fk = report.flags.byKind;
if ((fk.direction || 0) >= 3) q.push(`Trades overturned the odds-only direction ${fk.direction} times (${Object.entries(dirCount).map(([k, v]) => `${k} ${v}`).join(", ")}). If one change dominates, move that classify threshold.`);
if ((fk.cheap || 0) + (fk.rich || 0) >= 3) q.push(`${(fk.cheap || 0) + (fk.rich || 0)} offers were off recent trade prices. Check whether the app's values lag the Index for those players.`);
if ((fk.dip || 0) >= 3) q.push(`${fk.dip} suggested sales came right after a value drop. Consider holding falling veterans out of the sell search for middle teams.`);
if (repeat.length) q.push(`Flagged in several leagues: ${repeat.slice(0, 5).map(p => p.name || p.pid).join(", ")}. Their values or labels likely need a look.`);
if (O && O.valueVsMarket.length >= 10) q.push(`${O.valueVsMarket.length} players are 30%+ apart between the Index and the market. Spot-check the top five against recent trades.`);
if (O && O.lopsidedTrades.count >= 20) q.push(`${O.lopsidedTrades.count} trades in the last week had a 50–75% gap at Index prices. Look for accounts to add to the exclusion rules.`);
if (G) for (const s of G.suggestions || []) q.push(s);
// the Rankings Desk's weekly review (backend/ranks.mjs counts it every night)
let desk = null; if (dbOn) { try { const b = await getObj("rankings/status.json"); desk = b ? JSON.parse(b.toString("utf8")) : null; } catch (e) { console.log("rankings status unavailable:", e.message); } }
if (desk) { const old = desk.at ? Math.floor((now - Date.parse(desk.at)) / DAY) : null;
  q.unshift(`Rankings review: ${desk.due} call${desk.due === 1 ? "" : "s"} due, ${desk.against} moved against you, ${desk.look} player${desk.look === 1 ? "" : "s"} to look at${old == null ? "; nothing published yet" : `; last published ${old} day${old === 1 ? "" : "s"} ago`}. Open /admin.`); }
const calib = readJSON(DIR, "calibration.json", null);
if (calib) { if (calib.problems.length) q.unshift(`VALUES NEED ATTENTION: ${calib.problems.join("; ")}.`); else q.push(`Values check passed on ${calib.trades.toLocaleString("en-US")} recent trades: the side sending more pieces shows a ${Math.round(calib.edge * 100)}% edge (0 is perfect).`); }
const use = readJSON(DIR, "store-usage.json", null); if (use && use.mb > 750) q.unshift(`Storage is at ${use.mb} MB of ${use.limit}. Largest: ${Object.entries(use.by).slice(0, 2).map(([k, v]) => `${k} ${v} MB`).join(", ")}.`);
if (!q.length) q.push("Nothing stands out this week.");

// ---- markdown version (readable in the app and in the store)
const pctS = x => x == null ? "–" : `${x >= 0 ? "+" : "−"}${Math.abs(Math.round(x * 100))}%`;
const tbl = (rows, cols) => rows.length ? [`| ${cols.map(c => c[0]).join(" | ")} |`, `|${cols.map(() => "---").join("|")}|`, ...rows.map(r => `| ${cols.map(c => c[1](r)).join(" | ")} |`)].join("\n") : "_None._";
const md = [`# FFU weekly audit, ${since} to ${day}`, "",
  "## Questions for the review", ...q.map(x => `- ${x}`), "",
  `## Self-check flags (${flags.length} in ${leagues.size} leagues)`, flagErr ? `_Flag log unavailable: ${flagErr}_` : "",
  tbl(Object.entries(fk).sort((a, b) => b[1] - a[1]), [["Check", r => KIND[r[0]] || r[0]], ["Count", r => r[1]]]), "",
  "### Players flagged in more than one league", tbl(repeat, [["Player", r => r.name || r.pid], ["Flags", r => r.flags], ["Leagues", r => r.leagues], ["Checks", r => Object.entries(r.kinds).map(([k, v]) => `${KIND[k] || k} ${v}`).join(", ")]]), "",
  ...(G ? [
    `## How earlier calls turned out (${G.logRows} logged, ${G.historyDays} days of Index history)`,
    G.historyDays < 30 ? "_Grading starts once calls are 30 days old; until then this shows what's been logged._" : "",
    tbl([["Buys suggested", G.recs.buy], ["Sales suggested", G.recs.sell], ["Direction changed by trades", G.recs.directionChanged], ["Odds and trades agreed", G.recs.directionKept]],
      [["First moves", r => r[0]], ["Shown", r => r[1].n], ["Made", r => r[1].made], ["Moved elsewhere", r => r[1].elsewhere], ["Edge 30d", r => r[1].edge[30].graded ? `${pctS(r[1].edge[30].median)} (${r[1].edge[30].graded})` : "–"], ["Edge 90d", r => r[1].edge[90].graded ? `${pctS(r[1].edge[90].median)} (${r[1].edge[90].graded})` : "–"]]), "",
    tbl(Object.entries(G.labels).concat(Object.entries(G.checks)), [["Call", r => ({ up: "Sell high", down: "Dipped · hold", mixed: "Mixed market", steady: "Aging starter", dip: "Check: selling after a drop", run: "Check: buying after a run" })[r[0]] || r[0]], ["Calls", r => r[1].calls], ["Graded", r => r[1].graded], ["Right", r => r[1].hitRate == null ? "–" : `${Math.round(r[1].hitRate * 100)}%`], ["Median 30d move", r => pctS(r[1].medianMove30)]]), "",
    tbl(G.accept, [["Accept odds", r => r.range], ["Shown", r => r.n], ["Made", r => r.made], ["Made rate", r => `${Math.round(r.rate * 100)}%`]]), ""
  ] : []),
  ...(O ? [
    "## Our value vs the market (30%+ apart, Superflex)", tbl(O.valueVsMarket, [["Player", r => r.name], ["Pos", r => r.pos], ["Index", r => r.idx], ["vs market", r => pctS(r.vsMkt)]]), "",
    "## Our value vs the experts (40%+ apart)", tbl(O.valueVsExperts, [["Player", r => r.name], ["Pos", r => r.pos], ["Index", r => r.idx], ["vs experts", r => pctS(r.vsExperts)]]), "",
    "## Biggest 30-day moves", tbl(O.risers.concat(O.fallers), [["Player", r => r.name], ["Pos", r => r.pos], ["Index", r => r.idx], ["Index 30d", r => pctS(r.idxTrend)], ["Market 30d", r => pctS(r.mkTrend)]]), "",
    "## Recent trades disagree with our value (4+ trades, 20%+ off)", tbl(O.compsDisagree, [["Player", r => r.name], ["Pos", r => r.pos], ["Index", r => r.idx], ["Trades paid", r => `${Math.round(r.comps * 100)}%`], ["Trades", r => r.trades]]), "",
    `## Big-gap trades that passed cleaning (last 7 days): ${O.lopsidedTrades.count}`, tbl(O.lopsidedTrades.top, [["Gap", r => `${Math.round(r.gap * 100)}%`], ["League", r => r.lid], ["Side A", r => r.a.join(" + ")], ["Side B", r => r.b.join(" + ")]])
  ] : ["_No market signals yet._"])].join("\n");

fs.mkdirSync(path.join(DIR, "audits"), { recursive: true });
report.md = md;
fs.writeFileSync(path.join(DIR, "audit-latest.json"), JSON.stringify(report));
fs.writeFileSync(path.join(DIR, "audit-latest.md"), md);
fs.writeFileSync(path.join(DIR, "audits", `${day}.json`), JSON.stringify(report));
console.log(md.slice(0, 3000));

// ---- the owner's phone: a short summary and a link to the full report
if (TOPIC) {
  const head = `${flags.length} flag${flags.length === 1 ? "" : "s"} in ${leagues.size} league${leagues.size === 1 ? "" : "s"}` + (O ? ` · ${O.valueVsMarket.length} value gaps · ${O.compsDisagree.length} comps outliers` : "");
  const body = `${head}\n${q.slice(0, 3).map(x => "• " + x).join("\n")}`.slice(0, 3500);
  try {
    const tok = crypto.createHmac("sha256", process.env.AUDIT_SECRET || KEY).update("ffu-audit:" + day).digest("hex").slice(0, 40);
    const link = `${APP_URL.replace(/\/$/, "")}/api/app/report?d=${day}&t=${tok}`;
    const r = await fetch("https://ntfy.sh/", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic: TOPIC, title: "FFU weekly audit", message: body, priority: 3, tags: ["mag"], click: link,
        actions: [{ action: "view", label: "Open the report", url: link }, { action: "view", label: "Rankings Desk", url: `${APP_URL.replace(/\/$/, "")}/admin` }, { action: "view", label: "Excluded accounts", url: link.replace("/api/app/report?", "/api/app/report?k=excluded&") }] }) });
    console.log("ntfy:", r.status);
  } catch (e) { console.log("ntfy failed:", e.message); }
}
