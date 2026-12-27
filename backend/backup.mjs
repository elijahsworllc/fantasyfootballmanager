// Weekly backup of the tables people's own data lives in (the free Supabase plan has no point-in-time restore):
//   user_state (saved setups), push_subs (alert devices), push_config (alert keys), api_keys + api_usage (data API).
// Writes one gzipped JSON file to the private store under backups/<day>.json.gz (outside the store manifest, so
// store.mjs pull/push never touch it) and keeps the newest 8. Also writes it to OUT_FILE for the workflow, which
// encrypts it with the store secret and keeps it as a 30-day Actions artifact: a copy that lives outside Supabase.
// Sign-in records (Supabase's auth schema) aren't reachable over REST; people would reset their password after a
// full restore, and their saved setups come back from user_state.
import fs from "node:fs";
import zlib from "node:zlib";
import { rest, dbOn, SB_URL } from "./db.mjs";
import { getObj, putObj, BUCKET } from "./store.mjs";

const TABLES = ["user_state", "push_subs", "push_config", "api_keys", "api_usage"];
const KEEP = 8;

async function all(table) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const r = await rest(`${table}?select=*&offset=${from}&limit=1000`);
    if (r.status === 404) return null;                       // table not created in this project
    if (!r.ok) throw new Error(`${table} ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const page = await r.json(); out.push(...page); if (page.length < 1000) return out;
  }
}

if (!dbOn) { console.error("backup: SUPABASE_SECRET_KEY is not set"); process.exit(1); }
const day = new Date().toISOString().slice(0, 10), dump = { day, tables: {} }, counts = [];
for (const t of TABLES) { const rows = await all(t); if (rows) { dump.tables[t] = rows; counts.push(`${t} ${rows.length}`); } }
// the Rankings Desk's files (published calls, draft, change log): the owner's own work, kept only in the store
dump.rankings = {}; for (const f of ["live.json", "draft.json", "log.json"]) { const b = await getObj(`rankings/${f}`); if (b) dump.rankings[f] = JSON.parse(b.toString("utf8")); }
counts.push(`rankings ${Object.keys(dump.rankings).length}`);
const gz = zlib.gzipSync(Buffer.from(JSON.stringify(dump)));
if (process.env.OUT_FILE) fs.writeFileSync(process.env.OUT_FILE, gz);
await putObj(`backups/${day}.json.gz`, gz);

// keep the newest KEEP backups
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const auth = { apikey: key, ...(key.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${key}` }), "Content-Type": "application/json" };
const ls = await fetch(`${SB_URL}/storage/v1/object/list/${BUCKET}`, { method: "POST", headers: auth, body: JSON.stringify({ prefix: "backups/", limit: 1000, sortBy: { column: "name", order: "desc" } }) });
if (ls.ok) {
  const old = (await ls.json()).map(o => o.name).filter(n => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n)).sort().reverse().slice(KEEP);
  if (old.length) await fetch(`${SB_URL}/storage/v1/object/${BUCKET}`, { method: "DELETE", headers: auth, body: JSON.stringify({ prefixes: old.map(n => `backups/${n}`) }) });
}
console.log(`backup: ${day}: ${counts.join(", ")}; ${(gz.length / 1024).toFixed(0)} KB`);
