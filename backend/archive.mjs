// Recycles old trades out of the working trade file (trades-db.json), so it stays a steady size on the free tier.
// The database table was already trimmed to 120 days (db-trim.mjs), but this file kept the whole season: at 1.95M trades
// it outgrew what Node can write and every crawl failed from Dec 19 to Dec 27, 2026.
// The file keeps the last KEEP_DAYS (a trade that old weighs 1/64 in the Index). Older ones go to the private store under
// archive/trades/, outside the manifest, so no job downloads them again. A trade leaves the file only once its archive
// copy is stored: if an upload fails, nothing is dropped and the next crawl tries again.
import zlib from "node:zlib";
import { putObj } from "./store.mjs";
export const KEEP_DAYS = +(process.env.STORE_TRADE_DAYS || 180);
const DAY = 864e5, SLACK = 7, PER = 200000;   // archived about weekly rather than on every crawl
export async function recycle(db, { now = Date.now(), put = putObj } = {}) {
  const cut = now - KEEP_DAYS * DAY; let oldest = Infinity; for (const t of db.trades) if (t.ts < oldest) oldest = t.ts;
  if (!(oldest < cut - SLACK * DAY)) return { dropped: 0, note: `nothing older than ${KEEP_DAYS + SLACK} days` };
  const keep = [], old = []; for (const t of db.trades) (t.ts < cut ? old : keep).push(t);
  const stamp = new Date(now).toISOString().slice(0, 16).replace(/[:T]/g, "-"); let bytes = 0, part = 0;
  for (let i = 0; i < old.length; i += PER) { const gz = zlib.gzipSync(JSON.stringify({ season: db.season, before: cut, trades: old.slice(i, i + PER) }), { level: 9 });
    await put(`archive/trades/${stamp}-${String(part++).padStart(2, "0")}.json.gz`, gz); bytes += gz.length; }
  db.trades = keep;
  return { dropped: old.length, note: `${old.length} trades from before ${new Date(cut).toISOString().slice(0, 10)} moved to the archive (${part} files, ${(bytes / 1e6).toFixed(1)} MB); ${keep.length} kept` };
}
