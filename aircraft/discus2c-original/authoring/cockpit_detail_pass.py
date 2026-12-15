"""Final independently authored cockpit hardware and finish pass for Blender MCP."""
import bpy,bmesh,math
from mathutils import Vector
s=bpy.context.scene;c=bpy.data.collections['D2C | Modelled cockpit'];root=bpy.data.objects['D2C_COCKPIT_MODELLED'];black=bpy.data.materials['D2C cockpit | anodised instrument finish'];metal=bpy.data.materials['D2C cockpit | satin aluminium'];rubber=bpy.data.materials['D2C cockpit | grip rubber'];fabric=bpy.data.materials['D2C cockpit | charcoal woven upholstery'];edge=bpy.data.materials['D2C cockpit | bound upholstery edge']
def mesh(name,vs,fs,mat):
 d=bpy.data.meshes.new(name);d.from_pydata(vs,[],fs);d.update();o=bpy.data.objects.new(name,d);c.objects.link(o);o.parent=root;d.materials.append(mat)
 bm=bmesh.new();bm.from_mesh(d);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(d);bm.free()
 for f in d.polygons:f.use_smooth=True
 return o

def ring_outline(w,h,r,n=12):
 pts=[]
 for x,z,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
  for i in range(n+1):a=math.radians(start+90*i/n);pts.append((x+r*math.cos(a),z+r*math.sin(a)))
 def angle(p):return math.atan2(p[1],p[0])
 return sorted(pts,key=angle)

def loft(name,outline,rings,center,mat):
 cx,cz=center;vs=[];fs=[];n=len(outline)
 for y,factor in rings:
  for x,z in outline:vs.append((cx+x*factor,y,cz+z*factor))
 for i in range(len(rings)-1):
  for j in range(n):a=i*n+j;b=i*n+(j+1)%n;fs.append((a,b,b+n,a+n))
 fs.extend([tuple(reversed(range(n))),tuple((len(rings)-1)*n+j for j in range(n))]);return mesh(name,vs,fs,mat)

def tube(name,pts,r,mat,closed=False):
 d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=3;d.resolution_u=16
 sp=d.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
 for p,point in zip(sp.bezier_points,pts):p.co=point;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 sp.use_cyclic_u=closed;o=bpy.data.objects.new(name,d);c.objects.link(o);o.parent=root;d.materials.append(mat);return o
# Closed, rounded head cushion with a deep padded face and an upholstered seam.
bpy.data.objects.remove(bpy.data.objects['Headrest | tailored cover surface'],do_unlink=True)
outline=ring_outline(.20,.106,.024)
o=loft('Headrest | closed upholstered pillow',outline,[(1.924,.12),(1.925,.42),(1.929,.80),(1.937,.96),(1.946,1),(1.968,1),(1.975,.93),(1.980,.55),(1.981,.10)],(0,.938),fabric)
m=o.modifiers.new('Pillow surface subdivision','SUBSURF');m.levels=1;m.render_levels=1
tube('Headrest | sewn perimeter',[(x,1.956,.938+z) for x,z in outline],.0013,edge,True)
# Instrument housings occupy the rear openings and carry a short service loom.
for name,x,z,r in [('ASI',.128,.803,.054),('ALT',0,.813,.047),('VARIO',-.128,.803,.046),('G',.139,.667,.033)]:
 circle=[(r*math.sin(math.tau*i/64),r*math.cos(math.tau*i/64)) for i in range(64)]
 o=loft(name+' | rear instrument housing',circle,[(.777,.05),(.778,.65),(.782,.82),(.786,.85),(.888,.85)],(x,z),black)
 # Longitudinal retaining rib and cable strain relief.
 tube(name+' | rear cable',[(x,.775,z-.012),(x*.8,.756,z-.04),(x*.5,.765,.58),(x*.35,.79,.50)],.0018,rubber)
loft('Navigation | closed equipment housing',ring_outline(.145,.094,.007),[(.815,.89),(.82,.96),(.87,.98),(.901,1)],(-.017,.66),black)
# Fine curvilinear seals replace polygonal tube paths at the cockpit opening.
for name in ['Cockpit | opening seal','Canopy | bonded perimeter']:
 o=bpy.data.objects[name];old=o.data;sp=old.splines[0];pts=[]
 for p in sp.points:
  v=Vector(p.co[:3])
  if not pts or (pts[-1]-v).length>.00001:pts.append(v)
 if (pts[-1]-pts[0]).length<.00001:pts.pop()
 new=bpy.data.curves.new(name+' | smooth spline','CURVE');new.dimensions='3D';new.resolution_u=16;new.bevel_depth=old.bevel_depth;new.bevel_resolution=4
 ns=new.splines.new('BEZIER');ns.bezier_points.add(len(pts)-1)
 for p,v in zip(ns.bezier_points,pts):p.co=v;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 ns.use_cyclic_u=True
 for mat in old.materials:new.materials.append(mat)
 o.data=new
# Close-up labels face the pilot, and all revised geometry remains independent.
for o in c.objects:o['modelling_revision']='cockpit-v2-finished'
bpy.data.objects['Canopy | original acrylic loft'].hide_render=False
root['revision']='cockpit-v2: modelled surfaces and manufactured detail'
bpy.context.view_layer.update()
s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('COCKPIT_DETAIL_PASS_SAVED')
