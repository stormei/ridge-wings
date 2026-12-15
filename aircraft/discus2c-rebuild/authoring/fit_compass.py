import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
c=bpy.data.objects['RB | Canopy acrylic surface'];tree=BVHTree.FromObject(c,bpy.context.evaluated_depsgraph_get());p,n,i,d=tree.ray_cast(Vector((0,-1.287,-.05)),Vector((0,0,1)))
if p is not None:
 parts=[o for o in bpy.data.objects if o.name.startswith('RB | Compass')]
 housing=bpy.data.objects['RB | Compass roof binnacle'];top=max((housing.matrix_world@v.co).z for v in housing.data.vertices);shift=p.z-.012-top
 for o in parts:o.location.z+=shift
 bpy.context.view_layer.update()
 saddle=bpy.data.objects['RB | Compass mounting saddle']
 for v in saddle.data.vertices:
  if v.co.z>.230:
   q,no,idx,dist=tree.ray_cast(Vector((v.co.x,v.co.y,-.05)),Vector((0,0,1)))
   if q is not None:v.co.z=q.z-.001-saddle.location.z
print('COMPASS_ATTACHED_TO_AUTHORED_CANOPY')
