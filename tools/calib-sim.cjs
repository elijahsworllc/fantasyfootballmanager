// How well does a short run of questions recover a manager's prices? Invents managers with known prices, lets them answer, compares.
// node tools/calib-sim.cjs <values.json> <meta.json> [managers]   (the two /api/app/tradedb answers)
const fs = require("fs"), C = require("../src/calib.js"), V = JSON.parse(fs.readFileSync(process.argv[2])), M = JSON.parse(fs.readFileSync(process.argv[3])), N = +process.argv[4] || 60;
const assets = V.sf.map(r => { const n = M.names[r[0]]; return {k: r[0], pos: r[0][0] === "K" ? "PK" : n && n[1], age: n && n[3], v: r[1]}; }).filter(a => ["QB","RB","WR","TE","PK"].includes(a.pos)).sort((a, b) => b.v - a.v).slice(0, 220);
let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }, nrm = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.28318 * rnd());
const kinds = {
  "leans by type": a => { const p = {QB: nrm() * .15, RB: nrm() * .15, WR: nrm() * .15, TE: nrm() * .15, PK: nrm() * .15}, y = nrm() * .12; return a.map(x => p[x.pos] + (x.age ? Math.max(-1.5, Math.min(1.5, (26.5 - x.age) / 3.5)) * y : 0) + nrm() * .1); },
  "no pattern at all": a => a.map(() => nrm() * .22),
  "agrees with market": a => a.map(() => nrm() * .03)};
for(const [name, make] of Object.entries(kinds)) for(const noise of [.07, .15]){ const out = {};
  for(let u = 0; u < N; u++){
    const th = make(assets), pv = new Map(assets.map((a, i) => [a.k, a.v * Math.exp(th[i])])), S = L => Math.log(L.reduce((t, k) => t + Math.pow(pv.get(k), 1.45), 0)) / 1.45;
    const B = C.board(assets);
    const test = []; while(test.length < 120){ const i = Math.floor(rnd() * 100), j = Math.floor(rnd() * 100); if(i !== j && Math.abs(Math.log(assets[i].v / assets[j].v)) < .25) test.push([i, j]); }
    const score = q => { let ok = 0, mk = 0, x = 0, y = 0, xy = 0, sx = 0, sy = 0; for(const [i, j] of test){ const t = pv.get(assets[i].k) > pv.get(assets[j].k); ok += t === (Math.log(assets[i].v) + C.lean(B, assets[i].k) > Math.log(assets[j].v) + C.lean(B, assets[j].k)); mk += t === assets[i].v > assets[j].v; }
      let e0 = 0, e1 = 0, c = 0, W = 0; for(let i = 0; i < 100; i++){ c += assets[i].v * th[i]; W += assets[i].v; } c /= W; for(let i = 0; i < 100; i++){ e0 += Math.abs(th[i] - c); e1 += Math.abs(th[i] - c - C.lean(B, assets[i].k)); }
      const o = out[q] ||= {ok: 0, mk: 0, e0: 0, e1: 0, l: 0}; o.ok += ok / 120; o.mk += mk / 120; o.e0 += e0 / 100; o.e1 += e1 / 100; o.l += C.learned(B); };
    for(let q = 1; q <= 24; q++){ const Q = C.next(B, rnd); if(!Q) break; const d = S(Q.a) - S(Q.b) + nrm() * noise; C.answer(B, Q.a, Q.b, Math.abs(d) < .03 ? "even" : d > 0 ? "a" : "b"); if([6, 12, 24].includes(q)) score(q); } }
  for(const q in out){ const o = out[q], f = x => (x / N * 100).toFixed(0) + "%"; console.log(`${name.padEnd(20)} noise ${noise}  ${String(q).padStart(2)} questions: calls close trades right ${f(o.ok)} (market alone ${f(o.mk)}), price error ${f(o.e1)} (market ${f(o.e0)}), learned ${f(o.l)}`); } }
const B = C.board(assets), nm = k => (M.names[k] || [k])[0]; for(let i = 0; i < 12; i++){ const t = Date.now(), Q = C.next(B, rnd), ms = Date.now() - t; const pos = k => assets.find(a => a.k === k); const y = L => L.reduce((t, k) => t + (pos(k).age || 24), 0) / L.length; console.log(Q.a.map(nm).join(" + "), "|", Q.b.map(nm).join(" + "), ms + "ms"); C.answer(B, Q.a, Q.b, y(Q.a) < y(Q.b) ? "a" : "b"); }
console.log(C.traits(B));
