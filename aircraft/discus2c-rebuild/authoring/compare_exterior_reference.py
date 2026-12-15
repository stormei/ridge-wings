"""Reference-only comparison. Records nearest-surface residuals, not a percent identity score."""
import bpy,math,json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
s=bpy.context.scene;dg=bpy.context.evaluated_depsgraph_get()
def geometry(objects):
 verts=[];faces=[]
 for o in objects:
  e=o.evaluated_get(dg);m=e.to_mesh();offset=len(verts);verts.extend(e.matrix_world@v.co for v in m.vertices)
  for p in m.polygons:faces.append(tuple(offset+i for i in p.vertices))
  e.to_mesh_clear()
 return verts,faces

def stats(points,tree,step):
 distances=[];worst=[]
 for p in points[::step]:
  q,n,i,d=tree.find_nearest(p)
  if q is not None:distances.append(d);worst.append((d,list(p)))
 distances.sort();worst.sort(reverse=True)
 return {'samples':len(distances),'mean_mm':sum(distances)/len(distances)*1000,'rms_mm':math.sqrt(sum(d*d for d in distances)/len(distances))*1000,'median_mm':distances[len(distances)//2]*1000,'p95_mm':distances[int((len(distances)-1)*.95)]*1000,'max_mm':distances[-1]*1000,'worst_points':worst[:5]}
groups={'body':['MAIN_FUSELAGE','TAIL_RUDDER'],'wing':['WING_LEFT','WING_RIGHT','ALIERON_INNER_LEFT','ALIERON_OUTTER_LEFT','ALIERON_INNER_RIGHT','ALIERON_OUTTER_RIGHT'],'tail':['TAIL_STAB','TAIL_ELEVATOR']};report={}
for key,names in groups.items():
 source=[bpy.data.objects['REF_GF_EXT | '+name] for name in names]
 if key=='body':source.append(bpy.data.objects['REF_GF | CANOPY_GLASS_CLEAR'])
 own=[o for o in s.objects if o.name.startswith('CHECK_OWN |') and o.get('exterior_fit')==key and o.type=='MESH']
 sv,sf=geometry(source);ov,of=geometry(own);st=BVHTree.FromPolygons(sv,sf,all_triangles=False);ot=BVHTree.FromPolygons(ov,of,all_triangles=False)
 report[key]={'authored_to_reference':stats(ov,st,11),'reference_to_authored':stats(sv,ot,13)}
print('SURFACE_COMPARISON_JSON',json.dumps(report))
