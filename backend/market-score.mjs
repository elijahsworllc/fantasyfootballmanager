// Weekly scorecard: were the market projections closer to what happened than Sleeper's?
// For every player in proj/<season>-w<week>.json (market line + Sleeper's projection, both frozen at kickoff),
// score three ways in full PPR, half PPR and standard: Sleeper's stats, the market blend (market stats replace the
// ones they cover, Sleeper fills the rest — the same blend the app uses), and the actual stats.
// Writes proj/<season>-w<week>.score.json and the running proj/scorecard.json; the app shows the record on Market Watch.
const W = { pass_yd: .04, pass_td: 4, pass_int: -2, rush_yd: .1, rush_td: 6, rec_yd: .1, rec_td: 6, fum_lost: -2, pass_2pt: 2, rush_2pt: 2, rec_2pt: 2 };
const SCORINGS = { ppr: 1, half: .5, std: 0 };
export function points(st, rec) { if (!st) return 0; let t = rec * (st.rec || 0); for (const k in W) t += W[k] * (st[k] || 0); return t; }

// the app's blend (src/ui21.js mktMix), expected-value version
const MK = ["pass_yd", "pass_td", "pass_int", "pass_cmp", "pass_att", "rush_yd", "rush_att", "rec", "rec_yd"], SPLIT = { RB: .8, QB: 1, WR: .05, TE: 0 };
export function blend(base, src, pos) {
  const st = { ...(base || {}) };
  for (const k of MK) if (src[k] != null) st[k] = src[k];
  if (src.td != null) { const rt = st.rush_td || 0, ct = st.rec_td || 0, r = rt + ct > 0 ? rt / (rt + ct) : (SPLIT[pos] ?? .5); st.rush_td = src.td * r; st.rec_td = src.td * (1 - r); }
  return st;
}
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const r2 = x => x == null ? null : Math.round(x * 100) / 100;

// pairs at the same position whose order the projection got right (the start/sit question)
function orderRight(rows, key) {
  let right = 0, n = 0;
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const a = rows[i], b = rows[j]; if (a.pos !== b.pos || a.act === b.act) continue;
    n++; if ((a[key] - b[key]) * (a.act - b.act) > 0) right++;
  }
  return n ? right / n : null;
}

// week: the proj file; actual: Sleeper's /stats/nfl/<season>/<week> rows ({player_id, stats})
export function grade(week, actual) {
  const act = new Map((actual || []).map(r => [String(r.player_id), r.stats || {}]));
  const out = { season: week.season, week: week.week, graded: new Date().toISOString(), scorings: {} };
  const players = Object.entries(week.players || {}).filter(([sid, p]) => !p.gone && p.sl && act.has(sid));
  // played: any offensive stat recorded (a healthy scratch with an empty line would flatter nobody)
  const played = players.filter(([sid]) => { const s = act.get(sid); return ["pass_att", "rush_att", "rec_tgt", "rec", "off_snp"].some(k => (s[k] || 0) > 0); });
  out.players = played.length;
  for (const [name, rec] of Object.entries(SCORINGS)) {
    const rows = played.map(([sid, p]) => ({ sid, pos: p.pos, sl: points(p.sl, rec), mk: points(blend(p.sl, p.stats || {}, p.pos), rec), act: points(act.get(sid), rec) }));
    const eS = rows.map(r => Math.abs(r.sl - r.act)), eM = rows.map(r => Math.abs(r.mk - r.act));
    out.scorings[name] = { n: rows.length, maeSleeper: r2(mean(eS)), maeMarket: r2(mean(eM)), marketCloser: rows.length ? r2(rows.filter((r, i) => eM[i] < eS[i]).length / rows.length) : null,
      orderSleeper: r2(orderRight(rows, "sl")), orderMarket: r2(orderRight(rows, "mk")) };
  }
  return out;
}
// running record across weeks (player-weighted)
export function combine(weeks) {
  const all = { weeks: weeks.map(w => w.week), players: 0, scorings: {} };
  for (const w of weeks) all.players += w.players || 0;
  for (const name of Object.keys(SCORINGS)) {
    const ws = weeks.map(w => w.scorings[name]).filter(s => s && s.n), n = ws.reduce((a, s) => a + s.n, 0);
    const avg = k => n ? r2(ws.reduce((a, s) => a + (s[k] ?? 0) * s.n, 0) / n) : null;
    all.scorings[name] = { n, maeSleeper: avg("maeSleeper"), maeMarket: avg("maeMarket"), marketCloser: avg("marketCloser"), orderSleeper: avg("orderSleeper"), orderMarket: avg("orderMarket") };
  }
  return all;
}
