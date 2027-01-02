// FFU values = what real trades pay (the market price) + FFU's view of it: FFU's own ranking calls and a share of what managers here answer.
// The view never hides the market: every column is solid up to the market price, with FFU's difference see-through on top, green when FFU is
// higher and red when it's lower. Completed trades get the same columns, so you can see who paid extra by FFU values and what may explain it.
"use strict";
const FV = {share: .35, n: 40, sel: null};
const ffuCrowd = k => (mvHash("a" + k) + mvHash("b" + k) + mvHash("c" + k) - 1.5) * .2;   // SAMPLE crowd until answers are collected
const ffuCall = k => { const r = T.vmap && T.vmap[vshape()].get(baseKey(k)); return r && r[6] > 0 ? Math.log(r[1] / r[6]) : 0; };
const ffuD = k => ffuCall(k) + FV.share * ffuCrowd(baseKey(k));
const fvPct = d => mvPct(Math.exp(d) - 1);

/* one column: solid to the market price, then FFU's difference. hi = the tallest thing in view */
function fvCol(mk, v, hi){ const lo = Math.min(mk, v) / hi * 100, d = Math.abs(v - mk) / hi * 100; return `<span class="fvc ${v >= mk ? "g" : "r"}" aria-hidden="true"><i style="height:${d.toFixed(2)}%"></i><b style="height:${lo.toFixed(2)}%"></b></span>`; }

/* ---------- Values: the top of the board as columns, tap or drag to read one ---------- */
function fvBoard(rows){
  const R = rows.slice(0, FV.n); if(R.length < 3) return ""; const hi = Math.max(...R.map(x => Math.max(x.v, vTr(x.k)))), who = mvOn() ? "You" : "FFU";
  let i = R.findIndex(x => x.k === FV.sel); if(i < 0) i = R.reduce((b, x, j) => Math.abs(x.v - vTr(x.k)) > Math.abs(R[b].v - vTr(R[b].k)) ? j : b, 0);
  return `<div class="fvb"><div class="fvkey"><span><i class="s"></i>Market price</span><span><i class="g"></i>${who} higher</span><span><i class="r"></i>${who} lower</span>${mvOn() ? "" : `<em class="mvsample">Sample</em>`}</div>
    <div class="fvbars" id="fvbars" tabindex="0" role="slider" aria-label="Top ${R.length} by value" aria-valuemin="1" aria-valuemax="${R.length}" aria-valuenow="${i + 1}" aria-valuetext="${esc(nameOf(R[i].k))}">${R.map((x, j) => `<span class="fvs${j === i ? " on" : ""}" data-k="${esc(x.k)}">${fvCol(vTr(x.k), x.v, hi)}</span>`).join("")}</div>
    <div class="fvread" id="fvread">${fvRead(R[i].k)}</div></div>`;
}
function fvRead(k){
  const m = vTr(k), v = vOf(k), d = Math.log(v / m), c = ffuCall(k), p = FV.share * ffuCrowd(k);
  const why = mvOn() ? "From your answers" : [Math.abs(c) >= .005 ? `FFU rankings ${fvPct(c)}` : "", Math.abs(p) >= .005 ? `FFU managers ${fvPct(p)}` : ""].filter(Boolean).join(", ") || "FFU agrees with the market";
  return `<div><b>${esc(nameOf(k))} ${tag(k)}</b><small>${why}</small></div><div class="n"><b>${v.toLocaleString()}</b><small>Market ${m.toLocaleString()} <em class="${d > .005 ? "fvup" : d < -.005 ? "fvdn" : ""}">${fvPct(d)}</em></small></div>`;
}
function fvPick(k){ const box = $("fvbars"); if(!box || !k || FV.sel === k) return; FV.sel = k; let n = 0; box.querySelectorAll(".fvs").forEach((e, i) => { const on = e.dataset.k === k; e.classList.toggle("on", on); if(on) n = i + 1; }); box.setAttribute("aria-valuenow", n); box.setAttribute("aria-valuetext", nameOf(k)); $("fvread").innerHTML = fvRead(k); }
const fvAt = e => { const box = e.target.closest && e.target.closest("#fvbars"); if(!box) return; const r = box.getBoundingClientRect(), s = box.children, i = Math.max(0, Math.min(s.length - 1, Math.floor((e.clientX - r.left) / r.width * s.length))); fvPick(s[i].dataset.k); };
document.addEventListener("pointerdown", fvAt); document.addEventListener("pointermove", e => { if(e.pointerType === "mouse" || e.buttons) fvAt(e); });
document.addEventListener("keydown", e => { if(e.target.id !== "fvbars" || !["ArrowLeft", "ArrowRight"].includes(e.key)) return; e.preventDefault(); const on = e.target.querySelector(".on"), n = on && (e.key === "ArrowLeft" ? on.previousElementSibling : on.nextElementSibling); if(n) fvPick(n.dataset.k); });

/* ---------- completed trades: who paid extra by FFU values ---------- */
const fvReal = L => L.filter(k => k[0] !== "F");
function fvTrade(A, B, vA, vB, r){   // each side at its trade-day market price, then moved by how FFU sees those players
  const a = fvReal(A), b = fvReal(B); if(!r[1] || !vA || !vB || !a.length || !b.length || !a.concat(b).every(k => vAt(k, r))) return null;
  const mine = mvOn(), D = mine ? mvLean : ffuD, k1 = k => vAt(k, r), k2 = k => vAt(k, r) * Math.exp(D(k)), fa = vA * mvSide(a, k2) / mvSide(a, k1), fb = vB * mvSide(b, k2) / mvSide(b, k1);
  return {fa, fb, g: mvGap(fa, fb), m: mvGap(vA, vB), mine};
}
// what in the deal itself may explain paying extra. Only what the trade and league settings show, so it's offered as a maybe
function fvWhy(got, gave, r){
  const g = fvReal(got), s = fvReal(gave), v = k => vAt(k, r) || 0, top = g.concat(s).sort((x, y) => v(y) - v(x))[0], W = [], pk = L => L.filter(k => k[0] === "K"), pl = L => L.filter(k => k[0] !== "K");
  const age = L => { let t = 0, w = 0; for(const k of pl(L)){ const a = (T.meta.names[k] || [])[3]; if(a){ t += a * v(k); w += v(k); } } return w ? t / w : null; }, ag = age(g), as = age(s), pos = (L, p) => L.some(k => posOf(k) === p);
  if(g.length < s.length && g.includes(top)) W.push("They landed the best player in the deal");
  if(pl(g).length && ((pk(s).length && !pk(g).length) || (ag && as && ag - as >= 3))) W.push("They bought help for now");
  else if((pk(g).length && !pk(s).length) || (ag && as && as - ag >= 3)) W.push("They bought for the future");
  if(r[5] >= .5 && pos(g, "TE") && !pos(s, "TE")) W.push("TE premium lifts tight ends here");
  if(r[2] === 2 && pos(g, "QB") && !pos(s, "QB")) W.push("Superflex makes quarterbacks scarce");
  if(r[3] >= 14 && g.length > s.length) W.push(`Depth is thin in a ${r[3]}-team league`);
  return W.slice(0, 2);
}
function fvTradeHTML(A, B, vA, vB, r){
  const x = fvTrade(A, B, vA, vB, r); if(!x) return ""; const hi = Math.max(x.fa, x.fb, vA, vB), p = Math.round(Math.abs(x.g) * 100), by = x.mine ? "your" : "FFU", payer = x.g > 0 ? 2 : 1, even = p < 5;
  const why = even ? [] : payer === 1 ? fvWhy(A, B, r) : fvWhy(B, A, r), mp = Math.round(Math.abs(x.m) * 100), ms = mp < 5 ? "Even at market that day." : `At market Team ${x.m > 0 ? 2 : 1} paid ${mp}% extra that day.`;
  return `<div class="fvt" data-bdbar><div class="fvp" role="img" aria-label="Team 1 got ${Math.round(x.fa).toLocaleString()}, Team 2 got ${Math.round(x.fb).toLocaleString()} by ${by} values">${[[vA, x.fa, 1], [vB, x.fb, 2]].map(([m, f, n]) => `<div><span class="h">${fvCol(m, f, hi)}</span><small>Team ${n}</small></div>`).join("")}</div>
    <div class="fvx"><b>${even ? `Even by ${by} values` : `Team ${payer} paid ${p}% extra by ${by} values`}</b><span>${ms}</span>${why.length ? `<span class="w"><em>Possible reason:</em> ${why.join(". ")}.</span>` : ""}</div></div>`;
}
function fvShare(rows){   // searching for a player: how often the side getting him paid extra
  if(!T.P.length || rows.length < 10) return ""; let over = 0, under = 0, n = 0;
  for(const {r, flip} of rows){ const x = fvTrade(flip ? r[8] : r[7], flip ? r[7] : r[8], flip ? r[10] : r[9], flip ? r[9] : r[10], r); if(!x) continue; n++; if(x.g < -.05) over++; else if(x.g > .05) under++; }
  if(n < 10) return ""; const a = Math.round(over / n * 100), c = Math.round(under / n * 100), b = 100 - a - c, who = T.P.length === 1 ? nameOf(T.P[0]) : "them";
  return `<div class="fvsh"><b>${a > c + 4 ? `Most buyers paid extra for ${esc(who)}` : c > a + 4 ? `${esc(who)} often goes for less than ${mvOn() ? "your" : "FFU"} value` : `${esc(who)} trades close to ${mvOn() ? "your" : "FFU"} value`}</b><div class="bar3" aria-hidden="true"><i class="r" style="width:${a}%"></i><i class="e" style="width:${b}%"></i><i class="g" style="width:${c}%"></i></div><div class="l"><span>${a}% paid extra</span><span>${b}% even</span><span>${c}% got a deal</span></div></div>`;
}
