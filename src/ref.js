/* ---------- ref links (outreach): ?ref=x, ?ref=ig ... from the social bios and posts.
   Counts the visit once per browser session, and whether that visitor then enters a Sleeper username, so the
   outreach review can show which platforms send people who actually use FFU. Only the platform tag is sent. */
(() => {
  const okRef = s => /^[a-z0-9_-]{1,24}$/.test(s || "");
  let ref = null;
  try { const q = new URLSearchParams(location.search).get("ref"); if(okRef(q)) { ref = q.toLowerCase(); sessionStorage.setItem("ffu_ref", ref); } else ref = sessionStorage.getItem("ffu_ref"); } catch(_) {}
  if(!ref) return;
  const hit = kind => { try{ const k = "ffu_ref_" + kind; if(sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1");
    fetch("/api/app/ref", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref, kind }), keepalive: true }).catch(() => {}); }catch(_){} };
  hit("visit");
  document.addEventListener("click", e => { if(e.target.closest && e.target.closest("#connectBtn")) hit("connect"); }, true);
  document.addEventListener("keydown", e => { if(e.key === "Enter" && e.target && e.target.id === "uname") hit("connect"); }, true);
})();
