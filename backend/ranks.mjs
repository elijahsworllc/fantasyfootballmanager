// Nightly upkeep of the Rankings Desk (after the daily values). It never invents or enlarges a call: it re-measures the
// published ones against tonight's trade-built values, so calls the market has caught up with shrink, overdue ones fade,
// and the app gets the new factors. Finished calls stay listed (at ×1.00) until the owner closes them.
// Also counts what needs a decision, for the owner's weekly reminder (backend/audit.mjs).
// The data API's daily values (ffu_values) get the calls in force that day; the files the fits and the desk read stay
// trade-built (ffu-values.json, ffu-index.json), so a call never becomes its own evidence.
// The Actions log is public: counts only, no names or reasons.
import { createRequire } from "node:module";
import { readJSON, dbOn, upsert } from "./db.mjs";
import { getObj, putObj } from "./store.mjs";
const R = createRequire(import.meta.url)("../rankings-math.js");

const DIR = process.env.DATA_DIR || process.argv[2] || "data-branch";
const get = async n => { const b = await getObj(`rankings/${n}`); return b ? JSON.parse(b.toString("utf8")) : null; };
const put = (n, o) => putObj(`rankings/${n}`, Buffer.from(JSON.stringify(o)));

if (!dbOn) { console.log("ranks: no store key, skipped"); process.exit(0); }
const values = readJSON(DIR, "ffu-values.json", null), inhouse = readJSON(DIR, "inhouse.json", null);
if (!values || !inhouse) { console.log("ranks: tonight's values are missing, published calls left as they are"); process.exit(0); }
const B = R.buildBoard({ values, inhouse, signals: readJSON(DIR, "market-signals.json", null), dp: readJSON(DIR, "dp.json", null), names: readJSON(DIR, "tradedb/names.json", null), news: readJSON(DIR, "desk-news.json", null) });
if (Object.keys(B.rows).length < +(process.env.RANKS_MIN || 200)) { console.log("ranks: the board looks too small, published calls left as they are"); process.exit(1); }
const today = R.dayOf(Date.now()), live = (await get("live.json")) || { v: 0, calls: [], dials: {}, tiers: {} }, draft = await get("draft.json"), log = (await get("log.json")) || { closed: [] };
const state = { ...live, reviewed: (draft && draft.reviewed) || {} }, q = R.queue(state, B, today), n = k => q.filter(x => x.k === k).length;
const score = R.scorecard(live, log.closed, B, today);
if (live.v) {
  const again = await get("live.json");   // the owner may have published while this ran: theirs wins
  const cur = again && again.v ? again : live, feed = R.publicFeed(cur, B, today);
  if (cur.v === live.v) await put("public.json", feed);
  const rows = []; for (const sh of R.SHAPES) for (const [asset, r] of Object.entries(values[sh] || {})) {
    const id = asset.replace(/^(20\d\d-\d)-(early|mid|late)$/, "$1"), o = B.rows[id], c = o && R.feedFactor(feed, sh, id, o.pos); if (!c) continue;
    rows.push({ day: values.day, shape: sh, asset, ffu: Math.round(r[0] * c[0]), market: r[1], factor: r[2], n: r[3], src: r[4] }); }
  if (rows.length) console.log(`ranks: ${await upsert("ffu_values", rows, { onConflict: "day,shape,asset" })} daily values carry a call`);
}
await put("status.json", { built: Date.now(), day: today, v: live.v, at: live.at || null, calls: (live.calls || []).length, due: n("due"), against: n("against"), landed: n("landed"), look: n("look"), score });
console.log(`ranks: version ${live.v}, ${(live.calls || []).length} calls; review queue: ${n("due")} due, ${n("against")} moved against, ${n("landed")} reached, ${n("look")} to look at`);
