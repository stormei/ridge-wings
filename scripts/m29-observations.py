"""Offline M29 processing. See docs/m29-validation.md for files and splits."""
import csv
import json
import math
from pathlib import Path
import runpy
import numpy as np

root=Path('tmp/m29')
igc=runpy.run_path('scripts/m28-observations.py')
def thermal(day, first):
    climbs=[]
    for number in range(first,first+6):
        rows=igc['circles'](root/f'5378-10816061{number}.igc',day)
        climbs.extend(r for r in rows if r[0]>.3)
    return [igc['summarize']([r for r in climbs if lo<=r[4]<hi])
            for lo,hi in [(0,1600),(1600,1900),(1900,2400)]]

def station(code,year):
    file=root/(str(code)+('-22' if year==2022 else '')+'.psv')
    if code==1230 and year==2026:file=Path('tmp/m28/1230.psv')
    result={}
    with file.open() as f:
        for row in csv.DictReader(f,delimiter='|'):
            assert row['STATION']=='NOM0000'+str(code)
            fields=['wind_direction','wind_speed']
            if not all(row[k] and row[k+'_Quality_Code'] in ('','1','5') for k in fields):continue
            d,v=map(float,[row[k] for k in fields])
            if not (0<=d<=360 and 0<=v<40):continue
            gust=row['wind_gust']
            g=float(gust)-v if gust and row['wind_gust_Quality_Code'] in ('','1','5') else None
            result[row['DATE'][:13]]=[d,v,g]
    return result

def vectors(values):
    a=np.radians(values[:,0])
    return np.column_stack((-np.sin(a),np.cos(a)))*values[:,1,None]

def valleys():
    sites={}
    for year in (2022,2026):
        summit=station(1362,year)
        for code in [1230,1233,1245]:
            local=station(code,year)
            pairs=[[int(t[5:7]),*summit[t][:2],*local[t]] for t in sorted(summit.keys()&local.keys()) if summit[t][1]>=5]
            site=sites.setdefault(code,{})
            a=np.array(pairs,dtype=float)
            x,y=vectors(a[:,1:3]),vectors(a[:,3:5])
            if year==2022:
                site['matrix']=np.linalg.lstsq(x,y,rcond=None)[0].round(4).tolist()
                site['fit']=len(x)
                # Raw paired observations stay local. They drive the rotor proxy check.
                (root/f'{code}-22.json').write_text(json.dumps(pairs))
            else:
                (root/f'{code}-26.json').write_text(json.dumps(pairs))
                def rmse(pred):return round(float(np.mean(np.sum((pred-y)**2,axis=1))**.5),3)
                site['check']=len(x)
                site['baseline']=rmse(x*.42/1.15)
                site['fitted']=rmse(np.einsum('ij,jk->ik',x,site['matrix']))
    return sites

summary={'may1':thermal('010526',441),'may3':thermal('030526',453),'valleys':valleys()}
(root/'observed.json').write_text(json.dumps(summary,indent=2)+'\n')
print(summary['valleys'])
