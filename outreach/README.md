# FFU outreach agent

Drafts, films, brands and publishes FFU's social posts. You review in the **Studio** (fantasyfootballuniverse.com/studio) and it runs on its own between review sessions.

## How it runs

| Piece | When | What it does |
| --- | --- | --- |
| `generate.mjs` (outreach-daily.yml) | daily 8:05am New York, via the job clock | Adds new library items and live formats to the Studio, films the app on the test mocks (sample leagues only), renders branded cards and vertical videos, fills the live formats from the trade database, gives approved posts their slots, and alerts your phone when posts are waiting. |
| `publish.mjs` (outreach-publish.yml) | every 15 minutes, via the job clock | Sends approved posts when their time comes. X, TikTok and YouTube go to Buffer up to 48 hours early with their exact time. Platforms without keys run dry. Reddit is never automated. |
| `report.mjs` | review Mondays (every 2 weeks by default) | The review pack: what went out, failures, visits and loaded leagues per platform (`?ref=` links), Bluesky engagement, what's next. Shown in the Studio's Results tab. |
| Studio (`studio.html` + `api/_lib/app/studio.js`) | any time | Approve, edit, reject or reschedule posts; approve live formats once; kill switch; daily slot; Discord invite; Bluesky DID. Owner only (`STUDIO_ADMINS`). |

## Content

- `library.json`: evergreen posts, posted once each in `order` after approval. Add items to grow the queue.
- `templates.json`: live formats (Value movers on Tuesdays, Most traded on Thursdays, trade-database milestones). Approve a format once and each week's post goes out by itself.
- `captures.json`: the app scenes the agent films (phone size, mocked sample leagues; the trade database scenes show the real public page).
- `sample-names.json`: the funny league, team and manager names the sample leagues wear in captures ("Mahomes Alone", "Dads Who Peaked in High School"), and the demo username typed in clips (ffuniversehq, never a real account). Edit freely; keep them clean.
- `brand.json`: every color, font, logo, handle, hashtag and `ref` tag. Swap in the final brand package here and run `node outreach/generate.mjs --preview` to see everything restyled.

## Setup (once)

1. Supabase → SQL editor → run `outreach/supabase-outreach.sql`.
2. Add the platform keys as GitHub Actions secrets (see the FFU Social Launch Kit doc): `BLUESKY_HANDLE`, `BLUESKY_APP_PASSWORD`, `DISCORD_WEBHOOK_URL`, `META_PAGE_ID`, `META_PAGE_TOKEN`, `IG_USER_ID`, `THREADS_USER_ID`, `THREADS_TOKEN`, `BUFFER_API_KEY`. Any not set yet run dry.
3. Optional: `STUDIO_ADMINS` in Vercel if the Studio should accept another email than the FFU Gmail.
4. Actions → "Outreach daily" → Run workflow, then open the Studio.

## Checks

- `node outreach/generate.mjs --preview`: renders every library post, live format and profile banner into `outreach/.preview/` (no database needed).
- `node outreach/publish.mjs --check`: shows which platforms have keys and lists the Buffer channels.
- `node tools/outreach.mjs <shots dir>`: captions, live formats, the publisher on fake platforms, and the Studio page.
