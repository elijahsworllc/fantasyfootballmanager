# Command Center — Build Notes & Roadmap

Owner: jahswor (Sleeper user_id 1064668485038567424) · Started Oct 12, 2026

## V1 shipped: Lineup Command Center (index.html)
Single-file mobile web app. Runs entirely in the browser against Sleeper's public API (CORS-enabled, no auth).

**Data sources (all verified live):**
- `GET /v1/user/{username}` → user_id
- `GET /v1/state/nfl` → season, week
- `GET /schedule/nfl/regular/{season}` → per-game status: `pre_game`, `in_game`, `complete`, `canceled` (used for byes, locks, canceled games)
- `GET /projections/nfl/{season}/{week}?season_type=regular&position[]=…` → Rotowire stat projections + player meta + injury status (~2 MB, one call)
- `GET /v1/user/{id}/leagues/nfl/{season}` → ~89 leagues (71 active, rest best ball / pre-draft)
- `GET /v1/league/{id}/rosters` and `/matchups/{week}` per league (6 concurrent)

**Logic:**
- Scoring: dot product of projected stats × each league's `scoring_settings` (matches Sleeper's own pts_ppr within ±0.05 on standard leagues; handles TEP, PPC, first downs, bonuses that are stat keys). Kicker 50+ bucket aliased to 50–59.
- Availability weights: Out/IR/PUP/Sus/NA/DNR/COV = 0, Doubtful = 0.2, Questionable = 0.85; bye/canceled/no-team = 0.
- Optimizer: locked players (game in_game/complete) stay put; open slots filled most-restrictive-first (QB → … → FLEX → SUPER_FLEX). Optimal for nested slot eligibility.
- Flags: Must fix (empty slot, Out/IR/Doubtful, bye, canceled, no team), Check (Questionable + league auto-sub count from `settings.max_subs`, healthy player stuck in IR slot), Upgrade (gain ≥ threshold, default 1.5), Note (open roster spots).
- Matchup: projected score vs opponent (actual points for finished games) + rough win %.
- Players tab: exposure across leagues, injured/bye filter, start/sit mismatch filter.

**Known limits:**
- Sleeper API is read-only: lineup changes still happen in Sleeper.
- API doesn't expose whether a user set an auto-sub on a player.
- Schedule has dates, not kickoff times; "locked" comes from game status.

## V1.1 shipped: Blueprints (Oct 12, 2026)
Automated version of Dynasty Domain's $79 team review / $97-a-year Blueprint, for every team at once.
- Dynasty + redraft values from FantasyCalc's public values feed (matched per league: QB count, team count, PPR). Commercial launch needs their permission or our own value model.
- Pick ownership from Sleeper `/league/{id}/traded_picks`; next year's picks tiered Early/Mid/Late by the original team's win-now rank.
- Per team: win-now rank (best lineup by redraft value), future rank (players RB<=24 / WR,TE<=25 / QB<=27 plus picks), archetype (Juggernaut, Win-now, Rising, Middle, Rebuilding, Full rebuild), A–F positional grades, value-weighted age, 2-season value outlook from age curves.
- Rule-based strategy with named trade partners (contenders weak at the position you sell; non-contenders strong where you need).
- League map scatter and team table per league.

## V1.2 shipped: Crystal Ball (Oct 12, 2026)
Floating orb on every screen. Data only, no AI calls. Smoke animation is 1.1s on the first ask, 0.45s on follow-ups within 2 minutes, tap to skip, off with reduced motion.
- Start/Sit: 2+ players, one league (that league's scoring, injury weighting) or all leagues (per-league table where scoring flips the call). Confidence = P(A outscores B) with sd = 45% of projection.
- Trade check: players and picks; value with a stud premium (power mean, exponent 1.3), win-now and future rank before/after, grade changes, weighted by the team's Blueprint archetype. Verdicts: Smash accept, Accept, Fair, Lean decline, Decline.
- Compare: dynasty value, 30-day trend, age, this week's points, your exposure.
- Each answer shows the data behind it and what would change the call.

## V1.3 shipped: speed, waivers, trades, backend (Oct 13, 2026)
- **Instant open:** every Sleeper/FantasyCalc response is saved in the browser's Cache Storage. The app paints from the saved copy, then refreshes quietly. `sw.js` keeps the app shell available offline (network-first, so updates still land).
- **Waivers tab:** per league, fills for lineup holes and real upgrades (league scoring), dynasty stashes worth more than your weakest bench piece, a drop suggestion, and a FAAB bid. Bids come from every winning FAAB claim in your leagues this season, bucketed by value tier (Depth <300, Useful <1000, Starter-level <2500, Impact) as a share of budget, then scaled by how that league bids. Shows league bid history and who has the most FAAB left. Cross-league "best adds" list with Sleeper's 24h trending adds.
- **Trades tab:** partners ranked by roster fit (their surplus vs your needs and vice versa, contender/rebuilder complement) and real activity (trades and moves this season, last move). Suggested 1-for-1 or 2-for-1 offer from your surplus and picks, priced with FantasyCalc and leaning slightly toward them; one tap sends it to Crystal Ball. Trade market search shows every real trade for a player across your leagues.
- **Today card:** day-aware nudge at the top of the Queue (waiver night, Thursday kickoff, trade window, game day).
- **Backend (GitHub Actions, free on a public repo):**
  - `alerts.yml` runs every 15 minutes on Thu/Sun/Mon (UTC) and sends one push per New York window (Thu 6:30pm, Sat 9pm, Sun 8:30am / 11:30am / 3pm / 7:15pm, Mon 6:30pm) via ntfy.sh. Needs the `NTFY_TOPIC` repo secret. State lives on the `data` branch.
  - `market.yml` runs nightly (~5:20am ET): writes `market.json` (all completed transactions in your leagues, no usernames) and a daily FantasyCalc value snapshot to the `data` branch. The app reads it from raw.githubusercontent.com and only fetches the last two weeks live.
  - Data on the `data` branch is public (league IDs, roster numbers, player IDs). Move to a private store before adding other users.

## V1.4 shipped: Direction + Trade Finder (Oct 13, 2026)
Replaces the Trades tab. First decides which way each team should go, then finds the trades that get it there.
- **Season simulator:** 1,000 simulated seasons per league from your real record and points (Sleeper roster settings), the actual remaining schedule (`/league/{id}/matchups/{week}` for future weeks, cached), and each team's weekly strength. Strength blends real points per game with the best lineup's projection (this week + next week, so byes don't zero a player; long-term injuries discounted), weighted toward real scoring as the season goes on. Handles median-scoring leagues. Then plays the playoff bracket (top seeds get byes).
- **Outputs per team:** playoff odds, bubble risk (chance to finish first team out), title odds vs league average, remaining schedule difficulty, games back, and leverage (what +6 pts/week does to your playoff odds).
- **Direction, 8 levels:** Stay the course, All-in, Contend, Push now, Retool, Sell, Rebuild, Teardown. Limbo = 20–60% playoff odds; Push if one upgrade gets you to 55%+, otherwise Retool (young core) or Sell. Every verdict shows the numbers behind it.
- **Trade Finder:** buy offers (players who raise your lineup, mostly from sellers, paid with bench pieces and picks) and sell offers (your veterans to teams whose lineup they improve, for youth and picks). Each offer is re-simulated for both sides: your playoff/title odds or future rank, their playoff odds or young value. Shows FantasyCalc value balance, accept odds (value, fit for them, how often they trade), market comps from your leagues, 30-day value trend (buy-low / sell-high), and a ready-to-send message for the other manager.
- **Paths compared:** Hold vs best Buy vs best Sell, run through the same simulated seasons, with a close-call warning when the other path is realistic.
- Known limits: playoff spots stand in for payout spots; divisions aren't modeled; FantasyCalc's public trade database isn't wired in yet (comps come from your own leagues via `market.json`).

## V2.0 shipped: redesign (Oct 13, 2026)
- **Design system:** night-stadium navy field (light theme too), violet signal color shared with the Crystal Ball, severity colors only where they carry meaning. Unbounded for titles and big numbers, Geist for everything else, sentence case throughout, tabular digits.
- **Navigation:** floating glass dock (Lineups, Waivers, Crystal Ball orb, Direction, Teams) with a sliding indicator; large title that tucks into a glass bar on scroll; segmented controls for Needs action / All leagues and Team reviews / Player exposure.
- **Lineups hero:** a lineup-health ring (must fix / to check / upgrades / set) that sweeps in once on open; the legend filters the list.
- **Motion:** View Transitions between sections, sliding indicators, shimmer skeletons while a section builds, Crystal Ball sheet rises in. All motion respects reduced-motion.
- Waivers opens with a stat strip; bid methodology moved into "How bids are set".

## V2 shipped: Space redesign (Oct 14, 2026)
Same data engine (lineups, Blueprints, Direction sims, trade finder, waivers, Crystal Ball); new interface on top.
- Look: live space background (nebulae, twinkling stars, random shooting stars, drifting footballs, helmets, trophies, goalposts and jerseys), film grain, frosted-glass surfaces, Barlow Condensed italic display type, cyan-to-violet gradient buttons. One motion language: sections rise and come into focus in sequence.
- Crystal ball: canvas particle engine (~2,000–2,600 points: glass shell, spiral core, orbit rings, stand, dust). Materializes bottom-up with a scan ring, dissolves into a vortex, thinks while answering. Particles have momentum: the cursor pushes them, swipes fling them, taps send a shockwave, and a spring that stiffens with distance pulls them back.
- Connect → live scan screen (league counter + names streaming) → Home.
- Home: ask bar with plain-words parser (player names → Start/sit, "for"/"trade" → Trade check, "better"/"value" → Compare, "out" → Must fix, "waiver", "brief"), Must fix / Monitor / Start-sit tiles, weekly brief, My teams (A–Z, Contending, Rebuilding sorts; Contend / Rebuild / Undecided filters). Scores = win-now and young-asset value relative to the best team in the league (0–100).
- Must fix: every Out/IR/Doubtful/bye/empty starter grouped by player, soonest kickoff first, the bench swap per league, Open ↗ to the Sleeper team page, done checks + progress. Monitor and Start/sit tabs reuse the lineup cards.
- Team: scores with league rank, direction switch (Contend / Undecided / Rebuild, suggestion from the Blueprint archetype, saved per league on the device), grades, trade recs from the trade finder filtered by direction (buy for contend, sell for rebuild, best of both when undecided) with market lines, accept odds, pitch text, Crystal Ball check; trade chips / move-off list; this week's lineup card.
- Weekly brief: generated on demand from the scan (theme, story, projected wins, fixes, coin flips, three items that link to the fix, long-game note on undecided teams).
- Nav: Home · Must fix (badge) · crystal ball · Waivers · Players (exposure + team reviews).

## V2.1 shipped: one flow (Oct 14, 2026)
Reorganized around the order you actually manage a team: diagnose, trades, offers, lineups, waivers. Time-sensitive lineup work always jumps the line.
- **Pinned crystal ball** on every screen. It reads what you type live (players by full name, last name, first name, nickname or typo; your leagues by name; NFL teams; positions; picks) and shows what it heard plus the best 3–5 actions. Enter runs the top one; arrows pick another. Examples: "start bijan or puka", "sell davante", "trade for waddle", "is the commish league a rebuild", "top 12 rb dynasty", "what did ceedee cost", "chiefs".
- **Spin or shake to ask:** flick the small ball in the bar (or the big ball on the Ask screen) to send; shake the phone to ask too (Settings toggle; iPhone asks for motion permission once).
- **Game plan rail** under the bar: 1 Diagnose · 2 Trades · 3 Offers · 4 Lineups · 5 Waivers, with live badges. The urgent step turns red and scrolls into view.
- **Top-left menu:** Right now (must fix, game-time, better lineups, brief) · the game plan with status lines · every tool · jump to any league (search, soonest lock first).
- **Home:** Thursday/early-game card condensed (counts, the most urgent fix, the rest behind "Show more"), or a Next-lock card; tiles; game plan; teams sorted by next lock by default.
- **New screens:** Diagnose (cross-league season sims, limbo first), Trades hub (trade finder per team, trade check, compare, trade market search), Offers (every copied trade message is tracked: waiting / countered / accepted / declined, nudge after 2 days, acceptance rate).
- **Dock:** Home · Lineups · ball · Trades · Rankings (Waivers lives in the rail and menu).
- **Rankings:** tiers that break where value drops off, 30-day risers/fallers, value bar, age, PPG, and per player a "why he's here" panel (tier spread and cliff, market rank, age curve, production rank, last-3 trend, target share/snaps/carries, 30-day value move, matchup in weekly mode, your exposure) with a weekly points sparkline.
- Known limits: offers are saved on this device only; FantasyCalc volatility/tier fields are used only when present.

## Trade market database (plan)
Goal: trade recs backed by real trades in identical league types, plus market deviation (who is selling above or below value right now), owned by us instead of depending on FantasyCalc.
- Collect: Sleeper `/v1/league/{id}/transactions/{week}` trades (adds, `draft_picks`, timestamps), snowball-crawled from our leagues → every manager in them → their leagues, under Sleeper's rate limits. Extends `backend/market.mjs`.
- Store per trade: league fingerprint (dynasty/redraft, SF/1QB, teams, PPR, TEP, starters), both sides' players and picks, each side's record and archetype at the time.
- Model: per league-type bucket, fit market values so each trade's sides balance (regularized, recency-weighted, outliers dropped), refreshed daily.
- Signals: market vs consensus value (deviation), 7/30-day trend, volume, cohort shifts (e.g. RBs 30+), what contenders vs rebuilders actually pay.
- Recs: real trade shapes from the same bucket, filtered to what a partner can supply, scored by fairness at market price + fit with the team's direction + positional need, shown with comps ("19 trades in SF 12-team, last 30 days").

## Idea board (future)
### Sleeper companion extension: make the moves where you play
Goal: no gap between the Command Center and the actual lineup. Suggested swaps, waiver claims and trade offers are applied in Sleeper with one tap, from inside Sleeper.
- **Why an extension:** Sleeper's public API is read-only and has no plugin system. The Sleeper mobile app can't load extensions; sleeper.com in a desktop or mobile browser can.
- **Form:** a browser extension for Chrome/Edge (desktop) and Safari on iPhone/Mac (Safari Web Extensions). It reads the Command Center's suggestions for the league you're viewing and overlays them on Sleeper's own pages: lineup swaps highlighted with an "Apply" button, waiver adds with the suggested bid, trade recs prefilled in Sleeper's trade screen.
- **How actions happen:** with the user's own signed-in Sleeper session in their own browser, either by driving Sleeper's web UI or by calling the same endpoints the web app uses. Always shown first, confirmed by the user, one league at a time. Never stores the Sleeper password.
- **Open questions to settle before building:** Sleeper's terms of service on automation; how often Sleeper's web app changes (maintenance cost); rate limits; whether to ask Sleeper about an official partnership or developer access instead.
- **Prerequisites:** accounts (so the extension and app share suggestions), hosted suggestions per league, then the extension.
- **Batch mode (the main reason to build this):** one review screen that applies every lineup fix across all leagues at once. Built for the late-news crunch: NFL inactives drop about 90 minutes before kickoff, and some game-time decisions come minutes before lock, which leaves managers with many leagues scrambling.
  - **Contingency plans set ahead of time:** for each Questionable starter, "if he's ruled out, start X" per league, defaulting to the Command Center's best healthy bench option. When the status flips to Out, the whole plan is ready to apply in one tap across every affected league.
  - **Pre-game watch window:** from ~2 hours before each kickoff slot, the alerts job checks Sleeper injury status every few minutes (today it runs every 15) and pushes "Player X is OUT: apply your plan in 6 leagues" with a link straight to the batch screen.
  - **Safety:** only swaps whose replacement hasn't locked yet; skips any league where you've already changed the lineup; shows a result per league (applied, skipped and why).

## Accounts shipped (Oct 14, 2026)
Supabase project `uxqevvuqibqvypwpccjz`, called directly over its REST endpoints (no SDK). The app holds only the publishable key; it works the same without an account.
- **Login with email or phone** plus password. Phone numbers are normalized (10 digits → +1) and verified by a 6-digit text; that needs an SMS provider (e.g. Twilio, about a cent per text) switched on under Authentication → Sign In / Providers → Phone. Until then the app says phone sign-in isn't on yet.
- **Stay signed in** checkbox (on by default): the session lives in the device's storage; unchecked, it's kept only until the app is closed. Sessions refresh automatically.
- Forgot password (email link → "New password" sheet), show/hide password, strength meter, plain-English errors.
- **Sync:** Sleeper username, rankings, team directions, done checks and settings go to one `user_state` row per user, 1.5 s after any change. Signing in on a new device pulls them down and rescans.
- Entry points: "Take control of your command center" card on Home (dismissible), "Have an account? Sign in" on Connect, account button in the header, account row in Settings. Account sheet: sync now, sign out, delete account (tap twice).
- Setup: `backend/supabase.sql` (table, row-level security so each user only sees their own row, `delete_me()` function). Site URL in Authentication → URL Configuration must be the app's address so email links come back to it.

## Fix: V2.1 restored (Oct 14, 2026)
The accounts build (05290fb) was made from the V2 code and dropped the whole V2.1 "one flow" release (pinned crystal ball, game plan rail, menu, Diagnose / Trades / Offers screens, spin and shake to ask, richer rankings). Restored by a three-way merge of V2 → V2.1 onto the accounts build; the three overlapping spots kept both sides, with the account button added to the V2.1 header. V2.1's code now lives in `src/ui6.js`; `tools/assemble.py` keeps engine lines 348–1774. Full app and account tests pass.
**Rule for every session:** pull `main` first, edit `src/`, run `python3 tools/assemble.py` and both tests before pushing.

## V2.2 · clarity pass (Oct 18, 2026)
Review found the features solid but the way around them scattered: four overlapping navigation systems, a tall pinned header, and Home burying the team list.
- **One navigation:** bottom bar is Home · Lineups · Ask (ball) · Trades · Teams. The numbered game-plan strip and the duplicate list on Home are gone. The menu is a grouped index: team search, This week, Trades, Players & teams, Account.
- **Back works everywhere:** inner screens have a back button, and the phone's swipe/back gesture walks back through screens (history state).
- **Teams screen** (new dock tab) merges Diagnose and Team reviews: *Now vs future* (value today vs in two seasons, position grades) and *Playoff odds* (1,000 simulated seasons). Every card opens the team's full diagnosis and trade recs.
- **Home:** urgent card and Must fix · Game-time · Upgrades counts, then *This week* (only what needs you: waiver night, teams with no lane, offers waiting, the brief), then **My teams**.
- **My teams sort and filter:** sort by Next lock, Record, Win-now rank, Future rank, Youngest, Playoff odds, A–Z. Filter by Contend, Rebuild, Undecided, Lineup issues, Young core (<25.5), Aging (27+). Each row shows record · now rank · future rank · avg age, plus a summary line and what the sort means.
- **Search (crystal ball) as a navigator:** keywords act as designators (trade, sell, buy, value, diagnose, compare, rank, waivers, lineups, offers). It finishes player and league names as you type, using only names that exist, and infers intent from players, leagues and teams ("sell lond" → Sell George London in Gridiron; "gridiron value" → that team's diagnosis). Empty search shows Go-to chips, suggestions from your data, and recents.
- **Naming:** Must fix · Game-time · Upgrades everywhere. No more "Step X of 5".
- **Header:** Sign in moved to the menu (header shows your initial once signed in). While scrolling down, the top row slides away and the search stays pinned, without shifting the page. The account banner is now one line.

## V2.3 · offers inbox, game-day run, links that land (Oct 19, 2026)
**Verified first:** Sleeper's public API never returns pending trade offers. In 401 recent transactions across 40 leagues, every trade listed was already completed. Sleeper's app-link file (sleeper.com/.well-known/apple-app-site-association) only hands /topics, /channels, /topic and /message to the app, so /leagues/... links open the mobile website, which asks you to log in.
- **Offers inbox (Offers → Received):** log a received offer in the trade builder (about 20 s). It's graded **Lowball / Close / Smash accept** from the full trade check: value change, win-now rank before and after, future rank before and after, and whether it fits your contend or rebuild plan. Up to 3 counters built from the real rosters (ask for a player at your weakest spot, add a pick, keep a piece, or swap down), each with the new value gap, a ready-to-copy message and a "Check" button that runs it through the full trade check. Work through them one at a time or as a list. Accept, Decline, Re-grade.
- **Game-day run:** every league with a decision before its lock, soonest first. Each league shows only the real moves ("WR: Start Ladd Henry for Caleb Legette"), what to check before kickoff, and projected points before and after. Open in Sleeper; when you come back it asks "Done?" and goes to the next league. Any Open button elsewhere also offers "Done ✓" when you return.
- **Link test:** a one-time card on Lineups lets you try the app link (league chat, /channels/{id}) and the website (/leagues/{id}/team) on your phone and keep whichever works. You can switch later in Settings.
- Build: the engine slice in tools/assemble.py now ends at a marker instead of a fixed line number, and mock game dates follow the calendar so the tests never go stale.

## V2.4 · recent trades feed (Oct 27, 2026)
Trades screen → **Recent trades**: every completed trade from the last 3 weeks across all leagues (All / My trades). Each shows the league, the date, what each team got, and, once the season sim has run, each team's **playoff odds, rest-of-season rank (projected weekly lineup in that league's scoring) and future-value rank before → after**, plus lineup points per week. "Before" undoes the trade on today's rosters and re-runs the same simulation used on Teams → Playoff odds. PC link: https://elijahsworllc.github.io/fantasyfootballmanager/

## Domain live: fantasyfootballuniverse.com (Nov 14, 2026)
- Hosted on Vercel (project `fantasyfootballuniverse`, team Elijah), deployed from `main` on every push. Builds from other branches, including `data`, are skipped by the project's ignored-build-step setting.
- DNS at Porkbun: A @ 216.198.79.1 and 64.29.17.1, CNAME www 3701dc8043c48dad.vercel-dns-017.com; www redirects (308) to the bare domain. TLS certificate auto-renews.
- Push alerts now link to https://fantasyfootballuniverse.com/. GitHub Pages stays up as a fallback.
- Supabase: Site URL should be the new domain, with redirect URLs for both domains.

## Fix: trade builder (Nov 21, 2026)
- Identical picks (two "2027 2nd (Early)") are separate assets now: both can be added, and removing one keeps the other. Every asset has a unique id (picks: season-round-original team).
- IR and taxi players are listed and tagged (new "IR / Taxi" filter), with injury tags. The roster list no longer stops at 40 assets, and picks from every round show (was rounds 1–4 only). Picks you own from another team say whose they were.
- The full trade check now values picks exactly as the builder shows them (tiered by the original team's strength). Before, a pick could show 2,400 in the builder and count as 0 in the verdict when its name didn't match FantasyCalc's.
- Offers inbox counters use the same asset list.

## Trade values: show the math + redraft fix (Nov 21, 2026)
- **"?" on every asset** in the trade calculator opens a ledger: market value and its source settings, overall and position rank, volatility range, 30-day trend, redraft value, this league's weekly projection, age rule, roster slot, and the exact number used. Picks show the tier rule (original team's win-now rank), the FantasyCalc key used and any fallback estimate. **Show the math** under the bar breaks down both sides, the stud premium and the gap. Every sheet lists the league settings the market value doesn't price in (TE premium, PPC, 6-pt pass TD, extra starters, IDP…).
- **Fix:** redraft leagues were priced with dynasty values. The value key now carries the league format (redraft → FantasyCalc redraft market).
- Pick provenance is stored on each pick (how its value was found).
- Full value-model audit and plan: `command-center/value-model-audit.md` in the project.

## Value model A: league-scoring adjustment (Nov 21, 2026)
Each player's projected stat line (this week's Sleeper projection) is scored twice: in the league's own rules and in the standard scoring the market value assumes (4-pt pass TD, the priced PPR, no bonuses). The ratio, relative to the typical starter (so a rule that lifts everyone equally changes nothing), is applied at 50% strength and capped at −25% / +35%. Players with no projection this week get their position's typical ratio. It flows through everything that uses values: the trade bar, the full check, team values and ranks, the trade finder, counters. It's a "League scoring" row in each player's "?" ledger (market value × multiplier, with both point totals). It can be turned off in Settings. Test leagues with TE premium +0.5: TEs ≈ +10%, other positions unchanged. The strength (alpha) will be calibrated against real trades in step B.

## Value model B: calibrated on 771 real trades (Nov 21, 2026)
Inputs: every completed two-team trade in the user's leagues (data branch market.json), valued with the daily FantasyCalc snapshot nearest each trade. League scoring, positions and season projections come from the new `calib.yml` job (data branch calib-inputs.json). Scripts are in the session notes (offline Python).
- **Stud premium 1.3 → 1.45.** At 1.3 the side giving more pieces came out +3.9% (median, 431 uneven trades); at ~1.45 it breaks even.
- **League-scoring adjustment taken out of trade prices.** 85 of 89 leagues are TE premium and 51 use 6-pt pass TDs, but trades don't price it: the TE-receiving side got fair market value (median +0.5%, 143 trades), and every positive strength made the fit worse. Prices stay at market. The scoring difference is shown as a **"+X% here" edge tag** (buy/sell signal) and scales **win-now lineup strength** (redraft value × scoring ratio). Opt-in setting to price trades by scoring.
- **Context for every gap:** real trades are looser than "±5% = even". Median |gap| 19%, only 13% within ±5%. The bar now says "closer to even than N% of the 771 trades made in your leagues this season".
- Caveats: snapshots start Oct 13 (earlier trades use that day's values); only the top ~420 players and plain pick prices are in the snapshot; snapshots are 12-team PPR. The calibration should be re-run monthly as trades accumulate.

## FFU in-house values (Nov 22, 2026)
Decision: FFU's own market values, built from trades in our users' leagues, replace third-party values over time.
- **Model (backend/inhouse.mjs, nightly):** each asset gets a factor on the market price on the day of the trade, chosen so real trades come out as fair as possible. Huber loss limits lopsided trades. A ridge pull toward the market price fades as an asset shows up in more trades. 90-day half-life. Stud premium 1.45. Strength (lambda) tuned on a validation window and scored on the newest 20% of trades, which are never used for tuning.
- **First result (771 trades, own leagues only):** held-out mean gap 15.9% → 15.0%, fairer on 87 vs 62 of 155 trades, median 13.2% → 14.0%. A modest gain; volume is the limit.
- **Database growth (backend/crawl.mjs, nightly):** seeds (platform users) → their league-mates → those people's leagues → completed trades. Bounded per run (250 new users, 600 leagues, ~600 calls/min). Stores ids only. Data branch: trades-db.json, crawl-state.json.
- **In the app:** values = market × FFU factor (dynasty leagues; players and pick classes). Ledger row "FFU in-house" shows the factor, the trade count and the database size. "Show the math" shows the held-out result. Settings: FFU in-house or market only.
- Next: move the trade store to Supabase once it outgrows a JSON file; add platform users as seeds automatically; fit per league shape (SF/1QB, TEP) once there's enough data; drop the market anchor for players with deep trade history.

## Value model C: second source, DynastyProcess (Nov 22, 2026)
- `backend/dp.mjs` (nightly, in market.yml) writes `dp.json` to the data branch: DynastyProcess values (FantasyPros expert consensus) joined to Sleeper ids. Free; GPL-3 repo, FantasyPros terms underneath, so revisit before charging.
- App: mapped onto each league shape's market scale by rank. Shown as "Experts' value" in every dynasty player's "Show the math", with how far the market sits from it. Players the market doesn't price get the expert value (tagged "expert value") instead of 0. Redraft leagues: unchanged.
- Not in the price: on 2,890 trades, a 25% blend raised the median gap 15.1% to 16.0%, and expert-market gaps didn't predict market moves (`tools/calibration/dp_eval.py`, `dp_lead.py`).

## V3 command-center look (Nov 23, 2026)
- New default look (`src/ui8.js`, `body.cc`): photographic Milky Way sky (Solar System Scope 8K, from ESO imagery, CC BY 4.0, color-graded; `sky-4k.jpg` / `sky-8k.jpg`, WebGL with a CSS fallback), dark glass, Space Grotesk headlines and Inter body. Settings → Look → Classic (or `?classic`) restores V2.
- Desktop (1100px and up): tool rail on the left with every tool, tool colors and live badges; content centered; side column (1380px and up) with Needs attention, Next lock and your 30-day movers. Phone keeps the dock; the menu gains Managers and Scoring edges.
- **Scoring Edges** (new): per player, how much more or less he scores in each league's rules than standard scoring (vs a typical starter), since trade prices follow standard scoring. Buy (other teams), Hold (yours, underpriced), Sell (yours, overpriced). Build offer / Shop him open the trade builder.
- **Managers** (new): every league-mate from this season's trades in your leagues: trades and last trade, what they buy and sell by value, pricing (median gap at today's values), trade fit 0–100 (35% activity, 30% direction complement, 20% your strength where they buy, 15% recency), and a pitch that opens the trade builder.

## Managers and Scoring Edges on the FFU database (Nov 23, 2026)
- Crawler records each league's roster owners (`trades-db.json` → `owners`, refreshed every two weeks), so trades tie to people across leagues.
- `backend/managers.mjs` (nightly, after the in-house fit) writes `managers.json`: per manager, trades this season across the whole database, leagues, partners, value shares bought and sold by position, and pricing = median gap with each trade valued on its own day's market snapshot (redraft trades count for activity, not pricing).
- Managers view uses those profiles (falls back to the user's own leagues at today's values for anyone not crawled yet). Scoring Edges now subtracts what trades already pay over market (in-house factor): Edge = scores − costs.

## FFU database as a product, part 1 (Nov 23, 2026)
- **Database layer** (`backend/supabase-ffu.sql`, run once in the Supabase SQL editor): `ffu_leagues`, `ffu_trades` (owner per side), `ffu_values` (daily, per asset and shape), `ffu_managers`, `api_keys` (SHA-256 hashes only) and `api_usage`, with `ffu_api_hit()` counting calls against each key's daily limit. Row level security on, no policies: server-only. `backend/db.mjs` upserts through the REST API with `SUPABASE_SECRET_KEY` and is a no-op without it, so files stay the source of truth until cutover.
- **Crawl** now has its own workflow (`crawl.yml`, every 6 hours) with higher caps (500 new users, 1,200 leagues, 800 league-mate lookups, 2,500 owner lookups per run); the nightly job no longer crawls. Both share a queued `data-branch` concurrency group (no more cancelled runs), and every data-branch publisher rebases and retries. Trade database and crawl state are stored gzipped (7MB → 1.2MB). First run with a key backfills every league and trade into the database, then only what changed.
- **Daily FFU values** (`backend/ffu-values.mjs` → `ffu-values.json` and `ffu_values`): market × in-house factor per player and pick, Superflex and 1QB, with expert values for players the market doesn't price (flagged, excluded from the API by default). Reports the share of value backed by 5+ trades (95% on Nov 23). In-house lambda grid extended to 64 (32 now wins).
- **Data API v1** (Vercel functions in `api/`, docs at `/developers.html`): `/api/v1` (status), `/values`, `/players/{id}`, `/managers/{id}`, `/trades?player|owner|league`. Key in `x-api-key`, daily limits, CORS open. Needs `SUPABASE_SECRET_KEY` in Vercel; answers 503 until then.

## FFU Index: values from trades only (Nov 24, 2026)
- `backend/ffu-index.mjs` (nightly, `ffu-index.json`): one value per player and future pick fitted only on real trades in the FFU database, no outside prices. Baseline from facts (position, age, years in the league, NFL draft slot from `player-facts.json`), each asset's own trade evidence on top, a Superflex offset by position; memory window and ridge tuned on a validation slice. Published values lean on the baseline by n/(n+10); players need 3+ trades, picks are future drafts rounds 1–5 with 20+.
- Nightly scorecard on the newest 20% of trades (never fitted), against the market price on the trade's day and against today's FFU values (market × in-house factor). Nov 24 (41,000+ trades, 8,335 held out): market 15.6% / 19.5%, FFU values 14.6% / 18.4%, Index 16.1% / 18.8% (median / mean |gap|). Two milestones tracked: beats market (independence) and beats FFU values (the gate to replace the market anchor). Neither passed yet; the Index already beats the market on the mean.
- Findings: Superflex QBs trade at ×1.22 of 1QB; rank correlation with the market 0.87 (players with 5+ trades). Value trends per player tested and left off (helped held-out trades slightly, hurt validation).
- `dp.mjs` now also writes `player-facts.json` (ids, birthdates, NFL draft slots; facts, no valuations).

## Cleaning: extreme accounts and lopsided trades (Nov 24, 2026)
- `backend/clean.mjs`, applied by the crawl and every valuation job: (1) accounts with trades this season more than 4 robust SDs above the typical manager on a log scale and at least 150 trades are discarded (threshold 244 trades on Nov 24: 17 accounts, 9,821 trades), removed from the trade database and never written to Supabase (deleted if already there), listed in `excluded.json`, sticky once excluded, seed users exempt; (2) remaining heavy traders are weighted down to count like the 99th percentile (75 trades; 102 accounts); (3) lopsided trades (gap over 75% at market, priced on both sides) are left out of fitting and manager pricing (840).
- After cleaning (held out, never fitted): market 15.8% / 18.7%, FFU values 13.6% / 16.9%; Index 16.6% / 18.8% vs market 15.6% / 18.6%.
- Managers view labels excluded league-mates ("left out of FFU values") and uses the user's leagues for them.

## Private data store (Nov 24, 2026)
- The jobs' working files (trade database, crawl state, market snapshots, fits, profiles) moved from the public `data` branch to a private Supabase Storage bucket (`ffu-data`). `backend/store.mjs pull|push` moves only what a job needs and only what changed (sha256 manifest), and refuses to run on an empty store. Crawl, nightly, alerts and calibration all use it; none of them write to git any more.
- The app no longer downloads whole datasets. It reads `/api/app/inhouse`, `/api/app/dp`, `/api/app/market?leagues=…` (only the user's leagues) and `POST /api/app/managers` (only the league-mates on screen), answered from the store and the database, cached at Vercel's edge, site origins only.
- Excluded accounts get a row in `ffu_managers` so the app and partners can see why a busy account has no profile.
- Egress budget (Supabase free tier, 5 GB/month): jobs pull about 45 MB a day (~1.4 GB/month); app reads are mostly served from Vercel's cache.
- Still to do: delete the old public `data` branch (its history still holds the dataset up to Nov 24).

## Partner program (Nov 24, 2026)
- `/developers.html#key`: self-serve key requests (name, email, project, what they'll build; honeypot; 3 per IP per day; one free key per email). The key is shown once and stored only as a SHA-256 hash in `api_keys` (plan `free`, 500/day), switched off until approved: Supabase → Table editor → `api_keys` → set `revoked` to false. Set `PARTNER_SIGNUPS=open` in Vercel to approve automatically.
- Plans on the page: Free (500/day, attribution, non-commercial) and Partner (commercial license, contact). Terms in plain words. `GET /api/v1/usage` shows a key's plan and calls.
- Free keys don't receive raw `market` prices or `factor` (FantasyCalc-derived); `internal`, `partner` and `trial` keys do.

## Live game day and the reactive sky (Nov 24, 2026)
- **Live** (rail and menu): every matchup you're in, with live scores (Sleeper), game clocks (ESPN), projected finals (points so far + each starter's projection × the share of his game left) and win chance (normal model; each starter's remaining points can miss by ~70%). Coin flips first and outlined. Refreshes every minute while games are on; rail badge and a side-panel summary while live; a toast and haptic tap when one of your matchups jumps 6+ points.
- **Reactive sky**: tints warmer as your week goes well and cooler when it doesn't, flares with a meteor on big scoring moments, leans with the pointer or phone tilt and drifts as you scroll. All motion respects reduced-motion settings.

## Polish sweep and home options (Nov 25, 2026)
- **Open in Sleeper:** Sleeper's app only claims `/channels/*`, `/topics/*`, `/topic/*` and `/message/*` (Apple's cached app-site-association, read Nov 25). League pages always open the website, a login wall on phones. Phones and tablets now get `sleeper.com/channels/{league}` (opens the league in the app), computers the team page; Settings → "Open in Sleeper goes to" overrides. The link-test card is gone.
- **Dropdowns, not bubble rows:** `chipSelect()` (src/ui10.js) replaces the home sort and filter, trade partner and position, rankings position, team lanes, Exposure and playoff-odds filters, firing the same action the bubble did.
- **No clipped text** in the next-lock card and rankings rows on phones.
- **Home layouts to try** (Settings → Home layout, or `?home=focus|launcher|hub`): Focus (up next + top 6 tools + teams), Launcher (8 tools with live status first), League hub (every league with Lineup / Trades / Sleeper buttons and search). Tools sort by use on the device; Lineups is pinned first when something must be fixed. Classic stays the default until a pick.
- **Next (pending decision):** Sign in with Sleeper (beta) for lineups, waivers and trades through Sleeper's private GraphQL (`update_matchup_leg`, `submit_waiver_claim`, `propose_trade`), token on the device only, a pass-through relay, preview + confirm + read-back on every move.

## V4 chrome and Sign in with Sleeper (beta) (Nov 25, 2026)
- **Launcher is the default home** (8 tools with live status, then the teams that need you). Classic, Focus and League hub stay in Settings.
- **Jump rail** replaces the desktop tool list: 64px of icons that expands on hover or focus and tucks away on leave. It never repeats the screen: Home, Jump (⌘K / Ctrl+K opens the searchable menu; "/" focuses the crystal ball), what needs you, tools related to the current page (recent tools on Home), and a map of the page's sections.
- **Header**: FFU lockup (orb + FFU / Fantasy Football Universe), the crystal ball inline on desktop, a status chip (Live, or the next lock countdown), week, account. The right column on Home drops "Next lock" (the header and tiles show it).
- **Sign in with Sleeper (beta)** (`src/ui12.js`, `api/sleeper.js`): connect with the Sleeper username and password (sent straight to Sleeper; only Sleeper's session is kept, on this device, in `ffu:slpTok`, never in the synced `cc:` store; only for the account the app is showing).
  - Lineups: "Set" on each must-fix row, "Make these moves in Sleeper" in the game-day run, and "Review N" to set every lineup at once. Each write reads `matchup_legs` first (refuses if the lineup changed in Sleeper since loading), sends `update_matchup_leg` with the optimal starters in slot order, reads back and marks done only on a match.
  - Waivers: "Claim $bid" on each fill and stash (`submit_waiver_claim`, drop = lowest-value bench player when the roster is full).
  - Trades: "Send this offer in Sleeper" in the trade builder (`propose_trade`, players only; trades with picks still go through Sleeper).
  - Relay: only nine named operations (query text lives server-side), site origins only, token in a header, nothing stored or logged.

## Trade Optimizer (Nov 27, 2026)
- **What it does** (`src/ui13.js`, `api/app/index.js`): a trading desk for every league. Trades → Trade optimizer finds up to 3 offers per league-mate (Best for you, Easiest yes, Market play) where both teams gain by their own direction and the prices balance.
- **Pricing**: one market price per asset (FFU value, stud premium for packages) and a worth to each team = w × win-now gain (lineup points × playoff leverage) + (1 − w) × future gain (age-adjusted value two seasons out), with w from each team's direction (your own can be set to Contend or Rebuild).
- **Search**: up to 3 of yours for up to 2 of theirs, inside the price band that manager trades at; roster room checked (one auto-drop allowed); accept odds from price vs their habits, direction fit and trade activity. Finalists get the full season sim (`evalTrade`).
- **Market signals**: FFU Index (fitted only on real trades) vs price, plus 30-day momentum. `/api/app/index` serves the value maps from `ffu-index.json`; without it the optimizer runs without the Market play option.
- **Your choices** (synced `opt:<league>`): tag players Trade (the only pieces offered) or Core (never offered); add targets from other rosters (every offer must include one).
- **Leagues**: "Optimize all" runs every league in one pass. Redraft leagues are a separate tab (FantasyCalc redraft prices, win-now only, no FFU Index). Inactive league-mates (no trades or moves this season, or none in 45 days) stay in, marked "zZ". Two-team trades only.

## Faster trade crawl (Nov 30, 2026)
- Before: 1,200 leagues per run at ~600 Sleeper calls/minute, about 28 minutes, and GitHub ran the 6-hourly schedule only 2–3 times a day. 201,977 trades from 21,680 leagues on Nov 29, with ~57,000 known leagues not yet read.
- Now: ~800 calls/minute (still under Sleeper's ~1,000), a 38-minute time budget instead of a fixed league count (up to 3,000 leagues), every 4 hours at an off-peak minute (02:11, 06:11 … 22:11 UTC, clear of the nightly job). Unread leagues go dynasty first, then keeper, then redraft. A league only moves to the back of the line once all its weeks are read.
- Store downloads: `store.mjs pull` skips files already on disk with the manifest's checksum, and the crawl keeps its files in the Actions cache between runs, so it stops re-downloading the whole trade file each time (Supabase free tier: 5 GB of downloads a month). The cache is encrypted with the store secret because pull requests from forks can read a public repo's main-branch caches.
- First run on main (Nov 30): 30,825 calls (≈2×), 2,424 more leagues read, but only 3,304 new trades (the run before: 15,939 with 16,802 calls). Failed calls weren't logged, so throttling at ~800/min can't be ruled out. The pace is back to ~670/min (`CRAWL_GAP_MS` 90), a 429 or 5xx slows the rest of the run by 25%, and the log now shows failed calls by status plus leagues read and new trades by league type.
- **Free-tier guard** (`backend/db-trim.mjs`, after every crawl): the Supabase database is only a copy for the data API and manager profiles (every tool and nightly fit reads the store files, which keep the whole season), so it keeps a rolling window: trades from the last 120 days and at most the newest 200,000 (`DB_TRADE_DAYS`, `DB_TRADE_ROWS`), daily values for 365 days, and manager profiles refreshed in the last 30 days. The crawl no longer re-sends trades older than the window. Deleted space is reused, so the database stops growing. Decided Nov 30: no paid Supabase plan. Optional: re-run `backend/supabase-ffu.sql` to add `ffu_db_bytes()`, and the log shows the database size (warning above 400 MB).

## Market price history (Nov 30, 2026)
- **Price recorder** (`backend/prices.mjs`, `.github/workflows/prices.yml`): every hour, and every half hour on game days, snapshots every open NFL market on Kalshi (371 series: game lines, team totals, player yardage/reception/TD ladders, fantasy-point lines, starter and "will he play" markets, season markets) and the fantasy-relevant Polymarket NFL game markets (lines, team totals, player props; quarter and half markets skipped). Only changed prices are written, gzipped; since Dec 3 they go to the private Supabase bucket under `history/` (`backend/history.mjs`), no longer to the public `history` branch, because Kalshi's data terms don't allow publishing its prices or handing out archived copies. The last-seen prices live in the Actions cache. First tested Nov 15 (39,094 Kalshi markets, 3,357 Polymarket markets); weeks 11–12 were missed because the first PR also carried an older crawl and stayed unmerged.
- **Player matching** (`backend/market-players.mjs`, run by the recorder): every new market player is matched to a Sleeper id and kept in `history/players.json` in the private store. Kalshi players are keyed by Kalshi's own player id, matched by name + the team in the ticker; Polymarket props by the name in the market + the two teams in the event slug; D/ST markets map to the team defense id. Sleeper's player list is downloaded only when a new player appears. On the Nov 15 snapshot (with a public ID table standing in for Sleeper's list): 99.5% of weekly Kalshi player markets matched (23,049 of 23,163).
- The Polymarket filter now also keeps events hung off a game slug (e.g. a separate player-props event); the Nov 15 snapshot had no Polymarket player props, and the run log now counts markets by type to confirm.
- Next: test market-implied projections against actual scoring.

## Your leagues on Home + navigation rail V5 (Dec 2, 2026)
- **Your leagues** (`src/leagues.js`, on the Week Path home after Today's games; replaces the long team list on the other layouts): every league in one panel. About ten rows show and the rest scroll inside the panel, so the page never stretches. Sorts: Needs a move (default), Sleeper order, Next lock, Playoff odds, Win-now, Future, Record, Youngest, A–Z (remembered). A lane bar and filters: Contending, In the middle, Rebuilding, Lineup issues.
- **Lanes** come from the season sims (Stay / All-in / Contend → Contending; Push / Retool / Sell → In the middle; Rebuild / Teardown → Rebuilding), or the team direction until the sims finish. Home starts the sims in the background once Blueprints are in.
- **Teams in the middle** get the answer on the row: the **first move** (the best realistic trade on the recommended path from the trade finder, with its playoff or future-value gain) and, opened, the **other path** for comparison plus **trade capital**: the deciding piece (the main asset you'd move in that first trade), sell-high pieces (aging starters that buyers in that league would start, with how many), spend pieces (assets outside your best lineup, picks included) and your cornerstone. Trade searches run one league at a time when the browser is idle, middle teams first, and are shared with the team page.
- **Rail V5** (`src/nav.js`, `src/nav.css`): wide with labels (default from 1280px) or slim icons with flyouts; « button or the [ key switches, remembered per device; no hover expansion. Jump to… (⌘K), Home, Right now (lineups to fix, injured starters, live, offers waiting, deadlines closing), the tools in the five Week Path stages (today's stage open and marked Now, the stage of the current screen opens itself), leagues that need a decision (middle teams and lineups to fix) with All leagues to the panel, Settings.
- Tests: `run.js`, `auth.js`, `slpconnect.js` wait for the leagues panel; `MOCK_LEAGUES=N` in `tools/mock.js` adds leagues; `tools/look.js` takes desktop/phone screenshots.

## Polish pass from the circled screenshot (Dec 2, 2026, `src/polish.js`, `src/polish.css`)
- Rail: logo tile + "Week N · N leagues" under FFU; softer count pills; stage headers show a dot instead of repeating Right now's counts.
- Ask bar: one calm field with an "Ask" label and a / hint (no animated border, scanlines or sheen).
- Crystal ball: a three-step guide (tool → players → tap or flick the ball) that follows your progress; a plain tap on the ball asks once ready.
- Right column: Next lock with countdown, ready bar and Fix button; First moves for middle teams (off Home); Value movers explained (value now, change, leagues; tap for where he's rostered); Trade deadlines closing; Biggest exposures.
- Tests serve the built site from disk (`serveLocal` in `tools/mock.js`), no web server needed.

## Launch groundwork (Nov 30, 2026)
- **Privacy and Terms:** superseded by the pages from the launch-prep PR (#23, `/privacy`, `/terms`). Dec 4: this PR keeps those pages and adds the waitlist row to the privacy table.
- **Opt-out** (the policy promises exclusion within 7 days of an email; add the Sleeper user id to `ffu_optout`): Sleeper user ids in the private `ffu_optout` table are treated like excluded accounts by the crawl (trades leave the database and every fit) and get no manager profile (existing profile deleted nightly).
- **Waitlist** (`waitlist.html`, `/api/app/waitlist`, private `waitlist` table): email, optional Sleeper username, platforms played (to rank which platforms to connect next), referral source (`?ref=`). Honeypot plus 5 sign-ups per IP per day; signing up again updates the entry.
- Links: Waitlist in the app's legal footer (`src/launch.js`) and on the developers page; `/waitlist` clean URL in `vercel.json` and the sitemap.
- New SQL in `backend/supabase-ffu.sql` (safe to re-run): `ffu_optout`, `waitlist`.

## Market projections and Market Watch (Nov 30, 2026)
- **Odds → expected stats** (`backend/market-proj.mjs`, run hourly by the price recorder): Kalshi and Polymarket list many thresholds per player and stat; each price is P(stat > line), so together they trace the player's survival curve. Expected value = area under it (counts: Σ P(≥k)); floor/ceiling = 10th/90th percentiles; bonus stats (100-yard games etc.) = the curve at the line. Monotone fix (pool-adjacent-violators), exponential tails at both ends, a normal/Poisson shape when only one line exists. Only real two-sided books count, weighted by tightness: Polymarket prop books are often empty (bid 0 / ask 1) and are skipped. Team implied points and Kalshi win odds per game. Nov 30 check on Panthers–Bucs: Mayfield 201 pass yds, McMillan 4.9 rec / 60 yds, TB 23.7–20.0, 63.5% to win.
- **Frozen at kickoff**: `proj/<season>-w<week>.json` (private store, `history/proj/`) updates each run until a player's game starts, then keeps the closing line, with Sleeper's projection frozen at the same moment.
- **Scorecard** (`backend/market-score.mjs`): 8 hours after a week's last kickoff, both projections are scored against Sleeper's actual stats (full PPR, half, standard): average miss, how often the market was closer, and start/sit pairs ordered right at each position. `proj/scorecard.json` keeps the running record.
- **In the app** (`src/ui21.js`, `/api/app/proj`): pinfo() blends market stats into Sleeper's stat projection (market replaces what it covers, Sleeper fills the rest; correlated stats like first downs and targets scale along; rushing + receiving TDs split by Sleeper's ratio) and scores it in each league's rules, with a 10th–90th range. **Market Watch** (Game day; tool id `odds`, because `market` is already the Trade market): your players where the markets disagree with Sleeper, everyone else with a line, implied scores for every priced game, the track record, and a "Projections used for lineups: Sleeper / Market (beta)" switch. Default stays Sleeper until the scorecard shows the market is closer; with Market on, weather and questionable factors aren't applied on top (the prices already include them). Ask bar: odds / betting / props / vegas questions open it. Test: `tools/market.js`.

## FFU Index cutover, ready (Nov 30, 2026)
- `backend/values-source.mjs` decides each night which values the data API publishes: today's (market × in-house factor) or the FFU Index (trades only). Auto mode switches once the Index has beaten today's values on the clean test (trades since Nov 25) for 14+ days and 1,000+ trades and passes the walk-forward gate; once switched it only switches back if the Index falls a full point behind. `FFU_VALUES_SOURCE=index|anchored` (repo variable or workflow env) overrides. Nov 30: clean test day 5, 852 trades, Index ahead (11.8% / 14.5% vs 12.3% / 15.6%); earliest switch ~Dec 9.
- On the Index, `ffu-values.mjs` rescales it onto the familiar value scale (median market ÷ Index over the top 150 shared assets), keeps the market's early/mid/late spread for tiered picks, adds Index assets the market doesn't price, and keeps market × factor only for assets the Index can't price yet (src "market"/"trades"). The log reports the share of value from the Index.
- Data API: `src=index` rows are served by default; the attribution switches to the Index wording when most rows come from it. Developers page updated.
- Not part of this: the app's own trade values still use market × in-house factor; switching those is a separate step once the API has run on the Index.

## Playoff Prep, part 1: the race (Dec 7, 2026, `src/playoffs.js`, `src/playoffs.css`)
A dedicated screen for the playoff push, one league at a time (switcher strip in Sleeper's order; arrows or ←/→ to cycle; leagues you're out of fold away at the end).
- **The race in four tiers:** Clinched a bye, Clinched playoffs, In the hunt, Eliminated. Seeding follows Sleeper: record, points for, points against; division winners first.
- **Clinched / eliminated are mathematical.** Every way the remaining regular-season games can go is played out (exact up to 18 games, run in slices so the screen never freezes). A tie in wins counts against the team, because points for can still move. Median leagues: each week's median wins are placed in the worst (or best) way for each team. Divisions handled exactly. Longer runs fall back to safe bounds. Verified against a brute force over every result, median split and tiebreak order (`node tools/pomath.js`).
- **Scenarios for next week:** "Clinches with a win", "Clinches with a win and a loss by X", "Eliminated with a loss and a Y win", bye scenarios for teams already in, and a note when only a points-for tiebreak can keep a team out.
- **Odds:** 6,000 simulated finishes on the real schedule: playoffs, bye, title, likeliest seed, and what this week's game moves (win vs loss).
- **Your roster, Sleeper-style:** slot pills, headshots, injury tags, this week's projection, and each player's remaining and playoff-week opponents colored by points allowed to the position (soft top 8, tough bottom 8); a per-position playoff-schedule grade for your starters; first-round bye week greyed out once a bye is clinched. Tap a player for Player check.
- Rail: Check in stage, "Playoff Prep". Ask bar: "have I clinched", "what do I need to make the playoffs". Deep link `?go=playoffs`.
- Test: `node tools/playoffs.js <shots>` (late-season mock via `MOCK_LATE=1`: week 13 of 14, a median league, a division league).
- **Dec 7, later (user's answers):** the league strip shows your playoff % on each league and is sorted by it (clinched byes, clinched spots, then the hunt by odds; eliminated folded at the end; arrows follow the same order).
- **Live:** your matchup in the hero shows live scores, projected finals and win chance from Live once the week starts (Open Live button); race rows show each team's live score this week (refreshed each minute while games are on). Scenarios are not re-run on live scores (user decision).
- **Playoffs:** the page stays on your team; the race tab becomes "Live playoff race": this round's bracket games with live scores, still alive, knocked out (from Sleeper's winners bracket). Bye teams see "First-round bye". Mobile tabs: Your team / Playoff race.
- **Momentum (c):** "Heating up" / "Cooling off" for your roster: last 3 team games vs the rest of the season in this league's scoring: points per game (40%), targets + carries (25%), snap share (20%), playoff schedule (15%); injuries and missed games pull down. Reasons, a 6-game bar spark, a start/sit hint when a bench player is outscoring a fading starter, and ▲/▼ on roster rows. Mock: `MOCK_PO=1` adds a playoffs-started run.
- Feature order agreed: momentum (done) → trade ideas for the playoff weeks → late-season waiver targets → easy rest-of-season schedule (player-level, by opponent rank vs position; no league-wide ranking).

## Playoff Prep: waiver targets and schedule edge (Dec 8, 2026, `src/powaivers.js`)
Items (b) and (a) of the agreed order, on the Your team tab: momentum → waiver targets → roster → schedule edge. (Item (d), trade ideas, shipped separately as the Playoff trades tab, #41.)
- **Waiver targets (b):** every free agent judged on your best lineup's points in the weeks that still count, after dropping the bench player you'd miss least (dynasty value counts against dropping him). Player-weeks are the Playoff trades tab's (`ptWk`: rate in league scoring × recent form × matchup, zero on NFL byes), so adds and trades are measured the same way. Week weights: remaining regular-season weeks count fully while chasing a spot (0.4 once in, 0 with a bye locked); playoff rounds fully once in (scaled by playoff odds while chasing); a clinched first-round bye week counts zero.
  - Tags for what's hard to find late: handcuff for your starting RB (listed even when it adds nothing yet), heating up (strongest positive reason), soft playoff schedule, added in N Sleeper leagues today (trending adds), "would help" one of the two strongest teams still playing (+4/wk or more: a block).
  - Rough FAAB bid from gain vs budget left; Claim goes through Finish in Sleeper (`slpClaimBtn`).
- **Schedule edge (a):** easiest and toughest playoff schedules by opponent rank vs position, player by player (no league-wide ranking): your players, free agents (5+ a week), and other teams' players (9+ a week, tab only while trades are open, eliminated owners marked).
- All new styles use a `pw` prefix and are scoped to `.poshell` (after #42's clash fix).
- Test: `node tools/playoffs.js <shots>` now logs the waiver board. Note: `tools/slpconnect.js`'s phone connect-sheet check is flaky on main too (about 1 in 5 runs).
- **Playoff board (top of Playoff Prep, replaces the league strip):** every league at once. Tiles: leagues, Need you, Clinched bye, Clinched, In the hunt, Out (count and % of your leagues); tap one to filter. Leagues sit in their tier, sorted by playoff odds, then record, then points for (same order drives prev/next and ←/→). Each row: record, PF, seed, bye odds, playoff %, and flags: lineup problems (from the lineup check), pivotal week (25%+ playoff or bye swing), on the bubble (15–85%), long shot, bye race, trade window (closing soon is urgent), starters cooling off (3+ counts as urgent), title odds 20%+. "Need you" = any lineup problem, pivotal week, bubble, bye race, closing trade window or 3+ cooling starters. Eliminated folded; Collapse shows tiles + the compact strip. Tapping a league scrolls to its details.
- **Key playoff targets (Your team tab, after momentum):** on other rosters, while trades are open: top 5 by playoff schedule (7+ a week, opponents avg 13th or better vs his position, ranked by projected points per playoff week with form and matchups) and top 5 heating up late (momentum score weighted toward players who already score); at most two per position each. Each: owner (eliminated = seller), playoff matchups, what he'd add to your lineup per playoff week, Build offer (trade builder with him in it).

## FFU DDD deep dive (Dec 16, 2026) — `src/ddd.js`, `src/ddd.css` (replaces the Dec 13 list)
User direction: v1 was too basic in look and in what it told you. DDD is now a deep dive: read the team against its league at this point in the season, say clearly which way the data points, and give a few paths of least resistance to get there.
- **The call:** the direction whose best path is worth more in title equity, with the margin ("Buying is worth 13× what selling is"), a strength tag (Clear call / Close call / Numbers over feel when the facts disagree with the trades available), the three facts driving it, and a bar showing how all the facts lean.
- **League map:** every team by strength now (projected weekly points) and future value (redraft: playoff odds), you highlighted, quadrants (Building / Powerhouse / Stuck / Win now), and an arrow to where each path lands.
- **What the data says:** up to ten facts, each ranked against the league and marked when it leans contend or sell: playoff odds, title odds, record vs points scored (luck in wins from an all-play estimate), weekly strength, future value and firsts, roster age vs the league and share of value in veterans, injuries (value out, cornerstones out for weeks), remaining schedule (opponents' strength, easiest first), position ranks (need and depth), timing.
- **Paths, easiest first:** the trades from the two-sided, mutual-benefit search, alone, in pairs and one triple with different partners and no shared assets. Each combination is simulated together (every roster involved changed, one season sim, future titles with every team's future value after) and scored as equity × the chance every trade is accepted. Shown: Quickest (best single trade), Biggest jump (best total with at least a 20% chance) and Surest (most likely of those worth half the best). Each step: partner, likelihood, send/get, why them, what it does for them, how active they are, Open in trade builder and Copy message. The other direction's best is listed with how much less it's worth.
- **Trade block** table (dynasty and keeper, sell side): value that's this season only, contenders who'd start him, what shopping him adds. **This week:** lineup and claims as before.
- **Timing:** once trading is closed, title teams (5%+) get Ride it out / Win this week / Bye week; other dynasty and keeper teams get an offseason plan priced on future titles only.
- Test `tools/ddd.js`: seven states (mid-season contender and rebuilder on desktop and phone, late season open, closed, rebuild, an offseason with trading forced closed, playoffs); recomputes every path from scratch, checks chance = product of accept odds, no shared assets or repeat partners in a path, mutual benefit, call vs paths, map and facts on screen, trade builder loads path 1.

## FFU DDD: data-driven decisions (Dec 13, 2026) — `src/ddd.js`, `src/ddd.css`
Tap a team: the top of its page makes the call and lists the next moves, at most five, chosen by the numbers rather than by archetype. Spec: project doc `claude/ddd-spec.md`.
- **One currency for everything:** title equity, the trade engine's own (this season's title odds + 0.15 × playoff odds + expected titles over the next three seasons from the share of future value; dynasty 2.18 seasons, keeper 0.85, redraft 0). Each move is scored as the equity it adds × the chance it happens, the list is sorted by that number, and that number is what's on screen.
- **Lineup:** change in this week's win chance (the lineup check's curve) × what a win is worth (Playoff Prep's exact sim: title and playoff odds after a win minus after a loss; in the playoffs, a loss ends it and later rounds count as coin flips). **Claims:** the same, on top of the lineup, with the FAAB bid; Claim goes through Finish in Sleeper.
- **Trades:** both paths from the two-sided, mutual-benefit search (eq.total × accept odds); no two trades share an asset, at most two per partner. The other path's best is added only when the call is within 25%.
- **The block (dynasty and keeper):** veterans (age-curve share under 60%) that a contender would start, priced as converting him into young value at 95% of his price (future titles) minus what losing him costs this season (title equity per point a week from one extra sim), × (1 − 0.6^contenders who'd start him). Market trend from signals on the line.
- **The call:** Buy / Buy to win it / Sell / Rebuild / Hold from the path whose best move is worth more, with the ratio ("Selling is worth 4.2× your best buy") and each path's best result. Trades closed: Win this week, with the biggest swing a win makes (playoff, bye or title odds); Bye week; Next season; Season's done. The "Data says" chip on Your direction follows the call.
- Replaces the old First steps list. Trades that fit, the roster and Your direction stay below as the evidence.
- Test: `node tools/ddd.js <shots>` (mid-season, late season open and closed, playoffs; recomputes every move's number, order, asset overlap, no trades when closed, mutual check, call vs path, trade builder loads).

## Playoff Prep: playoff mode, and playoff leagues counted as live app-wide (Dec 18, 2026)
Sleeper switches a league's status from `in_season` to `post_season` at its first playoff week. The app only treated `in_season` as live, so from week 15 Playoff Prep went blank, lineup checks skipped every playoff league, this week's matchups weren't fetched and Live showed nothing.
- `lgLive(lg)` (engine): `in_season` or `post_season`. Used by lineup checks (`analyze`), this week's matchups, Live, the top-tools Live slot, Market Watch's roster list, Start/Sit leagues and Playoff Prep. Trade screens say "Trades are closed for the playoffs."
- Lineup checks in the playoffs: no matchup for you this week (a bye, or out with no consolation game) shows "No playoff game for you this week" and nothing to set.
- **Playoff mode in Playoff Prep** (from the first playoff week):
  - Title odds from Sleeper's winners bracket: games played stay played, the rest are simulated round by round (strength = 45% points per game + 55% this week's projected lineup), 6,000 runs. Also each team's chance of reaching each round.
  - Board: Alive for the title (by title odds), Knocked out, Missed the playoffs (folded), plus regular-season tiers for any league not in its playoffs yet. Flags: lineup problems, "Semifinal vs X", favored / close game / underdog with win chance, title odds. "Need you" = a lineup problem, a game at 60% or less, or a championship game.
  - Hero: seed, this round (Quarterfinal / Semifinal / Final), win chance this week, title odds; what a win does ("title odds go from 53% to 65%"), live score once games start.
  - Race tab: this round's games with win chance, title odds and live scores; still alive (by title odds) and knocked out.
  - Waiver targets: each remaining playoff week counts by your chance of still playing in it.
- Mock: `MOCK_PO=1` is now week 16 with `post_season` leagues, round 1 played, semifinals set, a final and 3rd-place game, and no matchup for teams without a game.
- Test note: `tools/ptrades.js` (times out waiting for `.ptclosed, .pthead`) and `tools/scout.js` ("cached reopen fast") fail the same way on main before this change.

## Polish: Playoff Prep speed at 70 leagues, the stuck arrival, Finish in Sleeper (Dec 18, 2026)
Profiled Playoff Prep with 70 leagues on a 4× slowed CPU (`MOCK_N=70`), regular season and playoffs.
- Background redraws batched to about one a second while leagues are worked out (your open league still redraws at once).
- Sections below the fold (`content-visibility:auto`) skip layout and paint until they're near the screen.
- One shared number formatter for points (toLocaleString built a new one per call).
- The Rebuilder's draft-order sim (read by the rail on every redraw) now runs in its own idle slot right after each league is worked out, never inside a redraw.
- `gauss` keeps Box-Muller's second normal: every season/bracket sim in the app does half the log/sqrt/trig work.
- Result (4× slowdown): regular season: freezes while loading 5.4 s → 2.2 s total, worst 386 → 233 ms, a redraw 210 → 51 ms; playoffs: 2.2 s → 0.7 s, worst 375 → 187 ms.
- **Arrival animation fix (`intro.js`):** it only finished on Home, so opening straight into any other screen (`?go=` links, reopening where you left off) left the page hidden behind the stars until a 20 s safety. It now finishes on any screen; safety cut to ~9 s. (This was also why `ptrades.js` and `scout.js` failed.)
- **Finish in Sleeper fix:** the 30 s in-memory reuse of Sleeper responses (smoothness pass) meant that coming back from Sleeper re-read the old lineup, so the league wasn't marked done. `getJSON(..., {fresh:true})` skips the reuse; the back-from-Sleeper check uses it.
- Escape closes any open bottom sheet (Sleeper, Player check, ...), like tapping its backdrop.
- Playoff mode: the Playoff trades tab and Key playoff targets step aside (trading is closed in every league's playoffs); the hero's "To win" uses the live win chance once the game is on; "week 17" instead of "weeks 17–17".
- New test `tools/powalk.js`: every Playoff Prep control, regular season and playoffs, desktop and phone (direct ?go=playoffs open visible within 12 s, board tiles filter, collapse/expand, rows open leagues, next/← follow the board order, tabs, Claim → Finish in Sleeper, Escape closes sheets, player rows → Player check, schedule edge tabs, Build offer → trade builder).
- `tools/ptrades.js` waits for the "still open to trades" list to fill in.

## Real-data check: re-seeding brackets, "Need you" in the playoffs (Dec 18, 2026)
Checked Playoff Prep on a real 80-league account in the playoffs (32 still alive).
- **Re-seeding brackets:** in 26 of the 80 leagues Sleeper leaves round 2 slots blank (no "winner of game X" link) until round 1 ends, then the best seed waiting meets the lowest seed still alive. The bracket sim treated the blank slot as a walkover, so the bye teams walked to the final: title odds showed 0% for teams still alive in 8 leagues and the top seeds were inflated (e.g. 66% → 49% once fixed). `poBracketSim` now fills blank slots each round the way Sleeper re-seeds. New test `tools/pobracket.js` (linked and re-seeding 6-team brackets: odds sum to 1, every team can win, the strong 6 seed meets seed 2 when linked and seed 1 when re-seeded).
- **"Need you" in the playoffs** now means something to do: your lineup can be fixed or improved (Questionable starter, empty slot, better lineup by +X), or it's the championship. Close games and underdog spots are still shown but don't count; best ball leagues say "Sleeper sets it" and byes say "Bye this round". Title odds show from 20%. On the real account: 24 of 32 → 15 of 32, and every one of the 15 has a lineup item.

## Speed: every league worked out in ~6 s instead of ~20 s (Dec 18, 2026)
Timed a returning open straight into Playoff Prep (saved copy, arrival animation on, 80 leagues, ~150 ms per Sleeper request; `perf/real.js`).
- Leagues were worked out one at a time, and each one is mostly waiting on Sleeper (members, bracket, past weeks). Now six at a time (`poQueue`, shared with the Rebuilder), with the league you're looking at first and on its own. All 80 ready: playoffs 18.4 s → 5.7 s, regular season 21.2 s → 7.4 s (normal CPU); 29 s → 15 s on a 4× slowed CPU.
- The quiet refresh from Sleeper right after opening used to throw every league's result away, so the board went back to "Working it out…" and started over. Now what's on screen stays until each league's new result is in, and a league whose records, rosters and scores didn't change keeps its result (`poSig`). Same for the waiver lists.
- Screen switches, league switches and tabs: 10–70 ms (normal CPU), up to ~250 ms on a 4× slowed CPU. No change needed.
- **Quick arrival when you come back (`intro.js`, `intro.css`):** opening the site while signed in used to play the full docking every time (≥1.6 s jump, then a 4.8 s entrance, with background work held until it ended: ~7 s). Now a 0.6 s jump and the deck slides into place in about a second (`body.ffuquick`); background work starts ~1 s after the deck shows. The full docking still plays on sign-in. ?intro=off still turns it off; Reduce Motion still fades.
- **Quick arrival eased (Dec 19, user: "too short and abrupt"):** ~2.7 s in all: a 0.9 s jump, then the stars ease down over ~2 s as a soft veil lifts, the ball settles into its seat and the panels ease in from a short distance on easeOutCubic (opacity full by ~1 s, motion settles by ~1.8 s). Transform and opacity only; phone-size frames hold 60 fps in the headless check (p95 33 ms).
- **Arrival v3 + fluid scrolling (Dec 19 pm, from the user's iPhone screen recording):**
  - The recording showed the jump freezing twice (~0.12 s each) and then cutting to the page: the streaks were drawn frame by frame on the main thread while the app was still starting. Now the streaks are drawn once (`QHS` in `intro.js`) and only scaled and faded by CSS, so the GPU runs them and nothing the app does can stall them, and the jump starts only once the page is built behind it. Three beats: the jump (0.95 s, speeding up), the drop out (streaks fly past, a soft flash blooms where the ball will be), the arrival (ball scales in from the distance, header/page/dock settle, ~1.5 s). The "Hyperdrive engaged" line is kept to sign-in.
  - Scrolling on phones stepped unevenly: the sky (full-screen WebGL, redrawn as you scroll) and the Home ball (thousands of particles) redrew every frame while the page moved. Both now hold still while a finger scrolls or the page glides (`scrollingNow()` in `ui.js`) and pick up the moment it stops. The last two live blurs on phones (tabs, settings) are gone.
  - Header on phones (`fluid.css`): its dark backing fades as its own layer (no 0.3 s repaint); it tucks on a soft ease while the title row lifts, shrinks a touch and fades ahead of it, and comes back the same way; it reacts after 18 px of travel (was 28).

- **Hyperspeed restored (Dec 20, user: "restore the hyper speed intro, low cost, smooth, no hiccups, centered so it doesn't readjust"):** the live streaks are back for every open (v3's still picture only scaled). `HYPER` in `intro.js` draws them on their own canvas in a worker thread (OffscreenCanvas; same drawing on the page thread where that's missing), in ~40 batched strokes a frame. The vanishing point is the screen's center for the whole run: the canvas is sized once and never resized, and the old starfield streaks (whose center slid from the login ball to the middle and back) stay off while it runs. On a return the streaks spool up while the page builds, go to full speed for 0.9 s, then slow while the ball flies out of that center into its seat (1.6 s). The Home ball doesn't draw while hidden behind the jump. CSP report-only `worker-src` allows `blob:`.

- **Hyperspeed centered on the ball on desktop (Dec 22, user: "perfectly centered on mobile but isn't aligned on website"):** on a wide screen (≥900 px, mouse) the Home ball sits off the screen's center (up to ~150 px), so the jump is now centered on the ball's own seat and the ball grows in place on the vanishing point; the login ball flies to that same point. The seat is measured on each arrival and saved per window size (`HSEAT`, `cc:hyperSeat`); with none saved, a return open waits for the page to start the jump, and a first-ever sign-in uses the screen's center. Phones unchanged.

- **Cinematic open (Dec 23, `src/cinema.js`, `src/cinema.css`; user: "fade in from black … a subtle buzz/space sound just ominous in the background"):** a curtain between the sky and the streaks, so the first stars move on black and the sky swells up behind them over 2.4 s once its picture has loaded (it used to pop in; the black is never still, which once read as a glitch). The jump on a return is 1.3 s (was 0.9). A low hum made with Web Audio, no file: swells into the jump, sinks as the ball arrives, then the audio context closes. Sign-in always has it; a reopen only if the browser allows sound or the person taps during the jump. Settings → Intro sound turns it off. The 8K sky waits until the arrival is over, and the title no longer flickers again when the docking ends. Also fixed: on phones the growing sign-in ball and docking glow widened the page, so it zoomed out for a moment and the sky, ball and menu jumped (`html`/`body` no longer overflow sideways).

## Next up (proposed order)
1. **Payout spots per league** — read payouts from the league's early chat/description, or a per-league override, so bubble risk means "one spot out of the money."
2. **Market data beyond your leagues** — FantasyCalc trade database (needs permission for commercial use) or our own crawl of public Sleeper dynasty leagues for comps.
3. **Trade alerts** — nightly job flags when a league mate's direction flips (contender becomes a seller) and pushes the best offer.
4. **Payments** when opening beyond the control group (accounts are live).

## Game weather in projections (Nov 26, 2026)
- Source: National Weather Service hourly forecast (api.weather.gov, public domain, the same data mysportsweather.com is built on) for each outdoor game's stadium, kickoff hour plus the next two. Open-Meteo covers international games and games more than ~6.5 days out. ESPN's `venue.indoor` marks domes and closed roofs: no adjustment there. Refreshes every 30 minutes while the app is open.
- Adjustment: a multiplier on each player's projected points (`wxMult` in `src/weather.js`, applied in `pinfo` and `weekInfo`), so lineups, the optimizer, Must fix swaps, Start/Sit and the Crystal Ball all use it.
  - Wind (sustained mph, worst hour): 12+/15+/20+/25+ → QB 0.97/0.92/0.86/0.80, WR 0.98/0.94/0.89/0.84, TE 0.98/0.95/0.91/0.86, K 0.95/0.88/0.80/0.72, RB up to 1.03, DEF up to 1.08.
  - Rain or snow ≥60%: QB/WR 0.96, TE 0.97, K 0.93, RB 1.02, DEF 1.03; snow takes a further 2–8% off passing and kicking.
  - 20°F or colder: QB/WR 0.97, TE 0.98, K 0.94. Combined multiplier is held between 0.65 and 1.12.
- Start/Sit shows the forecast, the weather adjustment per player and a plain-words reason; source line links to mysportsweather.com for full forecasts and roof calls.
- mysportsweather.com has no API and is all rights reserved, so we link to it rather than copy it. Licensing its feed (roof calls, meteorologist notes) is a possible later step.
- **Weather Watch** (Game day; `viewWeather` in `src/weather.js`, route `weather`): week summary (outdoor games with weather, your starters affected, projected points the weather moves), your starters in the weather (biggest six, the rest folded), and every game this week sorted by impact with roof, forecast, per-position adjustment and which of your starters play in it. Listed in the rail (Game day), the menu and Launcher tiles; related to Start/Sit, Lineups and Live.
- For other screens: `wxGameFlag(team)` returns `{text, level}` for a game whose weather matters (null otherwise), for the home "Today's games" spotlight and lineup cards.

## Brand mark shipped (Nov 28, 2026)
- New FFU mark: an NFL football whose outline is never drawn. A planet fills the middle, its ring becomes the two tips, and thin cuts of empty space separate them.
- One source for everything: `node tools/brand.js` writes `brand/logo.svg` (depth), `brand/logo-flat.svg`, `brand/logo-mono.svg`, `favicon.svg` (tuned for 16–32 px), the PNG app icons, and the in-page symbols (`#ffu-lite`, `#ffu-tiny`) in `src/head.html`.
- In the app: beside the hologram wordmark in the header, on the side-menu home button, on the welcome, loading and account screens. It turns slowly while leagues load and gives one quick turn when a move lands in Sleeper (off with reduced motion).
- Home-screen install name is now "Fantasy Football Universe" (short name "FFU").

## FFU Connect (Nov 28, 2026)
- Sleeper now requires a human check (captcha) at sign-in, and it only runs on Sleeper's own site, so password sign-in from FFU stopped working ("unable to confirm human").
- **Sleeper links (tested on an iPhone, Nov 28):** no outside link opens a specific league in the Sleeper app. Website, sleeper.app, channel and `sleeper://` / `sleeperbot://` links either open the app to its league list or (channels) a blank screen. Open in Sleeper now goes to the website team page (exact on computers) and phones are told which league to tap, then Team. `#linktest` re-runs the check after a Sleeper app update.
- **Reworked the same day: no setup by default.** Every move (lineup, claim, trade) opens **Finish in Sleeper**: the exact changes, an Open in Sleeper button and Copy. Coming back, FFU reads the lineup from Sleeper's public matchups API and marks the league done when the suggested players are in (no question asked); otherwise the old "Back from Sleeper" bar asks. One-tap moves are an optional, per-device setup offered from that sheet and Settings (3 steps on a computer; on a phone, tucked under "Set it up on this phone anyway"). The helper waits for FFU to confirm, then closes the Sleeper tab, and FFU continues with the move that sent you there. Password sign-in removed (Sleeper's human check only runs on its own site).
- New Connect flow: sign in at sleeper.com (finish Sleeper's check there), then tap the one-time **FFU Connect** bookmark. It finds the sign-in in that page's storage, asks Sleeper's `/graphql` who it belongs to, and hands it to the FFU tab with `postMessage` (to this site's origin only). If the tab can't be reached it shows an `ffu1.` code to paste. Nothing about Sleeper's check is bypassed.
- The relay is unchanged; the session still lives on the device only. Test: `node tools/slpconnect.js` (simulated sleeper.com).

## Trade deadlines (Nov 28, 2026)
- `src/ui16.js` decides, for every league, whether trading is open and when it closes. Sleeper keeps trading open through the deadline week's games and closes it when that week's last game ends; the closing time is exact for weeks with ESPN kickoffs loaded and projected a week at a time otherwise. Trades off (`disable_trades`) and finished seasons count as closed. Uses the real NFL week, not the planning week.
- Trade Finder, Trade Optimizer and the Trade Check league picker list only open leagues, soonest deadline first. Leagues closing within a week get a "Closes in 1d 9h" tag (red within 2 days, amber within 7); the rest show "deadline wk N" in small print; closed leagues sit in a collapsed "closed to trades" list with the reason.
- Deadline Watch banner on Trades and the Optimizer, a header feed item, and the Trades / Optimizer tiles flag leagues closing soon.

## Smooth pass (Nov 28, 2026)
- Measured the login with a CPU profile and frame timing: almost no time was JavaScript; frames were spent repainting effects. At 3x phone resolution the login went from 137 frames (114 slow) to 269 frames (31 slow); at 1x the hand-off to home went from five 50–117 ms frames to one, now hidden behind a crossfade.
- Entrances (`enter`, `reveal`, `arrive`) no longer animate a blur filter; they fade and rise only.
- Data arriving after a screen opens updates only the sections that changed (`morphMain` in `src/ui.js`), so entrance animations finish instead of snapping.
- Team scoring waits until the screen has arrived (idle callback).
- Loading → command center uses a view transition: the last frame is held while the new screen builds, then crossfades.
- Background: the star layer no longer clears and re-uploads an empty full-screen canvas every frame; the WebGL sky redraws only when it has visibly moved (it drifts ~2 px/s) and renders at 1.5x on phones; fewer warp streaks on phones.
- Ever-running effects move a layer instead of repainting: button sheens, live and High priority pings, crystal ball breathe; the ask-bar ring turns only while you type; the wordmark shimmer plays twice when the header appears and again on tap.
- The header fits its wordmark on the next frame instead of forcing a second layout of the new screen.

## Nov 29, 2026: Player check and polish pass
- **Player check (`src/ui17.js`):** type a player in the ask bar ("Tee Higgins out"), on Lineups or via Jump: every league where he's on your roster, starting slot first. "He's out: bench him everywhere" marks him out for the week on this device (for news that beats Sleeper's injury tag); each league gets its best bench swap and Fix all opens Finish in Sleeper (or one-tap moves). No healthy sub → Waivers.
- **Refresh** shows in the phone header again; **pull to refresh** on touch screens.
- **Deadlines quieter:** no per-league notes; one small line that opens to the leagues closing soon.
- **Trade builder fixes:** IR shown once, short injury tags, chips stack name over value, no stray zeros, per-side hints, quieter value info button.
- **Feel layer (`src/ui18.js`):** success/error haptic patterns, screen crossfades with Back returning to your scroll position, rolling trade totals, players popping into trade sides, sheet lists building in. One loading-placeholder look with a transform-only sheen.
- **Injury Watch (`src/ui19.js`):** every injured or questionable starter by kickoff (with the inactives time), lineups each is in and whether a swap exists; "Changed this week" feed of every tag change on your rosters; re-reads Sleeper's injury tags every 3 min on game days (15 otherwise) while the app is open and on return; a new Out/Doubtful for a starter raises a toast + error haptic; Fix N lineups in one go. In the Game day tools, menu, Lineups and the ask bar.
- **Ask bar tuning:** 35 differently worded questions tested; fixes for injury questions ("who's hurt" no longer matches Jalen Hurts), "is X playing", offers replies, "how am I doing / will I win", weather and live scores, "what's going on / help". 34 of 35 now land on the right screen.
- No rubber-band bounce at the page edges; "in two minutes" titles removed.
- **Push alerts status:** `alerts.yml` sends fixed-window lineup alerts to the owner's ntfy topic, but GitHub's scheduler skips most 15-minute runs (Nov 29: ran 9:28 ET, missed the 11:30 pre-1pm window). Proposal: Web Push to the installed app for every user, triggered every few minutes by Supabase pg_cron calling a Vercel function (free tiers).
- **Game-day alerts (push, Nov 29):** `api/push.js` + `api/_lib/push.js` (Web Push with VAPID and aes128gcm on Node crypto; no packages; verified against `http_ece`). Keys are created on first use and kept in the private `push_config` table. Supabase pg_cron calls `/api/push?op=run` every 3 minutes with a secret made inside the database; the check only acts from 4 hours before a kickoff until it starts. Sends: a starter newly Out/Doubtful/IR before his game (right away), and a heads-up ~2 hours before each kickoff slot listing that slot's questionable/out starters. Turn on in Injury Watch or Settings (iPhone: Home Screen app). Notification taps open `/?go=injuries`. One-time setup: `backend/supabase-push.sql`.
- **Week label:** the week switcher is a small "WK 12" label; tap it for the arrows.

## Direction v2: decided by real trades, labels backed by the market, flags and a weekly audit (Dec 2, 2026)
Case that started it: Draft Addicts $50 showed "Sell · Clear call" while a buy took playoff odds 37% → 58%, and Chase Brown was "Sell high" right after his value dipped. Full review: project doc `command-center/direction-engine-review.md`.
- **Future value from age curves** (`futShare`, `CURVE` in `src/engine-v1.html`): each player's value splits into this season and later seasons (full to the peak age, fading to nothing at the cliff, 15%/yr discount). Replaces the young / not-young split and the `age ≥ 26` catch-all. Veterans = mostly this-season value (RB 26+, WR 28+, TE 29+, QB 35+). Provisional; the audit and the Index will fit them.
- **One currency: title equity.** Every searched trade gets this season's title change (+15% weight on playoff odds) plus expected titles over the next three seasons from each team's future-value share (squared). Buy and sell paths are ranked the same way: gain × accept odds.
- **Direction from trades** (`reconcile`): for middle teams the path whose best realistic trade adds more expected title equity sets the direction; the margin is the confidence (Close < 0.4 pts, Lean < 1.2, else Clear). Untested middle calls show at most "Lean". The verdict says when trades changed the call.
- **Market-backed labels** (`src/signals.js`): "Sell high" only when the market's 30-day change, the FFU Index's 30-day trend or recent comparable trades back it; a vet whose price just dropped is "Dipped · hold". Chips show the number that earned the label.
- **Self-checks → "Flagged for review"** on each league: direction changed by trades, paths nearly even, selling into a dip, buying after a run, offers off recent trades, injured players priced at zero, Index far from the market. Logged to `ffu_flags` (no names) via `POST /api/app/flags`.
- **Nightly market signals** (`backend/market-signals.mjs` → `/api/app/signals`): Index value and 30-day trend (now published by `ffu-index.mjs`), trades in the last 30 days, comparable-trade price vs our value, Index vs market; plus the outlier lists.
- **Weekly audit** (`backend/audit.mjs`, `.github/workflows/audit.yml`, Tuesdays): flags + outliers + review questions → `audit-latest.json/.md` in the store, a phone alert (ntfy), and the report in the app at `#audit` (internal key).
- Setup: run the `ffu_flags` block at the end of `backend/supabase-ffu.sql` in Supabase once.

## Engine loop: back-end flags, graded calls, private audit link (Dec 2, 2026)
- Flags are back end only (user decision): managers never see "Flagged for review"; the `#audit` page and `/api/app/audit` are gone.
- **Engine log** (`src/signals.js` → `POST /api/app/flags` → `ffu_flags`): self-check flags, the first moves shown (`rec-buy` / `rec-sell`, with assets, title equity, accept odds and that day's values) and the market labels earned (`label`). No names. Same table, no new SQL.
- **Index history**: `market-signals.mjs` keeps a daily copy of Index values (`index-history/<day>.json`, 150 days).
- **Grading** (`backend/engine-outcomes.mjs`, nightly): first moves made or not within 21 days, value edge at 30/60/90 days, "Sell high" / "Dipped · hold" hit rates, dip/run check hit rates, completion by accept odds, and suggested threshold changes once 20+ calls are graded.
- **Weekly audit** now includes the grades and is delivered as a private link in the phone alert: `/api/app/report?d=<day>&t=<HMAC>` (needs the same `SUPABASE_SECRET_KEY` in GitHub Actions and Vercel, or `AUDIT_SECRET` in both).

## Mutual-benefit trades (Dec 2, 2026)
Case: Home suggested buying Kenneth Walker III (2027 1st + Germie Bernard), Jaxon Smith-Njigba (Loveland + 2027 1st + Makai Lemon) and Bucky Irving (an injured Achane + 2nd) from teams playing for this season. The engine computed the partner's playoff change but never used it for buys; a value overpay of up to 30% made acceptance look likely.
- `evalTrade` scores the partner in the same currency (title equity now + future) and weights it by what they're playing for (`goalW`: contenders 1.5 now / 0.5 future, rebuilders 0.4 / 1.4, others 1 / 1).
- `mutualCheck`: a trade is never shown if it costs a contender this season's title odds (> 0.4 pts) or more than 1.5 weekly points, or if the partner loses on balance.
- `acceptance`: value fairness plus the partner's weighted title equity, plus activity (the old buyer/seller rules are gone).
- Buy search: fair value band (0.92–1.18×, aiming at +3%); contenders are offered packages that keep their lineup whole (a starter where they're thin, from your non-top-two starters); rebuilders get picks and youth.
- Cards show the partner's side ("For them: title 28% → 31% …") and a **win-win** tag when both teams gain by their own plans. The trade checker adds a "For <team>" read and says when they'd likely decline.
- Rejected trades per league are logged with the engine log (`team.rej`) for the weekly audit.

## Matchmaking, injury weeks and decision-first cards (Dec 2, 2026)
User direction: partner fit belongs inside First move / Other path; the engine must find suitable partners and feasible win-wins; show only what drives the decision.
- **Two-sided search** (`src/match.js`, replaces the buy/sell search in `buildDetail`): every team's wants and offers (weekly points or future value by what each side plays for, net of what each side loses), partners ranked first (need ↔ surplus both ways, plan complement, Managers profile: activity, positions bought/sold, pricing tendency), trades built in several shapes (swap, 2-for-1, 1-for-2) balanced within ~10% with one filler, at most four pieces; a cheap screen keeps the best three per partner for the season sim and `mutualCheck`. Buy/sell = what the trade does for you.
- **Partner history in accept odds** (`partnerFit` → `acceptance`), "why them" on every trade, deal shape and fit logged for grading.
- **Injury tags = expected weeks missed** (`OUT_WEEKS`, `availShare`): IR/PUP 4 games, Out ~1, playoff weeks weighted 1.5×; healthy rate from a projection a month out when hurt now. Replaces counting IR starters as zero for the season.
- **Cards show only what decides it:** the trade, "With <team> · why them", "You: <one result> · Them: <one result>", and Likely yes / Worth a try / Long shot. Title equity and accept-odds percentages left the UI. Verdicts are one sentence that matches the first move; trade capital shows only the pieces for your path (max four).

## Job clock (Dec 4, 2026)
GitHub ran this repo's scheduled workflows hours late or skipped them (Nov 30–Dec 4: the hourly price recorder ran about 3 times a day, the 5am nightly after 5pm). The data jobs no longer use `schedule`. `.github/workflows/clock.yml` runs `backend/clock.mjs`, which stays running in one Actions job and starts each job at its time with `workflow_dispatch`:
- prices every hour at :07, plus :37 on Sun/Mon/Thu/Fri UTC;
- alerts every 15 minutes on Sun/Mon/Thu UTC, with `test=false`;
- crawl at :11 every 4 hours from 02 UTC;
- nightly at 09:20;
- audit Tuesday 13:40;
- backup Wednesday 10:15.

It skips a job that already ran since its slot (a push or manual run), starts a missed one late within a grace window, and before GitHub's 6-hour job limit queues its own next run. A clock schedule every 2 hours only restarts it if a hand-over is ever lost. Free on a public repo: one runner, always busy.

## Trade Database (Dec 7, 2026)
A public page at `/database` (was `/trade-database`, which now redirects) (`trade-database.html`, no sign-in) for searching real trades by player or pick, modeled on FantasyCalc's database and built to beat it. Spec and FantasyCalc teardown: project doc `claude/trade-database-spec.md`.
- **Feed** (`backend/tradedb.mjs`, after every crawl and in the nightly job with fresh names): completed two-team trades from the last 90 days (crawl + users' own leagues), excluded/opted-out accounts and >75%-gap trades left out. Each trade is stored with its league's type, QBs, teams, PPR, TE premium and starters, and each side's FFU Index value on the trade's day (`index-history`) and today. Picks in the next rookie draft get a projected slot (Early/Mid/Late) from the original team's standing, now saved by the crawl from the rosters call it already makes. Output: `tradedb/meta.json` (counts, most traded 7 days vs the week before, Index movers, names, newest 120 trades) and 64 shards `tradedb/s/NN.json.gz` (each asset's newest 400 trades and, for players, value, 30-day trend, 90-day sparkline, trades in 30 days, the price trades clear at and the trade closest to it).
- **Endpoint** `/api/app/tradedb` (inside `api/app/[name].js`, no new function): front matter, or one asset's trades (`?a=<player id | K2027-1>`), one shard read per cache miss, edge-cached 30 minutes. No league ids, trade ids or user ids are in the files.
- **Page**: "Trades for" and "Traded for" boxes with typeahead (players and picks), filters (dynasty/redraft, QBs, teams, PPR, TEP, assets 1-for-1/2-for-1/3+, 7/30/90 days) that update instantly, **Match my league** (reads the user's Sleeper leagues in the browser and fills every filter), a market card (value, trend, sparkline, trades, most-traded rank, clears-at %, typical deal), each trade's value bar on the day and "since" when today's values disagree, sort by newest / fairest / biggest swing, most traded and movers panels, shareable URLs (`?p=4046,K2027-1&for=…`). **Build offer** opens the app with `/?ask=trade A for B` (new deep link in `ui20.js`); the Trades screen links to the page.
- Crawl and market.json league shapes gain `st` (starters) and market.json gains `type`, so the filters are exact.
- Test: `node tools/tradedb.js <shots dir>` (builds a fixture store, runs the feed, drives the page on a desktop and a phone).

## Leaguemate Report (Dec 7, 2026) — `src/scout.js`, `src/scout.css`, `api/_lib/app/scout.js`
Scout any Sleeper manager (username search, a leaguemate picker, "Full report" on every Managers card, `?go=scout&u=<name>`, "scout <name>" in the ask bar).
- **Sources, all free:** Sleeper's public API called from the browser (user → leagues per season since signup → rosters, playoff brackets for finished leagues, this season's transactions in non-best-ball leagues; finished seasons read from the device cache after the first look; earlier weeks from the FFU nightly copy where it has the league). One small `/api/app/scout` read (opt-out check, nightly trade profile, latest 25 trades from `ffu_trades` by owner, league formats), edge-cached 30 min. Call budget: 400 league-seasons, 16 leagues week by week (raised Dec 8 from 160: jahswor has 241 league-seasons; ~620 Sleeper calls the first time, finished seasons cached after; a cap hit shows as a failed coverage check). Report saved on the device for 6 hours. Dec 8: `/api/app/scout` skips a table that doesn't exist yet (404) and names it in `missing`; production's `ffu_optout` table was missing, which made every lookup fail.
- **Signup date:** Sleeper ids carry a timestamp: `(id >> 22) + 1454362509294` ms (calibrated Dec 7 on a draft whose `created` field is known; the user object's `created` is always null).
- **Shows:** record this season and career, titles, playoff rate, win rate by season, rating breakdown, players rostered in 2+ leagues, trade mix (FFU database, trade-day prices), recent trades (today's FFU values per league format), activity by week, lineup efficiency (points ÷ Sleeper's max points, `ppts`), every league with record, PF rank and finish.
- **Rating 0–100 → tier:** points-scored percentile 30%, titles vs expected 20%, lineup efficiency 15%, win rate 15%, playoff trips vs expected 10%, trade-day pricing 10% (missing parts reweighted; pulled toward 50 by n/(n+3) league-seasons). Black Hole 80+, Supernova 65+, Star 45+, Comet 30+, Space Debris; Protostar under 3 league-seasons. Cutoffs are provisional until we can percentile them across the database.
- **Badges:** Fleecer, Big Spender, Trade Machine, The Vault, Collector, Tinkerer, Ghost, Lineup Ace, Lucky, Snakebitten, Best Ball Grinder, Dynasty Lifer, Ring Collector. **Trade angle:** up to three plain lines from saturation, pricing, buy/sell mix, activity and tier.
- **Data checks (shown on the report):** W/L string length = record; league wins = losses; title only if the bracket final and `metadata.latest_league_winner_roster_id` agree; signup ≤ first league; coverage; trades in both sources identical. Opted-out accounts get no report.
- Test: `node tools/scout.js <shots>` (mock rival with two finished seasons and one title; also checks the balance check catches the mock's unbalanced current season).

## Nightly back under its limit, crawl x2.5, trade database v1.1 (Dec 8, 2026)
- **Nightly job was cancelled every night Dec 5–8**: with 950k trades in the store, `inhouse.mjs` took 83 of the 90 minutes, so the FFU Index, values, manager profiles and the store save never ran (values last refreshed Dec 2). Fixes: `inhouse.mjs` fit on flat typed arrays (same model, results equal to the 4th decimal, 6.5× faster); both fits skip the validation grid / held-out / walk-forward refits except on Wednesdays (`FIT_SCORE=1`, `INDEX_SCORE=1`, or the workflow's `score` input) and reuse the last scorecard otherwise; Index computes each asset's baseline once per pass. On a 40k-trade fixture: in-house 112 s → 8 s nightly (17 s scoring night), Index 105 s → 13.5 s nightly (identical output). Training windows: 365 days (in-house), 240 days (Index). Timeout 150 min for scoring nights.
- **Database trim** failed with a statement timeout on the exact row count of `ffu_trades`; it now uses Postgres' estimate and finds the cap cutoff on the ts index.
- **Crawl**: every 2 hours (was 4), 72 ms between calls (~830/min, still under Sleeper's ~1,000; 0 pushback at 90 ms). Calls are now shared: half re-read the current and last week of scanned leagues (stalest first; leagues that traded in 21 days count 3×, redraft ¼), half discover and backfill. Before, new leagues always went first and scanned leagues were rarely re-read. Leagues remember their last trade (`lastTrade`). Trades now keep FAAB (`faab`).
- **Trade database feed**: volume by trade date over the whole store (`meta.stats`: last 20 weeks, every month, average of the last 4 full weeks, logged each run); per-player trades a week for 12 weeks; FAAB shown as "$15 FAAB"; trades undone within 48 hours (same league, same assets back) are dropped.
- **Page**: "trades a week" pill, a Market volume panel (12 weeks), trade-volume bars on the player card, column headers ("Team that got X"), FAAB; speed: the front matter is preloaded in `<head>`, last visit's copy paints instantly from localStorage, and the likely pick in the typeahead (and any hovered most-traded player) is fetched before the click.

## Excluded-accounts review and owner approvals (Dec 8, 2026)
- Private page `/api/app/report?k=excluded&d=<day>&t=<token>` (same owner token as the weekly audit): every account left out for extreme volume (opt-outs not shown) with trades and leagues this season, trades per league, the day it was excluded, Sleeper usernames looked up in the browser, checkboxes and **Copy approved list**. Links: the weekly audit's phone alert now has an "Excluded accounts" button, and Actions → **Send owner links** sends it any time (`backend/owner-links.mjs`).
- Approvals: GitHub Actions variable `CLEAN_ALLOW` (Sleeper usernames or user ids, comma separated), read by the crawl. Approved accounts are never excluded (still capped like other heavy traders), are listed under `allowed` in excluded.json, and their leagues are read again from week 1 so the trades removed while they were excluded come back.
- excluded.json also keeps each excluded account's current trade count (`now`, `nowLeagues`).

## Playoff trades (Dec 8, 2026) — Playoff Prep item (d), `src/ptrades.js`, `src/ptrades.css`
A third tab on Playoff Prep (phone: Your team | Playoff trades | Race; desktop: Your team | Playoff trades, race in the side column).
- **Your side = points in your playoff weeks:** each player's weekly rate in league scoring (`ppw`: this week's and next week's projections, injury weeks out) × recent form (last 3 games vs season, ±15%) × that week's matchup (opponent's points allowed to the position, ±12%), zero on an NFL bye. Best lineup set for each playoff week still ahead (a clinched first-round bye isn't counted); gain = points per playoff week.
- **Their side:** optimizer prices (FFU Index based); today's price for contenders, later value for teams that are out (or under 10% playoff odds) or rebuilding in dynasty. Offers 92%–110% of what they give by their measure, scored down when you pay over; a contending partner never loses more than 2 pts a playoff week. Sellers (eliminated / under 10%) get an acceptance bump; activity and what they buy count as in the optimizer.
- **Finalists** get the season sim with both rosters changed (title odds before → after). Board: up to 6 offers, at most 2 per partner, distinct targets. "Open in trade builder" and "Copy message" as on the optimizer.
- **Players to target:** biggest playoff-week upgrades on other rosters, with week-by-week opponents and projected points, form, the market's 30-day trend (signals) and whether the owner is eliminated.
- **States:** past the deadline (chips to your leagues still open), eliminated (points to the optimizer's sells), knocked out of the bracket.
- Test: `node tools/ptrades.js <shots>` (late-season mock: Devy Dreamers now has no deadline when `MOCK_LATE` is set; each offer's gain is recomputed from scratch, fairness bounds, builder loads).

## Exclusion rule v2: busy managers stay in (Dec 9, 2026)
The volume rule (4 robust SDs above the typical manager, ~244 trades) excluded 309 accounts, mostly very active real managers: FFU's core users. Exclusion is now only for patterns that distort the market (`backend/clean.mjs`, limits as Actions env overrides): 1,000+ trades in the season (`CLEAN_MAX_TRADES`), 20+ trades per league traded in with 150+ trades (`CLEAN_PER_LEAGUE`), or 30+ trades with the same manager in one league (`CLEAN_SAME_PARTNER`). Everyone else stays, capped at the 99th-percentile manager (unchanged, ~94 trades), so no single account moves values. Exclusions are re-checked every run (old ones on their recorded numbers); accounts that come back in have their leagues re-read so their trades return. The crawl log prints how many accounts each limit would catch, for tuning; the review page shows each account's reason.

## Trade database: Values and Trade check (Dec 17, 2026)
The trade database page (`/database`) is now three tabs:
- **Trades**: the search from Dec 7–9, unchanged.
- **Values**: every player's and pick's consensus value from the FFU Index (fitted nightly only on the database's trades; the app's values have come from it since Dec 15). Format controls apply the Index's own offsets: 1QB/Superflex, TE premium (0.5/1/1.5), league size (10–16), 6-pt passing TDs. Position filter, name filter, position ranks, 30-day trend, trades in 30 days, 90-day sparkline. Tap a row for his trades; + adds him to Trade check.
- **Trade check**: build both sides with typeahead; each side's market value is the power mean the Index is fitted with (P 1.45), so one star beats several smaller pieces of the same total. Verdict (fair within 5%, or who gets more), what evens it (the value to add and the six closest players/picks, one tap to add), market confidence per asset (trades in 30 days, thin-market warning, trend), "Real trades like this" (same QB format, closest on both sides' values, from the main pieces' trades), shareable link (`?tab=check&give=…&get=…&qb=…`), and "Build this in my league" (`/?ask=`). Match my league also sets the value format.
- Feed: `tradedb/values.json` (both formats, offsets, 30-day trades, trend, sparkline) from `backend/tradedb.mjs`; served by `/api/app/tradedb?f=values` (edge 30 min), cached on the device.
- Test: `node tools/tradedb.js` now drives both new tabs on desktop and phone.

## Outreach agent (Dec 18, 2026)
Social posts drafted, filmed, branded and published by the repo itself; reviewed in the Studio (`/studio`, owner only). See `outreach/README.md`.
- Daily (`outreach-daily.yml`, job clock 13:05 UTC): films app scenes on the test mocks (sample leagues) and the real public trade database, renders 4:5 cards and 9:16 videos from `outreach/brand.json`, fills live formats (Value movers Tue, Most traded Thu, milestones), schedules approved posts, ntfy alert when posts wait for review.
- Every 15 minutes (`outreach-publish.yml`): Bluesky, Discord, Instagram, Facebook, Threads direct (free); X, TikTok, YouTube via Buffer's free plan (handed over up to 48 h early). Reddit drafts only. No keys = dry run. Kill switch in the Studio.
- Review pack every 2 weeks (Studio → Results): posts by platform, failures, `?ref=` visits and loaded leagues (`src/ref.js` → `/api/app/ref`), Bluesky engagement.
- `/discord` and `/.well-known/atproto-did` come from Studio settings (no redeploy, no DNS change).
- Setup: run `outreach/supabase-outreach.sql`; platform keys as GitHub secrets. Test: `node tools/outreach.mjs`.

## Data Center v1: edges only (Dec 18, 2026)
New screen (`?go=datacenter`, Game day → Data Center, first tool in Set lineups). Only findings that pass the quality bar show:
they change a move you can still make, they aren't on another app's default screen, they're worth +0.5% win chance or more, and
they rest on data the app already trusts. Everything checked and cut is listed under "Checked, no edge".
- **Late-swap pivot:** a Questionable or Doubtful starter whose inactive news (90 minutes before his kickoff, exact ESPN times)
  lands after every eligible, healthy bench player has locked. The move is the best free agent who still plays at least 15 minutes
  after the news. Value = P(he sits, from the app's injury factor) × (win chance with the free agent − win chance with your best
  later option). Skipped when Lineups already benches him or the news is already out.
- **Block their fix:** your opponent starts someone who can't play (or has an empty slot) and their bench can't cover it. Adding the
  best free agent at that slot first leaves them the next best. Value = P(they act: adds in the last three weeks of league
  transactions; 25% / 60% / 85%) × the win-chance swing.
- Win chance uses analyze()'s curve, so numbers agree with Matchup Preview and Lineups. Playoff consolation games are skipped
  (Playoff Prep's bracket, loaded in the background). Drops: an open spot first, else the lowest-value unlocked bench player.
- Test: `node tools/datacenter.js <shots dir>` (playoff mock, desktop + phone, a forced Monday-night late swap, the math on a fixed case).
- Fix after the real-account check (Dec 18 night, 80 leagues): Sleeper gives teams that missed the playoffs or were knocked out
  consolation games, and 35 of 54 matchups were those. Now only title-run games count (a league waits until Playoff Prep has
  read its bracket). Dynasty/keeper drops are picked by value and must be depth (under 300); otherwise the edge is held back
  and says why. Real account after the fix: 19 title matchups, 15 situations checked, 2 edges (+2.5%).
- Next: win-chance lineups (variance and simple correlation rules), scoring arbitrage for January.

## Off Season (Dec 23, 2026)
One dashboard for dynasty and keeper teams between seasons (`src/offseason.js`). Opens when Sleeper passes week 17, closes when the next season kicks off. Doesn't use the season sims, which have nothing to play once Sleeper marks leagues complete. Draft order: the commissioner's once set in Sleeper, otherwise fewest max points for teams that missed the playoffs, then playoff teams in reverse order of finish. Follows leagues renewed for the new season through `previous_league_id`. Trade targets must pass Trade Check's own math from both seats. While it's open, `cbLeagues` also lists dynasty leagues marked complete, so the trade tools keep working.

## Commissioner (Dec 29, 2026)
- **Section for people who run leagues** (`src/commish.js`): pick a league from the toolbar, then work through its season checklist (Off season, Rookie draft, Kickoff, Season, Playoffs) and tools. The commissioner's year turns over on the Tuesday of week 17.
- **Messages are pasted into Sleeper chat by hand.** With alerts on, `api/push.js` sends one notification at 9 AM Eastern on a send day. The schedule sits in the device's existing `push_subs.sent` record, so no database change.
- **Rule book pages** (`/rules/<id>`): plain text, not indexed, sharing needs an FFU account and only that account can change or remove the page. Files in the private store under `rules/`.
- **Fix, account sync:** the alerts code (Nov 29) reused the name `pushState`, which replaced the account sync's upload. Settings changed while signed in were never saved to the account. Renamed to `alertState`.
- Not built: posting to Sleeper chat, collecting money (Money is on hold), creating a league in Sleeper.

## Rankings Desk (Dec 27, 2026)
- **`/admin`** (owner only, same accounts as the Studio): set FFU's own rankings and tiers on top of the trade-built values. FFU value = market × in-house factor × FFU call. Rules in `rankings-math.js`, API `api/_lib/app/desk.js`, public feed `/api/app/ranks`, nightly upkeep `backend/ranks.mjs`, weekly reminder in `backend/audit.mjs`. Files in the private store under `rankings/`.
- Every call has a reason, a basis and a review date; limits 30% a player, 10% a position. Calls shrink as the market catches up and fade out in 7 days when a review is missed. They never feed the in-house fit, the Index, or any trade evidence.
- **Fix:** Rankings, Compare, waivers, Playoff Prep waivers and Data Center drops showed the raw market price; they now use the same FFU value as the trade calculator (`ffuValue()` in the engine).
- **Everywhere (owner decision, Dec 27):** the Trade Database's Values and Trade check add the calls when read, and the data API's daily `ffu` value includes them from the next nightly run. Past trades keep market prices for their grades, so a call never looks like a market move.
- Test: `node tools/admin.js <shots dir>`.

## Game-day scoreboard (Dec 29, 2026)
Your matchup beside the game: `/overlay` (`overlay.html`, standalone and light, no sign-in, only a Sleeper username).
- **Pop out:** on a computer in Chrome, Edge or Firefox, Live opens it as a small window that stays on top (Document Picture-in-Picture). It closes with the FFU tab. Other browsers get a normal window.
- **Big screen:** from 820 px wide both lineups sit side by side, sized to the screen height, no scrolling. Meant for a TV browser or spare screen.
- **Delay:** 0 to 180 seconds, per device. Scores are held back that long, and nothing shows until a copy old enough exists. While a delay is set and the scoreboard is open, the app's own scoring pop-ups stay quiet.
- Refreshes every 20 seconds during games. Projected finals and win chance use the same math as Live; the test compares them.
- **Game clocks come from one switch** (`CLOCK` in `overlay.html`). "espn" is exact but not licensed for paid use. "own" needs only kickoff times (`kickoffs.json`, from `tools/kickoffs.py`) and pre / playing / final: 1.8 game minutes off on average over 285 games in 2025 (`tools/clockfit.py`). It takes over by itself when ESPN is down.
- Still on ESPN elsewhere: Live, kickoff and lock times (`ui2.js`), the optimizer's schedule (`ui13.js`), the slate and news (`slate.js`), alerts (`api/push.js`).
- Test: `node tools/overlay.js <shots dir>`.
## One calibrated value, trades saving again (Dec 27, 2026)
- **`backend/calibrate.mjs`** (nightly) writes the one FFU value used by the app, the Trade Optimizer, the Trade Database and the data API: market price, moved half-way toward what recent trades say, never more than 15%. It replaces the free-running in-house factors (elite players had drifted to ×0.56 of market) and the raw Index on the Trade Database. On 36,460 real trades the edge shown to the side sending more pieces went from +16.8% to 0.0%.
- **No price, no value:** retired and barely traded players and defenders are out of Values; players with no price and under 5 trades in 90 days are out of search.
- **Fairness check** (`calibration.json`, every crawl and night): edge to the side with more pieces, spread, drift of the top 24, age of the newest trade. Shown on `/admin`; problems lead the Tuesday alert.
- **Trade crawl fixed:** saving `trades-db.json` failed from Dec 19 (over Node's string limit). It now saves in parts, and `backend/archive.mjs` moves trades older than 180 days to `archive/trades/` in the private store.
- `store.mjs pull` waits for another job's save instead of failing on a checksum.
- The data API's values rest on FantasyCalc prices again: get permission or go back to `FFU_VALUES_SOURCE=index` before selling a license.
- Tests: `node tools/calibrate.mjs`, `node tools/tradedb.js`.
