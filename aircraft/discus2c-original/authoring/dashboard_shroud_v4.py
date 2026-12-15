"""A continuous rolled glareshield cover, modelled as a supported quad loft."""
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
profiles=[(.007,.001,1),(.004,.007,1),(-.012,.013,1),(-.040,.012,.99),(-.085,.004,.97),(-.130,-.010,.93),(-.160,-.028,.87)]
vs=[];fs=[];steps=220;N=len(profiles)
for i in range(steps+1):
 t=i/steps;p=curved(t);d=(curved(min(1,t+.001))-curved(max(0,t-.001))).normalized();normal=d.cross(Vector((0,1,0))).normalized()
 for dy,offset,sx in profiles:vs.append(((p.x+normal.x*offset)*.98*sx,Y+dy,p.z-.010+normal.z*offset))
for i in range(steps):
 for j in range(N-1):a=i*N+j;fs.append((a,a+1,a+N+1,a+N))
o=bpy.data.objects['V4 | flat-crown tapered padded hood'];data=bpy.data.meshes.new('V4 | supported continuous glareshield loft');data.from_pydata(vs,[],fs);data.update();data.materials.append(bpy.data.materials['D2C cockpit | moulded graphite composite']);o.data=data
bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
for p in data.polygons:p.use_smooth=True
m=o.modifiers.new('Supported surface subdivision','SUBSURF');m.levels=1;m.render_levels=1
m=o.modifiers.new('Upholstered cover thickness','SOLIDIFY');m.thickness=.003;m.offset=-1
returned=bpy.data.objects.get('V4 | formed hood return')
if returned:bpy.data.objects.remove(returned,do_unlink=True)
uv=data.uv_layers.new(name='AuthoredWeaveUV');uv.active_render=True
for p in data.polygons:
 n=p.normal;axis=0 if abs(n.x)>max(abs(n.y),abs(n.z)) else (1 if abs(n.y)>abs(n.z) else 2)
 for i in p.loop_indices:
  v=data.vertices[data.loops[i].vertex_index].co
  if axis==0:uv.data[i].uv=(v.y*65,v.z*65)
  elif axis==1:uv.data[i].uv=(v.x*65,v.z*65)
  else:uv.data[i].uv=(v.x*65,v.y*65)
o['construction']='Centripetal longitudinal curve, rolled cross-section support loops, subdivision and physical wall thickness.'
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('CONTINUOUS_V4_HOOD_SAVED')
