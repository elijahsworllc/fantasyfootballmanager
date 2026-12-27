// Shared plumbing for the outreach agent: settings, the Supabase tables and media bucket, captions, slots, alerts.
// Env: SUPABASE_SECRET_KEY (required for anything that touches the queue), SUPABASE_URL (optional), NTFY_TOPIC.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));   // outreach/
export const ROOT = path.dirname(DIR);                                            // repo root
export const BRAND = JSON.parse(fs.readFileSync(path.join(DIR, "brand.json"), "utf8"));
export const TEMPLATES = JSON.parse(fs.readFileSync(path.join(DIR, "templates.json"), "utf8"));
export const LIBRARY = JSON.parse(fs.readFileSync(path.join(DIR, "library.json"), "utf8"));
export const STUDIO_URL = `${BRAND.url}/studio`;

const SB_URL = process.env.SUPABASE_URL || "https://uxqevvuqibqvypwpccjz.supabase.co";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
export const hasDB = () => !!KEY;
const sbHeaders = extra => { const h = { apikey: KEY, ...extra }; if (!KEY.startsWith("sb_secret_")) h.Authorization = `Bearer ${KEY}`; return h; };

export async function sb(p, { method = "GET", body, prefer } = {}) {
  const r = await fetch(`${SB_URL}${p}`, { method, headers: sbHeaders({ "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) }),
    body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`database ${method} ${p.split("?")[0]}: ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}
export const getSetting = async (key, dflt) => { const [r] = await sb(`/rest/v1/ffu_outreach_settings?key=eq.${encodeURIComponent(key)}&select=value`); return r ? r.value : dflt; };
export const setSetting = (key, value) => sb("/rest/v1/ffu_outreach_settings?on_conflict=key", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal",
  body: { key, value, updated_at: new Date().toISOString() } });
export const patchPost = (id, patch) => sb(`/rest/v1/ffu_posts?id=eq.${id}`, { method: "PATCH", prefer: "return=minimal", body: patch });

// media bucket (public): Instagram, Threads, Facebook and Buffer download from these URLs
export async function upload(localFile, name) {
  const type = name.endsWith(".mp4") ? "video/mp4" : name.endsWith(".png") ? "image/png" : "image/jpeg";
  const r = await fetch(`${SB_URL}/storage/v1/object/ffu-outreach/${name}`, { method: "POST",
    headers: sbHeaders({ "Content-Type": type, "x-upsert": "true", "Cache-Control": "max-age=31536000" }), body: fs.readFileSync(localFile) });
  if (!r.ok) throw new Error(`upload ${name}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return `${SB_URL}/storage/v1/object/public/ffu-outreach/${name}`;
}

// ---------- captions: one text per post, with per-platform overrides, a tagged link and the platform's limits
export const LIMITS = { x: 280, threads: 500, bluesky: 300, instagram: 2200, facebook: 5000, tiktok: 2200, youtube: 5000, discord: 2000, reddit: 40000 };
const LINKED = new Set(["x", "threads", "bluesky", "facebook", "youtube", "discord", "reddit"]);   // platforms where a link in the text is clickable
// {link} = the home page, {link:/database?tab=values} = another page; both carry the platform's ref tag
export const refLink = (platform, campaign, p = "/") => `${BRAND.url}${p}${p.includes("?") ? "&" : "?"}ref=${BRAND.ref[platform] || platform}${campaign ? `&c=${encodeURIComponent(campaign)}` : ""}`;
const LINK_RE = /\{link(?::([^}\s]+))?\}/g;
export function caption(post, platform) {
  const c = post.captions || {}; let t = String(c[platform] ?? c.default ?? "").trim();
  const campaign = post.key && post.key.split(":")[0], link = refLink(platform, campaign);
  if (LINK_RE.test(t)) { LINK_RE.lastIndex = 0; t = t.replace(LINK_RE, (m, p) => LINKED.has(platform) ? refLink(platform, campaign, p || "/") : "link in bio"); }
  else if (LINKED.has(platform) && !/https?:\/\//.test(t)) t += `\n\n${link}`;
  else if (!LINKED.has(platform) && !/link in bio/i.test(t)) t += "\n\nLink in bio.";
  const tags = (BRAND.hashtags[platform] || []).filter(h => !t.toLowerCase().includes(h.toLowerCase()));
  if (tags.length) t += `\n\n${tags.join(" ")}`;
  return t;
}
// X counts any link as 23 characters; Bluesky counts graphemes (close enough to code points for our text)
export function captionLength(text, platform) {
  if (platform === "x") return [...text.replace(/https?:\/\/\S+/g, "x".repeat(23))].length;
  return [...text].length;
}
export function captionProblems(post) {
  const out = [];
  for (const p of post.platforms || []) { const n = captionLength(caption(post, p), p); if (n > (LIMITS[p] || 1e9)) out.push(`${p}: ${n}/${LIMITS[p]} characters`); }
  if ((post.platforms || []).some(p => ["tiktok", "youtube"].includes(p)) && !(post.media || []).some(m => m.type === "video")) out.push("TikTok and YouTube need a video");
  if ((post.platforms || []).includes("instagram") && !(post.media || []).length) out.push("Instagram needs an image or video");
  return out;
}

// ---------- time: slots are written in New York time
const TZ = "America/New_York";
// UTC Date for a New York wall time on the New York date of `day` (+ addDays)
export function nyTime(day, hhmm, addDays = 0) {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(day);
  const [h, m] = hhmm.split(":").map(Number);
  const guess = new Date(`${ymd}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  guess.setUTCDate(guess.getUTCDate() + addDays);
  // New York is UTC-5 or UTC-4: find the offset that maps back to the wanted wall time
  for (const off of [5, 4]) { const d = new Date(guess.getTime() + off * 3600e3);
    const wall = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
    if (wall === `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`) return d; }
  return new Date(guess.getTime() + 5 * 3600e3);
}
export const nyDow = d => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d));
export const nyDate = d => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
// ISO week key in New York time, e.g. 2026-W51
export function weekKey(d) {
  const [y, m, dd] = nyDate(d).split("-").map(Number), t = new Date(Date.UTC(y, m - 1, dd));
  const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day + 3);
  const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return `${t.getUTCFullYear()}-W${String(1 + Math.round(((t - first) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7)).padStart(2, "0")}`;
}

// ---------- the owner's phone (same ntfy topic as the weekly audit)
export async function notify(title, message, { click, priority = 3, tags = ["loudspeaker"] } = {}) {
  const topic = process.env.NTFY_TOPIC; if (!topic) return console.log(`(no NTFY_TOPIC) ${title}: ${message}`);
  try {
    const r = await fetch("https://ntfy.sh/", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic, title, message: message.slice(0, 3500), priority, tags, ...(click ? { click, actions: [{ action: "view", label: "Open the Studio", url: click }] } : {}) }) });
    console.log("ntfy:", r.status);
  } catch (e) { console.log("ntfy failed:", e.message); }
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const fmt = n => Number(n).toLocaleString("en-US");
