#!/usr/bin/env python3
"""Fits FFU's own game clock (OWN in overlay.html): game minutes left from minutes since kickoff.
   pip install pandas numpy; python3 tools/clockfit.py
Fitted on 2024 play-by-play, tested on 2025 (nflverse, CC BY 4.0). Dec 29, 2026: 285 test games, average miss 1.8 game
minutes, median 1.3, 90th percentile 4.0; a straight line misses by 3.0. Needs only kickoff times and pre / playing / final."""
import numpy as np, pandas as pd
URL = "https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_%d.csv.gz"
def load(y):
    d = pd.read_csv(URL % y, usecols=["game_id", "time_of_day", "game_seconds_remaining", "qtr"], low_memory=False).dropna()
    d["t"] = pd.to_datetime(d.time_of_day, format="ISO8601", utc=True); out = []
    for g, x in d.groupby("game_id"):
        x = x[x.qtr <= 4].sort_values("t"); k = x.t.iloc[0].floor("5min")
        m = (x.t - k).dt.total_seconds()/60; grid = np.arange(np.ceil(m.iloc[0]), np.floor(m.iloc[-1]) + 1)
        out.append(pd.DataFrame({"g": g, "m": grid, "left": np.interp(grid, m, x.game_seconds_remaining.cummin())/60}))
    return pd.concat(out)
a, b = load(2024), load(2025); knots = np.arange(0, 211, 10)
med = a.groupby("m").left.median().reindex(range(0, 211)).interpolate().ffill().bfill().rolling(7, center=True, min_periods=1).mean().cummin()
tab = [round(float(med[k]), 1) for k in knots]; tab[0] = 60; tab[-1] = 1
e = (np.maximum(np.interp(b.m, knots, tab), 1) - b.left).abs()
print(tab); print("2025: mean %.1f, median %.1f, 90th %.1f game minutes" % (e.mean(), e.median(), e.quantile(.9)))
