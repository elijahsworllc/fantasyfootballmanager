// What changed for each player, for the Rankings Desk's review queue: recent output, injury, team and depth-chart moves,
// and next week's projection against his season. Facts only, from Sleeper's public API; it never changes a value.
//   desk-news.json { built, day, week, p: {id: {ppg, last3, games, proj, snap, snap3, inj, team, dc, since: {inj, team, dc}, was: {...}}} }
// "since" is the day a status, team or depth spot changed, found by comparing with last night's file.
import fs from "node:fs";
import path from "node:path";
import { getJSON } from "./sleeper.mjs";
import { readJSON } from "./db.mjs";
const DIR = process.env.DATA_DIR || process.argv[2] || "data-branch", POS = new Set(["QB", "RB", "WR", "TE"]);
// one player's row. s: his points by week (null = didn't play), sn: his share of the team's snaps in those games, prev: last night's row
export function row(p, s, proj, prev, day, sn = []) {
  const played = s.filter(x => x != null), mean = a => a.length ? a.reduce((t, x) => t + x, 0) / a.length : null, r1 = x => x == null ? null : Math.round(x * 10) / 10;
  const o = { ppg: r1(mean(played)), last3: played.length >= 5 ? r1(mean(played.slice(-3))) : null, games: played.length, proj: r1(proj ?? null), snap: sn.length ? Math.round(mean(sn) * 100) : null, snap3: sn.length >= 5 ? Math.round(mean(sn.slice(-3)) * 100) : null, inj: p.injury_status || null, team: p.team || null, dc: p.depth_chart_order || null, since: {}, was: {} };
  for (const k of ["inj", "team", "dc"]) { if (!prev) continue; if ((prev[k] ?? null) !== o[k]) { o.since[k] = day; o.was[k] = prev[k] ?? null; } else if (prev.since && prev.since[k]) { o.since[k] = prev.since[k]; o.was[k] = prev.was[k] ?? null; } }
  return o;
}
async function main() {
  const day = new Date().toISOString().slice(0, 10), st = await getJSON("/v1/state/nfl"), players = await getJSON("/v1/players/nfl"), prev = readJSON(DIR, "desk-news.json", { p: {} }), cal = readJSON(DIR, "ffu-cal.json", { sf: {} });
  const reg = st.season_type === "regular", last = reg ? Math.max(0, Math.min(18, st.week) - 1) : st.season_type === "post" ? 18 : 0, season = last ? st.season : st.previous_season, upto = last || 18, wk = [];
  for (let w = 1; w <= upto; w++) wk.push(await getJSON(`/v1/stats/nfl/regular/${season}/${w}`).catch(() => null));
  const proj = reg && st.week <= 18 ? await getJSON(`/v1/projections/nfl/regular/${st.season}/${st.week}`).catch(() => null) : null, p = {};
  for (const id of Object.keys(cal.sf)) { const x = players[id]; if (!x || !POS.has(x.position)) continue;
    const s = wk.filter(Boolean).map(w => { const r = w[id]; return r && (r.gp > 0 || r.off_snp > 0) ? r.pts_ppr ?? 0 : null; });
    p[id] = row(x, s, proj && proj[id] ? proj[id].pts_ppr : null, prev.p[id], day, wk.filter(Boolean).map(w => w[id]).filter(r => r && r.off_snp > 0 && r.tm_off_snp > 0).map(r => r.off_snp / r.tm_off_snp)); }
  if (Object.keys(p).length < 100) throw new Error("too few players read: last night's news stays");
  fs.writeFileSync(path.join(DIR, "desk-news.json"), JSON.stringify({ built: Date.now(), day, season, week: upto, p }));
  console.log(`news: ${Object.keys(p).length} players through week ${upto} of ${season}; ${Object.values(p).filter(x => x.since.inj === day).length} injury, ${Object.values(p).filter(x => x.since.team === day).length} team and ${Object.values(p).filter(x => x.since.dc === day).length} depth changes since last night`);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
