"""Reference survey: fit analytic cross-section coefficients, never export source topology."""
import bpy,math,json
from mathutils import Vector
s=bpy.context.scene;dg=bpy.context.evaluated_depsgraph_get()
def surface(names):
 tris=[]
 for name in names:
  o=bpy.data.objects[name];e=o.evaluated_get(dg);m=e.to_mesh();v=[e.matrix_world@p.co for p in m.vertices]
  for p in m.polygons:
   for j in range(1,len(p.vertices)-1):tris.append((v[p.vertices[0]],v[p.vertices[j]],v[p.vertices[j+1]]))
  e.to_mesh_clear()
 return tris
fuse=surface(['REF_GF_EXT | MAIN_FUSELAGE','REF_GF | CANOPY_GLASS_CLEAR']);tail=surface(['REF_GF_EXT | TAIL_STAB','REF_GF_EXT | TAIL_ELEVATOR']);fin=surface(['REF_GF_EXT | MAIN_FUSELAGE','REF_GF_EXT | TAIL_RUDDER'])
def segments(tris,axis,at):
 seg=[]
 for tri in tris:
  if min(v[axis] for v in tri)>at or max(v[axis] for v in tri)<at:continue
  cross=[]
  for j in range(3):
   a,b=tri[j],tri[(j+1)%3];da=a[axis]-at;db=b[axis]-at
   if da*db<0:cross.append(a+(b-a)*(da/(da-db)))
  if len(cross)==2:seg.append(cross)
 return seg

def crossings(seg,axis,at,target):
 values=[]
 for a,b in seg:
  if (a[axis]-at)*(b[axis]-at)<0:values.append(a[target]+(b[target]-a[target])*(at-a[axis])/(b[axis]-a[axis]))
 return values

def least(rows,values):
 n=len(rows[0]);m=[[sum(r[i]*r[j] for r in rows)+(1e-10 if i==j else 0) for j in range(n)]+[sum(r[i]*v for r,v in zip(rows,values))] for i in range(n)]
 for i in range(n):
  k=i
  for j in range(i+1,n):
   if abs(m[j][i])>abs(m[k][i]):k=j
  m[i],m[k]=m[k],m[i];v=m[i][i]
  if abs(v)<1e-14:return [0]*n
  m[i]=[a/v for a in m[i]]
  for j in range(n):
   if j==i:continue
   v=m[j][i];m[j]=[a-v*b for a,b in zip(m[j],m[i])]
 return [m[i][-1] for i in range(n)]
def bern(t):return [math.comb(5,k)*t**k*(1-t)**(5-k) for k in range(6)]
def cst(t):return [1,t]+[math.sqrt(t)*(1-t)*b for b in bern(t)]
body=[]
for row in P['body']:
 y,w,lo,hi,cz,nlo,nup=row
 if y<-1.967 or y>3.65:body.append([y,*([0]*12)]);continue
 if -.10<y<.50:lo=-.3887303+(y+.10)/.60*(-.3262679+.3887303)
 seg=segments(fuse,1,y);coeff=[]
 for upper in [False,True]:
  n=nup if upper else nlo;r=hi-cz if upper else cz-lo;rows=[];values=[]
  for j in range(1,31):
   t=j/31
   if not upper and -.1<y<.5 and t>.85:continue
   z=cz+(1 if upper else -1)*r*t;xs=crossings(seg,2,z,0)
   if not xs:continue
   x=max(abs(v) for v in xs);base=(1-t**n)**(1/n);value=x/(w*base)-1
   if abs(value)>1:continue
   rows.append([t*(1-t)*b for b in bern(t)]);values.append(value)
  coeff.extend(least(rows,values) if len(rows)>6 else [0]*6)
 body.append([y,*coeff])
tailrows=[]
for x,le,te,lo,hi in P['tail']:
 if x==0:x=.001
 seg=segments(tail,0,x);coeff=[]
 for upper in [False,True]:
  rows=[];values=[]
  for j in range(1,32):
   u=j/32;zs=crossings(seg,1,le+(te-le)*u,2)
   if zs:rows.append(cst(u));values.append(max(zs) if upper else min(zs))
  coeff.extend(least(rows,values) if len(rows)>8 else [0]*8)
 tailrows.append([x,*coeff])
finrows=[]
for z,le,te,r in P['fin']:
 if z<.15:continue
 seg=segments(fin,2,z);rows=[];values=[]
 for j in range(1,40):
  u=j/40;xs=crossings(seg,1,le+(te-le)*u,0)
  if xs:rows.append([math.sqrt(u)*(1-u)*b for b in bern(u)]);values.append(max(abs(x) for x in xs))
 if len(rows)>6:finrows.append([z,*least(rows,values)])
print('CORRECTION_JSON',json.dumps({'body_correction':body,'tail_cst':tailrows,'fin_cst':finrows}))
