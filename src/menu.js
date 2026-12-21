/* =====================================================================
   Menu sections (Dec 21, 2026)
   The five stages keep their week order and hues, but each name now says what its tools are about, and every tool
   sits with the ones like it: team plans, player research, trades, lineups, game day. Every stage has an even
   number of tools, so the two-column menu has no half rows. Other files add their tools to a stage as they load;
   this runs after all of them and sets the final order.
   Manager Scout and Leaguemate Report are one tool now (view "scout"); "managers" opens it.
   ===================================================================== */
{ const SECT = {
    in:    {name: "Your teams",  blurb: "Where every team stands and its plan",  tools: ["brief", "teams", "playoffs", "rebuild"]},
    add:   {name: "Players",     blurb: "Find, rank and value players",           tools: ["waivers", "rankings", "exposure", "odds", "edges", "compare"]},
    trade: {name: "Trades",      blurb: "Find and send fair offers",              tools: ["trade", "optimizer", "trades", "database", "scout", "offers"]},
    set:   {name: "Set lineups", blurb: "Start the right players",                tools: ["fix", "start", "matchups", "datacenter"]},
    game:  {name: "Game day",    blurb: "Lock in and watch it play out",          tools: ["run", "live", "injuries", "weather"]}
  };
  const all = new Set(WSTAGES.flatMap(x => x.tools));   // only tools that loaded
  for(const s of WSTAGES){ const n = SECT[s.id]; if(!n) continue; s.name = n.name; s.blurb = n.blurb; s.tools = n.tools.filter(id => all.has(id)); }
}
// one Manager Scout: drop the old Managers entry everywhere it was listed
for(const [, items] of CC_TOOLS){ const i = items.findIndex(t => t[0] === "managers"); if(i >= 0) items.splice(i, 1); }
{ const i = TOOL_ORDER.indexOf("managers"); if(i >= 0) TOOL_ORDER.splice(i, 1); }
for(const k of Object.keys(RELATED)){ RELATED[k] = [...new Set(RELATED[k].map(x => x === "managers" ? "scout" : x))].filter(x => x !== k); }
delete RELATED.managers;
CAP_LISTS.scout = [".ccgrid", ":scope > *"];
{ const base = go; go = function(view, opts){ if(view === "managers") view = "scout"; if(view === "scout" && S.view !== "scout"){ SC.R = null; SC.err = null; } return base(view, opts); }; }
{ const base = ccActive; ccActive = function(){ const a = base(); return a === "managers" ? "scout" : a; }; }
