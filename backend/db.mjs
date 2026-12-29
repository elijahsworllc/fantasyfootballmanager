// FFU database writer: upserts rows into Supabase through its REST API (PostgREST).
// Needs SUPABASE_SECRET_KEY (the project's secret key, "sb_secret_..." or the legacy service_role key).
// Without it every call is a no-op, so the nightly jobs keep working on files alone.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

export const SB_URL = process.env.SUPABASE_URL || "https://uxqevvuqibqvypwpccjz.supabase.co";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
export const dbOn = !!KEY;
const headers = () => {
  const h = { apikey: KEY, "Content-Type": "application/json" };
  if (!KEY.startsWith("sb_secret_")) h.Authorization = `Bearer ${KEY}`;   // legacy JWT keys also go in Authorization
  return h;
};

export async function upsert(table, rows, { onConflict, batch = 500 } = {}) {
  if (!dbOn || !rows.length) return 0;
  let done = 0;
  for (let i = 0; i < rows.length; i += batch) {
    const part = rows.slice(i, i + batch);
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(`${SB_URL}/rest/v1/${table}${onConflict ? `?on_conflict=${onConflict}` : ""}`, {
        method: "POST", headers: { ...headers(), Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(part) });
      if (r.ok) { done += part.length; break; }
      const msg = await r.text();
      if (attempt >= 2 || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error(`${table} upsert ${r.status}: ${msg.slice(0, 300)}`);
      await new Promise(s => setTimeout(s, 1500 * (attempt + 1)));
    }
  }
  return done;
}

export async function remove(table, filter) {
  if (!dbOn) return 0;
  const r = await fetch(`${SB_URL}/rest/v1/${table}?${filter}`, { method: "DELETE", headers: { ...headers(), Prefer: "return=minimal" } });
  if (!r.ok) throw new Error(`${table} delete ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return 1;
}

// Raw REST call (PostgREST), for counts, ranged reads and filtered deletes
export async function rest(pathq, { method = "GET", body, prefer } = {}) {
  return fetch(`${SB_URL}/rest/v1/${pathq}`, { method, headers: { ...headers(), ...(prefer ? { Prefer: prefer } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
}

// Run a database step without ever failing the nightly job: files stay the source of truth until cutover.
export async function safely(label, fn) {
  if (!dbOn) { console.log(`${label}: skipped (no SUPABASE_SECRET_KEY)`); return; }
  try { console.log(`${label}: ${await fn()}`); } catch (e) { console.log(`${label}: FAILED ${e.message}`); }
}

// Data-branch files: read plain or gzipped JSON, write gzipped (the trade database grows all season).
// Big files are split (Dec 9): Supabase Storage's free tier refuses objects over 50 MB, and trades-db.json.gz passed
// it at ~1.1M trades. When the gzipped file would be over PART_MB, its `trades` array goes into
// <name>.parts/NN.json.gz (each under the limit) and the main file keeps everything else plus `__parts: N`.
// readJSON puts the parts back, so every reader sees one object as before.
const PART_SAMPLE = 20000;
const PART_MB = +(process.env.STORE_PART_MB || 40);   // MB; tests set it small
export function readJSON(dir, name, fallback) {
  for (const f of [name + ".gz", name]) {
    let o; try { const b = fs.readFileSync(path.join(dir, f)); o = JSON.parse(f.endsWith(".gz") ? zlib.gunzipSync(b).toString("utf8") : b.toString("utf8")); } catch { continue; }
    if (o && o.__parts) {
      const all = [];
      for (let i = 0; i < o.__parts; i++) { const part = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, `${name}.parts`, String(i).padStart(2, "0") + ".json.gz"))).toString("utf8")); for (const x of part) all.push(x); }
      o.trades = all; delete o.__parts;
    }
    return o;
  }
  return fallback;
}
export function writeGz(dir, name, obj) {
  const pdir = path.join(dir, `${name}.parts`);
  const clearParts = keep => { try { for (const f of fs.readdirSync(pdir)) if (+f.slice(0, 2) >= keep) fs.unlinkSync(path.join(pdir, f)); if (!keep) fs.rmdirSync(pdir); } catch {} };
  // A big trades list never goes through one JSON string: Node caps a string at ~512 MB, which trades-db.json passed on
  // Dec 19 at 1.95M trades (every crawl then failed at this line). Its size is measured on a sample instead.
  const T = Array.isArray(obj.trades) ? obj.trades : null, big = T && T.length > PART_SAMPLE * 2;
  let gz = null, size;
  if (big) { const step = T.length / PART_SAMPLE, pick = Array.from({ length: PART_SAMPLE }, (_, i) => T[Math.floor(i * step)]);
    size = zlib.gzipSync(JSON.stringify(pick), { level: 9 }).length * step; }
  if (!big || size <= PART_MB * 0.5e6) { gz = zlib.gzipSync(JSON.stringify(obj), { level: 9 }); size = gz.length; }
  if (gz && (gz.length <= PART_MB * 1e6 || !T)) {
    fs.writeFileSync(path.join(dir, name + ".gz"), gz); clearParts(0);
  } else {
    const k = Math.ceil(size / (PART_MB * 0.6e6)), per = Math.ceil(T.length / k);   // ~24 MB a part, room to grow
    fs.mkdirSync(pdir, { recursive: true });
    for (let i = 0; i < k; i++) fs.writeFileSync(path.join(pdir, String(i).padStart(2, "0") + ".json.gz"), zlib.gzipSync(JSON.stringify(T.slice(i * per, (i + 1) * per)), { level: 9 }));
    clearParts(k);
    const head = { ...obj, trades: undefined, __parts: k }; delete head.trades;
    fs.writeFileSync(path.join(dir, name + ".gz"), zlib.gzipSync(JSON.stringify(head), { level: 9 }));
    console.log(`${name}: ${T.length} trades split into ${k} parts (about ${(size / 1e6).toFixed(0)} MB gzipped)`);
  }
  try { fs.unlinkSync(path.join(dir, name)); } catch {}
}
