"""Summarize the two additional Starmoen contest days without storing tracks."""
import json, runpy
from pathlib import Path
from statistics import median

root = Path("tmp/m29-final")
tools = runpy.run_path("scripts/m28-observations.py")
result = {}
for day, start in [(11, 333), (12, 344)]:
    groups = [tools["circles"](root / f"5377-10813964{i}.igc", f"{day}0626")
              for i in range(start, start + 11)]
    bands = []
    for group in groups:
        bands.append([r for r in group if 1600 <= r[4] < 1900 and r[0] > .3])
    rows = sum(bands, [])
    result[str(day)] = dict(flights=sum(bool(g) for g in bands), climbing=len(rows),
                            **{key: round(median(r[i] for r in rows), 3)
                               for key, i in [('msl',4), ('climb',0), ('radius',3)] if rows})
(root / 'june.json').write_text(json.dumps(result, indent=2) + '\n')
