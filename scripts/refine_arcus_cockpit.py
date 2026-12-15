import bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
s=bpy.data.scenes.get('RidgeWing cockpit refinement')
bpy.context.window.scene=s
def triangles(o):
 o.data.calc_loop_triangles()
 return len(o.data.loop_triangles)
baseline=sum(triangles(o) for o in s.objects if o.type=='MESH')
assert baseline==99819, baseline
changed=[]
def replacement(o,vs,faces,normals,mis):
 old=o.data
 old.calc_loop_triangles()
 src=[v.co.copy() for v in old.vertices]
 ts=list(old.loop_triangles)
 tree=BVHTree.FromPolygons(src,[tuple(t.vertices) for t in ts],all_triangles=True)
 uvdata=[[] for u in old.uv_layers]
 for p in vs:
  q,nn,ti,dist=tree.find_nearest(p)
  t=ts[ti]
  for ui,layer in enumerate(old.uv_layers):
   a,b,c=[Vector((layer.data[k].uv.x,layer.data[k].uv.y,0)) for k in t.loops]
   z=barycentric_transform(q,*[src[k] for k in t.vertices],a,b,c)
   uvdata[ui].append((z.x,z.y))
 m=bpy.data.meshes.new(o.name+' refined')
 m.from_pydata(vs,[],faces);m.update()
 for mat in old.materials:m.materials.append(mat)
 for i,p in enumerate(m.polygons):p.material_index=mis[i];p.use_smooth=True
 if normals:m.normals_split_custom_set(normals)
 for ui,layer in enumerate(old.uv_layers):
  u=m.uv_layers.new(name=layer.name)
  for loop in m.loops:u.data[loop.index].uv=uvdata[ui][loop.vertex_index]
 o.data=m;o['arcus_refined_geometry']=True;changed.append(o)
def emit(vs,fs,ns,ms,ps,norms,mi=0):
 a,b,c=list(map(Vector,ps));nn=list(map(Vector,norms))
 if (b-a).cross(c-a).dot(sum(nn,Vector()))<0:b,c=c,b;nn[1],nn[2]=nn[2],nn[1]
 k=len(vs);vs.extend([a,b,c]);fs.append((k,k+1,k+2));ns.extend(nn);ms.append(mi)
def lathe(o,axis,rings,N,keep_other=False,mi=0):
 old=o.data
 selected=[v.co.copy() for p in old.polygons if not keep_other or p.material_index==mi for v in [old.vertices[k] for k in p.vertices]]
 lo=Vector([min(p[i] for p in selected) for i in range(3)]);hi=Vector([max(p[i] for p in selected) for i in range(3)]);c=(lo+hi)*.5
 basis=Vector([1 if i==axis else 0 for i in range(3)]);u=Vector([1 if i==(axis+1)%3 else 0 for i in range(3)]);v=basis.cross(u)
 h=hi[axis]-lo[axis];r=max((hi[(axis+1)%3]-lo[(axis+1)%3]),(hi[(axis+2)%3]-lo[(axis+2)%3]))*.5
 b=min(h*.2,r*.18)
 zz=[-h*.5,-h*.5+b,h*.5] if rings==3 else [-h*.5,-h*.5+b,h*.5-b,h*.5]
 rr=[r-b,r,r] if rings==3 else [r-b,r,r,r-b]
 vs=[];fs=[];ns=[];ms=[]
 if keep_other:
  old.calc_loop_triangles()
  for t in old.loop_triangles:
   if old.polygons[t.polygon_index].material_index==mi:continue
   ps=[old.vertices[k].co.copy() for k in t.vertices]
   normals=[old.corner_normals[k].vector.copy() for k in t.loops]
   emit(vs,fs,ns,ms,ps,normals,old.polygons[t.polygon_index].material_index)
 points=[];norms=[]
 for j,z in enumerate(zz):
  row=[];norm=[]
  for i in range(N):
   n=u*math.cos(2*math.pi*i/N)+v*math.sin(2*math.pi*i/N)
   row.append(c+basis*z+n*rr[j])
   slope=-1 if j==0 else 1 if rings==4 and j==rings-1 else 0
   norm.append((n+basis*slope).normalized())
  points.append(row);norms.append(norm)
 for j in range(len(points)-1):
  for i in range(N):
   k=(i+1)%N
   emit(vs,fs,ns,ms,[points[j][i],points[j][k],points[j+1][k]],[norms[j][i],norms[j][k],norms[j+1][k]],mi)
   emit(vs,fs,ns,ms,[points[j][i],points[j+1][k],points[j+1][i]],[norms[j][i],norms[j+1][k],norms[j+1][i]],mi)
 for j,sg in [(0,-1),(-1,1)]:
  for i in range(1,N-1):emit(vs,fs,ns,ms,[points[j][0],points[j][i],points[j][i+1]],[basis*sg]*3,mi)
 replacement(o,vs,fs,ns,ms)
def chamfer_box(o):
 ps=[v.co for v in o.data.vertices]
 lo=Vector([min(p[i] for p in ps) for i in range(3)]);hi=Vector([max(p[i] for p in ps) for i in range(3)])
 c=(lo+hi)*.5;h=(hi-lo)*.5;r=min(.0015,min(h)*.32)
 vs=[];fs=[];ns=[];ms=[]
 def face(points):
  normals=[]
  for p in points:
   q=Vector([max(-h[i]+r,min(h[i]-r,p[i])) for i in range(3)])
   normals.append((p-q).normalized())
  for ids in [(0,1,2),(0,2,3)] if len(points)==4 else [(0,1,2)]:
   emit(vs,fs,ns,ms,[c+points[i] for i in ids],[normals[i] for i in ids])
 for a in range(3):
  b=(a+1)%3;d=(a+2)%3
  for sg in [-1,1]:
   points=[]
   for sb,sd in [(-1,-1),(1,-1),(1,1),(-1,1)]:
    p=Vector();p[a]=sg*h[a];p[b]=sb*(h[b]-r);p[d]=sd*(h[d]-r);points.append(p)
   face(points)
 for a in range(3):
  b=(a+1)%3;d=(a+2)%3
  for sb in [-1,1]:
   for sd in [-1,1]:
    points=[]
    for sa,which in [(-1,0),(1,0),(1,1),(-1,1)]:
     p=Vector();p[a]=sa*(h[a]-r);p[b]=sb*(h[b]-(r if which else 0));p[d]=sd*(h[d]-(0 if which else r));points.append(p)
    face(points)
 for sx in [-1,1]:
  for sy in [-1,1]:
   for sz in [-1,1]:
    p=Vector((sx*(h.x-r),sy*(h.y-r),sz*(h.z-r)))
    face([p+Vector((sx*r,0,0)),p+Vector((0,sy*r,0)),p+Vector((0,0,sz*r))])
 assert len(fs)==44,len(fs)
 replacement(o,vs,fs,ns,ms)
for o in list(s.objects):
 if o.type!='MESH':continue
 name=o.get('simulator_node_name',o.name)
 if name.startswith('SYS24_') and name.endswith(('GEAR_SUPPORT','TRIM_GUIDE')):chamfer_box(o)
 elif name.startswith('SYS23_') and name.endswith('GEAR_GATE'):lathe(o,1,3,10)
 elif 'Backrest inclination stem collar' in name:lathe(o,0,4,10)
 elif name.startswith('SYS23_') and name.endswith(('AIRBRAKE_GRIP','FLAP_GRIP')):
  ps=[o.data.vertices[k].co for p in o.data.polygons if p.material_index==0 for k in p.vertices]
  spans=[max(p[i] for p in ps)-min(p[i] for p in ps) for i in range(3)]
  axis=spans.index(max(spans))
  lathe(o,axis,3,8,True,0)
 elif name.endswith('Nextel panel coaming'):
  # Small curvature fairing on the existing contour. Retain the seated lower
  # ends and original profile count; no subdivision, filled apertures or gap.
  m=o.data;adj=[set() for v in m.vertices]
  for edge in m.edges:
   a,b=edge.vertices;adj[a].add(b);adj[b].add(a)
  before=[v.co.copy() for v in m.vertices]
  zmin=min(p.z for p in before)
  for i,vtx in enumerate(m.vertices):
   if not adj[i] or before[i].z<zmin+.012:continue
   average=sum((before[k] for k in adj[i]),Vector())/len(adj[i])
   delta=(average-before[i])*.18;delta.y=0
   if delta.length>.0009:delta*=.0009/delta.length
   vtx.co=before[i]+delta
  m.update();o['arcus_refined_geometry']=True;changed.append(o)
after=sum(triangles(o) for o in s.objects if o.type=='MESH')
assert after<100000,(baseline,after)
s['arcus_source_triangles']=baseline;s['arcus_refined_triangles']=after
# Only receiver surfaces get the new assembled-contact atlas. Moving grip
# geometry is refined, but never painted into the fixed receiver occlusion.
receivers=[]
for o in s.objects:
 if o.type!='MESH':continue
 name=o.get('simulator_node_name',o.name)
 mats=[m.name for m in o.data.materials if m]
 receive=any(n.startswith(('Panel | graphite','Coaming | padded','Cockpit | flocked','Cockpit precision | pocket woven','Seat | charcoal blue')) for n in mats) or name=='COCKPIT_TUB' or o in changed and not name.endswith(('AIRBRAKE_GRIP','FLAP_GRIP'))
 if receive:receivers.append(o)
for o in s.objects:o.select_set(False)
for o in receivers:
 o.select_set(True)
 while len(o.data.uv_layers)<3:o.data.uv_layers.new(name='Arcus contact UV')
 o.data.uv_layers.active_index=2;o.data.uv_layers[2].active_render=True
 o['arcus_contact_receiver']=True
bpy.context.view_layer.objects.active=receivers[0]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.009,area_weight=.3,correct_aspect=True,scale_to_bounds=True)
bpy.ops.object.mode_set(mode='OBJECT')
# Smart-project selected objects shares the atlas across both seats.
print('Refined triangles',baseline,after,'delta',after-baseline)
print('Geometry changes',[(o.get('simulator_node_name',o.name),triangles(o)) for o in changed])
print('AO receivers',len(receivers))

