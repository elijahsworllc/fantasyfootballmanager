// Which values to publish. "anchored" = market price × in-house factor (today's FFU values); "index" = the FFU Index,
// fitted only on real trades (backend/ffu-index.mjs), which takes FantasyCalc out of what the data API sells.
// FFU_VALUES_SOURCE = auto (default) | anchored | index. Auto switches once the Index has beaten today's values on the
// clean test (trades after Nov 25, which never influenced its settings) for 14+ days and 1,000+ trades and passes the
// walk-forward gate; once switched it only switches back if the Index falls a full point behind, so it can't flip nightly.
export function decideSource(idx, prev, day, mode = "auto") {
  // Dec 27, 2026: auto stays on market × the calibrated factor (calibrate.mjs). The clean test below compares mean |gap|,
  // which squashed values win without being better, so it no longer decides anything; FFU_VALUES_SOURCE=index still can.
  if (mode === "auto") return { use: "anchored", reason: "calibrated values (backend/calibrate.mjs)" };
  if (mode === "anchored" || mode === "index") return { use: mode === "index" && idx ? "index" : "anchored", reason: `set by FFU_VALUES_SOURCE=${mode}` };
  const c = idx && idx.scorecard && idx.scorecard.cleanSinceSettings, was = !!(prev && prev.source && prev.source.use === "index");
  if (!c) return { use: "anchored", reason: "the clean test needs 300+ trades first" };
  const days = Math.floor((Date.parse(day) - Date.parse(c.since)) / 864e5), ahead = c.index.mean <= c.anchored.mean && c.index.median <= c.anchored.median;
  const clean = { since: c.since, days, trades: c.trades, index: c.index, anchored: c.anchored };
  if (was) return c.index.mean > c.anchored.mean + 0.01 ? { use: "anchored", reason: "the Index fell a point behind on the clean test", clean } : { use: "index", reason: "the Index is still ahead (or within a point) on the clean test", clean };
  if (days >= 14 && c.trades >= 1000 && ahead && idx.gate) return { use: "index", reason: `the Index beat today's values on the clean test for ${days} days and ${c.trades} trades`, clean };
  return { use: "anchored", reason: days < 14 ? `clean test day ${days} of 14` : c.trades < 1000 ? `clean test has ${c.trades} of 1,000 trades` : !ahead ? "the Index isn't ahead on the clean test" : "the walk-forward gate isn't passed", clean };
}
