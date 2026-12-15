"""Build native Blender NURBS master surfaces and continuous derivative-normal render skins.
META contains only control-net dimensions and span mapping. Control coordinates enter via
Blender's native PLY geometry importer, as an authored control-lattice asset.
"""
import bpy,math,json
from mathutils import Vector
s=bpy.context.scene;root=bpy.data.objects['DISCUS_REBUILT'];coll=bpy.data.collections['REBUILD | Authored aircraft']
# Archive the previous exterior outside the exported hierarchy.
old=bpy.data.objects.get('RB | NURBS faired exterior') or bpy.data.objects.get('RB | Exterior reference refit')
if old:
 archive=bpy.data.collections.new('ARCHIVE | Before NURBS fairing');s.collection.children.link(archive)
 for o in [old]+list(old.children_recursive):
  for c in list(o.users_collection):c.objects.unlink(o)
  archive.objects.link(o)
 old.parent=None;archive.hide_render=True;archive.hide_viewport=True
for c in bpy.data.collections:
 if c.name.startswith('ARCHIVE |'):
  for o in c.objects:
   if not o.name.startswith('ARCHIVE |'):o.name='ARCHIVE | '+o.name
previous_guides=bpy.data.collections.get('NURBS | Editable exterior masters')
if previous_guides:
 previous_guides.name='ARCHIVE | Previous NURBS masters';previous_guides.hide_viewport=True;previous_guides.hide_render=True
 for o in previous_guides.objects:o.name='ARCHIVE | '+o.name
assembly=bpy.data.objects.new('RB | NURBS faired exterior',None);coll.objects.link(assembly);assembly.parent=root
assembly['construction']=META['method'];assembly['surface_continuity']='Cubic simple interior knots: C2. Paired leading-edge position/tangent/curvature handles are shared.'
guides=bpy.data.collections.new('NURBS | Editable exterior masters');s.collection.children.link(guides);guides['master_metadata']=json.dumps(META)
# Read authored control coordinates through the native geometry importer; no script/text execution.
bpy.ops.wm.ply_import(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/nurbs/master-control-lattice.ply',merge_verts=False)
cloud=bpy.context.object
print('CONTROL_LATTICE',len(cloud.data.vertices),list(cloud.data.vertices[0].co))
NETS={}
for key,m in META['masters'].items():
 nu=m['nu'];nv=m['nv'];start=m['offset'];NETS[key]=[[tuple(cloud.data.vertices[start+j*nu+i].co) for i in range(nu)] for j in range(nv)]
 assert len(NETS[key])==nv

def native_surface(name,net,collection):
 nv=len(net);nu=len(net[0]);bpy.ops.object.select_all(action='DESELECT');bpy.ops.surface.primitive_nurbs_surface_curve_add();o=bpy.context.object;o.name=name;p=o.data.splines[0];p.points.add(nu-4)
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.curve.select_all(action='SELECT')
 for j in range(nv-1):bpy.ops.curve.extrude()
 bpy.ops.object.mode_set(mode='OBJECT');p=o.data.splines[0]
 assert p.point_count_u==nu and p.point_count_v==nv
 for j in range(nv):
  for i in range(nu):p.points[j*nu+i].co=(*net[j][i],1)
 p.order_u=4;p.order_v=4;p.use_endpoint_u=True;p.use_endpoint_v=True;p.use_smooth=True;o.data.resolution_u=3;o.data.resolution_v=3
 for c in list(o.users_collection):c.objects.unlink(o)
 collection.objects.link(o);o.hide_render=True;o.display_type='WIRE';o.show_in_front=True;o['control_grid']=[nu,nv];o['degree']=[3,3];o['rational_weights']='1.0';o['purpose']='Editable native NURBS design surface; sampled render skins preserve trim and control-surface gaps.'
 return o
for key,m in META['masters'].items():
 o=native_surface(m['name'],NETS[key],guides);o['master_id']=key;o.hide_set(True)
bpy.data.objects.remove(cloud,do_unlink=True)
# Local cubic B-spline basis and exact first derivatives, same clamped uniform knot convention as native NURBS.
KNOTS={};CACHE={};WEIGHTS={}
def knots(n):
 if n not in KNOTS:KNOTS[n]=[0.0]*4+[i/(n-3) for i in range(1,n-3)]+[1.0]*4
 return KNOTS[n]
def local_basis(k,u,p,U):
 N=[1.]+[0.]*p;left=[0.]*(p+1);right=[0.]*(p+1)
 for j in range(1,p+1):
  left[j]=u-U[k+1-j];right[j]=U[k+j]-u;saved=0.
  for r in range(j):
   den=right[r+1]+left[j-r];temp=N[r]/den if den else 0.;N[r]=saved+right[r+1]*temp;saved=left[j-r]*temp
  N[j]=saved
 return N
def bs(n,u):
 u=max(0.,min(1.,u));key=(n,round(u,13))
 if key in CACHE:return CACHE[key]
 U=knots(n);k=n-1 if u>=1 else min(n-1,3+int(u*(n-3)));b=local_basis(k,u,3,U);lower=local_basis(k,u,2,U);der=[]
 for i in range(k-3,k+1):
  a=lower[i-(k-2)] if k-2<=i<=k else 0.;c=lower[i+1-(k-2)] if k-2<=i+1<=k else 0.;d1=U[i+3]-U[i];d2=U[i+4]-U[i+1];der.append((3*a/d1 if d1 else 0)-(3*c/d2 if d2 else 0))
 result=(k-3,b,der);CACHE[key]=result;return result

def evaluate(key,u,v):
 net=NETS[key];iv,bv,dv=bs(len(net),v);iu,bu,du=bs(len(net[0]),u);px=py=pz=ux=uy=uz=vx=vy=vz=pw=uw=vw=0.
 for j in range(4):
  row=net[iv+j]
  for i in range(4):
   x,y,z=row[iu+i];weight=WEIGHTS[key][iv+j][iu+i] if key in WEIGHTS else 1.;w=bu[i]*bv[j]*weight;wu=du[i]*bv[j]*weight;wv=bu[i]*dv[j]*weight
   px+=x*w;py+=y*w;pz+=z*w;ux+=x*wu;uy+=y*wu;uz+=z*wu;vx+=x*wv;vy+=y*wv;vz+=z*wv;pw+=w;uw+=wu;vw+=wv
 p=Vector((px,py,pz))/pw;uvec=(Vector((ux,uy,uz))-p*uw)/pw;vvec=(Vector((vx,vy,vz))-p*vw)/pw
 return p,uvec,vvec
# Verify native Blender NURBS evaluation against the analytic sampling convention on a non-planar test cage.
nu=8;nv=7;U=knots(nu);V=knots(nv);test=[[(sum(U[i+1:i+4])/3,sum(V[j+1:j+4])/3,.1*math.sin(i*.7)*math.cos(j*.4)) for i in range(nu)] for j in range(nv)];NETS['probe']=test
probe=native_surface('TEMP | Native NURBS evaluator test',test,guides);bpy.context.view_layer.update();ev=probe.evaluated_get(bpy.context.evaluated_depsgraph_get());dm=ev.to_mesh();error=0.
for q in dm.vertices:
 p,du,dv=evaluate('probe',q.co.x,q.co.y);error=max(error,abs(p.z-q.co.z))
ev.to_mesh_clear();bpy.data.objects.remove(probe,do_unlink=True);NETS.pop('probe');assert error<.00001
print('NATIVE_NURBS_EVALUATOR_MAX_ERROR_M',error)
white=bpy.data.materials['RB | White gelcoat'];glass=bpy.data.materials['RB | Acrylic'];black=bpy.data.materials['RB | Satin black'];rubber=bpy.data.materials['RB | Rubber'];alloy=bpy.data.materials['RB | Machined alloy']
def newmesh(name,vertices,faces,normals,material=white,part='airframe'):
 d=bpy.data.meshes.new(name);d.from_pydata(vertices,[],faces);d.update();d.materials.append(material)
 for p in d.polygons:p.use_smooth=True
 loopnorm=[]
 for p in d.polygons:
  if len(p.vertices)>4:
   p.use_smooth=False
   for li in p.loop_indices:loopnorm.append(tuple(p.normal))
  else:
   for li in p.loop_indices:loopnorm.append(tuple(normals[d.loops[li].vertex_index]))
 d.normals_split_custom_set(loopnorm);o=bpy.data.objects.new('RB | '+name,d);coll.objects.link(o);o.parent=assembly;o['surface_source']='Native cubic NURBS master: positions and exact first-derivative normals';o['exterior_fit']=part;o['modelling_revision']='nurbs-faired';return o

def unitnormal(du,dv,flip=False):
 n=du.cross(dv)
 if n.length<1e-12:n=Vector((0,0,1))
 else:n.normalize()
 return -n if flip else n

def grid(name,us,vs,mode,material=white,part='airframe',flip=False,caps=False):
 vertices=[];normals=[];faces=[];W=len(us)
 for v in vs:
  for u in us:
   if mode=='body':p,n=body_sample(u,v)
   elif mode=='canopy':p,n=canopy_sample(u,v)
   elif mode=='wing':p,n=wing_surface_sample(u,v)
   elif mode=='lid':p,n=lid_sample(u,v)
   elif mode=='fin':p,n=fin_sample(u,v)
   elif mode=='tail':p,n=tail_sample(u,v)
   else:raise ValueError('Unknown surface sampling mode')
   vertices.append(tuple(p));normals.append(tuple(n))
 for j in range(len(vs)-1):
  for i in range(W-1):
   a=j*W+i;f=(a,a+1,a+W+1,a+W);faces.append(tuple(reversed(f)) if flip else f)
 return newmesh(name,vertices,faces,normals,material,part)
def line(name,points,r,material=black,closed=False):
 d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=3;p=d.splines.new('POLY');p.points.add(len(points)-1)
 for q,v in zip(p.points,points):q.co=(*v,1)
 p.use_cyclic_u=closed;o=bpy.data.objects.new('RB | '+name,d);coll.objects.link(o);o.parent=assembly;d.materials.append(material);return o
# Trim the shared master for cockpit and wheel bay without altering its underlying skin curvature.
OPENING=[[-1.5574843,0],[-1.55,.18],[-1.54,.37],[-1.52,.64],[-1.5,.80]]+[[r[0],r[1]] for r in OPENING_DATA if r[0]>-1.50]
OPENING.append([-.0320237,0])
def linear(tab,x):
 if x<=tab[0][0]:return tab[0][1:]
 if x>=tab[-1][0]:return tab[-1][1:]
 i=next(i for i in range(len(tab)-1) if tab[i][0]<=x<=tab[i+1][0]);a,b=tab[i],tab[i+1];t=(x-a[0])/(b[0]-a[0]);return [a[k]+t*(b[k]-a[k]) for k in range(1,len(a))]
def smooth_table(tab,x):
 if x<=tab[0][0]:return tab[0][1]
 if x>=tab[-1][0]:return tab[-1][1]
 i=next(i for i in range(len(tab)-1) if tab[i][0]<=x<=tab[i+1][0]);a,b=tab[i],tab[i+1];t=(x-a[0])/(b[0]-a[0]);d=(b[1]-a[1])/(b[0]-a[0]);ma=d if i==0 else (b[1]-tab[i-1][1])/(b[0]-tab[i-1][0]);mb=d if i+2>=len(tab) else (tab[i+2][1]-a[1])/(tab[i+2][0]-a[0]);h=b[0]-a[0]
 return max(0,(2*t**3-3*t*t+1)*a[1]+(t**3-2*t*t+t)*h*ma+(-2*t**3+3*t*t)*b[1]+(t**3-t*t)*h*mb)
Y0,Y1=META['body_y'];A,B=META['canopy_y']
def angle(y):
 t=max(0,min(1,(y-A)/(B-A)))
 return 1.525*(1-math.exp(-16*t))**.7*(1-math.exp(-25*(1-t)))**1.1 if 0<t<1 else 0.


def hullpoint(theta,v,side=1):
 p,du,dv=evaluate('body',theta/math.pi,v);n=unitnormal(du,dv)
 if p.y<Y0+.0005:n=Vector((0,-1,0))
 p.x*=side;n.x*=side;return p,n
body_v=sorted(set([i/560 for i in range(561)]+[(y-Y0)/(Y1-Y0) for y in [A,B,-.08062,.48338]]));body_angles={}
for v in body_v:
 y=Y0+(Y1-Y0)*v;start=angle(y);end=math.pi
 if -.08062<y<.48338:
  t=(y-.20138)/.282;width=.12855*max(0,1-t**12)**.5;lo=.5;hi=1.
  for k in range(28):
   mid=(lo+hi)/2;p,du,dv=evaluate('body',mid,v)
   if abs(p.x)>width:lo=mid
   else:hi=mid
  end=(lo+hi)/2*math.pi
 body_angles[v]=(start,end)
for side,title in [(1,'Left'),(-1,'Right')]:
 def body_sample(u,v):
  start,end=body_angles[v];return hullpoint(start+(end-start)*u,v,side)
 o=grid('Fuselage NURBS '+title+' skin',[i/80 for i in range(81)],body_v,'body',part='body',flip=side<0)
 mod=o.modifiers.new('Thin inner fuselage laminate','SOLIDIFY');mod.thickness=.005;mod.offset=-1
# The glazing samples the SAME master, guaranteeing exact common edges at the canopy opening.
canopy_v=[i/180 for i in range(181)]
def canopy_sample(u,v):
 y=A+(B-A)*v;theta=angle(y)*(2*u-1);return hullpoint(abs(theta),(y-Y0)/(Y1-Y0),1 if theta>=0 else -1)
canopy=grid('Canopy acrylic surface',[i/64 for i in range(65)],canopy_v,'canopy',glass,'body');mod=canopy.modifiers.new('Acrylic laminate','SOLIDIFY');mod.thickness=.0018;mod.offset=-1
rim=[]
for y in [A+(B-A)*i/240 for i in range(241)]:rim.append(tuple(hullpoint(angle(y),(y-Y0)/(Y1-Y0),1)[0]))
for y in [B-(B-A)*i/240 for i in range(241)]:rim.append(tuple(hullpoint(angle(y),(y-Y0)/(Y1-Y0),-1)[0]))
line('Canopy NURBS matching frame',rim,.006,black,True);line('Cockpit NURBS sill seal',[(x,y,z-.003) for x,y,z in rim],.0035,rubber,True)
# Shared wing master sheets: fixed panels and movable surfaces inherit the same derivatives.
SPAN=META['span_map'];XSPAN=[[r[1],r[0]] for r in SPAN]
def v_of_x(x):return linear(XSPAN,x)[0]
def fraction_parameter(f):return math.acos(max(-1,min(1,1-2*f)))/math.pi

def wing_sample(key,side,f,v):
 p,du,dv=evaluate(key,fraction_parameter(f),v);n=unitnormal(du,dv,key=='wing_upper');p.x*=side;n.x*=side;return p,n

CURRENT_WING={}
def wing_surface_sample(u,v):
 key=CURRENT_WING['key'];side=CURRENT_WING['side'];region=CURRENT_WING['region']
 p0,du,dv=evaluate(key,0,v);p1,du,dv=evaluate(key,1,v);ch=p1.y-p0.y;hinge=max(.1,min(.95,(.580816-p0.y)/ch));g=.0008/ch
 a,b=(0,hinge-g) if region=='fixed' else ((hinge+g,1) if region=='aileron' else (0,1));fraction=a+(b-a)*u;return wing_sample(key,side,fraction,v)
def wing_patch(title,side,x0,x1,region):
 v0=v_of_x(x0);v1=v_of_x(x1);ns=max(10,int((v1-v0)*420));vs=[v0+(v1-v0)*j/ns for j in range(ns+1)]
 for key in ['wing_upper','wing_lower']:
  CURRENT_WING['key']=key;CURRENT_WING['side']=side;CURRENT_WING['region']=region
  grid(title+' '+key+' NURBS skin',[.5-.5*math.cos(math.pi*i/64) for i in range(65)],vs,'wing',part='wing',flip=(key=='wing_upper')==(side>0))

for side,title in [(1,'Left'),(-1,'Right')]:
 wing_patch(title+' inboard',side,.25,3.445,'full');wing_patch(title+' fixed centre',side,3.445,6.05,'fixed');wing_patch(title+' inner aileron',side,3.446,6.049,'aileron');wing_patch(title+' fixed outer',side,6.05,7.740,'fixed');wing_patch(title+' outer aileron',side,6.051,7.739,'aileron');wing_patch(title+' winglet',side,7.740,8.9053,'full')
 # Flush brake lids follow the faired upper master, with no independently faceted lid plane.
 def lid_sample(u,v):
  x=2.031+1.30*v;sv=v_of_x(x);p0,du,dv=evaluate('wing_upper',0,sv);p1,du,dv=evaluate('wing_upper',1,sv);yy=.4216+(.4913-.4216)*u;f=(yy-p0.y)/(p1.y-p0.y);p,n=wing_sample('wing_upper',side,f,sv);p+=n*.0007;return p,n
 grid(title+' NURBS flush brake lid',[i/8 for i in range(9)],[i/64 for i in range(65)],'lid',part='airframe',flip=side>0)
# Fin and rudder: both sides share one fair NURBS side master.
for side,title in [(1,'Left'),(-1,'Right')]:
 for region in ['fin','rudder']:
  def fin_sample(u,v):
   p0,du,dv=evaluate('fin',0,v);p1,du,dv=evaluate('fin',1,v);z=p0.z;hinge=(4.4459+.020*(z/1.24469)-p0.y)/(p1.y-p0.y);g=.0008/(p1.y-p0.y);a,b=(0,hinge-g) if region=='fin' else (hinge+g,1);p,du,dv=evaluate('fin',fraction_parameter(a+(b-a)*u),v);n=unitnormal(du,dv);p.x*=side;n.x*=side;return p,n
  grid(title+' '+region+' NURBS skin',[.5-.5*math.cos(math.pi*i/56) for i in range(57)],[i/180 for i in range(181)],'fin',part='body',flip=side<0)
# Stabilizer/elevator sheets and both sides of the T-tail use matching edge derivatives.
for side,title in [(1,'Left'),(-1,'Right')]:
 for region in ['stabilizer','elevator']:
  x0=0 if region=='stabilizer' else .030;v0=x0/1.258738;vs=[v0+(1-v0)*j/100 for j in range(101)]
  for key in ['tail_upper','tail_lower']:
   def tail_sample(u,v):
    p0,du,dv=evaluate(key,0,v);p1,du,dv=evaluate(key,1,v);ch=p1.y-p0.y;hinge=max(.2,min(.94,(4.4808-p0.y)/ch));g=.0007/ch;a,b=(0,hinge-g) if region=='stabilizer' else (hinge+g,1);p,du,dv=evaluate(key,fraction_parameter(a+(b-a)*u),v);n=unitnormal(du,dv,key=='tail_upper');p.x*=side;n.x*=side;return p,n
   grid(title+' '+region+' '+key+' NURBS skin',[.5-.5*math.cos(math.pi*i/56) for i in range(57)],vs,'tail',part='tail',flip=(key=='tail_upper')==(side>0))
# Retain small authored hardware that is not a continuous aerodynamic skin.
if old:
 for o in list(old.children_recursive):
  if any(t in o.name for t in ['Tail measured TE probe','Wheel bay fitted','brake well','Rudder curved lower heel']):
   for c in list(o.users_collection):c.objects.unlink(o)
   coll.objects.link(o);o.parent=assembly;o.name=o.name.replace('ARCHIVE | ','',1)
# Set a polished but physically plausible gelcoat; geometry, not normal maps, provides the surface fairness.
p=next(n for n in white.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Roughness'].default_value=.17;p.inputs['Coat Weight'].default_value=.24;p.inputs['Coat Roughness'].default_value=.12
root['status']='NURBS-faired exterior with native editable master surfaces and derivative-normal skins';root['nurbs_source_collection']=guides.name
assert not any(o.name.startswith(('REF_GF','CHECK_OWN')) for o in bpy.data.objects)
bpy.context.view_layer.update();bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
print('NURBS_FAIRING_SAVED',len(guides.objects),'NATIVE_SURFACES',len(assembly.children_recursive),'RENDER_PARTS')
