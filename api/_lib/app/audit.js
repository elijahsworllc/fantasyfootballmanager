// GET /api/app/audit: the latest weekly audit (backend/audit.mjs). Owner only: needs an internal-plan key in x-api-key.
const { appEndpoint, storeJSON, internalKey } = require("../ffu.js");
module.exports = appEndpoint(async (req, out) => {
  if (!(await internalKey(req))) return out(401, { error: "An internal FFU key is needed for the audit." });
  const x = await storeJSON("audit-latest.json", 60e3).catch(() => null);
  out(200, x, { "Cache-Control": "private, no-store" });
});
