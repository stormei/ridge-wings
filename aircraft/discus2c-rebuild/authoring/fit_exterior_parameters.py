"""Fit analytic surfaces to reference dimensional measurements. No reference topology reused."""
from pathlib import Path
import json,math
p=Path('aircraft/discus2c-rebuild/exterior-reference-fit');d=json.loads((p/'section-survey.json').read_text())
def solve(A,b):
 n=len(b);m=[list(row)+[v] for row,v in zip(A,b)]
 for i in range(n):
  k=max(range(i,n),key=lambda k:abs(m[k][i]));m[i],m[k]=m[k],m[i];v=m[i][i]
  if abs(v)<1e-16:raise ValueError('Singular fit')
  m[i]=[x/v for x in m[i]]
  for j in range(n):
   if j==i:continue
   a=m[j][i];m[j]=[x-a*y for x,y in zip(m[j],m[i])]
 return [m[i][-1] for i in range(n)]
def basis(u):return [1,u]+[math.sqrt(u)*(1-u)*math.comb(5,k)*u**k*(1-u)**(5-k) for k in range(6)]
def fit(pts):
 rows=[basis(u) for u,z in pts];M=[[sum(r[i]*r[j] for r in rows)+(1e-11 if i==j else 0) for j in range(8)] for i in range(8)];B=[sum(r[i]*z for r,(u,z) in zip(rows,pts)) for i in range(8)];return solve(M,B)
wing=[];errors=[]
for row in d['wing']:
 if row['x']<.5 or len(row['envelope'])<10:continue
 c=[]
 for sign in [1,2]:
  pts=[(u,z[sign]) for z in row['envelope'] for u in [z[0]] if not(2<row['x']<3.5 and .53<u<.67)]
  coef=fit(pts);c.append(coef);errors.extend(sum(a*b for a,b in zip(basis(u),coef))-z for u,z in pts)
 wing.append([row['x'],row['le'],row['te'],*c[0],*c[1]])
row=wing[0];wing.insert(0,[.25,row[1]-.002,row[2]+.008,*row[3:]])
body=[]
for i,row in enumerate(d['body']):
 y,w,lo,hi,cz,nlo,nup=row
 if y>3.9:continue
 neighbours=d['body'][max(0,i-1):min(len(d['body']),i+2)]
 if -1.5<y<-.15:cz=sum(r[4] for r in neighbours)/len(neighbours)
 body.append([y,w,lo,hi,cz,max(1.6,nlo),max(1.6,nup)])
body.extend([[4.1,.079,-.095,.10,.002,1.9,1.9],[4.3,.071,-.094,.10,.003,1.9,1.9],[4.46,.052,-.070,.075,.002,1.9,1.9],[4.53,.018,-.036,.04,.002,2,2],[4.56,.001,-.003,.007,.002,2,2]])
body.insert(0,[-1.9803009,.0001,-.165,-.1648,-.1649,2,2])
canopy=[[r[0],r[1]] for r in d['canopy']];canopy.insert(0,[-1.5574843,0]);canopy.append([-.0320237,0])
fin=[[.055,3.56,4.775,.080],[.10,3.70,4.81665,.0766]]+[r for r in d['fin'] if .15<=r[0]<=1.2]+[[1.232,4.130,4.642,.0515],[1.24469,4.135,4.640,.050]]
tail=d['tail'];tail[0][2]=tail[1][2]+.0005
out={'body':body,'canopy':canopy,'wing':wing,'tail':tail,'fin':fin,'span_m':17.81080246,'length_reference_m':6.80710983,'published_span_m':18,'published_length_m':6.78,'scale_priority':'Imported model exactly at its current scale','wing_section_fit_rms_mm':math.sqrt(sum(e*e for e in errors)/len(errors))*1000,'wing_section_fit_max_mm':max(abs(e) for e in errors)*1000,'method':'Superellipse body stations and degree-five CST analytic wing sections fitted to reference measurements; reference-derived reconstruction, not a clean-room claim.'}
(p/'fitted-parameters.json').write_text(json.dumps(out,indent=2)+'\n');print({k:v for k,v in out.items() if k not in ['body','canopy','wing','tail','fin']})
