// Playoff Prep math check: node tools/pomath.js\n// Compares the exact clinch/elimination playout (and the safe bounds) with a brute force over every game result,\n// every median split and every tiebreak order, on random 6-team leagues (flat, median, divisions).
const fs = require("fs");
const src = fs.readFileSync(require("path").join(__dirname, "../src/playoffs.js"), "utf8");
const math = src.slice(src.indexOf("/* ---------- the math"), src.indexOf("/* ---------- end of the math"));
function rng(seed){ let a = seed>>>0; return ()=>{ a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a>>>15, 1 | a); t = t + Math.imul(t ^ t>>>7, 61 | t) ^ t; return ((t ^ t>>>14)>>>0) / 4294967296; }; }
function gauss(r){ let u = 0; while(!u) u = r(); return Math.sqrt(-2*Math.log(u)) * Math.cos(2*Math.PI*r()); }
const Phi = z => 1/(1 + Math.exp(-1.702*z));   // close enough here: it only splits 3rd place
const E = new Function("rng", "gauss", "Phi", math + "\nreturn {poByes, poRangeFlat, poRangeDiv, poExact, poBounds, poStand, poStatus, poSim};")(rng, gauss, Phi);

const R = rng(5);
function perms(a){ if(a.length <= 1) return [a]; const o = []; a.forEach((v, i) => perms(a.slice(0, i).concat(a.slice(i+1))).forEach(p => o.push([v, ...p]))); return o; }
function subsets(n, k){ const o = []; const rec = (s, c) => { if(c.length === k){ o.push(c.slice()); return; } for(let i = s; i < n; i++){ c.push(i); rec(i+1, c); c.pop(); } }; rec(0, []); return o; }
// all seedings (tie orders) for final wins W, Sleeper rules
const SA = new Map();
function seedsAll(M, W){
  const key = W.join(","); if(SA.has(key)) return SA.get(key);
  const r = seedsAll0(M, W); SA.set(key, r); return r; }
function seedsAll0(M, W){
  const N = M.N, out = []; const ids = [...Array(N).keys()];
  for(const p of perms(ids)){ // p = tiebreak order
    const rank = {}; p.forEach((v, i) => rank[v] = i);
    let o = ids.slice().sort((a, b) => W[b] - W[a] || rank[a] - rank[b]);
    if(M.D){ const top = new Set(); for(let d = 0; d < M.D; d++){ const t = o.find(i => M.div[i] === d); if(t != null) top.add(t); } o = o.filter(i => top.has(i)).concat(o.filter(i => !top.has(i))); }
    const s = new Array(N); o.forEach((i, k) => s[i] = k + 1); out.push(s);
  }
  const mx = Array(N).fill(0), mn = Array(N).fill(99); for(const s of out) for(let x = 0; x < N; x++){ if(s[x] > mx[x]) mx[x] = s[x]; if(s[x] < mn[x]) mn[x] = s[x]; }
  return {mx, mn};
}
function brute(M){
  const N = M.N, games = []; M.weeks.forEach((pr, wi) => pr.forEach(([a,b]) => games.push([a,b,wi])));
  const G = games.length, half = N >> 1, worst = Array(N).fill(0), best = Array(N).fill(99), worstx = Array(N).fill(0);
  const medOpts = M.median ? subsets(N, half) : [null];
  const weeksMed = M.median ? M.weeks.length : 0;
  const combos = []; const rec = (k, acc) => { if(k === weeksMed){ combos.push(acc.slice()); return; } for(const s of medOpts){ acc.push(s); rec(k+1, acc); acc.pop(); } }; rec(0, []);
  for(let m = 0; m < 2**G; m++){
    const W0 = M.w.slice(); for(let g = 0; g < G; g++) W0[(m>>g)&1 ? games[g][0] : games[g][1]]++;
    for(const c of combos){ const W = W0.slice(); for(const s of c) if(s) for(const i of s) W[i]++;
      const all = seedsAll(M, W);
      for(let x = 0; x < N; x++){ const mx = all.mx[x], mn = all.mn[x];
        if(mx > worst[x]) worst[x] = mx; if(mn < best[x]) best[x] = mn; if(mn > worstx[x]) worstx[x] = mn; } }
  }
  return {worst, best, worstx};
}
let fails = 0, runs = 0;
const {poExact, poBounds, poSim, poStand, poStatus} = E;
function check(M, label){
  SA.clear();
  const e = poExact(M), b = brute(M); runs++;
  for(let x = 0; x < M.N; x++){
    // exact must be safe (never claim better worst / worse best than reality); for flat no-median and div it must match
    const tight = !M.median;
    const bad = e.worst[x] < b.worst[x] || e.best[x] > b.best[x] || e.worstx[x] < b.worstx[x] || (tight && (e.worst[x] !== b.worst[x] || e.best[x] !== b.best[x] || e.worstx[x] !== b.worstx[x]));
    if(bad){ fails++; if(fails < 6) console.log("FAIL", label, x, "exact", e.worst[x], e.best[x], e.worstx[x], "brute", b.worst[x], b.best[x], b.worstx[x], JSON.stringify(M.w), JSON.stringify(M.weeks)); }
  }
  // bounds must be safe too
  const bd = poBounds(M);
  for(let x = 0; x < M.N; x++) if(bd.worst[x] < b.worst[x] || bd.best[x] > b.best[x]){ fails++; if(fails < 10) console.log("BOUND FAIL", label, x, bd.worst[x], bd.best[x], b.worst[x], b.best[x]); }
}
function randPairs(N){ const sh = [...Array(N).keys()].sort(() => R() - .5); const o = []; for(let i = 0; i + 1 < N; i += 2) o.push([sh[i], sh[i+1]]); return o; }
for(let t = 0; t < 90; t++){
  const N = 6, median = t % 3 === 0, weeks = median ? 1 + (t % 2) : 1 + (t % 2);
  const D = !median && t % 4 === 1 ? 2 : 0;
  const M = {N, P: [2,3,4][t%3], D, div: D ? [0,0,0,1,1,1].sort(() => R() - .5) : null, median,
    w: [...Array(N)].map(() => Math.floor(R()*5) + (R() < .1 ? .5 : 0)), pf: [...Array(N)].map(() => 1000 + R()*300), pa: [...Array(N)].map(() => 1000), weeks: [...Array(weeks)].map(() => randPairs(N))};
  M.B = E.poByes(M.P);
  check(M, `t${t} med=${median} D=${D} P=${M.P}`);
}
console.log(`${runs} leagues checked, ${fails} failures`);
// tightness on median leagues: how often exact matches brute exactly
// sim sanity
const M = {N: 8, P: 4, B: 0, D: 0, median: false, w: [9,8,8,7,6,5,4,3], pf: Array(8).fill(1200), pa: Array(8).fill(0), mean: [120,118,110,115,100,105,95,90], weeks: [[[0,1],[2,3],[4,5],[6,7]],[[0,2],[1,3],[4,6],[5,7]]]};
M.stand = poStand(M); const ex = poExact(M), st = poStatus(M, ex), sim = poSim(M, 4000, 3);
console.log(st.join(","), sim.map(s => (s.po*100).toFixed(0)).join(","), JSON.stringify(sim[3].next));
