"""Reference-only dimensional survey. Outputs section parameters, never source vertices/topology."""
import bpy,math,json
from mathutils import Vector
s=bpy.context.scene;dg=bpy.context.evaluated_depsgraph_get()
def surface(name):
 o=bpy.data.objects[name];e=o.evaluated_get(dg);m=e.to_mesh();verts=[e.matrix_world@v.co for v in m.vertices];tris=[]
 for p in m.polygons:
  for j in range(1,len(p.vertices)-1):tris.append((verts[p.vertices[0]],verts[p.vertices[j]],verts[p.vertices[j+1]]))
 e.to_mesh_clear();return tris
fuse=surface('REF_GF_EXT | MAIN_FUSELAGE');glazing=surface('REF_GF | CANOPY_GLASS_CLEAR');wing=surface('REF_GF_EXT | WING_LEFT')+surface('REF_GF_EXT | ALIERON_INNER_LEFT')+surface('REF_GF_EXT | ALIERON_OUTTER_LEFT');tail=surface('REF_GF_EXT | TAIL_STAB')+surface('REF_GF_EXT | TAIL_ELEVATOR');rudder=surface('REF_GF_EXT | TAIL_RUDDER')
def section(tris,axis,at):
 pts=[]
 for tri in tris:
  if min(p[axis] for p in tri)>at or max(p[axis] for p in tri)<at:continue
  for j in range(3):
   a,b=tri[j],tri[(j+1)%3];da=a[axis]-at;db=b[axis]-at
   if da*db<0:pts.append(a+(b-a)*(da/(da-db)))
 return pts

def fit_exponent(pts,w,cz,r,upper):
 good=[p for p in pts if (p.z>=cz)==upper and .08<abs(p.x)/w<.97 and .05<abs(p.z-cz)/r<.98]
 if not good:return 2.0
 best=2.;error=1e10
 for i in range(81):
  n=1.35+i*.025;e=sum(((abs(p.x)/w)**n+(abs(p.z-cz)/r)**n-1)**2 for p in good)/len(good)
  if e<error:best=n;error=e
 return round(best,4)
body=[];canopy=[]
ystations=[-1.98029,-1.9801,-1.9798,-1.979,-1.967,-1.945,-1.91,-1.86,-1.80,-1.72,-1.64,-1.557,-1.55,-1.54,-1.52,-1.5,-1.48,-1.4,-1.32,-1.24,-1.16,-1.08,-1.,-.9,-.8,-.7,-.6,-.5,-.4,-.3,-.2,-.1,-.08,-.06,-.04,-.033,0,.1,.2,.3,.4,.5,.65,.8,1.,1.2,1.45,1.7,2.,2.3,2.6,2.9,3.15,3.4,3.65,3.9,4.15,4.4,4.57]
for y in ystations:
 pts=section(fuse+glazing,1,y)
 if not pts:continue
 if y>3.15:pts=[p for p in pts if p.z<.13]
 if not pts:continue
 w=max(abs(p.x) for p in pts);near=[p.z for p in pts if abs(p.x)>w*.97];cz=sum(near)/len(near);lo=min(p.z for p in pts);hi=max(p.z for p in pts)
 if y>3.15:
  # Fin root overlaps the boom here; infer upper boom radius from the lower half.
  hi=cz+(cz-lo)
 low=cz-lo;up=hi-cz
 if min(low,up,w)<.00001:continue
 nlo=fit_exponent(pts,w,cz,low,False);nup=fit_exponent(pts,w,cz,up,True) if y<3.15 else nlo
 body.append([y,w,lo,hi,cz,nlo,nup])
 glasspts=section(glazing,1,y)
 if glasspts:
  edge=glasspts[0]
  for candidate in glasspts:
   if abs(candidate.x)>abs(edge.x):edge=candidate
  t=(edge.z-cz)/(up if edge.z>=cz else low);exp=nup if t>=0 else nlo;theta=math.atan2(min(1,abs(edge.x)/w)**(exp/2),math.copysign(min(1,abs(t))**(exp/2),t));canopy.append([y,theta,abs(edge.x),edge.z])
# Span stations, scalar planform and fitted airfoil envelope. Chordwise values are dimensional measurements.
xstations=[.28,.32,.4,.5,.65,.8,1.,1.3,1.6,2.,2.5,3.,3.5,4.,4.5,5.,5.5,6.,6.3,6.5,6.8,7.,7.2,7.4,7.5,7.6,7.8,8.,8.2,8.35,8.5,8.6,8.7,8.78,8.83,8.835,8.84,8.845,8.85,8.855,8.86,8.865,8.87,8.875,8.88,8.885,8.89,8.895,8.90,8.902,8.904,8.905,8.9053]
wingrows=[]
for x in xstations:
 pts=section(wing,0,x)
 if len(pts)<4:continue
 le=min(p.y for p in pts);te=max(p.y for p in pts);ch=te-le
 # Fit original-design camber and thickness envelopes at chord fractions, without retaining sampled surfaces.
 segments=[]
 for tri in wing:
  if min(p.x for p in tri)>x or max(p.x for p in tri)<x:continue
  cross=[]
  for j in range(3):
   a,b=tri[j],tri[(j+1)%3];da=a.x-x;db=b.x-x
   if da*db<0:cross.append(a+(b-a)*(da/(da-db)))
  if len(cross)==2:segments.append(cross)
 bins=[]
 for u in [.02,.05,.10,.15,.2,.3,.4,.5,.6,.7,.8,.9,.97]:
  y=le+ch*u;intersections=[]
  for a,b in segments:
   if (a.y-y)*(b.y-y)<0:intersections.append(a.z+(b.z-a.z)*(y-a.y)/(b.y-a.y))
  if intersections:bins.append([u,min(intersections),max(intersections)])
 wingrows.append({'x':x,'le':le,'te':te,'zmin':min(p.z for p in pts),'zmax':max(p.z for p in pts),'envelope':bins})
tailrows=[]
for x in [0,.1,.25,.4,.55,.7,.85,1.,1.1,1.18,1.23,1.25,1.257]:
 pts=section(tail,0,x)
 if pts:tailrows.append([x,min(p.y for p in pts),max(p.y for p in pts),min(p.z for p in pts),max(p.z for p in pts)])
finrows=[]
for z in [-.07,0,.05,.1,.15,.2,.3,.4,.5,.6,.7,.8,.9,1.,1.1,1.2,1.24,1.26,1.27]:
 pts=section(fuse+rudder,2,z);pts=[p for p in pts if p.y>3.0 and abs(p.x)<.18]
 if pts:finrows.append([z,min(p.y for p in pts),max(p.y for p in pts),max(abs(p.x) for p in pts)])
wingletrows=[]
for z in [.70,.75,.80,.85,.90,.95,1.,1.05,1.10,1.15,1.20,1.25,1.30,1.35,1.38,1.40,1.42]:
 pts=section(wing,2,z);pts=[p for p in pts if p.x>8.30]
 if pts:wingletrows.append([z,min(p.y for p in pts),max(p.y for p in pts),min(p.x for p in pts),max(p.x for p in pts)])
print('SURVEY_JSON',json.dumps({'body':body,'canopy':canopy,'wing':wingrows,'tail':tailrows,'fin':finrows,'winglet':wingletrows,'method':'Dimensional section survey; source geometry/topology not exported. Source surface measurements influence the new parametric model.'}))
