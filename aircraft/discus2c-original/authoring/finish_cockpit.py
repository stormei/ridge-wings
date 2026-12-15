"""Close-up corrections and independent equipment detail, through Blender MCP.
The package manual is a visual reference; no source asset is imported or traced.
"""
import bpy,bmesh,math
from mathutils import Vector
s=bpy.context.scene;s.frame_set(1);c=bpy.data.collections['D2C | Modelled cockpit'];crew=bpy.data.objects['D2C_COCKPIT_MODELLED']
black=bpy.data.materials['D2C cockpit | anodised instrument finish'];metal=bpy.data.materials['D2C cockpit | satin aluminium'];ink=bpy.data.materials['D2C cockpit | pale instrument ink'];rubber=bpy.data.materials['D2C cockpit | grip rubber'];screen=bpy.data.materials['D2C cockpit | navigation screen'];red=bpy.data.materials['D2C cockpit | red latch']
# Correct cockpit handedness in the authored geometry. Fonts face the occupant.
bpy.context.view_layer.update()
for o in list(c.objects):
 if o.type=='MESH':
  inverse=o.matrix_world.inverted()
  for v in o.data.vertices:
   point=o.matrix_world@v.co;point.x=-point.x;v.co=inverse@point
  bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.reverse_faces(bm,faces=list(bm.faces));bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000001);bm.to_mesh(o.data);bm.free();o.data.update()
 elif o.type=='FONT':
  o.location.x=-o.location.x
  if abs(o.rotation_euler.x)<.1:o.rotation_euler=(0,0,math.pi)
  else:o.rotation_euler=(math.pi/2,0,math.pi)
# Optical disks need planar cap normals, not a smoothed hemisphere-like highlight.
for o in c.objects:
 if o.type=='MESH' and ('protective lens' in o.name or 'dial face' in o.name):
  for p in o.data.polygons:p.use_smooth=abs(p.normal.y)<.95
  o.data.update()
# Small independently authored equipment helpers.
def mesh(name,vs,fs,material):
 d=bpy.data.meshes.new(name);d.from_pydata(vs,[],fs);d.update();o=bpy.data.objects.new(name,d);c.objects.link(o);o.parent=crew
 if material:d.materials.append(material)
 return o

def recalc(o):
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free();o.data.update()

def bevel(o,r=.0006):
 m=o.modifiers.new('Small edge fillet','BEVEL');m.width=r;m.segments=3

def rounded(w,h,r,n=12):
 pts=[]
 for x,z,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
  for j in range(n+1):a=math.radians(start+j*90/n);pts.append((x+r*math.cos(a),z+r*math.sin(a)))
 def angle(p):return math.atan2(p[1],p[0])
 return sorted(pts,key=angle)

def extrusion(name,points,ya,yb,material,cx=0,cz=0):
 vs=[(x+cx,y,z+cz) for y in [ya,yb] for x,z in points];n=len(points);fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)];o=mesh(name,vs,fs,material);recalc(o);return o

def boolean(target,cutter):
 bpy.context.view_layer.objects.active=target
 for prior in list(target.modifiers):bpy.ops.object.modifier_apply(modifier=prior.name)
 m=target.modifiers.new('Formed opening','BOOLEAN');m.operation='DIFFERENCE';m.solver='EXACT';m.object=cutter;bpy.context.view_layer.objects.active=target;bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(cutter,do_unlink=True)
# Seat pan and cover get a proper central notch, bounded by a rolled textile edge.
for name in ['Upholstery | shaped thigh and hip pad','Seat shell | hip scoop and lumbar quad surface']:
 cutter=extrusion('TEMP | stick clearance',rounded(.12,.45,.05),.20,.62,None)
 for v in cutter.data.vertices:x,y,z=v.co;v.co=(x,z+1.14,y)
 boolean(bpy.data.objects[name],cutter)
# The uncut cushion hem across the front would otherwise float across the notch.
for o in list(c.objects):
 if o.name.startswith('Upholstery | shaped thigh and hip pad | edge binding'):bpy.data.objects.remove(o,do_unlink=True)
# Explicit rail-like ribbon follows the notch perimeter, modelling the bound opening.
vs=[];fs=[];pts=[]
for i in range(49):
 a=math.pi*i/48;pts.append((.060*math.cos(a),1.315+.050*math.sin(a),.365))
pts=[(.060,.99,.386),(.060,1.18,.378)]+pts+[(-.060,1.18,.378),(-.060,.99,.386)]
for i,p in enumerate(pts):
 p=Vector(p);a=Vector(pts[max(0,i-1)]);b=Vector(pts[min(len(pts)-1,i+1)]);t=(b-a).normalized();side=t.cross(Vector((0,0,1))).normalized()
 for j in range(8):theta=math.tau*j/8;vs.append(p+side*.0016*math.cos(theta)+Vector((0,0,.0016*math.sin(theta))))
for i in range(len(pts)-1):
 for j in range(8):a=i*8+j;b=i*8+(j+1)%8;fs.append((a,b,b+8,a+8))
o=mesh('Seat | rolled stick-opening binding',vs,fs,rubber);recalc(o)
# New narrow equipment pylon: closed loft, preserving leg space on both sides.
vs=[];fs=[];levels=[(.40,.094,.915),(.404,.101,.914),(.43,.112,.910),(.51,.135,.900),(.56,.151,.89),(.568,.151,.89)];n=48
for z,width,y in levels:
 for x,dy in rounded(width,.075,.012,11):vs.append((x,y+dy,z))
for k in range(len(levels)-1):
 for i in range(n):a=k*n+i;b=k*n+(i+1)%n;fs.append((a,b,b+n,a+n))
fs.extend([tuple(reversed(range(n))),tuple((len(levels)-1)*n+i for i in range(n))]);o=mesh('Avionics | tapered centre pylon',vs,fs,black);recalc(o);bevel(o,.0012)
def text(name,body,x,y,z,size):
 d=bpy.data.curves.new(name,'FONT');d.body=body;d.size=size;d.align_x='CENTER';d.align_y='CENTER';d.extrude=.00002;o=bpy.data.objects.new(name,d);c.objects.link(o);o.parent=crew;o.location=(x,y,z);o.rotation_euler=(math.pi/2,0,math.pi);d.materials.append(ink);return o

def lathe(name,center,profile,material,segments=48):
 vs=[];fs=[];x,y,z=center
 for depth,r in profile:
  for i in range(segments):a=math.tau*i/segments;vs.append((x+r*math.sin(a),y+depth,z+r*math.cos(a)))
 for k in range(len(profile)-1):
  for i in range(segments):a=k*segments+i;b=k*segments+(i+1)%segments;fs.append((a,b,b+segments,a+segments))
 o=mesh(name,vs,fs,material);recalc(o)
 for p in o.data.polygons:p.use_smooth=abs(p.normal.y)<.95
 return o
for name,z,w,label in [('COM',.519,.112,'118.500'),('XPDR',.453,.095,'7000')]:
 o=extrusion(name+' | recessed equipment face',rounded(w,.049,.007),.939,.947,black,0,z);bevel(o)
 o=extrusion(name+' | inset display',rounded(w*.62,.027,.003),.947,.9475,screen,0,z+.005);text(name+' | own display',label,0,.948,z+.005,.010)
 text(name+' | small engraved label',name,0,.948,z-.016,.0045)
 for side in [-1,1]:lathe(name+' | turned control knob',(side*w*.42,.946,z-.004),[(0,.005),(.006,.006),(.008,.0055),(.008,0)],black,32)
# Circular adjustable ventilation nozzle on the pilot's right side.
nozzle=lathe('Ventilation | recessed adjustable nozzle',(0,0,0),[(-.025,.020),(-.009,.025),(0,.027),(.004,.026),(.005,.021),(.003,.018),(-.012,.018),(-.017,.015)],black,64)
axis=Vector((1,.1,.12)).normalized();q=Vector((0,1,0)).rotation_difference(axis);center=Vector((-.262,1.13,.55))
for v in nozzle.data.vertices:v.co=center+q@v.co
# Inner vanes are individually shaped thin aerofoil-like slats.
for z in [-.010,0,.010]:
 vs=[center+q@Vector((x,y,z+dz)) for x,y,dz in [(-.015,.003,-.001),(.015,.003,-.001),(.015,.005,0),(-.015,.005,0),(-.015,.003,.001),(.015,.003,.001)]]
 mesh('Ventilation | internal directional vane',vs,[(0,1,2,3),(3,2,5,4)],rubber)
# Refine flat-face shading without rounding off machined recesses.
for o in c.objects:
 if o.type!='MESH':continue
 o['modelling_revision']='cockpit-v2-refined'
 if any(t in o.name for t in ['contoured casing','rounded inset surround','curved stamped tread','tapered centre pylon']):
  m=o.modifiers.new('Face-weighted manufactured normals','WEIGHTED_NORMAL');m.keep_sharp=True;m.weight=40
# Restore canopy for the saved model; render inspection views hide it temporarily.
bpy.data.objects['Canopy | original acrylic loft'].hide_render=False
crew['reference_update']='Package manual cockpit photograph reviewed for control arrangement and detail level; no package geometry or artwork imported.'
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('COCKPIT_CLOSEUP_CORRECTIONS_READY')
