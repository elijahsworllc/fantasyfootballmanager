// One adapter per platform. Each takes the finished text and media for that platform and returns { id, url }.
// Free direct routes: Bluesky, Discord, Instagram + Facebook (Meta Graph API), Threads.
// Buffer (free plan, 3 channels): X, TikTok, YouTube — their own APIs are paid (X) or private-only until audited.
// Reddit is never automated. A platform without its keys runs dry (nothing is sent).
import { BRAND, sleep } from "./util.mjs";

const env = k => process.env[k] || "";
const GRAPH = `https://graph.facebook.com/${env("META_GRAPH_VERSION") || "v23.0"}`;
const THREADS = "https://graph.threads.net/v1.0";
export const VIA_BUFFER = new Set(["x", "tiktok", "youtube"]);

export function configured(p) {
  if (env("OUTREACH_DRY_RUN") === "1") return false;
  if (p === "bluesky") return !!(env("BLUESKY_HANDLE") && env("BLUESKY_APP_PASSWORD"));
  if (p === "discord") return !!env("DISCORD_WEBHOOK_URL");
  if (p === "instagram") return !!(env("IG_USER_ID") && (env("IG_TOKEN") || env("META_PAGE_TOKEN")));
  if (p === "facebook") return !!(env("META_PAGE_ID") && env("META_PAGE_TOKEN"));
  if (p === "threads") return !!(env("THREADS_USER_ID") && env("THREADS_TOKEN"));
  if (VIA_BUFFER.has(p)) return !!env("BUFFER_API_KEY");
  return false;   // reddit and anything unknown: manual
}

async function j(url, init = {}) {
  const r = await fetch(url, init), t = await r.text(); let b; try { b = t ? JSON.parse(t) : {}; } catch { b = { raw: t.slice(0, 300) }; }
  if (!r.ok || b.error) throw new Error(`${new URL(url).host} ${r.status}: ${JSON.stringify(b.error || b).slice(0, 300)}`);
  return b;
}
const form = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]));
const pick = (media, want) => media.find(m => m.type === want);

// ---------- Bluesky (AT Protocol): image + text with link facets. Videos post their cover image.
let bsky = null;
async function bskySession() {
  if (bsky) return bsky;
  bsky = await j("https://bsky.social/xrpc/com.atproto.server.createSession", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: env("BLUESKY_HANDLE"), password: env("BLUESKY_APP_PASSWORD") }) });
  return bsky;
}
function linkFacets(text) {
  const out = [], re = /https?:\/\/[^\s)]+/g; let m;
  while ((m = re.exec(text))) { const start = Buffer.byteLength(text.slice(0, m.index)), end = start + Buffer.byteLength(m[0]);
    out.push({ index: { byteStart: start, byteEnd: end }, features: [{ $type: "app.bsky.richtext.facet#link", uri: m[0] }] }); }
  return out;
}
async function bluesky({ text, media }) {
  const s = await bskySession(), auth = { authorization: `Bearer ${s.accessJwt}` };
  const img = pick(media, "image") || (pick(media, "video") && { url: pick(media, "video").cover, w: 1080, h: 1920, alt: pick(media, "video").alt });
  const record = { $type: "app.bsky.feed.post", text, createdAt: new Date().toISOString(), langs: ["en"] };
  const facets = linkFacets(text); if (facets.length) record.facets = facets;
  if (img && img.url) {
    const bytes = Buffer.from(await (await fetch(img.url)).arrayBuffer());
    const up = await j("https://bsky.social/xrpc/com.atproto.repo.uploadBlob", { method: "POST", headers: { ...auth, "content-type": "image/jpeg" }, body: bytes });
    record.embed = { $type: "app.bsky.embed.images", images: [{ alt: img.alt || "", image: up.blob, aspectRatio: { width: img.w || 1080, height: img.h || 1350 } }] };
  }
  const r = await j("https://bsky.social/xrpc/com.atproto.repo.createRecord", { method: "POST", headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({ repo: s.did, collection: "app.bsky.feed.post", record }) });
  return { id: r.uri, url: `https://bsky.app/profile/${s.handle || s.did}/post/${r.uri.split("/").pop()}` };
}

// ---------- Discord: the #announcements webhook
async function discord({ text, media }) {
  const v = pick(media, "video"), i = pick(media, "image");
  const body = { content: v ? `${text}\n${v.url}` : text, username: "FFU", ...(i && !v ? { embeds: [{ image: { url: i.url }, color: 0x46E6F5 }] } : {}) };
  const r = await j(`${env("DISCORD_WEBHOOK_URL")}?wait=true`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { id: r.id, url: r.channel_id ? `https://discord.com/channels/${r.guild_id || "@me"}/${r.channel_id}/${r.id}` : null };
}

// ---------- Instagram (professional account via the Graph API): image post or Reel
async function waitReady(url, field, okWord, tries = 40) {
  for (let i = 0; i < tries; i++) { const s = await j(url); const v = s[field];
    if (v === okWord || v === "PUBLISHED") return; if (v === "ERROR" || v === "EXPIRED") throw new Error(`media ${v}: ${JSON.stringify(s).slice(0, 200)}`); await sleep(8000); }
  throw new Error("media not ready after 5 minutes");
}
async function instagram({ text, media }) {
  const ig = env("IG_USER_ID"), tok = env("IG_TOKEN") || env("META_PAGE_TOKEN"), v = pick(media, "video"), i = pick(media, "image");
  if (!v && !i) throw new Error("Instagram needs an image or a video");
  const c = await j(`${GRAPH}/${ig}/media`, { method: "POST", body: form(v ? { media_type: "REELS", video_url: v.url, caption: text, share_to_feed: true, access_token: tok }
    : { image_url: i.url, caption: text, alt_text: i.alt, access_token: tok }) });
  await waitReady(`${GRAPH}/${c.id}?fields=status_code&access_token=${tok}`, "status_code", "FINISHED");
  const p = await j(`${GRAPH}/${ig}/media_publish`, { method: "POST", body: form({ creation_id: c.id, access_token: tok }) });
  const link = await j(`${GRAPH}/${p.id}?fields=permalink&access_token=${tok}`).catch(() => ({}));
  return { id: p.id, url: link.permalink || null };
}

// ---------- Facebook Page
async function facebook({ text, media }) {
  const pg = env("META_PAGE_ID"), tok = env("META_PAGE_TOKEN"), v = pick(media, "video"), i = pick(media, "image");
  const r = v ? await j(`${GRAPH}/${pg}/videos`, { method: "POST", body: form({ file_url: v.url, description: text, access_token: tok }) })
    : i ? await j(`${GRAPH}/${pg}/photos`, { method: "POST", body: form({ url: i.url, message: text, access_token: tok }) })
    : await j(`${GRAPH}/${pg}/feed`, { method: "POST", body: form({ message: text, access_token: tok }) });
  const id = r.post_id || r.id;
  return { id, url: `https://www.facebook.com/${id}` };
}

// ---------- Threads
async function threads({ text, media }) {
  const u = env("THREADS_USER_ID"), tok = env("THREADS_TOKEN"), v = pick(media, "video"), i = pick(media, "image");
  const c = await j(`${THREADS}/${u}/threads`, { method: "POST", body: form(v ? { media_type: "VIDEO", video_url: v.url, text, access_token: tok }
    : i ? { media_type: "IMAGE", image_url: i.url, text, alt_text: i.alt, access_token: tok } : { media_type: "TEXT", text, access_token: tok }) });
  if (v) await waitReady(`${THREADS}/${c.id}?fields=status&access_token=${tok}`, "status", "FINISHED"); else await sleep(4000);
  const p = await j(`${THREADS}/${u}/threads_publish`, { method: "POST", body: form({ creation_id: c.id, access_token: tok }) });
  const link = await j(`${THREADS}/${p.id}?fields=permalink&access_token=${tok}`).catch(() => ({}));
  return { id: p.id, url: link.permalink || null };
}

// ---------- Buffer (GraphQL): hands X, TikTok and YouTube posts over with their exact time; Buffer publishes them
const BUFFER = env("BUFFER_API_URL") || "https://api.buffer.com";
const gql = async (query, variables) => {
  const r = await j(BUFFER, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${env("BUFFER_API_KEY")}` }, body: JSON.stringify({ query, variables }) });
  if (r.errors) throw new Error("Buffer: " + r.errors.map(e => e.message).join("; ").slice(0, 300));
  return r.data;
};
let channels = null;
export async function bufferChannels() {
  if (channels) return channels;
  const a = await gql("query { account { organizations { id } } }");
  channels = [];
  for (const o of a.account.organizations) {
    const c = await gql("query($o: OrganizationId!) { channels(input: { organizationId: $o }) { id service name } }", { o: o.id });
    channels.push(...c.channels);
  }
  return channels;
}
const SERVICE = { x: ["twitter", "x"], tiktok: ["tiktok"], youtube: ["youtube"] };
async function buffer({ platform, text, media, post, dueAt }) {
  const ch = (await bufferChannels()).find(c => SERVICE[platform].includes(String(c.service).toLowerCase()));
  if (!ch) throw new Error(`no ${platform} channel connected in Buffer`);
  const v = pick(media, "video"), i = pick(media, "image");
  if (platform !== "x" && !v) throw new Error(`${platform} needs a video`);
  const metadata = platform === "youtube" ? { youtube: { title: (post.meta && post.meta.youtube_title) || post.title || "FFU", privacy: "public", categoryId: "17", type: "short", madeForKids: false, notifySubscribers: true } }
    : platform === "tiktok" ? { tiktok: { title: post.title || "" } } : undefined;
  const input = { channelId: ch.id, text, schedulingType: "automatic", mode: "customScheduled", dueAt, needsApproval: false,
    assets: v ? [{ video: { url: v.url } }] : i ? [{ image: { url: i.url } }] : [], ...(metadata ? { metadata } : {}) };
  const d = await gql(`mutation($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }`, { input });
  if (d.createPost.message) throw new Error("Buffer: " + d.createPost.message);
  return { id: d.createPost.post.id, url: null, queued: true };
}

export async function send(platform, args) {
  if (platform === "bluesky") return bluesky(args);
  if (platform === "discord") return discord(args);
  if (platform === "instagram") return instagram(args);
  if (platform === "facebook") return facebook(args);
  if (platform === "threads") return threads(args);
  if (VIA_BUFFER.has(platform)) return buffer({ platform, ...args });
  throw new Error(`${platform} is posted by hand`);
}
export const handles = BRAND.handles;
