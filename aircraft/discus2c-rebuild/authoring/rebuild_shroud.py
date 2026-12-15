"""Fresh full-depth glare shield and fitted cockpit hardware, no source data read."""
import bpy,bmesh,math
from mathutils import Vector
s=bpy.context.scene;coll=bpy.data.collections['REBUILD | Authored aircraft'];root=bpy.data.objects['DISCUS_REBUILT'];carbon=bpy.data.materials['RB | Moulded composite'];metal=bpy.data.materials['RB | Machined alloy'];black=bpy.data.materials['RB | Satin black'];ink=bpy.data.materials['RB | Pale engraving'];rubber=bpy.data.materials['RB | Rubber']
def mesh(name,v,f,m):
 d=bpy.data.meshes.new(name);d.from_pydata(v,[],f);d.update();bm=bmesh.new();bm.from_mesh(d);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(d);bm.free();o=bpy.data.objects.new('RB | '+name,d);coll.objects.link(o);o.parent=root;d.materials.append(m)
 for p in d.polygons:p.use_smooth=True
 return o
def interp(tab,t):
 if t<=tab[0][0]:return tab[0][1:]
 if t>=tab[-1][0]:return tab[-1][1:]
 i=next(i for i in range(len(tab)-1) if tab[i][0]<=t<=tab[i+1][0]);a,b=tab[i],tab[i+1];u=(t-a[0])/(b[0]-a[0]);result=[]
 for k in range(1,len(a)):
  lo=tab[max(0,i-1)];hi=tab[min(len(tab)-1,i+2)];ma=(b[k]-lo[k])/(b[0]-lo[0]);mb=(hi[k]-a[k])/(hi[0]-a[0]);h=b[0]-a[0];result.append((2*u**3-3*u*u+1)*a[k]+(u**3-2*u*u+u)*h*ma+(-2*u**3+3*u*u)*b[k]+(u**3-u*u)*h*mb)
 return result
# Cross-section is hand-designed; no source cross-section sampling.
section=[(0,1),(.22,1),(.35,.94),(.55,.70),(.76,.39),(.91,.14),(1,0)]
stations=[(-1.525,.135,-.045,.066),(-1.49,.166,-.055,.098),(-1.36,.224,-.080,.151),(-1.17,.266,-.105,.181),(-1.015,.279,-.121,.195),(-.91,.279,-.121,.195),(-.845,.279,-.121,.193),(-.830,.276,-.120,.188),(-.826,.272,-.120,.181)]
v=[];f=[];rows=110;N=80
for i in range(rows+1):
 y=-1.525+.699*i/rows;w,base,top=interp(stations,y)
 for j in range(N+1):t=2*j/N-1;shape=interp(section,abs(t))[0];v.append((w*t,y,base+(top-base)*shape))
for i in range(rows):
 for j in range(N):a=i*(N+1)+j;f.append((a,a+N+1,a+N+2,a+1))
o=mesh('Full-depth moulded glare shield',v,f,carbon);m=o.modifiers.new('Composite shroud wall','SOLIDIFY');m.thickness=.004;m=o.modifiers.new('Continuous edge softness','BEVEL');m.width=.0015;m.segments=3
# Lower side returns join the shield to the forward cockpit shell.
for side in [-1,1]:
 v=[];f=[]
 for i in range(70):
  y=-1.50+.57*i/69;w,base,top=interp(stations,y)
  for t in [0,.2,.8,1]:v.append((side*(w+.003*math.sin(math.pi*t)),y,base-.035*t))
 for i in range(69):
  for j in range(3):a=i*4+j;f.append((a,a+4,a+5,a+1))
 o=mesh('Glare shield formed side return',v,f,carbon);m=o.modifiers.new('Return wall','SOLIDIFY');m.thickness=.003
# Perforated ventilation grille atop the shield; narrow original-designed slot details.
for j in range(13):
 x=-.065+.13*j/12;y=-1.36;z=.151+.0008
 v=[(x-.001,y-.018,z),(x+.001,y-.018,z),(x+.001,y+.018,z+.004),(x-.001,y+.018,z+.004)];o=mesh('Demister slot',v,[(0,1,2,3)],black)
# Canopy compass is attached to a small roof saddle, rather than a floating pole.
# New sculpted rounded housing generated from capsule-like rings.
outline=[];w=.073;h=.082;r=.010
for cx,cz,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
 for j in range(11):a=math.radians(start+90*j/10);outline.append((cx+r*math.cos(a),cz+r*math.sin(a)))
v=[];f=[];N=len(outline)
for y,k in [(-1.316,.65),(-1.31,.88),(-1.30,1),(-1.258,1),(-1.254,.92)]:
 for x,z in outline:v.append((x*k,y,.186+z*k))
for i in range(4):
 for j in range(N):a=i*N+j;b=i*N+(j+1)%N;f.append((a,b,b+N,a+N))
f.extend([tuple(reversed(range(N))),tuple(4*N+j for j in range(N))]);o=mesh('Compass roof binnacle',v,f,black)
for p in o.data.polygons:
 if abs(p.normal.y)>.95:p.use_smooth=False
# Independently drawn heading window on rear face.
v=[(-.025,-1.252,.180),(.025,-1.252,.180),(.025,-1.252,.207),(-.025,-1.252,.207)];mesh('Compass display',v,[(0,1,2,3)],black)
d=bpy.data.curves.new('Compass heading','FONT');d.body='240';d.align_x='CENTER';d.align_y='CENTER';d.size=.009;d.extrude=.00001;o=bpy.data.objects.new('RB | Compass heading',d);coll.objects.link(o);o.parent=root;o.location=(0,-1.250,.195);o.rotation_euler=(math.pi/2,0,math.pi);d.materials.append(ink)
# Roof saddle bridges only a few millimetres to the independently modelled canopy.
v=[(-.026,-1.307,.227),(.026,-1.307,.227),(.026,-1.27,.227),(-.026,-1.27,.227),(-.026,-1.307,.238),(.026,-1.307,.238),(.026,-1.27,.238),(-.026,-1.27,.238)];mesh('Compass mounting saddle',v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],rubber)
# In-scene semantic groups make review and future editing practical.
for o in coll.objects:
 o['authorship']='Authored geometry/graphics; reference-guided placement and proportions'
bpy.context.view_layer.update()
# Only the authored scene is retained. Purge all unreferenced imported datablocks.
bpy.data.orphans_purge(do_recursive=True)
assert not any(o.name.startswith('REF_GF') for o in bpy.data.objects)
assert not any(i.source=='FILE' for i in bpy.data.images)
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
print('COMPLETE_FRESH_REBUILD_SAVED',len(coll.objects))
