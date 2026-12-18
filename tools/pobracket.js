// Playoff Prep bracket check: node tools/pobracket.js
// Plays poBracketSim (src/playoffs.js) on two 6-team brackets shaped like real Sleeper ones (Dec 18, 2026):
// linked (round 2 slots say "winner of game X") and re-seeding (round 2 slots left blank until round 1 ends, then
// the best seed waiting meets the lowest seed still alive). Checks: title odds sum to 1, every team in round 1 can win
// the title, the two bye teams can't walk to the final, and re-seeding pairs seed 1 with the lowest seed left.
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../src/playoffs.js"), "utf8");
const a = src.indexOf("function poBracketSim("), b = src.indexOf("\n// \"Championship\", \"Semifinal\"");
function rng(seed){ let x = seed >>> 0; return () => { x = x + 0x6D2B79F5 | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r){ let u = 0; while(!u) u = r(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*r()); }
const poBracketSim = new Function("rng", "gauss", src.slice(a, b) + "\nreturn poBracketSim;")(rng, gauss);
const fails = []; const expect = (ok, what) => { if(!ok) fails.push(what); };
// 12 teams, roster ids 1..12; seeds = standings order; every team equally strong so seeds alone decide paths
const N = 12, ids = [...Array(N).keys()].map(i => i + 1), D = {ps: 15, idx: {}, lu: Array(N).fill(0), M: {N, mean: Array(N).fill(110), stand: [...Array(N).keys()]}};
ids.forEach((rid, i) => D.idx[rid] = i);            // roster k+1 is seed k+1
const linked = [{r: 1, m: 1, t1: 3, t2: 6}, {r: 1, m: 2, t1: 4, t2: 5},
  {r: 2, m: 3, t1: 1, t2: null, t2_from: {w: 2}}, {r: 2, m: 4, t1: 2, t2: null, t2_from: {w: 1}},
  {r: 2, m: 5, t1: null, t2: null, t1_from: {l: 1}, t2_from: {l: 2}, p: 5},
  {r: 3, m: 6, t1: null, t2: null, t1_from: {w: 3}, t2_from: {w: 4}, p: 1}, {r: 3, m: 7, t1: null, t2: null, t1_from: {l: 3}, t2_from: {l: 4}, p: 3}];
const reseed = [{r: 1, m: 1, t1: 3, t2: 6}, {r: 1, m: 2, t1: 4, t2: 5},
  {r: 2, m: 3, t1: 1, t2: null}, {r: 2, m: 4, t1: 2, t2: null}, {r: 2, m: 5, t1: null, t2: null, p: 5},
  {r: 3, m: 6, t1: null, t2: null, t1_from: {w: 3}, t2_from: {w: 4}, p: 1}];
for(const [name, br] of [["linked", linked], ["reseed", reseed]]){
  const pb = poBracketSim(Object.assign({}, D, {bracket: br}), 20000), t = pb.title;
  const sum = t.reduce((x, y) => x + y, 0);
  expect(Math.abs(sum - 1) < 1e-9, `${name}: title odds sum to 1 (${sum})`);
  for(let k = 0; k < 6; k++) expect(t[k] > 0, `${name}: seed ${k + 1} can win the title (${t[k]})`);
  // equal teams: a bye team needs two wins (25%), a round-1 team three (12.5%)
  expect(Math.abs(t[0] - .25) < .02 && Math.abs(t[1] - .25) < .02, `${name}: bye teams ~25% (${t[0].toFixed(3)}, ${t[1].toFixed(3)})`);
  for(let k = 2; k < 6; k++) expect(Math.abs(t[k] - .125) < .015, `${name}: seed ${k + 1} ~12.5% (${t[k].toFixed(3)})`);
  expect(t.slice(6).every(v => v === 0), `${name}: teams outside the bracket never win`);
  expect(Math.abs(pb.reach[1][0] - 1) < 1e-9 && Math.abs(pb.reach[1][2] + pb.reach[1][5] - 1) < 1e-9, `${name}: round 2 reach (bye 100%, 3-vs-6 winner 100%)`);
  console.log(name, t.slice(0, 6).map(v => (v*100).toFixed(1) + "%").join(" "));
}
// re-seeding: seed 1 must meet the LOWEST seed left. Make seed 6 far stronger so it wins every game:
// linked, 6 meets seed 2 in round 2 (seed 1 reaches the final half the time, seed 2 never);
// re-seeded, 6 is the lowest seed left, so it meets seed 1 (seed 1 never reaches the final, seed 2 half the time).
const strong = Object.assign({}, D, {M: Object.assign({}, D.M, {mean: D.M.mean.map((m, i) => i === 5 ? 500 : m)})});
const pr = poBracketSim(Object.assign({}, strong, {bracket: reseed}), 6000), pl = poBracketSim(Object.assign({}, strong, {bracket: linked}), 6000);
expect(pl.reach[2][0] > .45 && pl.reach[2][0] < .55 && pl.reach[2][1] < .01, `linked: 6 meets seed 2 (final reach: seed 1 ${pl.reach[2][0].toFixed(2)}, seed 2 ${pl.reach[2][1].toFixed(2)})`);
expect(pr.reach[2][0] < .01 && pr.reach[2][1] > .45 && pr.reach[2][1] < .55, `reseed: 6 meets seed 1 (final reach: seed 1 ${pr.reach[2][0].toFixed(2)}, seed 2 ${pr.reach[2][1].toFixed(2)})`);
console.log("strong 6, final reach  linked: seed1 " + pl.reach[2][0].toFixed(2) + " seed2 " + pl.reach[2][1].toFixed(2) + "  reseed: seed1 " + pr.reach[2][0].toFixed(2) + " seed2 " + pr.reach[2][1].toFixed(2));
console.log(fails.length ? "FAIL:\n- " + fails.join("\n- ") : "ALL PASS");
