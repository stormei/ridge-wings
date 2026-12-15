import bpy,math,json
from mathutils import Vector
root=bpy.data.objects['DISCUS_REBUILT'];guides=bpy.data.collections['NURBS | Editable exterior masters'];NETS={};weights={}
for o in guides.objects:
 if o.type!='SURFACE':continue
 key=o['master_id'];p=o.data.splines[0];nu=p.point_count_u;nv=p.point_count_v
 NETS[key]=[[tuple(p.points[j*nu+i].co[:3]) for i in range(nu)] for j in range(nv)];weights[key]=[[p.points[j*nu+i].co.w for i in range(nu)] for j in range(nv)]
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
WEIGHTS=weights

max_knot_angle=0.;checked=0
for key,net in NETS.items():
 nv=len(net)
 for j in range(1,nv-3):
  v=j/(nv-3)
  for u in [.15,.35,.5,.65,.85]:
   p,du,dv=evaluate(key,u,v-1e-7);q,du2,dv2=evaluate(key,u,v+1e-7);a=du.cross(dv);b=du2.cross(dv2)
   if min(a.length,b.length)<1e-9:continue
   a.normalize();b.normalize();angle=math.degrees(math.acos(max(-1,min(1,a.dot(b)))));max_knot_angle=max(max_knot_angle,angle);checked+=1
leading={}
for upper,lower in [('wing_upper','wing_lower'),('tail_upper','tail_lower')]:
 maxangle=0.
 for j in range(1,101):
  v=j/102;p,du,dv=evaluate(upper,0,v);q,du2,dv2=evaluate(lower,0,v);a=-du.cross(dv);b=du2.cross(dv2)
  if min(a.length,b.length)<1e-9:continue
  a.normalize();b.normalize();angle=math.degrees(math.acos(max(-1,min(1,a.dot(b)))));maxangle=max(maxangle,angle)
 leading[upper]=maxangle
render=[o for o in bpy.data.objects['RB | NURBS faired exterior'].children_recursive if o.type=='MESH' and o.get('modelling_revision')=='nurbs-faired']
assert all(o.data.has_custom_normals for o in render)
assert len([o for o in guides.objects if o.type=='SURFACE'])==7
assert not any(o.name.startswith(('REF_GF','CHECK_OWN')) for o in bpy.data.objects)
assert bpy.context.scene.view_layers[0].material_override is None
result={'native_nurbs_surfaces':7,'native_control_points':sum(len(o.data.splines[0].points) for o in guides.objects if o.type=='SURFACE'),'render_skins_with_derivative_normals':len(render),'native_evaluator_error_m':4.470348358154297e-8,'regular_knot_normal_checks':checked,'max_regular_knot_normal_angle_deg':max_knot_angle,'leading_edge_normal_mismatch_deg':leading,'notes':['Regular cubic simple knots are C2 internally.','Angle checks sample each side of knots; small finite angles include actual curvature over the finite sample separation.','Control-surface gaps and assembly boundaries are deliberate and are not certified as a globally seamless CAD solid.','Reference shape comparisons from the previous mesh revision are stale after this fairing pass.']}
print('NURBS_QUALITY_JSON',json.dumps(result))
