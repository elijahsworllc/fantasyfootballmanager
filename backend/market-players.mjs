// Matches prediction-market players to Sleeper player ids, so recorded prices can feed projections.
// Kalshi tags every player market with its own player id (custom_strike.football_player) and the ticker
// carries the team (…-26NOV15JACTEN-TENTPOLLARD20 → TEN), so each Kalshi player is matched once by name + team
// and remembered by that id. Polymarket player props are matched by the name in the market and the two teams
// in the event slug (nfl-ne-det-2026-11-15…). D/ST markets map to Sleeper's team defense id (e.g. "LAC").
//
// players.json (in the private store, history/players.json): { updated, kalshi: {kalshiId: {sleeper, name, team, how}},
//   poly: {marketId: {sleeper, name, how}}, unmatched: {key: {name, teams, source, seen}} }

// Kalshi and Polymarket team codes → Sleeper's
const TEAM_FIX = { JAC: "JAX", LA: "LAR", WSH: "WAS", LVR: "LV", OAK: "LV", SD: "LAC", STL: "LAR" };
const TEAMS = ["ARI", "ATL", "BAL", "BUF", "CAR", "CHI", "CIN", "CLE", "DAL", "DEN", "DET", "GB", "HOU", "IND", "JAC", "JAX", "KC", "LA", "LAC", "LAR",
  "LV", "MIA", "MIN", "NE", "NO", "NYG", "NYJ", "PHI", "PIT", "SEA", "SF", "TB", "TEN", "WAS", "WSH"];
export const sleeperTeam = t => (t ? TEAM_FIX[t.toUpperCase()] || t.toUpperCase() : null);

export function norm(name) {
  return String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, " ").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
}
const squash = s => norm(s).replace(/ /g, "");

// "26NOV15JACTEN" → ["JAC","TEN"] (away, home); team codes are 2–3 letters, so try every split
export function eventTeams(eventTicker) {
  const part = String(eventTicker || "").split("-")[1] || "";
  const rest = part.replace(/^\d{2}[A-Z]{3}\d{2}/, "");
  for (let i = 2; i <= 3; i++) { const a = rest.slice(0, i), b = rest.slice(i); if (TEAMS.includes(a) && TEAMS.includes(b)) return [a, b]; }
  return [];
}
// the player's team: whichever of the event's teams starts the last ticker segment (TENTPOLLARD20 → TEN)
export function kalshiTeam(m) {
  const seg = String(m.ticker || "").split("-")[2] || "", teams = eventTeams(m.event);
  const hit = teams.filter(t => seg.startsWith(t)).sort((a, b) => b.length - a.length)[0];
  return hit ? sleeperTeam(hit) : null;
}
export function polyTeams(eventSlug) {
  const m = /^nfl-([a-z]{2,4})-([a-z]{2,4})-\d{4}-\d{2}-\d{2}/.exec(eventSlug || "");
  return m ? [sleeperTeam(m[1]), sleeperTeam(m[2])] : [];
}
// the player name in a market: Kalshi's yes label ("Jahmyr Gibbs: 10+" → "Jahmyr Gibbs");
// Polymarket's groupItemTitle or the question's lead ("Jahmyr Gibbs: Receiving Yards O/U 30.5")
export const kalshiName = m => String(m.yes || m.title || "").split(":")[0].replace(/\s+(over|under)\s+[\d.]+.*$/i, "").replace(/\s+records\s.*$/i, "").trim();
export const polyName = m => String(m.item || m.question || "").split(/:| - | O\/U /)[0].trim();

// Index Sleeper's player list (GET /v1/players/nfl) by normalized full name
export function indexSleeper(players) {
  const byName = new Map(), byLast = new Map();
  for (const [id, p] of Object.entries(players || {})) {
    if (!p || !p.position || p.position === "DEF") continue;
    const full = p.full_name || `${p.first_name || ""} ${p.last_name || ""}`;
    const rec = { id, team: p.team || null, pos: p.position, active: p.active !== false, name: full };
    for (const k of new Set([squash(full), squash(p.search_full_name || "")])) if (k) (byName.get(k) || byName.set(k, []).get(k)).push(rec);
    const last = squash(p.last_name || full.split(" ").slice(-1)[0]);
    if (last) (byLast.get(last) || byLast.set(last, []).get(last)).push(rec);
  }
  return { byName, byLast };
}

// One name + candidate teams → { sleeper, how } or null
// D/ST names without a team in the ticker ("NY Giants D/ST", "WAS Commanders D/ST"): the nickname decides
const NICK = { cardinals: "ARI", falcons: "ATL", ravens: "BAL", bills: "BUF", panthers: "CAR", bears: "CHI", bengals: "CIN", browns: "CLE",
  cowboys: "DAL", broncos: "DEN", lions: "DET", packers: "GB", texans: "HOU", colts: "IND", jaguars: "JAX", chiefs: "KC", chargers: "LAC",
  rams: "LAR", raiders: "LV", dolphins: "MIA", vikings: "MIN", patriots: "NE", saints: "NO", giants: "NYG", jets: "NYJ", eagles: "PHI",
  steelers: "PIT", seahawks: "SEA", "49ers": "SF", niners: "SF", buccaneers: "TB", titans: "TEN", commanders: "WAS" };
export function defenseTeam(name, teams) {
  const nick = String(name).toLowerCase().split(/[^a-z0-9]+/).find(w => NICK[w]);
  if (nick) return NICK[nick];
  return teams.length === 1 ? teams[0] : null;
}

export function matchName(name, teams, idx) {
  const n = norm(name);
  if (/d\/st|\bdefen[cs]e\b/i.test(name)) { const t = defenseTeam(name, teams); return t ? { sleeper: t, how: "defense" } : null; }
  const onTeam = list => list.filter(r => r.team && teams.includes(r.team));
  const pick = (list, how) => { const act = list.filter(r => r.active); const l = act.length ? act : list; return l.length === 1 ? { sleeper: l[0].id, how } : null; };
  const exact = idx.byName.get(squash(name)) || [];
  if (exact.length) return pick(onTeam(exact), "name+team") || (teams.length ? null : pick(exact, "name"))
    || (onTeam(exact).length === 0 && exact.length === 1 ? { sleeper: exact[0].id, how: "name (team differs)" } : null);
  // nickname or spelling differences ("Hollywood Brown"): same last name on that team, first initial agreeing if possible
  const parts = n.split(" "), last = parts.slice(-1)[0], first = parts[0] || "";
  const sameLast = onTeam(idx.byLast.get(last) || []);
  if (sameLast.length === 1) return { sleeper: sameLast[0].id, how: "last name+team" };
  const initial = sameLast.filter(r => norm(r.name).startsWith(first[0] || "#"));
  return initial.length === 1 ? { sleeper: initial[0].id, how: "initial+last+team" } : null;
}

// Update the mapping with new market metadata. Returns how many were added and left unmatched.
export function updateMapping(map, { kalshiMeta = [], polyMeta = [] }, idx, now = new Date().toISOString()) {
  map.kalshi ||= {}; map.poly ||= {}; map.unmatched ||= {};
  let added = 0;
  // game markets first: their tickers name the player's team, which season-long markets don't
  const kOrder = [...kalshiMeta].sort((a, b) => (kalshiTeam(b) ? 1 : 0) - (kalshiTeam(a) ? 1 : 0));
  for (const m of kOrder) {
    const kid = m.custom_strike && m.custom_strike.football_player;
    if (!kid) continue;
    const name = kalshiName(m), team = kalshiTeam(m), old = map.kalshi[kid];
    if (old && (old.team || !team)) continue;          // matched already (re-checked once if it was matched without a team)
    const teams = team ? [team] : eventTeams(m.event).map(sleeperTeam);
    const hit = matchName(name, teams, idx);
    if (hit) { map.kalshi[kid] = { ...hit, name, team }; delete map.unmatched[`k:${kid}`]; if (!old) added++; }
    else if (old) old.team = team;                     // keep the earlier match; don't re-check again
    else map.unmatched[`k:${kid}`] = { name, teams, source: "kalshi", seen: now };
  }
  for (const m of polyMeta) {
    const isPlayer = /touchdowns|passing|rushing|receiving|receptions|longest/.test(m.type || "") && !/^team_/.test(m.type || "");
    if (!isPlayer || map.poly[m.id]) continue;
    const name = polyName(m), teams = polyTeams(m.event);
    const hit = matchName(name, teams, idx);
    if (hit) { map.poly[m.id] = { ...hit, name }; delete map.unmatched[`p:${m.id}`]; added++; }
    else map.unmatched[`p:${m.id}`] = { name, teams, source: "polymarket", seen: now };
  }
  map.updated = now;
  return { added, unmatched: Object.keys(map.unmatched).length };
}
// Does any open market have a player we haven't matched? Names that failed in the last 24 hours wait, so a
// market that can't be matched (e.g. "No Touchdown") doesn't cost a player-list download every run.
export function needsLookup(map, { kalshiMeta = [], polyMeta = [] }, now = new Date().toISOString()) {
  const waiting = key => { const u = (map.unmatched || {})[key]; return !!u && Date.parse(now) - Date.parse(u.seen) < 864e5; };
  return kalshiMeta.some(m => { const id = m.custom_strike && m.custom_strike.football_player; if (!id) return false;
      const old = (map.kalshi || {})[id]; return old ? !old.team && !!kalshiTeam(m) : !waiting(`k:${id}`); })
    || polyMeta.some(m => /touchdowns|passing|rushing|receiving|receptions|longest/.test(m.type || "") && !/^team_/.test(m.type || "")
      && !(map.poly || {})[m.id] && !waiting(`p:${m.id}`));
}
