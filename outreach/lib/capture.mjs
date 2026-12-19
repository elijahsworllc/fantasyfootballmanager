// Runs app scenes from outreach/captures.json (one process each; see capture-worker.cjs) and caches the results per run.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DIR, ROOT } from "./util.mjs";

const SCENES = JSON.parse(fs.readFileSync(path.join(DIR, "captures.json"), "utf8")).scenes;
const OUT = path.join(DIR, ".render", "captures");
const done = new Map();
let built = false;

export function scene(id) {
  if (done.has(id)) return done.get(id);
  const r = SCENES.find(s => s.id === id); if (!r) throw new Error(`unknown scene ${id}`);
  if (!built) { execFileSync("python3", [path.join(ROOT, "tools", "assemble.py")], { stdio: "ignore" }); built = true; }   // index.html as of this commit
  fs.rmSync(path.join(OUT, id), { recursive: true, force: true });
  const t = Date.now();
  const o = execFileSync("node", [path.join(DIR, "lib", "capture-worker.cjs"), JSON.stringify(r), OUT], { env: { ...process.env, ...(r.env || {}) }, timeout: 240e3, maxBuffer: 64e6 }).toString();
  const res = JSON.parse(o.split("\nCAPTURE ")[1]);
  console.log(`capture ${id}: ${((Date.now() - t) / 1000).toFixed(0)} s${res.frames ? `, ${res.frames} frames` : ""}${res.errors.length ? `, problems: ${res.errors.join(" | ")}` : ""}`);
  done.set(id, res); return res;
}
export const shot = (id, name) => { const r = scene(id), f = r.shots.find(s => s.endsWith(`-${name}.png`)); if (!f) throw new Error(`scene ${id} has no shot ${name}`); return f; };
