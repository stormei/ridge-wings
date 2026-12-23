"""Summarize private local copies of public Frya IGC and NOAA GHCNh files."""
from pathlib import Path
import csv,json,math,statistics,re
root=Path('tmp/m28')
median=statistics.median
def fixes(file,date="240526"):
    text=file.read_text(encoding='latin1')
    assert re.search(r'^HFDTE(?:DATE:)?'+date,text,re.M)
    for line in text.splitlines():
        if len(line)<35 or line[0]!='B' or line[14]!='N' or line[23:25]!='EA':
            continue
        t=int(line[1:3])*3600+int(line[3:5])*60+int(line[5:7])
        lat=int(line[7:9])+int(line[9:14])/60000
        lon=int(line[15:18])+int(line[18:23])/60000
        yield (t,(lon-8.245278)*111320*math.cos(math.radians(62.235)),(62.235-lat)*111320,int(line[25:30]),int(line[30:35]))

def circles(file,date="240526"):
    pts=list(fixes(file,date))
    # Non-overlapping 90 s windows. Skip launch, approach and gaps.
    windows=[]
    for start in range(600,len(pts)-390,90):
        p=pts[start:start+91]
        if any(b[0]-a[0]!=1 for a,b in zip(p,p[1:])):continue
        # Fit the centre of the ground velocity circle, assuming locally
        # constant airspeed and wind. Use local latitude for east distances.
        k=math.cos(math.radians(62.235-p[45][2]/111320))/math.cos(math.radians(62.235))
        v=[((b[1]-a[1])*k/2,(b[2]-a[2])/2) for a,b in zip(p,p[2:])]
        angles=[math.atan2(z,x) for x,z in v]
        turns=[math.remainder(b-a,math.tau) for a,b in zip(angles,angles[1:])]
        if abs(sum(turns))<2*math.tau or abs(sum(turns))<.8*sum(map(abs,turns)):continue
        cols=[(x,z,(x*x+z*z)/2) for x,z in v]
        def cov(i,j):
            mean=statistics.mean(a[i] for a in cols)
            return sum((a[i]-mean)*a[j] for a in cols)
        xx,zz,xz,xb,zb=cov(0,0),cov(1,1),cov(0,1),cov(0,2),cov(1,2)
        det=xx*zz-xz*xz
        if det<=0:continue
        east,south=(xb*zz-zb*xz)/det,(zb*xx-xb*xz)/det
        speeds=[math.hypot(x-east,z-south) for x,z in v]
        if statistics.stdev(speeds)>3 or not 18<median(speeds)<42:continue
        climb=sum((i-45)*a[3] for i,a in enumerate(p))/sum((i-45)**2 for i in range(91))
        radius=median(speeds)*88/abs(sum(turns))
        windows.append([climb,east,south,radius,median(a[4] for a in p)])
    print(file.name,len(pts),round(min(math.hypot(x,z) for t,x,z,h,m in pts)/1000,2),len(windows))
    return windows

def station(id):
    with (root/f'{id}.psv').open() as f:
        for r in csv.DictReader(f,delimiter='|'):
            if not r['DATE'].startswith('2026-05-24T') or not 11<=int(r['Hour'])<=15:continue
            assert r['STATION']=='NOM0000'+str(id)
            fields=['temperature','dew_point_temperature','wind_direction','wind_speed']
            assert all(r[k+'_Quality_Code'] in ('','1') for k in fields)
            yield [int(r['Hour']),*[float(r[k]) for k in fields]]

def summarize(rows):
    positive=[r for r in rows if r[0]>.3]
    def med(col,items):return round(median(row[col] for row in items),3)
    return dict(windows=len(rows),climbing=len(positive),east=med(1,rows),south=med(2,rows),
                climb=med(0,positive),radius=med(3,positive),msl=med(4,positive))
if __name__=='__main__':
    groups=[circles(root/f'{id}.igc') for id in range(777,781)]
    for group in groups:print(group and summarize(group))
    summary={'fit':summarize(groups[0]+groups[2]),'check':summarize(groups[1]+groups[3]),
             'stations':{id:list(station(id)) for id in [1230,1238,1380]}}
    print(summary)
    (root/'observed.json').write_text(json.dumps(summary,indent=2)+'\n')
