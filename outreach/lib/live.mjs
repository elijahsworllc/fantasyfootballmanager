// Live formats: each week's numbers from the FFU trade database (the same file the public /trade-database page reads).
// Source: GET <site>/api/app/tradedb (public), or OUTREACH_META_FILE for a local copy.
import fs from "node:fs";
import { BRAND, TEMPLATES, fmt } from "./util.mjs";

export async function loadMeta() {
  if (process.env.OUTREACH_META_FILE) return JSON.parse(fs.readFileSync(process.env.OUTREACH_META_FILE, "utf8"));
  const r = await fetch(process.env.OUTREACH_DATA_URL || `${BRAND.url}/api/app/tradedb`, { headers: { origin: BRAND.url } });
  if (!r.ok) throw new Error(`trade database ${r.status}`);
  return r.json();
}
const who = (meta, k) => { const n = (meta.names || {})[k] || []; return { name: n[0] || k, pos: n[1] || "", team: n[2] || "" }; };
const pctS = x => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`;
const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (k in v && v[k] !== undefined ? v[k] : m));
export const shortDate = d => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(d);
const captions = (tpl, v) => Object.fromEntries(Object.entries(tpl.captions).map(([p, t]) => [p, fill(t, v)]));
const T = id => TEMPLATES.templates.find(t => t.id === id);
const fresh = meta => meta && meta.built && Date.now() - meta.built < 3 * 864e5;

export const LIVE = {
  "value-movers": (meta, last, date) => {
    if (!fresh(meta)) return { skip: "trade database older than 3 days" };
    const mv = (meta.movers || {}).sf || {};
    const up = (mv.up || []).map(([k, t]) => ({ ...who(meta, k), trend: t })).filter(p => p.name), down = (mv.down || []).map(([k, t]) => ({ ...who(meta, k), trend: t }));
    if (up.length < 3 || down.length < 3) return { skip: "fewer than 3 risers or fallers" };
    const line = l => l.slice(0, 3).map(p => `${p.name} ${pctS(p.trend)}`).join(", ");
    const trades = meta.counts && meta.counts.all;
    return { title: "Value movers", card: "movers", data: { up, down, trades },
      captions: captions(T("value-movers"), { date, trades: fmt(trades), up: line(up), down: line(down),
        up2: up.slice(0, 2).map(p => `${p.name} ${pctS(p.trend)}`).join(", "), down2: down.slice(0, 2).map(p => `${p.name} ${pctS(p.trend)}`).join(", ") }) };
  },
  "most-traded": (meta, last, date) => {
    if (!fresh(meta)) return { skip: "trade database older than 3 days" };
    const d7 = (meta.counts || {}).d7 || 0;
    if (d7 < 200) return { skip: `only ${d7} dynasty trades in 7 days` };
    const top = ((meta.most || {}).sf || []).map(([k, n, prev]) => ({ ...who(meta, k), n, prev })).filter(p => p.name && !/^K20/.test(p.name)).slice(0, 7);
    if (top.length < 5) return { skip: "not enough players" };
    return { title: "Most traded this week", card: "most-traded", data: { top, d7 },
      captions: captions(T("most-traded"), { date, d7: fmt(d7), top: top.slice(0, 5).map((p, i) => `${i + 1}. ${p.name} (${p.n})`).join("\n"),
        top3: top.slice(0, 3).map((p, i) => `${i + 1}. ${p.name} (${p.n})`).join("\n") }) };
  },
  "db-milestone": (meta, last, date) => {
    const all = (meta.counts || {}).all || 0, step = 50000, m = Math.floor(all / step) * step;
    if (!m || m <= (last || 0)) return { skip: "no new milestone" };
    return { title: `Milestone: ${fmt(m)} trades`, card: "milestone", data: { n: m }, milestone: m,
      captions: captions(T("db-milestone"), { milestone: fmt(m) }) };
  },
};
