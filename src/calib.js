// Value calibration: turns a short run of "which side would you take?" answers into a manager's own price for every player and pick.
// Each asset's personal price = market price × e^lean. Leans start at zero and share shape: a manager who takes young receivers
// over market twice probably likes the rest of them too. So the prior ties assets together by position, age, star power and how far
// off a pick is, and leaves each one room to differ on its own. Every answer updates the whole board at once.
// No DOM in here: the page and tools/calib-sim.mjs run the same code.
(function(root){
"use strict";
const P = 1.45;                 // the same power mean the FFU values are fitted with
const NOISE = .07, TIE = .035, SURE = .12;  // how loosely people answer near even, and how wide "too close" is (log value)
const SD = {pos: .15, age: .11, star: .09, far: .08, own: .15, pick: .05};
const MID = {QB: 28.5, RB: 25.5, WR: 26, TE: 26.5};   // the age where a position's price turns from youth to production

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Some managers sit close to market and some are far from it, and a few answers can't be read the same way for both. So three readings run
// side by side (near market, usual, far from it) and each counts for as much as its predictions have earned.
const SCALES = [[.25, .3], [1, .5], [1.6, .2]];
// assets: [{k, pos, age, v}] best first. Returns a fresh, uncalibrated board.
function board(assets){ const Rs = SCALES.map(([c, p]) => Object.assign(reading(assets, c), {p})), B = Object.assign({}, Rs[1], {Rs, m: new Float64Array(Rs[1].n), asked: []}); B.v0 = spread(Rs[1]); return B; }
function reading(assets, scale){
  const A = assets.filter(a => a.v > 0), n = A.length, ix = new Map(A.map((a, i) => [a.k, i]));
  const lv = A.map(a => Math.log(a.v)), top = lv.slice().sort((a, b) => b - a), ref = top[Math.min(n - 1, 45)];
  const year = Math.min(...A.filter(a => a.pos === "PK").map(a => +a.k.slice(1, 5)));
  const f = A.map((a, i) => ({
    age: a.pos === "PK" || !a.age ? 0 : clamp((MID[a.pos] - a.age) / 3.5, -1.5, 1.5),
    star: clamp((lv[i] - ref) / .6, -1.6, 1.6),
    far: a.pos === "PK" ? clamp(+a.k.slice(1, 5) - year, 0, 2) : 0}));
  const S = new Float64Array(n * n);
  for(let i = 0; i < n; i++) for(let j = i; j < n; j++){
    let c = SD.age ** 2 * f[i].age * f[j].age + SD.star ** 2 * f[i].star * f[j].star;
    if(A[i].pos === A[j].pos) c += SD.pos ** 2;
    c += SD.far ** 2 * f[i].far * f[j].far;
    if(i === j) c += A[i].pos === "PK" ? SD.pick ** 2 : SD.own ** 2;
    S[i * n + j] = S[j * n + i] = c * scale * scale; }
  // what matters is the players people actually trade, so weight the board by value
  const w = A.map(a => a.v), tw = w.reduce((t, x) => t + x, 0);
  return {A, n, ix, f, S, m: new Float64Array(n), w: w.map(x => x / tw)};
}
// average uncertainty left on the board, after removing the part that cannot matter (everyone moving together)
function spread(B){ const {n, S, w} = B; let d = 0, c = 0; for(let i = 0; i < n; i++){ d += w[i] * S[i * n + i]; for(let j = 0; j < n; j++) c += w[i] * w[j] * S[i * n + j]; } return d - c; }

// a side's log price, and how much each piece drives it, at prices `val`
function side(B, L, lean, at){
  let t = 0; const p = L.map(k => { const i = B.ix.get(k); if(i == null) return [-1, 0]; const x = Math.pow(((at && at[k]) || B.A[i].v) * (lean ? Math.exp(B.m[i]) : 1), P); t += x; return [i, x]; });
  return {s: Math.log(t) / P, h: p.filter(x => x[0] >= 0).map(([i, x]) => [i, x / t])};
}
function gap(B, a, b, at){ const x = side(B, a, true, at), y = side(B, b, true, at); return {d: x.s - y.s, h: x.h.concat(y.h.map(([i, z]) => [i, -z]))}; }
function project(B, h){ const {n, S} = B, g = new Float64Array(n); for(const [i, z] of h){ const o = i * n; for(let j = 0; j < n; j++) g[j] += S[o + j] * z; } let v = 0; for(const [i, z] of h) v += g[i] * z; return {g, v}; }
const sg = x => 1 / (1 + Math.exp(-x));
const like = (d, ans) => { const a = sg((d - TIE) / NOISE), b = sg((-d - TIE) / NOISE); return .03 + .94 * (ans === "a" ? a : ans === "b" ? b : ans === "A" ? sg((d - SURE) / NOISE) : ans === "B" ? sg((-d - SURE) / NOISE) : Math.max(1e-4, 1 - a - b)); };   // 3%: a slip of the thumb

// ans: "a" | "b" | "even", or "A" | "B" when they were sure about it. `at` = prices on the day it was answered, so an old answer keeps its meaning when the market moves
function answer(B, a, b, ans, at){
  B.asked.push({a, b, ans}); if(ans === "skip") return B;
  let t = 0; for(const R of B.Rs) t += R.p *= update(R, a, b, ans, at);
  B.m.fill(0); for(const R of B.Rs){ R.p /= t; for(let i = 0; i < B.n; i++) B.m[i] += R.p * R.m[i]; }
  return B;
}
function update(B, a, b, ans, at){   // one reading takes in one answer; returns how likely it thought that answer was
  const {d, h} = gap(B, a, b, at), {g, v} = project(B, h); if(!(v > 1e-9)) return 1;
  const sd = Math.sqrt(v); let z = 0, z0 = 0, m1 = 0, m2 = 0;
  for(let i = -40; i <= 40; i++){ const e = i / 10, x = d + sd * e, w = Math.exp(-e * e / 2), p = w * like(x, ans); z0 += w; z += p; m1 += p * x; m2 += p * x * x; }
  const m = m1 / z, nv = Math.min(v * .999, m2 / z - m * m), kd = (m - d) / v, kv = (v - nv) / (v * v), {n, S} = B;
  for(let i = 0; i < n; i++){ B.m[i] += g[i] * kd; if(g[i]) for(let j = 0; j < n; j++) S[i * n + j] -= kv * g[i] * g[j]; }
  center(B); return z / z0;
}
// only relative prices mean anything, so keep the whole board worth what the market says it's worth
function center(B){ let c = 0; for(let i = 0; i < B.n; i++) c += B.w[i] * B.m[i]; for(let i = 0; i < B.n; i++) B.m[i] -= c; return B; }

// the next question: the believable deal, near even for this manager, that settles the most
function next(B, rnd, opt){
  rnd = rnd || Math.random; const {A, n} = B, o = Object.assign({pool: 75, tries: 420}, opt), used = {}, pairs = new Set();
  for(const q of B.asked){ for(const k of q.a.concat(q.b)) used[k] = (used[k] || 0) + 1; pairs.add(key(q.a, q.b)); }
  const last = B.asked.slice(-1)[0], recent = new Set(last ? last.a.concat(last.b) : []), no = new Set(o.avoid || []);
  const P0 = A.slice(0, Math.max(o.pool, 1)).concat(A.slice(o.pool).filter(a => a.pos === "PK" && a.k.endsWith("-1")));
  const ok = P0.filter(a => !no.has(a.k) && !recent.has(a.k) && (used[a.k] || 0) < (a.pos === "PK" ? 3 : 2) && !(a.pos === "PK" && a.k.endsWith("-4")));
  const pick = () => ok[Math.floor(Math.pow(rnd(), 1.25) * ok.length)], my = a => a.v * Math.exp(B.m[B.ix.get(a.k)]);
  const N = B.asked.length, packages = N >= 2 && N % 3 === 2;   // every third question is a 2-for-1, which shows what stars are worth to them
  let best = null;
  for(let t = 0; t < o.tries; t++){
    const a = pick(); if(!a || a.pos === "PK") continue; let L = [a.k], R;
    if(packages){ const x = pick(), y = pick(); if(!x || !y || x === y || x === a || y === a) continue;
      if(my(x) > my(a) * .93 || my(y) > my(a) * .93 || Math.min(my(x), my(y)) < my(a) * .22 || (x.pos === "PK" && y.pos === "PK" && x.k.slice(0, 5) === y.k.slice(0, 5))) continue; R = my(x) >= my(y) ? [x.k, y.k] : [y.k, x.k]; }
    else { const x = pick(); if(!x || x === a) continue; R = [x.k]; }
    if(pairs.has(key(L, R))) continue;
    const {d, h} = gap(B, L, R); if(Math.abs(d) > .2) continue;
    const mk = side(B, L).s - side(B, R).s; if(Math.abs(mk) > .34) continue;   // never a deal the market would laugh at
    const {g, v} = project(B, h); let c = 0, u = 0; for(let i = 0; i < n; i++){ c += B.w[i] * g[i]; u += B.w[i] * g[i] * g[i]; } u -= c * c;
    const close = Math.exp(-(d * d) / (2 * (v + .02))), sc = u / (v + 2.9 * NOISE * NOISE) * close * (.85 + .3 * rnd()) / (1 + .5 * ((used[L[0]] || 0) + (used[R[0]] || 0)));
    if(!best || sc > best.sc) best = {sc, a: L, b: R};
  }
  if(!best) return null; return rnd() < .5 ? {a: best.a, b: best.b} : {a: best.b, b: best.a};
}
const key = (a, b) => [a.slice().sort().join("+"), b.slice().sort().join("+")].sort().join("|");
// a dozen answers can't prove a player is worth half or double: leans level off near 28% (a manager can still move any one player by hand)
const CAP = .25, soft = x => CAP * Math.tanh(x / CAP);
const lean = (B, k) => { const i = B.ix.get(k); return i == null ? 0 : soft(B.m[i]); };
const sure = (B, k) => { const i = B.ix.get(k); return i == null ? 0 : Math.sqrt(B.S[i * B.n + i]); };
const learned = B => clamp(1 - Math.sqrt(Math.max(0, spread(B.Rs[1]) / B.v0)), 0, 1);
// how the whole board leans by a trait: the value-weighted average over the assets that have it
function traits(B){
  const avg = (on) => { let s = 0, w = 0, n = 0; for(let i = 0; i < Math.min(B.n, 150); i++) if(on(B.A[i], B.f[i], i)){ s += B.w[i] * soft(B.m[i]); w += B.w[i]; n++; } return n > 2 ? s / w : 0; };
  const P_ = p => avg(a => a.pos === p), pl = a => a.pos !== "PK";
  return {QB: P_("QB"), RB: P_("RB"), WR: P_("WR"), TE: P_("TE"), PK: P_("PK"), young: avg((a, f) => pl(a) && f.age >= .4), vet: avg((a, f) => pl(a) && f.age <= -.4), star: avg((a, f, i) => i < 24), depth: avg((a, f, i) => pl(a) && i >= 60)};
}
const api = {P, board, answer, next, side, gap, lean, sure, learned, traits, center, key};
if(typeof module !== "undefined" && module.exports) module.exports = api; else root.FFUCal = api;
})(typeof window !== "undefined" ? window : globalThis);
