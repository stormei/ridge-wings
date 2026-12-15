"""Surface and optical finishing on the newly authored v4 dashboard."""
import bpy,bmesh,math
from mathutils import Vector
Y=1.212
points=[(-.256,Y-.008,.545),(-.257,Y-.013,.575),(-.242,Y-.025,.616),(-.213,Y-.041,.656),(-.170,Y-.052,.700),(-.120,Y-.061,.746),(-.082,Y-.068,.781),(-.063,Y-.070,.790),(-.030,Y-.070,.790),(0,Y-.070,.790),(.030,Y-.070,.790),(.063,Y-.070,.790),(.082,Y-.068,.781),(.120,Y-.061,.746),(.170,Y-.052,.700),(.213,Y-.041,.656),(.242,Y-.025,.616),(.257,Y-.013,.575),(.256,Y-.008,.545)]
def curved(t):
 n=len(points);u=min(t,1)*(n-1);i=min(int(u),n-2);f=u-i
 p0,p1,p2,p3=[Vector(points[max(0,min(n-1,j))]) for j in [i-1,i,i+1,i+2]]
 t0=0;t1=t0+max((p1-p0).length**.5,.0001);t2=t1+max((p2-p1).length**.5,.0001);t3=t2+max((p3-p2).length**.5,.0001);v=t1+f*(t2-t1)
 a1=((t1-v)*p0+(v-t0)*p1)/(t1-t0);a2=((t2-v)*p1+(v-t1)*p2)/(t2-t1);a3=((t3-v)*p2+(v-t2)*p3)/(t3-t2)
 b1=((t2-v)*a1+(v-t0)*a2)/(t2-t0);b2=((t3-v)*a2+(v-t1)*a3)/(t3-t1)
 return((t2-v)*b1+(v-t1)*b2)/(t2-t1)
steps=220;seg=24;vs=[];fs=[]
for i in range(steps+1):
 t=i/steps;p=curved(t);d=(curved(min(1,t+.001))-curved(max(0,t-.001))).normalized();a=Vector((0,1,0));b=d.cross(a).normalized();r=.0105+.0025*math.sin(math.pi*t)
 for j in range(seg):
  theta=math.tau*j/seg;v=p+a*.025*math.cos(theta)+b*r*math.sin(theta);v.x*=.98;v.z-=.010;vs.append(v)
for i in range(steps):
 for j in range(seg):a=i*seg+j;b=i*seg+(j+1)%seg;fs.append((a,b,b+seg,a+seg))
hood=bpy.data.objects['V4 | flat-crown tapered padded hood'];data=bpy.data.meshes.new('V4 | smooth supported hood surface');data.from_pydata(vs,[],fs);data.update();data.materials.append(bpy.data.materials['D2C cockpit | moulded graphite composite']);hood.data=data
bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
for p in data.polygons:p.use_smooth=True
# The folded return shares the same smooth centreline.
vs=[];fs=[]
for i in range(steps+1):
 p=curved(i/steps)
 for depth in [0,1]:vs.append((p.x*(.985 if depth else 1)*.98,Y-.043 if depth else Y-.012,p.z-.022-.006*depth))
for i in range(steps):a=i*2;fs.append((a,a+1,a+3,a+2))
returned=bpy.data.objects['V4 | formed hood return'];data=bpy.data.meshes.new('V4 | smooth hood return');data.from_pydata(vs,[],fs);data.update();data.materials.append(bpy.data.materials['D2C cockpit | moulded graphite composite']);returned.data=data
for p in data.polygons:p.use_smooth=True
# Planar lens caps preserve clear lettering instead of lens-like smoothing artefacts.
for o in [bpy.data.objects['V4 | compass glazing']]:
 for p in o.data.polygons:p.use_smooth=abs(p.normal.y)<.95
# Project original weave UVs onto only our new meshes.
for o in [hood,returned]:
 uv=o.data.uv_layers.new(name='AuthoredWeaveUV');uv.active_render=True;o.data.uv_layers.active=uv
 for p in o.data.polygons:
  n=p.normal;axis=0 if abs(n.x)>max(abs(n.y),abs(n.z)) else (1 if abs(n.y)>abs(n.z) else 2)
  for i in p.loop_indices:
   v=o.data.vertices[o.data.loops[i].vertex_index].co
   if axis==0:uv.data[i].uv=(v.y*65,v.z*65)
   elif axis==1:uv.data[i].uv=(v.x*65,v.z*65)
   else:uv.data[i].uv=(v.x*65,v.y*65)
bpy.context.view_layer.update()
bpy.data.objects['Canopy | original acrylic loft'].hide_render=False
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('V4_SURFACE_FINISH_SAVED')
