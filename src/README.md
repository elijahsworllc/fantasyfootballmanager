# Source

`index.html` at the repo root is generated. Edit the files here, then rebuild:

    python3 tools/assemble.py

- `head.html`: document head, all CSS, page skeleton
- `engine-v1.html`: the original data engine (lines from `"use strict"` (348) up to the `/* ---------- navigation + hero ---------- */` marker are kept: lineups, blueprints, sims, trade finder, waivers)
- `ui.js`: views, navigation, render loop, space background and crystal ball
- `ui2.js`: kickoff times, Thursday bulletin, tap feedback, warp transition
- `ui3.js`: Start/sit, Trade and Compare tools
- `ui4.js`: My Rankings and Team review
- `ui5.js`: accounts (Supabase) and sync
- `ui6.js` to `ui12.js`: later tools and chrome (see ROADMAP.md)
- `ui13.js`: Trade Optimizer v3 (FFU Index pricing, season sim per league, offers that lean your way, market panel)
- `ui14.js`: hologram header: High priority red alert, mission feed, fly-bys
- `ui15.js`: Week Path home (five weekly stages, Today's games, how-to popups, tour) and Matchup Preview
- `powaivers.js`: Playoff Prep waiver targets and schedule edge (player-weeks from `ptrades.js`)
- `playoffs.js` + `playoffs.css`: Playoff Prep (clinch math, scenarios, playoff odds, roster vs the playoff schedule); math checks in `tools/pomath.js`, screen test in `tools/playoffs.js`
- `ptrades.js` + `ptrades.css`: Playoff Prep → Playoff trades (trades scored on your playoff-week lineup, sellers first, deadline-aware); test `tools/ptrades.js`
- `scout.js` + `scout.css`: Leaguemate Report (scout any Sleeper manager: record, titles, trades, saturation, activity, shark-to-fish rating, data checks); server side `api/_lib/app/scout.js`; screen test `tools/scout.js`
- `weather.js`: game weather (NWS forecast) and the projection multiplier it applies
- `ddd.js` + `ddd.css`: FFU DDD deep dive at the top of the team page: the call, league map, the facts ranked against the league, jointly simulated trade paths easiest first, trade block, this week; screen test `tools/ddd.js`
- `datacenter.js` + `datacenter.css`: Data Center (edges only): late-swap pivots (a Questionable/Doubtful starter whose inactive news lands after every eligible bench player locks → a free agent who plays later) and block-their-fix (take the free agent your opponent needs first), each valued in win chance and shown only at +0.5% or more; everything checked and cut is listed. Screen test `tools/datacenter.js`
- `galaxy.js` + `galaxy.css`: the slow star-dust galaxy around the Home hero ball (1100px and wider), drawn from the ball's own frame
- `snap.js` + `snapline.js` + `snap.css`: The Snap, the intro film (`/the-snap.mp4`) over the sign-in screen, and its opening words. Plays once for new visitors; the rules are in the small script in `head.html`. `?intro` plays it again when signed out
- `signin-ball.js`: the star cluster football on the sign-in screen and the Home hero, the same stars the film ends on
- `landing.js`: while the ball flies in, background screen updates wait, then run one at a time; the menu and side column refresh once per burst of updates
- `jump.js`, `jump.css`: the jump from the sign-in screen to Home (Jan 1): the football collapses, the camera flies into it, hyperspeed, and the slow drift onto Home. Also its sound (`HUM.graph`) and the football’s seat on every screen size (`HSEAT`)
- `cinema.js` + `cinema.css`: the open fades in from black behind the first stars, and the low hum under the jump (Web Audio, Settings → Intro sound)
- `leagues.js`: Your leagues panel on Home (lanes, sorts, first move and trade capital for teams in the middle)
- `spectrum.js` + `spectrum.css`: the contend-to-rebuild scale on Home and the FFU team score. Keeps the leagues as they last stood on the device (`spxSnap`), so a reopen draws the scale and the list in their real order from the first frame
- `picks.js` + `picks.css`: rookie picks across leagues: the Rookie picks order and filters in Your leagues, and Rebuilder's Max points races
- `nav.js` + `nav.css`: navigation rail V5 (wide / slim, Right now, the five week stages, leagues that need you); `nav.css` is added to the head's styles by `assemble.py`

Tests (Playwright, all network mocked): serve the repo root on port 8765, then
`node tools/run.js <shots dir>` (full app flow) and `node tools/auth.js <shots dir>` (accounts).
`MOCK_LEAGUES=30 node tools/look.js <shots dir> 1440 900 tag` saves the home screen with 30 mocked leagues (HOVER, PRE, EVAL env options in the file).
- `offseason.js` + `offseason.css`: Off Season (opens by itself after week 17; `?offseason` opens it early on one device): rookie pick board, every team's assets, direction, picks and targets, league dates. Entries saved per league as `off:<league id>` and `mny:<league id>`
- `rookies.js` + `rookies.css`: the next rookie class inside Off Season: rankings, player data, mock drafts of your own leagues, news. Data from `backend/rookies.mjs` nightly (`/api/app/rookies`, falls back to `/rookies-<year>.json`); edit `backend/rookies-board.json` to move or remove a prospect
- `commish.js` + `commish.css`: Commissioner (shown to people who own or co-own a Sleeper league): a league toolbar, a season checklist in five stages, dues, messages with send days, who's back, rule book, settings against your usual setup, and new league templates. Entries under last season's league id: `mny:` (dues), `off:` (dates), `com:` (rules carry over, `y[year]` holds that season). Shared rule books: `api/_lib/app/rules.js` + `rules.html` at `/rules/<id>`. Send-day alerts: `op=commish` in `api/push.js`. Test `tools/commish.js` (`NONE=1` for someone who runs no league).
