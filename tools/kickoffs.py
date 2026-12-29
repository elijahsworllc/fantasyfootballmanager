#!/usr/bin/env python3
"""Kickoff times for FFU's own game clock (overlay.html).
   python3 tools/kickoffs.py 2026
Source: nflverse schedules (CC BY 4.0, credited on the overlay). Re-run when the NFL moves games (flex weeks, week 18).
Writes kickoffs.json: {season, weeks:{"17":[[home, away, kickoff in ms], ...]}}"""
import csv, datetime as dt, io, json, os, sys, urllib.request
from zoneinfo import ZoneInfo
URL = "https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv"
FIX = {"LA": "LAR"}
season = sys.argv[1] if len(sys.argv) > 1 else "2026"
rows = csv.DictReader(io.StringIO(urllib.request.urlopen(URL, timeout=60).read().decode()))
weeks = {}
for r in rows:
    if r["season"] != season or r["game_type"] != "REG" or not r["gametime"]: continue
    t = dt.datetime.fromisoformat(f'{r["gameday"]}T{r["gametime"]}').replace(tzinfo=ZoneInfo("America/New_York"))
    weeks.setdefault(r["week"], []).append([FIX.get(r["home_team"], r["home_team"]), FIX.get(r["away_team"], r["away_team"]), int(t.timestamp()*1000)])
assert len(weeks) == 18 and sum(map(len, weeks.values())) == 272, {k: len(v) for k, v in weeks.items()}
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "kickoffs.json")
json.dump({"season": season, "source": "nflverse (CC BY 4.0)", "weeks": weeks}, open(out, "w"), separators=(",", ":"))
print("ok", out)
