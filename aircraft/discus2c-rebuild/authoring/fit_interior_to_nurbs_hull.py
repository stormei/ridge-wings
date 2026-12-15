"""Fit previously authored cockpit components inside the faired exterior envelope."""
import bpy,json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
s=bpy.context.scene;root=bpy.data.objects['DISCUS_REBUILT'];assembly=bpy.data.objects['RB | NURBS faired exterior'];exterior=set([assembly]+list(assembly.children_recursive));guide=bpy.data.objects['NURBS | Fuselage side master'];dg=bpy.context.evaluated_depsgraph_get();ev=guide.evaluated_get(dg);dm=ev.to_mesh();verts=[guide.matrix_world@v.co for v in dm.vertices];faces=[tuple(p.vertices) for p in dm.polygons];tree=BVHTree.FromPolygons(verts,faces,all_triangles=False);ev.to_mesh_clear()
protected=['Main tyre','Main hub','Gear fork','Tail tyre','Nose tow hook']
changed={};clip_count=0

def fitpoint(p):
 if not(-1.95<p.y<.26):return p,False
 q=p.copy();roof,n,idx,dist=tree.ray_cast(Vector((.0005,p.y,2)),Vector((0,0,-1)));floor,n,idx,dist=tree.ray_cast(Vector((.0005,p.y,-2)),Vector((0,0,1)))
 if roof is None or floor is None:return p,False
 q.z=max(floor.z+.012,min(roof.z-.012,q.z));side,n,idx,dist=tree.ray_cast(Vector((2,q.y,q.z)),Vector((-1,0,0)))
 if side is not None:q.x=max(-max(0,side.x-.012),min(max(0,side.x-.012),q.x))
 return q,(q-p).length>.00005
for o in list(root.children_recursive):
 if o in exterior or o.type not in ['MESH','CURVE'] or any(t in o.name for t in protected):continue
 inv=o.matrix_world.inverted();count=0
 if o.type=='MESH':
  for v in o.data.vertices:
   p=o.matrix_world@v.co;q,did=fitpoint(p)
   if did:v.co=inv@q;count+=1
  if count:o.data.update()
 else:
  for sp in o.data.splines:
   for p in sp.points:
    q,did=fitpoint(o.matrix_world@Vector((p.co.x,p.co.y,p.co.z)))
    if did:
     t=inv@q;p.co.x=t.x;p.co.y=t.y;p.co.z=t.z;count+=1
 if count:changed[o.name]=count;clip_count+=count
print('INTERIOR_ENVELOPE_FIT',json.dumps({'changed_points':clip_count,'objects':changed}))
bpy.context.view_layer.update();bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
