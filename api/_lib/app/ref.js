// POST /api/app/ref {ref, kind}: counts a visit from a tagged link (?ref=x, ?ref=ig, ...) and whether that visitor went on
// to enter a Sleeper username. One counter per day, platform and kind; nothing about the visitor is stored.
const { appEndpoint, sb, readBody } = require("../ffu.js");
module.exports = appEndpoint(async (req, out) => {
  const b = await readBody(req), ref = String(b.ref || "").toLowerCase(), kind = String(b.kind || "");
  if (!/^[a-z0-9_-]{1,24}$/.test(ref) || !["visit", "connect"].includes(kind)) return out(400, { error: "bad ref" }, { "Cache-Control": "no-store" });
  await sb("/rest/v1/rpc/ffu_ref_hit", { method: "POST", body: { p_ref: ref, p_kind: kind } });
  return out(200, { ok: true }, { "Cache-Control": "no-store" });
}, { methods: ["POST"] });
