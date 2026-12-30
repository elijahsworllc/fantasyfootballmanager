// Trade database check: node tools/tradedb.js <shots dir>
// Builds a fake store (players, leagues, ~1,500 trades over 90 days, an FFU Index and its history), runs
// backend/tradedb.mjs on it, serves the files through a mocked /api/app/tradedb, and drives trade-database.html on a
// desktop and a phone: opening list, search with the market card, a second "traded for" box, filters, sorting,
// Match my league (mocked Sleeper), and a shareable URL. Fails on any page error.
const fs = require("fs"), path = require("path"), zlib = require("zlib"), { execFileSync } = require("child_process");
const { chromium } = require("/opt/npm-tools/node_modules/playwright");
const { serveLocal } = require("./mock.js");
const { shardOf } = require("../api/_lib/app/tradedb.js");
const OUT = process.argv[2] || "/tmp/shots", DIR = "/tmp/tdb-fixture";
fs.mkdirSync(OUT, { recursive: true }); fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(path.join(DIR, "index-history"), { recursive: true });

// ---- fixture
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const NAMES = [["Puka Nacua","WR","LAR",25],["Ja'Marr Chase","WR","CIN",26],["Bijan Robinson","RB","ATL",24],["Jahmyr Gibbs","RB","DET",24],["Malik Nabers","WR","NYG",23],["Ashton Jeanty","RB","LV",22],
  ["Brock Bowers","TE","LV",24],["Jayden Daniels","QB","WAS",26],["Drake Maye","QB","NE",24],["Chase Brown","RB","CIN",26],["Garrett Wilson","WR","NYJ",26],["Luther Burden III","WR","CHI",22],
  ["Tetairoa McMillan","WR","CAR",23],["Omarion Hampton","RB","LAC",23],["Josh Allen","QB","BUF",30],["Amon-Ra St. Brown","WR","DET",27],["Justin Jefferson","WR","MIN",27],["Trey McBride","TE","ARI",27],
  ["Rome Odunze","WR","CHI",24],["Jaxon Smith-Njigba","WR","SEA",24],["Bucky Irving","RB","TB",23],["Tucker Kraft","TE","GB",25],["Bo Nix","QB","DEN",26],["Ladd McConkey","WR","LAC",24]];
const ids = NAMES.map((_, i) => String(4000 + i)), NOW = Date.now(), D = 864e5;
const leagues = {}; for (let i = 0; i < 60; i++) leagues["L" + i] = { type: i % 5 === 0 ? 0 : i % 7 === 0 ? 1 : 2, teams: [10, 12, 12, 12, 14, 8][i % 6], qbs: i % 3 ? 2 : 1, ppr: [1, 1, 0.5, 0][i % 4], tep: [0, 0.5, 0, 1.5, 0][i % 5], st: [9, 10, 11][i % 3] };
const ranks = {}; for (const l in leagues) { ranks[l] = {}; for (let r = 1; r <= 12; r++) ranks[l][r] = +((r - 1) / 11).toFixed(3); }
const trades = [];
for (let i = 0; i < 1500; i++) {
  const lid = "L" + (i % 60), a = ids[Math.floor(rnd() * ids.length)]; let b = ids[Math.floor(rnd() * ids.length)]; if (a === b) continue;
  const adds = { [a]: 2, [b]: 1 }; if (rnd() < .3) { const c = ids[Math.floor(rnd() * ids.length)]; if (c !== a && c !== b) adds[c] = 2; }
  const picks = rnd() < .35 ? [{ season: 2027, round: 1 + Math.floor(rnd() * 2), orig: 1 + Math.floor(rnd() * 12), to: 1, from: 2 }] : [];
  trades.push({ lid, id: "t" + i, type: "trade", ts: NOW - rnd() * 90 * D, rids: [1, 2], adds, picks });
}
fs.writeFileSync(path.join(DIR, "trades-db.json"), JSON.stringify({ season: 2026, leagues, trades, owners: {}, ranks }));
const base = id => 9000 - ids.indexOf(id) * 300, idx = { sf: {}, oneqb: {} };
for (const id of ids) { const qb = NAMES[ids.indexOf(id)][1] === "QB"; idx.sf[id] = [Math.round(base(id) * (qb ? 1.15 : 1)), 40, ((ids.indexOf(id) % 7) - 3) / 25]; idx.oneqb[id] = [Math.round(base(id) * (qb ? .6 : .95)), 30, ((ids.indexOf(id) % 5) - 2) / 30]; }
idx.sf["2027-1"] = [3600, 99, 0]; idx.oneqb["2027-1"] = [3300, 99, 0]; idx.sf["2027-2"] = [1500, 60, 0]; idx.oneqb["2027-2"] = [1300, 60, 0];
idx.built = NOW; idx.formatOffsets = { sf: { QB: 1.27, RB: 1, WR: 1, TE: 1, PK: 1 }, tep: { QB: 1, RB: 1, WR: 1, TE: 1.11, PK: 1 }, teams: { QB: 1, RB: 1, WR: 1, TE: 1, PK: 0.98 }, pass6: { QB: 1.02, RB: 1, WR: 1, TE: 1, PK: 1 } };
fs.writeFileSync(path.join(DIR, "ffu-index.json"), JSON.stringify(idx));
for (let k = 0; k <= 92; k += 2) { const s = { sf: {}, oneqb: {} }, d = new Date(NOW - k * D).toISOString().slice(0, 10);
  for (const sh of ["sf", "oneqb"]) for (const [key, r] of Object.entries(idx[sh])) s[sh][key] = Math.round(r[0] * (1 - r[2] * k / 30)); fs.writeFileSync(path.join(DIR, "index-history", d + ".json"), JSON.stringify(s)); }
fs.writeFileSync(path.join(DIR, "dp.json"), JSON.stringify({ players: Object.fromEntries(ids.map((id, i) => [id, [0, 0, 0, 0, 0, NAMES[i][1], NAMES[i][0], NAMES[i][3]]])) }));
// the calibrated values the page really reads (backend/calibrate.mjs), with two of each kind the page must cope with:
// a retired player (in one old trade, no price) and a defender (traded, no price)
{ const cal = { built: NOW, day: "2026-12-27", offsets: idx.formatOffsets, align: { sf: { top24: 1 } } }; for (const sh of ["sf", "oneqb"]) cal[sh] = Object.fromEntries(Object.entries(idx[sh]).map(([k, r]) => [k, [...r.slice(0, 3), 40]]));
  fs.writeFileSync(path.join(DIR, "ffu-cal.json"), JSON.stringify(cal)); fs.cpSync(path.join(DIR, "index-history"), path.join(DIR, "ffu-history"), { recursive: true });
  const dpf = JSON.parse(fs.readFileSync(path.join(DIR, "dp.json"), "utf8")); fs.mkdirSync(path.join(DIR, "tradedb"), { recursive: true });
  fs.writeFileSync(path.join(DIR, "tradedb/names.json"), JSON.stringify({ built: NOW, p: { ...Object.fromEntries(Object.entries(dpf.players).map(([k, e]) => [k, [e[6], e[5], null, e[7]]])), 77: ["Ben Oldtimer", "QB", null, 44], 88: ["Edge Rusher", "DL", "KC", 25] } }));
  const tdb = JSON.parse(fs.readFileSync(path.join(DIR, "trades-db.json"), "utf8")); tdb.trades.push({ lid: "L1", id: "old1", type: "trade", ts: NOW - 60 * D, rids: [1, 2], adds: { 77: 2, 4001: 2, 4003: 1 }, picks: [] }); for (let i = 0; i < 8; i++) tdb.trades.push({ lid: "L1", id: "idp" + i, type: "trade", ts: NOW - (3 + i) * D, rids: [1, 2], adds: { 88: 2, [4005 + i]: 1 }, picks: [] });
  fs.writeFileSync(path.join(DIR, "trades-db.json"), JSON.stringify(tdb)); }
console.log(execFileSync("node", [path.join(__dirname, "../backend/tradedb.mjs"), DIR]).toString().trim());
{ const m = JSON.parse(fs.readFileSync(path.join(DIR, "tradedb/meta.json"), "utf8")), v = JSON.parse(fs.readFileSync(path.join(DIR, "tradedb/values.json"), "utf8")), c = JSON.parse(fs.readFileSync(path.join(DIR, "calibration.json"), "utf8"));
  const bad = []; if (!m.gone.includes("77") || m.gone.includes("88")) bad.push("retired list " + m.gone); if (v.sf.some(r => r[0] === "77" || r[0] === "88")) bad.push("unpriced player in Values"); if (!(c.trades > 50) || !Array.isArray(c.problems)) bad.push("fairness check " + JSON.stringify(c)); if (!m.names["77"]) bad.push("name lost inside trades");
  const old = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, "tradedb/s", String(shardOf("4001")).padStart(2, "0") + ".json.gz"))).toString()).t.find(r => r[7].concat(r[8]).includes("77")), idp = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, "tradedb/s", String(shardOf("88")).padStart(2, "0") + ".json.gz"))).toString()).t.find(r => r[7].concat(r[8]).includes("88"));
  if (!old || !(old[11] > 0)) bad.push("throw-in broke a trade's value"); if (!idp || idp[11] != null && idp[12] != null) bad.push("defender trade got a value");
  console.log("calibrated feed:", bad.length ? "FAILED " + bad.join("; ") : "ok", JSON.stringify(c.problems)); if (bad.length) process.exitCode = 1; }
// team names in meta (dp has no team): add them so the search list shows teams
const meta = JSON.parse(fs.readFileSync(path.join(DIR, "tradedb/meta.json"), "utf8")); ids.forEach((id, i) => { if (meta.names[id]) meta.names[id][2] = NAMES[i][2]; });
const values = JSON.parse(fs.readFileSync(path.join(DIR, "tradedb/values.json"), "utf8"));
{ const { withCalls } = require("../rankings-math.js"), feed = { sf: { p: { 4000: [1.2, "Target share is up", ""] }, pos: {} } }; values.sf = withCalls(values.sf, "sf", feed, () => null); }   // Puka Nacua: FFU call +20%
const shard = a => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, "tradedb/s", String(shardOf(a)).padStart(2, "0") + ".json.gz"))).toString());
function api(url) {
  if (new URL(url).searchParams.get("f") === "values") return values;
  const a = new URL(url).searchParams.get("a"); if (!a) return meta;
  const s = shard(a), e = s.a[a]; return { built: s.built, a, s: e ? e.s : null, t: e ? e.t.map(i => s.t[i]) : [] };
}
const slp = url => { const p = new URL(url).pathname;
  if (p.endsWith("/user/jahswor")) return { user_id: "u1", username: "jahswor" };
  if (p.endsWith("/state/nfl")) return { season: "2026", league_season: "2026", week: 14 };
  if (/\/user\/u1\/leagues\/nfl\//.test(p)) return [{ league_id: "x1", name: "Galaxy Dynasty", total_rosters: 12, roster_positions: ["QB", "RB", "WR", "SUPER_FLEX", "BN"], scoring_settings: { rec: 1, bonus_rec_te: 0.5 }, settings: { type: 2 } },
    { league_id: "x2", name: "Work Redraft", total_rosters: 10, roster_positions: ["QB", "RB", "WR", "BN"], scoring_settings: { rec: 0.5 }, settings: { type: 0 } }];
  return null; };

async function run(browser, W, H, tag) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 600 ? 2 : 1 });
  const page = await ctx.newPage(), errs = [];
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  page.on("pageerror", e => errs.push("pageerror: " + e.message));
  await ctx.route("**/*", async r => { const url = r.request().url();
    if (url.includes("/api/app/tradedb")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(api(url)) });
    if (url.includes("api.sleeper.app")) { const d = slp(url); return r.fulfill({ status: d ? 200 : 404, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(d) }); }
    if (url.startsWith("http://localhost")) return serveLocal(r);
    return r.abort(); });
  await page.goto("http://localhost:8765/trade-database.html");
  await page.waitForSelector(".trade .as b", { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/${tag}-1-open.png`, fullPage: W < 600 });
  await page.waitForTimeout(500); await page.evaluate(() => document.querySelector(".list .trade").scrollIntoView()); await page.screenshot({ path: `${OUT}/${tag}-1b-trades.png` });
  await page.click(".list .trade .bdb"); await page.waitForSelector(".list .trade .bd");
  console.log(tag, "breakdown:", await page.evaluate(() => [...document.querySelectorAll(".list .trade .bd .bdr")].map(r => r.innerText.replace(/\s+/g, " ").trim()).join(" | ") + " || " + [...document.querySelectorAll(".list .trade .bd .pill2")].map(x => x.textContent).join(", ") + " chart=" + !!document.querySelector(".list .trade .bd svg")));
  await page.waitForTimeout(400); await page.evaluate(() => document.querySelector(".list .trade").scrollIntoView()); await page.screenshot({ path: `${OUT}/${tag}-1c-breakdown.png` });
  await page.click(".list .trade [data-bdbar]"); console.log(tag, "bar toggles:", await page.evaluate(() => !document.querySelector(".list .trade .bd")));
  await page.click(".list .trade [data-check]"); await page.waitForSelector(".verdict .big");
  console.log(tag, "card Check →", await page.evaluate(() => document.querySelectorAll(".tci").length + " items, " + document.querySelector(".verdict .big").textContent));
  await page.waitForTimeout(400); await page.evaluate(() => document.querySelector(".verdict .bd").scrollIntoView()); await page.screenshot({ path: `${OUT}/${tag}-1d-check-bd.png` });
  await page.click('[data-go-tab="trades"]'); await page.waitForSelector(".trade .tside");
  const open = await page.evaluate(() => ({ title: document.querySelector(".lh h2").textContent, rows: document.querySelectorAll(".trade").length, most: document.querySelectorAll(".side .row").length }));
  console.log(tag, "opening list:", JSON.stringify(open));
  await page.fill("#qP", "puka"); await page.waitForSelector("#dropP li"); await page.keyboard.press("Enter");
  await page.waitForSelector(".mc .nm"); await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${tag}-2-puka.png` }); if (W < 600) { await page.evaluate(() => document.querySelector(".list").scrollIntoView()); await page.screenshot({ path: `${OUT}/${tag}-2b-list.png` }); }
  const card = await page.evaluate(() => ({ name: document.querySelector(".mc .nm").textContent, val: document.querySelector(".mc .val b").textContent, facts: [...document.querySelectorAll(".mc .fact")].map(f => f.textContent.trim()).join(" | "), title: document.querySelector(".lh h2").textContent, url: location.search,
    allHavePuka: [...document.querySelectorAll(".trade")].every(t => t.querySelector(".tside").textContent.includes("Puka Nacua")) }));
  console.log(tag, "search:", JSON.stringify(card));
  await page.fill("#qF", "2027 1"); await page.waitForSelector("#dropF li"); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
  const both = await page.evaluate(() => ({ title: document.querySelector(".lh h2").textContent, rightHasPick: [...document.querySelectorAll(".trade")].every(t => t.querySelectorAll(".tside")[1].textContent.includes("2027 1st")) }));
  console.log(tag, "traded for:", JSON.stringify(both));
  await page.click('[data-sort="fair"]'); await page.click('[data-f="win"][data-v="90"]'); await page.click('[data-f="qb"][data-v="2"]'); await page.waitForTimeout(200);
  console.log(tag, "filters:", await page.evaluate(() => document.querySelector(".lh .n").textContent + " · settings shown: " + [...document.querySelectorAll(".trade .set")].slice(0, 2).map(s => s.textContent).join(" / ")));
  await page.screenshot({ path: `${OUT}/${tag}-3-filtered.png`, fullPage: W < 600 });
  await page.click("#matchBtn"); await page.waitForSelector("#slpU"); await page.fill("#slpU", "jahswor"); await page.click("#slpGo");
  await page.waitForSelector("#slpL"); await page.selectOption("#slpL", "x1"); await page.waitForTimeout(200);
  console.log(tag, "matched:", await page.evaluate(() => document.getElementById("matchBtn").textContent + " · " + [...document.querySelectorAll('.seg button[aria-pressed="true"]')].map(b => b.textContent).join(",")));
  await page.screenshot({ path: `${OUT}/${tag}-4-matched.png`, fullPage: W < 600 });
  await page.click(".side .row"); await page.waitForTimeout(400);
  console.log(tag, "most-traded tap:", await page.evaluate(() => document.querySelector(".lh h2").textContent));
  // shareable URL
  await page.goto("http://localhost:8765/trade-database.html?p=4002"); await page.waitForSelector(".mc .nm");
  console.log(tag, "url load:", await page.evaluate(() => document.querySelector(".mc .nm").textContent));
  const bo = await page.evaluate(() => (document.querySelector(".trade .bo") || {}).href || "none"); console.log(tag, "build offer:", decodeURIComponent(bo).slice(0, 120));
  // Values tab
  await page.click('[data-go-tab="values"]'); await page.waitForSelector(".vt tbody tr");
  const v1 = await page.evaluate(() => ({ rows: document.querySelectorAll(".vt tbody tr").length, top: document.querySelector(".vt tbody tr .pl b").textContent, val: document.querySelector(".vt tbody tr .val").textContent, url: location.search }));
  await page.click('[data-vf="tep"][data-v="1.5"]'); await page.click('[data-vpos="TE"]');
  const v2 = await page.evaluate(() => [...document.querySelectorAll(".vt tbody tr")].slice(0, 2).map(r => r.querySelector(".pl b").textContent + " " + r.querySelector(".val").textContent).join(" / "));
  console.log(tag, "values:", JSON.stringify(v1), "| TE, TE+++:", v2);
  await page.screenshot({ path: `${OUT}/${tag}-5-values.png`, fullPage: false });
  await page.click('[data-vpos="all"]'); await page.click('[data-vf="tep"][data-v="0"]');
  await page.click(".vt tbody tr:nth-child(3) .addb"); await page.click(".vt tbody tr:nth-child(5) .addb");
  { const x = await page.evaluate(() => { const r = T.vmap.sf.get("4000"), t = [0, 2, 2, 12, 1, 0]; return { v: vOf("4000"), at: vAt("4000", t), pill: [...document.querySelectorAll(".vt tbody tr")].map(q => q.querySelector(".pl").innerText).find(q => q.includes("Puka")), raw: r[6] }; }); console.log(tag, "FFU call:", JSON.stringify(x)); if (x.v !== Math.round(x.raw * 1.2) || x.at !== x.raw || !/FFU \+20%/.test(x.pill)) { errs.push("FFU call not applied as expected"); } }
  // Trade check tab
  await page.click('[data-go-tab="check"]'); await page.fill("#qA", "puka"); await page.waitForSelector("#dropA li"); await page.keyboard.press("Enter");
  await page.waitForSelector(".verdict .big"); await page.waitForTimeout(600);
  const c1 = await page.evaluate(() => ({ verdict: document.querySelector(".verdict .big").textContent, give: document.getElementById("totA").textContent, get: document.getElementById("totB").textContent, sugg: document.querySelectorAll(".sugg button").length, comps: document.querySelectorAll("#cComps .trade").length, url: location.search }));
  console.log(tag, "check:", JSON.stringify(c1));
  await page.screenshot({ path: `${OUT}/${tag}-6-check.png`, fullPage: W < 600 });
  if (c1.sugg) { await page.click(".sugg button"); await page.waitForTimeout(300); console.log(tag, "after a suggestion:", await page.evaluate(() => document.querySelector(".verdict .big").textContent)); }
  await page.goto("http://localhost:8765/trade-database.html" + c1.url); await page.waitForSelector(".verdict .big");
  console.log(tag, "shared link reopens:", await page.evaluate(() => document.querySelectorAll(".tci").length + " items, " + document.querySelector(".verdict .big").textContent));
  if (errs.length) { console.log(tag, "ERRORS:\n" + errs.join("\n")); process.exitCode = 1; } else console.log(tag, "no errors");
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  try { await run(browser, 1440, 1000, "desk"); await run(browser, 390, 844, "phone"); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
