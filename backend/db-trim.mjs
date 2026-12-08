// Keeps the FFU database inside Supabase's free tier (500 MB) without paying for more.
// The database is a copy that serves the data API (/api/v1) and manager profiles; every tool and nightly fit
// reads the private store files, which keep the whole season. So the database only needs recent trades:
//   ffu_trades    newest trades only: the last DB_TRADE_DAYS (default 120) and at most DB_TRADE_ROWS (default 200,000)
//   ffu_values    daily values for the last 365 days
//   ffu_managers  profiles the nightly job refreshed in the last 30 days (accounts that left the data drop out)
//   ffu_flags     engine log rows from the last 2 years
// Deleted rows' space is reused by new rows, so the database stops growing rather than shrinking on disk.
// If backend/supabase-ffu.sql's ffu_db_bytes() exists, the log also shows the database size.
import { rest } from "./db.mjs";

const DAY = 864e5;
export const KEEP_DAYS = +(process.env.DB_TRADE_DAYS || 120);
export const MAX_ROWS = +(process.env.DB_TRADE_ROWS || 200000);
const WARN_MB = +(process.env.DB_WARN_MB || 400);
const iso = ms => new Date(ms).toISOString();
export const tradeCutoff = (now = Date.now()) => now - KEEP_DAYS * DAY;   // the crawl doesn't re-send trades older than this

async function ok(r, what) { if (!r.ok) throw new Error(`${what} ${r.status}: ${(await r.text()).slice(0, 200)}`); return r; }
// ffu_trades is counted from Postgres' own estimate: an exact count of 200k+ wide rows hit the statement timeout (Dec 8)
async function count(table, col, how = "exact") {
  const r = await ok(await rest(`${table}?select=${col}&limit=1`, { prefer: `count=${how}` }), `count ${table}`);
  const m = /\/(\d+)$/.exec(r.headers.get("content-range") || ""); return m ? +m[1] : 0;
}
async function tsAt(order, offset = 0) {
  const r = await ok(await rest(`ffu_trades?select=ts&order=ts.${order}&offset=${offset}&limit=1`), "read ts");
  const [row] = await r.json(); return row ? Date.parse(row.ts) : null;
}
async function dbBytes() {
  try { const r = await rest("rpc/ffu_db_bytes", { method: "POST", body: {} }); return r.ok ? +(await r.json()) : null; } catch { return null; }
}
// delete trades older than cutoff, a few days at a time so no single request runs long
async function deleteBefore(cutoff) {
  let a = await tsAt("asc"); if (a === null || a >= cutoff) return 0;
  let step = 3 * DAY, calls = 0;
  while (a < cutoff) {
    const b = Math.min(cutoff, a + step);
    const r = await rest(`ffu_trades?ts=gte.${iso(a)}&ts=lt.${iso(b)}`, { method: "DELETE", prefer: "return=minimal" });
    if (!r.ok) { if (step > 3600e3) { step /= 2; continue; } await ok(r, "delete trades"); }
    a = b; calls++;
  }
  return calls;
}

export async function trim(now = Date.now()) {
  const before = await count("ffu_trades", "id", "planned");
  let cutoff = tradeCutoff(now), why = `${KEEP_DAYS} days`;
  // the row at offset MAX_ROWS (newest first, on the ts index) exists only when the table is over the cap
  const t = await tsAt("desc", MAX_ROWS).catch(() => null); if (t && t > cutoff) { cutoff = t; why = `newest ${MAX_ROWS.toLocaleString("en-US")}`; }
  await deleteBefore(cutoff);
  await ok(await rest(`ffu_values?day=lt.${iso(now - 365 * DAY).slice(0, 10)}`, { method: "DELETE", prefer: "return=minimal" }), "delete values");
  await ok(await rest(`ffu_managers?updated_at=lt.${iso(now - 30 * DAY)}`, { method: "DELETE", prefer: "return=minimal" }), "delete managers");
  // engine log rows (src/signals.js flags): kept 2 years, as the privacy policy says. The table may not exist yet.
  try { await rest(`ffu_flags?day=lt.${iso(now - 730 * DAY).slice(0, 10)}`, { method: "DELETE", prefer: "return=minimal" }); } catch {}
  const [after, managers, values, bytes] = await Promise.all([count("ffu_trades", "id", "planned"), count("ffu_managers", "user_id"), count("ffu_values", "day"), dbBytes()]);
  const mb = bytes ? Math.round(bytes / 1e6) : null;
  return `trades ~${before} → ~${after} (estimated; kept from ${iso(cutoff).slice(0, 10)}: ${why}); ${managers} manager profiles; ${values} value rows`
    + (mb === null ? "" : `; database ${mb} MB of 500${mb > WARN_MB ? " — WARNING: lower DB_TRADE_ROWS" : ""}`);
}
