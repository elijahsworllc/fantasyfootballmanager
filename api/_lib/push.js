// Web Push for FFU game-day alerts, with no extra packages: VAPID (RFC 8292) and aes128gcm payload
// encryption (RFC 8291 / 8188) on Node's crypto. The VAPID key pair is created on first use and kept in
// the private push_config table, so no key ever has to be copied by hand.
const crypto = require("node:crypto");
const SB_URL = process.env.SUPABASE_URL || "https://uxqevvuqibqvypwpccjz.supabase.co";
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const SUBJECT = "mailto:hello@fantasyfootballuniverse.com";

const b64u = buf => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

function sbHeaders(extra) { const h = { apikey: KEY, "Content-Type": "application/json", ...extra }; if (!KEY.startsWith("sb_secret_")) h.Authorization = `Bearer ${KEY}`; return h; }
async function sb(path, { method = "GET", body, prefer } = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { method, headers: sbHeaders(prefer ? { Prefer: prefer } : {}), body: body == null ? undefined : JSON.stringify(body) });
  if (!r.ok) throw Object.assign(new Error(`database ${r.status}: ${(await r.text()).slice(0, 160)}`), { status: r.status });
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const cfgGet = async k => { const rows = await sb(`push_config?key=eq.${encodeURIComponent(k)}&select=value`); return rows && rows[0] ? rows[0].value : null; };
const cfgSet = (k, v) => sb("push_config", { method: "POST", body: { key: k, value: v }, prefer: "resolution=merge-duplicates,return=minimal" });

// the VAPID key pair: made once, then read back
let VAPID = null;
async function vapid() {
  if (VAPID) return VAPID;
  let v = await cfgGet("vapid");
  if (!v) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const jwk = privateKey.export({ format: "jwk" }), pub = publicKey.export({ format: "jwk" });
    const raw = Buffer.concat([Buffer.from([4]), unb64u(pub.x), unb64u(pub.y)]);
    v = JSON.stringify({ pub: b64u(raw), jwk });
    await sb("push_config", { method: "POST", body: { key: "vapid", value: v }, prefer: "resolution=ignore-duplicates,return=minimal" });
    v = await cfgGet("vapid");   // if two calls raced, both use the one that was stored
  }
  const o = JSON.parse(v);
  VAPID = { pub: o.pub, key: crypto.createPrivateKey({ key: o.jwk, format: "jwk" }) };
  return VAPID;
}
function vapidAuth(endpoint, V) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT }));
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${body}`), { key: V.key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${V.pub}`;
}
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();
// RFC 8291: encrypt one message for one browser subscription
function encrypt(sub, payload) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(), shared = ecdh.computeSecret(uaPub);
  const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub, Buffer.from([1])]));
  const salt = crypto.randomBytes(16), prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}
// send one notification; returns the push service's status (201 = delivered, 404/410 = subscription gone)
async function sendPush(sub, msg, { ttl = 3600, urgency = "high", topic } = {}) {
  const V = await vapid();
  const body = encrypt(sub, JSON.stringify(msg));
  const h = { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl), Urgency: urgency, Authorization: vapidAuth(sub.endpoint, V) };
  if (topic) h.Topic = String(topic).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
  const r = await fetch(sub.endpoint, { method: "POST", headers: h, body });
  return r.status;
}
module.exports = { sb, cfgGet, cfgSet, vapid, sendPush, encrypt, vapidAuth, b64u, unb64u, KEY };
