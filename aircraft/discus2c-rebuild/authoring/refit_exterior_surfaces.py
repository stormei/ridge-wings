"""New exterior topology from low-dimensional reference-fitted analytic surfaces.
Parameter dictionary P is prepended by the MCP runner. No source mesh buffers are loaded.
"""
import bpy,bmesh,math
from mathutils import Vector
s=bpy.context.scene;root=bpy.data.objects['DISCUS_REBUILT'];coll=bpy.data.collections['REBUILD | Authored aircraft']
# Preserve the preceding version before replacing its exterior.
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-before-exterior-refit.blend')
oldtags=['reference-fitted','wing reference','aileron reference','winglet continuous','winglet tip closure','airbrake fitted lid','tail stabilizer reference outline','tail elevator reference outline','Rudder curved lower heel','Tail measured TE probe','Canopy reference-fitted frame','Cockpit matching sill seal','Wheel bay fitted','Wheel opening cutter','brake well floor','brake well wall','Fuselage continuous station surface','Canopy acrylic surface','Canopy bonded frame','Cockpit sill seal','wing inner loft','wing outer main loft','independent aileron','blended winglet','airbrake cap','airbrake fine perimeter','recessed brake blade','Swept vertical stabilizer','Rudder separated at hinge','Stabilizer tail surface','Elevator tail surface','Tail energy probe']
for o in list(coll.objects):
 if any(tag in o.name for tag in oldtags):bpy.data.objects.remove(o,do_unlink=True)
white=bpy.data.materials['RB | White gelcoat'];glass=bpy.data.materials['RB | Acrylic'];black=bpy.data.materials['RB | Satin black'];rubber=bpy.data.materials['RB | Rubber'];alloy=bpy.data.materials['RB | Machined alloy'];red=bpy.data.materials['RB | Red control']
previous=bpy.data.objects.get('RB | Exterior reference refit')
if previous:bpy.data.objects.remove(previous,do_unlink=True)
assembly=bpy.data.objects.new('RB | Exterior reference refit',None);coll.objects.link(assembly);assembly.parent=root;assembly['method']=P['method'];assembly['scale_priority']=P['scale_priority'];assembly['reference_span_m']=P['span_m']
def mesh(name,v,f,mat=white,part='airframe'):
 d=bpy.data.meshes.new(name);d.from_pydata(v,[],f);d.update();bm=bmesh.new();bm.from_mesh(d);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-8);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(d);bm.free();o=bpy.data.objects.new('RB | '+name,d);coll.objects.link(o);o.parent=assembly;d.materials.append(mat)
 for p in d.polygons:p.use_smooth=len(p.vertices)<=4
 o['exterior_fit']=part;o['authorship']='Analytic reconstruction fitted to reference measurements; new topology';return o
def interp(tab,x):
 if x<=tab[0][0]:return tab[0][1:]
 if x>=tab[-1][0]:return tab[-1][1:]
 i=next(i for i in range(len(tab)-1) if tab[i][0]<=x<=tab[i+1][0]);a,b=tab[i],tab[i+1];h=b[0]-a[0];t=(x-a[0])/h;out=[]
 for k in range(1,len(a)):
  delta=(b[k]-a[k])/h
  if i==0:ma=delta
  else:
   prev=(a[k]-tab[i-1][k])/(a[0]-tab[i-1][0]);ma=2*prev*delta/(prev+delta) if prev*delta>0 else 0
  if i+2>=len(tab):mb=delta
  else:
   nex=(tab[i+2][k]-b[k])/(tab[i+2][0]-b[0]);mb=2*nex*delta/(nex+delta) if nex*delta>0 else 0
  out.append((2*t**3-3*t*t+1)*a[k]+(t**3-2*t*t+t)*h*ma+(-2*t**3+3*t*t)*b[k]+(t**3-t*t)*h*mb)
 return out
def linear(tab,x):
 if x<=tab[0][0]:return tab[0][1:]
 if x>=tab[-1][0]:return tab[-1][1:]
 i=next(i for i in range(len(tab)-1) if tab[i][0]<=x<=tab[i+1][0]);a,b=tab[i],tab[i+1];t=(x-a[0])/(b[0]-a[0]);return [a[k]+t*(b[k]-a[k]) for k in range(1,len(a))]
A=P['canopy'][0][0];B=P['canopy'][-1][0]
def opening(y):return max(0,interp(P['canopy'],y)[0]) if A<y<B else 0

def hp(y,a,inset=0):
 w,lo,hi,cz,nlo,nup=interp(P['body'],y)
 if -.10<y<.50:lo=-.3887303+(y+.10)/.60*(-.3262679+.3887303)
 c=math.cos(a);si=math.sin(a)
 rootweight=min(1,max(0,(y+.10)/.10))*min(1,max(0,(1.-y)/.20)) if -.10<y<1. else 0
 # Wing-attachment openings make the raw body section incomplete; preserve the measured convex fairing envelope there.
 if c>=0:nup+=(max(2.25,nup)-nup)*rootweight
 n=nup if c>=0 else nlo;r=hi-cz if c>=0 else cz-lo;t=abs(c)**(2/n)
 coefs=linear(C['body_correction'],y);coef=coefs[6:12] if c>=0 else coefs[:6]
 correction=1+t*(1-t)*sum(coef[k]*math.comb(5,k)*t**k*(1-t)**(5-k) for k in range(6))
 if rootweight>0:correction=1+(correction-1)*(1-rootweight) if c>=0 else max(.90,correction)
 xx=min(w,(w-inset)*abs(si)**(2/n)*max(.5,min(1.6,correction)))
 return (math.copysign(xx,si),y,cz+math.copysign((r-inset)*t,c))
# Dense generated quads follow the fitted stations; topology is independent of the reference.
ys=sorted(set([P['body'][0][0]+(P['body'][-1][0]-P['body'][0][0])*i/320 for i in range(321)]+[r[0] for r in P['body']]+[A,B,-.08062,.48338]));N=96;H=N//2;W=N+2;v=[];f=[]
for y in ys:
 cut=opening(y);edge=math.pi
 if -.08062<y<.48338:
  t=(y-.20138)/.282;halfwidth=.12855*max(0,1-t**12)**.5;lo=math.pi/2;hi=math.pi
  for k in range(36):
   mid=(lo+hi)/2
   if abs(hp(y,mid)[0])>halfwidth:lo=mid
   else:hi=mid
  edge=(lo+hi)/2
 for j in range(H+1):v.append(hp(y,cut+(edge-cut)*j/H))
 for j in range(H+1):v.append(hp(y,math.tau-edge+(edge-cut)*j/H))
for i in range(len(ys)-1):
 for base in [0,H+1]:
  for j in range(H):a=i*W+base+j;f.append((a,a+1,a+W+1,a+W))
o=mesh('Fuselage reference-fitted station surface',v,f,part='body');wall=o.modifiers.new('Fuselage laminate','SOLIDIFY');wall.thickness=.006;wall.offset=-1
cy=sorted(set([A+(B-A)*i/120 for i in range(121)]+[r[0] for r in P['canopy']]));N=52;v=[];f=[]
for y in cy:
 cut=opening(y)
 for j in range(N+1):v.append(hp(y,cut*(2*j/N-1),-.0007))
for i in range(len(cy)-1):
 for j in range(N):a=i*(N+1)+j;f.append((a,a+1,a+N+2,a+N+1))
canopy=mesh('Canopy acrylic surface',v,f,glass,'body');wall=canopy.modifiers.new('Acrylic thickness','SOLIDIFY');wall.thickness=.0018;wall.offset=-1

def line(name,points,r,mat=black,closed=False):
 d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=3;p=d.splines.new('POLY');p.points.add(len(points)-1)
 for q,v in zip(p.points,points):q.co=(*v,1)
 p.use_cyclic_u=closed;o=bpy.data.objects.new('RB | '+name,d);coll.objects.link(o);o.parent=assembly;d.materials.append(mat);return o
rim=[hp(y,opening(y)) for y in cy]+[hp(y,-opening(y)) for y in reversed(cy)]
line('Canopy reference-fitted frame',rim,.006,black,True);line('Cockpit matching sill seal',[(x,y,z-.003) for x,y,z in rim],.0035,rubber,True)
# Refit the compass fixture against the newly generated canopy roof.
from mathutils.bvhtree import BVHTree
bpy.context.view_layer.update();tree=BVHTree.FromObject(canopy,bpy.context.evaluated_depsgraph_get());p,n,i,d=tree.ray_cast(Vector((0,-1.287,-.05)),Vector((0,0,1)))
if p is not None:
 housing=bpy.data.objects['RB | Compass roof binnacle'];top=max((housing.matrix_world@v.co).z for v in housing.data.vertices);shift=p.z-.012-top
 for o in bpy.data.objects:
  if o.name.startswith('RB | Compass'):o.location.z+=shift
# Class/shape transformation wing: analytic upper and lower sections, varying camber, sweep and twist.
def cst(u,coef):
 return coef[0]+coef[1]*u+math.sqrt(max(0,u))*(1-u)*sum(coef[k+2]*math.comb(5,k)*u**k*(1-u)**(5-k) for k in range(6))
def wing_data(x):return interp([[r[0],r[1],r[2]] for r in P['wing']],abs(x))
def wp(x,u,top=True):
 le,te=wing_data(x);rows=[]
 for row in P['wing']:
  low=row[3:11];up=row[11:19];coef=up if top else low;z=cst(u,coef)
  if u<.018:
   common=(cst(0,up)+cst(0,low))/2;z+=(common-cst(0,coef))*(1-u/.018)**2
  if u>.98:
   common=(cst(1,up)+cst(1,low))/2;target=common+(.00015 if top else -.00015);z+=(target-cst(1,coef))*((u-.98)/.02)**2
  rows.append([row[0],z])
 z=interp(rows,abs(x))[0]
 return (x,le+(te-le)*u,z)

def patch(name,side,x0,x1,region):
 # Include every measured planform breakpoint, with tighter generated spacing through the winglet turn.
 xs=sorted(set([x0+(x1-x0)*i/max(2,math.ceil((x1-x0)*18)) for i in range(max(2,math.ceil((x1-x0)*18))+1)]+[r[0] for r in P['wing'] if x0<r[0]<x1]));N=42;v=[];f=[];W=2*(N+1)
 for x in xs:
  le,te=wing_data(x)[:2];hinge=max(.1,min(.95,(.580816-le)/(te-le)));gap=.0008/(te-le)
  a,b=(0,hinge-gap) if region=='fixed' else ((hinge+gap,1) if region=='aileron' else (0,1))
  us=[a+(b-a)*(1-math.cos(math.pi*j/N))/2 for j in range(N+1)]
  for top,seq in [(True,us),(False,list(reversed(us)))]:
   for u in seq:v.append(wp(side*x,u,top))
 for i in range(len(xs)-1):
  for j in range(W):a=i*W+j;b=i*W+(j+1)%W;f.append((a,b,b+W,a+W))
 f.extend([tuple(reversed(range(W))),tuple((len(xs)-1)*W+j for j in range(W))]);return mesh(name,v,f,part='wing')
for side,title in [(1,'Left'),(-1,'Right')]:
 patch(title+' wing reference inboard',side,.25,3.445,'full')
 patch(title+' wing reference centre',side,3.445,6.05,'fixed');patch(title+' aileron reference inner',side,3.446,6.049,'aileron')
 patch(title+' wing reference outer',side,6.05,7.740,'fixed');patch(title+' aileron reference outer',side,6.051,7.739,'aileron')
 patch(title+' winglet continuous swept surface',side,7.740,8.9053,'full')
 # Rounded cap on the terminal winglet section, preserving the imported maximum span.
 le,te=wing_data(8.9053)[:2];z=(wp(8.9053,.5,True)[2]+wp(8.9053,.5,False)[2])/2
 v=[wp(side*8.9053,i/42,top) for top in [True,False] for i in (range(43) if top else reversed(range(43)))];v.append((side*8.90540123,(le+te)/2,z));f=[(j,(j+1)%86,86) for j in range(86)];mesh(title+' winglet tip closure',v,f,part='wing')
 # Flush upper brake cap follows the fitted wing surface at every generated span station.
 v=[];f=[];xc=2.681;span=1.300
 for i in range(49):
  xx=xc-span/2+span*i/48;le,te=wing_data(xx)[:2]
  for yy in [.4216,.4913]:
   u=(yy-le)/(te-le);p=wp(side*xx,u,True);v.append((p[0],p[1],p[2]+.0008))
 for i in range(48):a=i*2;f.append((a,a+1,a+3,a+2))
 mesh(title+' airbrake fitted lid',v,f)
# Shallow composite brake wells beneath the separate flush lids.
for side,title in [(1,'Left'),(-1,'Right')]:
 v=[];f=[]
 for i in range(49):
  x=2.031+1.30*i/48
  for yy in [.4216,.4913]:
   le,te=wing_data(x);u=(yy-le)/(te-le);top=wp(side*x,u,True)[2];v.append((side*x,yy,top-.065))
 for i in range(48):a=i*2;f.append((a,a+1,a+3,a+2))
 mesh(title+' brake well floor',v,f,black,'wing')
 for yy in [.4216,.4913]:
  v=[];f=[]
  for i in range(49):
   x=2.031+1.30*i/48;le,te=wing_data(x);z=wp(side*x,(yy-le)/(te-le),True)[2];v.extend([(side*x,yy,z-.065),(side*x,yy,z-.001)])
  for i in range(48):a=i*2;f.append((a,a+1,a+3,a+2))
  mesh(title+' brake well wall',v,f,black,'wing')
# Reconstructed fin has measured leading/trailing contours and a continuous root blend.
def naca(u):return .2969*math.sqrt(max(u,0))-.126*u-.3516*u*u+.2843*u**3-.1036*u**4
peak=naca(.30)
def fin_point(z,u,side):
 le,te,r=interp(P['fin'],z);shift=.3*u/.40 if u<.40 else .3+.7*(u-.40)/.60;x=side*r*naca(shift)/peak
 if z>=.15:
  rows=[]
  for row in C['fin_cst']:
   value=math.sqrt(u)*(1-u)*sum(row[k+1]*math.comb(5,k)*u**k*(1-u)**(5-k) for k in range(6));rows.append([row[0],value])
  x=side*max(0,interp(rows,z)[0])
 return (x,le+(te-le)*u,z)
def finpatch(name,region):
 zs=sorted(set([.055+(1.24469-.055)*i/100 for i in range(101)]+[r[0] for r in P['fin']]));N=42;W=2*(N+1);v=[];f=[]
 for z in zs:
  le,te,r=interp(P['fin'],z);hinge=(4.4459+.020*z/1.24469-le)/(te-le);gap=.0008/(te-le);u0,u1=(0,hinge-gap) if region=='fixed' else (hinge+gap,1)
  for side,seq in [(1,range(N+1)),(-1,reversed(range(N+1)))]:
   for j in seq:u=u0+(u1-u0)*(1-math.cos(math.pi*j/N))/2;v.append(fin_point(z,u,side))
 for i in range(len(zs)-1):
  for j in range(W):a=i*W+j;b=i*W+(j+1)%W;f.append((a,b,b+W,a+W))
 f.extend([tuple(reversed(range(W))),tuple((len(zs)-1)*W+j for j in range(W))]);mesh(name,v,f,part='body')
finpatch('Fin reference-fitted loft','fixed');finpatch('Rudder reference-fitted loft','rudder')
# Small lower rudder heel continues the curved measured trailing outline beneath boom centre.
heel=[(-.08344,4.455,4.488,.025),(-.050,4.445,4.62,.040),(0,4.445,4.758,.056),(.035,4.446,4.8268089,.065),(.055,4.4468,4.8236,.067)]
v=[];f=[];N=40;W=2*(N+1)
for z,le,te,r in heel:
 for side,seq in [(1,range(N+1)),(-1,reversed(range(N+1)))]:
  for j in seq:u=j/N;v.append((side*r*naca(u)/peak,le+(te-le)*u,z))
for i in range(len(heel)-1):
 for j in range(W):a=i*W+j;b=i*W+(j+1)%W;f.append((a,b,b+W,a+W))
mesh('Rudder curved lower heel',v,f,part='body')
# Tailplane leading-edge sweep, curved tip closure and elevator hinge follow measured stations.
def tailpoint(x,u,side):
 le,te,lo,hi=interp(P['tail'],abs(x));rows=[]
 for row in C['tail_cst']:
  coef=row[9:17] if side>0 else row[1:9];rows.append([row[0],cst(u,coef)])
 z=interp(rows,abs(x))[0]
 return (x,le+(te-le)*u,z)

for side,title in [(1,'Left'),(-1,'Right')]:
 for region in ['stabilizer','elevator']:
  x0=0 if region=='stabilizer' else .030
  xs=sorted(set([x0+(1.258738-x0)*i/70 for i in range(71)]+[r[0] for r in P['tail'] if r[0]>=x0]));v=[];f=[];N=42;W=2*(N+1)
  for x in xs:
   le,te,lo,hi=interp(P['tail'],x);hinge=min(.94,max(.20,(4.4808-le)/(te-le)));gap=.0007/(te-le);a,b=(0,hinge-gap) if region=='stabilizer' else (hinge+gap,1)
   for sign,seq in [(1,range(N+1)),(-1,reversed(range(N+1)))]:
    for j in seq:u=a+(b-a)*(1-math.cos(math.pi*j/N))/2;v.append(tailpoint(side*x,u,sign))
  for i in range(len(xs)-1):
   for j in range(W):a=i*W+j;b=i*W+(j+1)%W;f.append((a,b,b+W,a+W))
  f.extend([tuple(reversed(range(W))),tuple((len(xs)-1)*W+j for j in range(W))]);mesh(title+' tail '+region+' reference outline',v,f,part='tail')
line('Tail measured TE probe',[(0,4.108,1.045),(0,3.50,1.045),(0,3.492,1.10)],.0035,alloy)
# Wheel bay aperture: fitted opening, rather than a solid surface through the deployed tyre.
# The opening is built directly into the station topology, avoiding Boolean artifacts.
# Thin formed inner bay laminate, with a curved roof and rounded sides.
v=[];f=[];N=30
for j in range(34):
 y=-.08062+.564*j/33
 for i in range(N+1):a=-math.pi/2+math.pi*i/N;x=.125*math.sin(a);z=-.30+.305*max(0,math.cos(a))**.35;v.append((x,y,z))
for j in range(33):
 for i in range(N):a=j*(N+1)+i;f.append((a,a+1,a+N+2,a+N+1))
bay=mesh('Wheel bay fitted inner laminate',v,f,black,'body')
# Correct deployed wheel placement to the imported geometry. Do this only once.
if not root.get('wheel_reference_fit'):
 for o in coll.objects:
  if any(k in o.name for k in ['Main tyre','Main hub','Gear fork']):
   if o.type=='MESH':
    for q in o.data.vertices:q.co.y+=.0252;q.co.z-=.05853
   elif o.type=='CURVE':
    for sp in o.data.splines:
     for q in sp.points:q.co.y+=.0252;q.co.z-=.05853
 root['wheel_reference_fit']=True
# Keep an inspection cutaway in the viewport; export includes the full glazing.
canopy.hide_set(True);canopy.hide_render=False
bpy.context.view_layer.update();bpy.data.orphans_purge(do_recursive=True)
assert not any(o.name.startswith('REF_GF') for o in bpy.data.objects)
root['reference_scale']='Imported model at native scale; no 18 m rescaling applied'
root['status']='Exterior reference refit: measured analytic reconstruction, not certified 100 percent identical'
s['reference_priority']='Imported model native scale; manufacturer drawings/photos used for checks'
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
print('EXTERIOR_REFIT_SAVED',len(assembly.children_recursive))
