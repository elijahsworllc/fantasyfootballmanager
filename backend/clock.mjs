// Job clock: starts the data jobs on time.
// GitHub runs scheduled workflows on this repo hours late or skips them (Nov 30: no hourly price run for 5 hours,
// the 5am nightly started after 5pm). This script stays running in one Actions job, starts each job at its time
// with workflow_dispatch, and near the end of its run starts the next clock run (.github/workflows/clock.yml).
// A job that already ran since its slot (a push, a manual run, a late GitHub schedule) is not started again.
//
// Env: GH_TOKEN (the job's GITHUB_TOKEN, actions: write), GITHUB_REPOSITORY, RUN_MINUTES (default 340), DRY_RUN=1.

const REPO = process.env.GITHUB_REPOSITORY || "elijahsworllc/fantasyfootballmanager";
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const RUN_MS = (+process.env.RUN_MINUTES || 340) * 60e3;
const DRY = process.env.DRY_RUN === "1";

// Times are UTC. `at(d)` says whether minute d is a slot; `grace` is how long after a missed slot it's still worth
// starting (minutes). Days: 0 Sun … 6 Sat.
export const JOBS = [
  { file: "prices.yml", grace: 25,
    at: d => d.getUTCMinutes() === 7 || (d.getUTCMinutes() === 37 && [0, 1, 4, 5].includes(d.getUTCDay())) },
  { file: "alerts.yml", grace: 10, inputs: { test: "false" },
    at: d => d.getUTCMinutes() % 15 === 0 && [0, 1, 4].includes(d.getUTCDay()) },
  { file: "crawl.yml", grace: 180,
    at: d => d.getUTCMinutes() === 11 && d.getUTCHours() % 2 === 0 },   // every 2 hours (was 4, Dec 8): the trade database's freshness
  { file: "market.yml", grace: 480,
    at: d => d.getUTCHours() === 9 && d.getUTCMinutes() === 20 },
  { file: "audit.yml", grace: 720,
    at: d => d.getUTCDay() === 2 && d.getUTCHours() === 13 && d.getUTCMinutes() === 40 },
  { file: "backup.yml", grace: 1440,
    at: d => d.getUTCDay() === 3 && d.getUTCHours() === 10 && d.getUTCMinutes() === 15 },
  // outreach agent: publish every 15 minutes (posts are held to their own times), plan + render once a day
  { file: "outreach-publish.yml", grace: 10,
    at: d => d.getUTCMinutes() % 15 === 4 },
  { file: "outreach-daily.yml", grace: 600,
    at: d => d.getUTCHours() === 13 && d.getUTCMinutes() === 5 },
];

// The most recent slot at or before `now` within the job's grace window, or null.
export function lastSlot(job, now) {
  const t0 = Math.floor(now / 60e3) * 60e3;
  for (let k = 0; k <= job.grace; k++) { const d = new Date(t0 - k * 60e3); if (job.at(d)) return d; }
  return null;
}

async function gh(path, init = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(init.body ? { "Content-Type": "application/json" } : {}) } });
  if (!r.ok) throw new Error(`${init.method || "GET"} ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}
const ranSince = async (file, d) =>
  (await gh(`/actions/workflows/${file}/runs?per_page=1&created=${encodeURIComponent(">=" + d.toISOString().replace(/\.\d{3}Z$/, "Z"))}`)).total_count > 0;
const dispatch = (file, inputs) => DRY ? Promise.resolve() :
  gh(`/actions/workflows/${file}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main", ...(inputs ? { inputs } : {}) }) });

const stamp = () => new Date().toISOString().slice(0, 16).replace("T", " ");
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function tick(done, now = Date.now()) {
  for (const job of JOBS) {
    const s = lastSlot(job, now); if (!s) continue;
    const key = job.file + s.toISOString(); if (done.has(key)) continue;
    try {
      if (await ranSince(job.file, s)) console.log(`${stamp()} ${job.file}: already ran for ${s.toISOString().slice(11, 16)}`);
      else { await dispatch(job.file, job.inputs); console.log(`${stamp()} ${job.file}: started for ${s.toISOString().slice(11, 16)}${DRY ? " (dry run)" : ""}`); }
      done.add(key);
    } catch (e) { console.log(`${stamp()} ${job.file}: ${e.message} (retrying next minute)`); }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!TOKEN && !DRY) { console.error("clock: GH_TOKEN missing"); process.exit(1); }
  const start = Date.now(), done = new Set();
  console.log(`${stamp()} clock: running ${Math.round(RUN_MS / 60e3)} minutes for ${REPO}`);
  while (Date.now() - start < RUN_MS) {
    await tick(done);
    await sleep(60e3 - (Date.now() % 60e3) + 2e3);   // just after the start of the next minute
  }
  // Hand over: the next run waits in the clock's queue until this one ends.
  for (let i = 0; i < 5; i++) {
    try { await dispatch("clock.yml"); console.log(`${stamp()} clock: next run started`); break; }
    catch (e) { console.log(`${stamp()} clock: hand-over failed: ${e.message}`); await sleep(30e3); }
  }
}
