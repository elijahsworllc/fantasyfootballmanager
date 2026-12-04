// Private home of the market price history: the `history/` folder of the private Supabase bucket (backend/store.mjs).
// Kalshi's data terms don't allow publishing their prices or handing out archived copies, so nothing here is public.
//
//   node backend/history.mjs pull <dir>   bring <dir> up to date with the store's working files (players.json, proj/)
//   node backend/history.mjs push <dir>   upload this run's price files and any working file that changed
//
// The history folder is not in the store's _manifest.json, so the other jobs never download it.
// history/_index.json lists only the small working files (with sha256), plus a running total of the bytes stored,
// so a run downloads nothing when the job's cache already has the current copies.
// Price files (kalshi/, polymarket/) are written once and never changed: a run uploads the ones in <dir> and deletes
// them locally once stored, so a failed upload stays in the cache and is retried by the next run.
// First run: with no index yet, the store is seeded from the old public `history` git branch.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { getObj, putObj, ensureBucket } from "./store.mjs";

export const PREFIX = "history/";
const INDEX = "_index.json";
const PRICE = /^(kalshi|polymarket)\//;
const WARN_BYTES = 700e6;   // Supabase free plan: 1 GB of file storage for the whole bucket
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

function walk(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".git") continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(f, base)); else if (e.isFile()) out.push(path.relative(base, f).split(path.sep).join("/"));
  }
  return out;
}
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]); })); }
async function readIndex() { const b = await getObj(PREFIX + INDEX); return b ? JSON.parse(b.toString("utf8")) : null; }

// Files that look like the old git branch's (README, vercel.json) aren't wanted in the store.
const wanted = p => PRICE.test(p) || p === "players.json" || p.startsWith("proj/");

export async function pull(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const idx = await readIndex();
  if (!idx) {
    const repo = process.env.GITHUB_REPOSITORY || "elijahsworllc/fantasyfootballmanager", tmp = dir + ".seed";
    fs.rmSync(tmp, { recursive: true, force: true });
    try { execFileSync("git", ["clone", "-q", "--depth", "1", "--branch", "history", `https://github.com/${repo}.git`, tmp], { stdio: "inherit" }); }
    catch { return "no index and no history branch: starting empty"; }
    let n = 0;
    for (const p of walk(tmp).filter(wanted)) { const f = path.join(dir, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(path.join(tmp, p), f); n++; }
    fs.rmSync(tmp, { recursive: true, force: true });
    return `seeded ${n} files from the git history branch (they upload on push)`;
  }
  let got = 0, kept = 0, bytes = 0;
  await pool(Object.entries(idx.files || {}), 6, async ([p, m]) => {
    const f = path.join(dir, p);
    if (fs.existsSync(f) && sha(fs.readFileSync(f)) === m.sha) { kept++; return; }
    const b = await getObj(PREFIX + p); if (!b) throw new Error(`${p} is in the index but missing from the store`);
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); got++; bytes += b.length;
  });
  return `pulled ${got} working files (${(bytes / 1e6).toFixed(2)} MB), ${kept} already current; ${((idx.bytes || 0) / 1e6).toFixed(1)} MB of history stored`;
}

export async function push(dir) {
  await ensureBucket();
  const idx = (await readIndex()) || { files: {}, bytes: 0 };
  const files = walk(dir).filter(wanted), prices = files.filter(p => PRICE.test(p)), work = files.filter(p => !PRICE.test(p));
  let up = 0, bytes = 0;
  await pool(prices, 6, async p => {
    const f = path.join(dir, p), b = fs.readFileSync(f);
    await putObj(PREFIX + p, b); fs.rmSync(f); up++; bytes += b.length;
  });
  const changed = [];
  for (const p of work) { const b = fs.readFileSync(path.join(dir, p)), h = sha(b); if (!idx.files[p] || idx.files[p].sha !== h) changed.push([p, b, h]); }
  await pool(changed, 4, async ([p, b, h]) => { await putObj(PREFIX + p, b); idx.files[p] = { sha: h, size: b.length }; bytes += b.length; });
  idx.bytes = (idx.bytes || 0) + bytes;   // grows with every upload; working files that are rewritten count each time
  idx.updated = new Date().toISOString();
  await putObj(PREFIX + INDEX, Buffer.from(JSON.stringify(idx)));
  for (const d of ["kalshi", "polymarket"]) fs.rmSync(path.join(dir, d), { recursive: true, force: true });
  const mb = idx.bytes / 1e6;
  return `uploaded ${up} price files and ${changed.length} working files (${(bytes / 1e6).toFixed(2)} MB); ~${mb.toFixed(1)} MB uploaded to history so far` +
    (idx.bytes > WARN_BYTES ? ` — WARNING: nearing the free plan's 1 GB of storage, time to thin old days` : "");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, dir = "hist"] = process.argv.slice(2);
  try {
    if (cmd === "pull") console.log("history:", await pull(dir));
    else if (cmd === "push") console.log("history:", await push(dir));
    else { console.log("usage: history.mjs pull|push <dir>"); process.exit(2); }
  } catch (e) { console.error("history: FAILED", e.message); process.exit(1); }
}
