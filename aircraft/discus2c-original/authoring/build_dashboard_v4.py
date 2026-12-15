"""Reference-guided dashboard v4, authored through Blender MCP.
Component centres/sizes guide the arrangement; no reference vertices, faces, UVs,
textures, animation or code are reused. Instrument artwork is independently drawn.
"""
import bpy,bmesh,math
from mathutils import Vector,Matrix
scene=bpy.data.scenes['Discus-2c | Independent build'];bpy.context.window.scene=scene;scene.frame_set(1)
root=bpy.data.objects['DISCUS2C_ORIGINAL'];crew=bpy.data.objects['D2C_COCKPIT_MODELLED'];v3=bpy.data.objects['D2C_COCKPIT_V3_INSTRUMENTS'];bpy.context.view_layer.update()
# Retain our v3 controls/pouches and archive only our earlier dashboard.
keep=('V3 | vertical ergonomic airbrake grip','V3 | Right tailored side pouch','V3 | Left tailored side pouch','V3 | pouch bound opening','V3 | formed stick-clearance binding')
for o in list(v3.children_recursive):
 if o.name.startswith(keep):
  world=o.matrix_world.copy();o.parent=crew;o.matrix_world=world
  for c in list(o.users_collection):c.objects.unlink(o)
  bpy.data.collections['D2C | Modelled cockpit'].objects.link(o)
old=list(v3.children_recursive)
# Our own previous vector map artwork is reused; nothing comes from the reference asset.
map_sources=[o for o in old if o.name.startswith(('V3 | original terrain display artwork','V3 | terrain contour','V3 | original task route','V3 | airspace boundary','V3 | navigation aircraft symbol'))]
archive=bpy.data.collections.new('D2C | Archived v3 dashboard');scene.collection.children.link(archive)
world=v3.matrix_world.copy();v3.parent=None;v3.matrix_world=world
for o in [v3]+old:
 for c in list(o.users_collection):c.objects.unlink(o)
 archive.objects.link(o)
archive.hide_render=True;archive.hide_viewport=True
coll=bpy.data.collections.new('D2C | Reference-guided dashboard v4');scene.collection.children.link(coll)
assembly=bpy.data.objects.new('D2C_DASHBOARD_V4_AUTHORED',None);coll.objects.link(assembly);assembly.parent=crew
assembly['authorship']='New mesh construction and instrument graphics; centres and overall sizes guided by the imported reference.'
assembly['no_asset_reuse']='No reference topology, vertex/UV buffers, images, animations or code transferred.'
black=bpy.data.materials['V3 | satin instrument panel'];face=bpy.data.materials['V3 | dial background'];metal=bpy.data.materials['V3 | satin alloy'];ink=bpy.data.materials['V3 | instrument lettering'];cyan=bpy.data.materials['V3 | display cyan'];screen=bpy.data.materials['V3 | display dark glass'];red=bpy.data.materials['D2C cockpit | red latch'];yellow=bpy.data.materials['V3 | task yellow'];glass=bpy.data.materials['D2C cockpit | instrument glass'];carbon=bpy.data.materials['D2C cockpit | moulded graphite composite'];rubber=bpy.data.materials['D2C cockpit | grip rubber']
green=bpy.data.materials.new('V4 | speed operating arc');green.use_nodes=True;n=next(n for n in green.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(.10,.38,.16,1);n.inputs['Roughness'].default_value=.7
Y=1.212

def mesh(name,vs,fs,mat,parent=assembly):
 d=bpy.data.meshes.new(name);d.from_pydata(vs,[],fs);d.update();o=bpy.data.objects.new(name,d);coll.objects.link(o);o.parent=parent
 if mat:d.materials.append(mat)
 for p in d.polygons:p.use_smooth=True
 return o

def normals(o):
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free();o.data.update()

def bevel(o,r=.0007):
 m=o.modifiers.new('Manufactured edge fillet','BEVEL');m.width=r;m.segments=3

def catmull(points,t,closed=False):
 n=len(points);u=t*(n if closed else n-1);i=min(int(u),n-1);f=u-i
 if closed:p0,p1,p2,p3=[Vector(points[j%n]) for j in [i-1,i,i+1,i+2]]
 else:p0,p1,p2,p3=[Vector(points[max(0,min(n-1,j))]) for j in [i-1,i,i+1,i+2]]
 return .5*(2*p1+(-p0+p2)*f+(2*p0-5*p1+4*p2-p3)*f*f+(-p0+3*p1-3*p2+p3)*f*f*f)

def rounded(w,h,r,n=10):
 pts=[]
 for x,z,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
  for j in range(n+1):a=math.radians(start+90*j/n);pts.append((x+r*math.cos(a),0,z+r*math.sin(a)))
 def angle(p):return math.atan2(p[2],p[0])
 return sorted(pts,key=angle)

def extrude(name,outline,ya,yb,mat,cx=0,cz=0):
 n=len(outline);v=[(p[0]+cx,y,p[2]+cz) for y in [ya,yb] for p in outline];f=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)];o=mesh(name,v,f,mat);normals(o);return o

def cut(o,cutter):
 bpy.context.view_layer.objects.active=o;m=o.modifiers.new('Instrument recess','BOOLEAN');m.operation='DIFFERENCE';m.solver='EXACT';m.object=cutter;bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(cutter,do_unlink=True)

def circle(r,n=64):return [(r*math.sin(math.tau*i/n),0,r*math.cos(math.tau*i/n)) for i in range(n)]

def lathe(name,center,profile,mat,n=64):
 x,y,z=center;v=[];f=[]
 for depth,r in profile:
  for i in range(n):a=math.tau*i/n;v.append((x+r*math.sin(a),y+depth,z+r*math.cos(a)))
 for j in range(len(profile)-1):
  for i in range(n):a=j*n+i;b=j*n+(i+1)%n;f.append((a,b,b+n,a+n))
 o=mesh(name,v,f,mat);normals(o)
 for p in o.data.polygons:p.use_smooth=abs(p.normal.y)<.95
 return o

def line(name,points,r,mat,parent=assembly):
 d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=2;d.resolution_u=6;sp=d.splines.new('POLY');sp.points.add(len(points)-1)
 for p,v in zip(sp.points,points):p.co=(*v,1)
 o=bpy.data.objects.new(name,d);coll.objects.link(o);o.parent=parent;d.materials.append(mat);return o

def text(name,body,x,y,z,size=.007,mat=ink):
 d=bpy.data.curves.new(name,'FONT');d.body=body;d.size=size;d.align_x='CENTER';d.align_y='CENTER';d.extrude=.00002;o=bpy.data.objects.new(name,d);coll.objects.link(o);o.parent=assembly;o.location=(x,y,z);o.rotation_euler=(math.pi/2,0,math.pi);d.materials.append(mat);return o
# A newly constructed, flatter shouldered outline and integral central drop.
control=[(-.244,0,.554),(-.243,0,.593),(-.223,0,.628),(-.171,0,.681),(-.112,0,.735),(-.079,0,.763),(-.064,0,.773),(.064,0,.773),(.079,0,.763),(.112,0,.735),(.171,0,.681),(.223,0,.628),(.243,0,.593),(.244,0,.554),(.183,0,.551),(.137,0,.557),(.111,0,.551),(.083,0,.527),(.058,0,.494),(.038,0,.466),(-.038,0,.466),(-.058,0,.494),(-.083,0,.527),(-.111,0,.551),(-.137,0,.557),(-.183,0,.551)]
outline=[catmull(control,i/208,True) for i in range(208)];rings=[(Y-.155,.85),(Y-.148,.92),(Y-.135,.98),(Y-.008,1),(Y-.003,1),(Y,.996)]
v=[];f=[];N=len(outline)
for y,k in rings:
 for p in outline:v.append((p.x*k,y,.63+(p.z-.63)*k))
for j in range(len(rings)-1):
 for i in range(N):a=j*N+i;b=j*N+(i+1)%N;f.append((a,b,b+N,a+N))
f.extend([tuple(reversed(range(N))),tuple((len(rings)-1)*N+i for i in range(N))]);panel=mesh('V4 | continuous dashboard and centre drop',v,f,black);normals(panel)
# Reference-guided metric layout, fitted with freshly generated instrument bodies.
units=[('Airspeed',.0009,.7288,.0340),('Analogue vario',.0821,.7144,.0335),('Digital vario',-.0803,.7140,.0291),('Radio',.0841,.6327,.0341),('Altimeter',-.0806,.6341,.0337),('Multifunction',.1625,.6330,.0333),('Transponder',0,.533,.0295)]
for name,x,z,r in units:
 if name!='Transponder':cut(panel,extrude('TEMP | instrument opening',circle(r*.89),Y-.17,Y+.025,None,x,z))
cut(panel,extrude('TEMP | transponder opening',rounded(.059,.047,.008),Y-.17,Y+.025,None,0,.526))
cut(panel,extrude('TEMP | portrait map opening',rounded(.079,.116,.004),Y-.17,Y+.025,None,0,.6236))
cut(panel,extrude('TEMP | temperature slot',rounded(.014,.058,.002),Y-.17,Y+.025,None,-.1518,.6348))
bevel(panel,.0005)
for p in panel.data.polygons:
 if abs(p.normal.y)>.97:p.use_smooth=False
# Padded hood has a flat crown, tapered diagonal sides and a deeper folded return.
path=[(-.256,Y-.008,.545),(-.257,Y-.013,.575),(-.242,Y-.025,.616),(-.213,Y-.041,.656),(-.170,Y-.052,.700),(-.120,Y-.061,.746),(-.082,Y-.068,.781),(-.063,Y-.070,.790),(.063,Y-.070,.790),(.082,Y-.068,.781),(.120,Y-.061,.746),(.170,Y-.052,.700),(.213,Y-.041,.656),(.242,Y-.025,.616),(.257,Y-.013,.575),(.256,Y-.008,.545)]
v=[];f=[];steps=180;seg=20
for i in range(steps+1):
 t=i/steps;p=catmull(path,t);tangent=(catmull(path,min(1,t+.001))-catmull(path,max(0,t-.001))).normalized();a=Vector((0,1,0));b=tangent.cross(a).normalized();r=.0105+.0025*math.sin(math.pi*t)
 for j in range(seg):theta=math.tau*j/seg;v.append(p+a*.025*math.cos(theta)+b*r*math.sin(theta))
for i in range(steps):
 for j in range(seg):a=i*seg+j;b=i*seg+(j+1)%seg;f.append((a,b,b+seg,a+seg))
hood=mesh('V4 | flat-crown tapered padded hood',v,f,carbon);normals(hood)
# Shaped return band bridges the face to the padded lip, maintaining a continuous shell.
v=[];f=[]
for i in range(steps+1):
 t=i/steps;p=catmull(path,t)
 for depth in [0,1]:v.append((p.x*(.985 if depth else 1),Y-.043 if depth else Y-.012,p.z-.012-.006*depth))
for i in range(steps):a=i*2;f.append((a,a+1,a+3,a+2))
return_band=mesh('V4 | formed hood return',v,f,carbon);wall=return_band.modifiers.new('Return wall','SOLIDIFY');wall.thickness=.002

def screw(name,x,z,r=.0014,y=Y+.004):
 lathe(name,(x,y,z),[(-.001,r*.7),(0,r),(.0005,r),(.0008,r*.82),(.0008,0)],metal,24)
 line(name+' slot',[(x-r*.6,y+.0009,z),(x+r*.6,y+.0009,z)],.00018,face)

def base(name,x,z,r):
 lathe('V4 | '+name+' machined bezel',(x,Y,z),[(-.024,r*.86),(-.002,r*.86),(0,r),(.0015,r),(.0028,r*.96),(.0035,r*.88),(.001,r*.86),(-.024,r*.86)],black)
 lathe('V4 | '+name+' closed housing',(x,Y,z),[(-.105,0),(-.104,r*.72),(-.10,r*.84),(-.002,r*.84),(-.002,0)],black)
 lathe('V4 | '+name+' dial',(x,Y,z),[(.001,0),(.001,r*.865),(.0013,r*.865),(.0013,0)],face)
 for a in [45,135,225,315]:
  angle=math.radians(a);screw('V4 | '+name+' fixing',x+r*.947*math.sin(angle),z+r*.947*math.cos(angle),r*.037)

def arc(name,x,z,r,start,end,mat,width=.0007):
 points=[]
 for i in range(65):a=math.radians(start+(end-start)*i/64);points.append((x-r*math.sin(a),Y+.0018,z+r*math.cos(a)))
 line(name,points,width,mat)

def needle(name,x,z,r,angle,width=.0006,mat=ink):
 a=math.radians(angle);d=Vector((-math.sin(a),0,math.cos(a)));t=Vector((-math.cos(a),0,-math.sin(a)));p=Vector((x,Y+.0028,z));v=[p-d*r*.18-t*width,p+d*r*.76,p-d*r*.18+t*width];o=mesh(name,v,[(0,1,2)],mat)
 m=o.modifiers.new('Needle thickness','SOLIDIFY');m.thickness=.0003

def dial(name,x,z,r,lo,hi,value,unit):
 base(name,x,z,r);v=[];f=[]
 for i in range(61):
  a=math.radians(-135+270*i/60);d=Vector((-math.sin(a),0,math.cos(a)));t=Vector((-math.cos(a),0,-math.sin(a)));p=Vector((x,Y+.0017,z));n=len(v);inside=r*(.65 if i%5==0 else .76);w=.00035 if i%5==0 else .00014;v.extend([p+d*inside-t*w,p+d*r*.83-t*w,p+d*r*.83+t*w,p+d*inside+t*w]);f.append((n,n+1,n+2,n+3))
 mesh('V4 | '+name+' authored scale',v,f,ink)
 for i in range(0,61,10):
  a=math.radians(-135+270*i/60);val=lo+(hi-lo)*i/60;label=str(round(val))
  text('V4 | '+name+' numeral',label,x-math.sin(a)*r*.52,Y+.002,z+math.cos(a)*r*.52,r*.155)
 needle('V4 | '+name+' pointer',x,z,r,-135+270*(value-lo)/(hi-lo),r*.022)
 lathe('V4 | '+name+' spindle',(x,Y+.0028,z),[(0,r*.055),(.001,r*.055),(.0012,0)],metal,24)
 text('V4 | '+name+' units',unit,x,Y+.0022,z-r*.31,r*.14)
 lathe('V4 | '+name+' lens',(x,Y+.004,z),[(0,0),(0,r*.87),(.00055,r*.87),(.00055,0)],glass)
# Centre airspeed with operating colour bands, left analogue variometer, right altimeter.
dial('Airspeed',.0009,.7288,.0340,0,300,82,'km/h')
arc('V4 | airspeed normal arc',.0009,.7288,.034*.79,-63,45,green,.00060)
arc('V4 | airspeed caution arc',.0009,.7288,.034*.79,45,117,yellow,.00060)
arc('V4 | airspeed limit',.0009,.7288,.034*.79,117,120,red,.00072)
dial('Analogue vario',.0821,.7144,.0335,-5,5,1.8,'m/s')
dial('Altimeter',-.0806,.6341,.0337,0,10,1.24,'1000 m')
needle('V4 | altimeter secondary hand',-.0806,.6341,.023,-135+270*.24,.00040)
# Barometric subscale recessed into the independently drawn altimeter face.
extrude('V4 | altimeter pressure window',rounded(.018,.005,.001),Y+.002,Y+.0025,black,-.0806,.6215)
text('V4 | altimeter pressure','1013',-.0806,Y+.0028,.6215,.0032)
print('V4_PANEL_AND_ANALOGUE_UNITS_READY')
# Round digital variometer, LCD clipped into a round body and side-mounted controls.
base('Digital vario',-.0803,.7140,.0291)
lcd=bpy.data.materials.new('V4 | pale LCD');lcd.use_nodes=True;n=next(n for n in lcd.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(.13,.19,.18,1);n.inputs['Roughness'].default_value=.55
# Circular screen boundary clipped to its rectangular usable area.
poly=[Vector((-.0803+.0265*math.sin(math.tau*i/128),Y+.0018,.7140+.0265*math.cos(math.tau*i/128))) for i in range(128)]
for axis,bound,less in [(0,-.0548,True),(0,-.0938,False),(2,.739,True),(2,.689,False)]:
 result=[]
 for a,b in zip(poly,poly[1:]+poly[:1]):
  inside_a=a[axis]<=bound if less else a[axis]>=bound;inside_b=b[axis]<=bound if less else b[axis]>=bound
  if inside_a:result.append(a)
  if inside_a!=inside_b:
   t=(bound-a[axis])/(b[axis]-a[axis]);result.append(a+(b-a)*t)
 poly=result
mesh('V4 | clipped digital variometer LCD',poly,[tuple(range(len(poly)))],lcd)
text('V4 | variometer rate','+1.8',-.0743,Y+.0022,.7180,.009)
text('V4 | variometer units','m/s',-.0743,Y+.0022,.7060,.0035)
text('V4 | variometer MC','MC 1.5',-.0743,Y+.0022,.6960,.003)
for z in [.7399,.6885]:lathe('V4 | variometer side encoder',(-.1058,Y+.003,z),[(0,.0035),(.008,.0045),(.010,.0041),(.010,0)],black,32)
for z in [.7017,.7139,.7264]:
 button=extrude('V4 | variometer side key',rounded(.0044,.0078,.001),Y+.001,Y+.0025,black,-.1006,z);bevel(button,.0003)
# Knob fluting is separately modelled along the two turned encoder walls.
for z in [.7399,.6885]:
 for i in range(18):a=math.tau*i/18;x=-.1058+.00455*math.cos(a);zz=z+.00455*math.sin(a);line('V4 | encoder grip flute',[(x,Y+.004,zz),(x,Y+.010,zz)],.00020,rubber)
# Round radio, with the split frequency display, upper swap key and three bottom controls.
base('Round radio',.0841,.6327,.0341)
radio=extrude('V4 | radio LCD surround',rounded(.046,.024,.003),Y+.0015,Y+.0026,metal,.0841,.6394);bevel(radio,.0003)
extrude('V4 | radio LCD',rounded(.0391,.0199,.0016),Y+.0026,Y+.0030,lcd,.0841,.6394)
text('V4 | radio active frequency','118.500',.0841,Y+.0033,.6423,.0052,face)
text('V4 | radio standby frequency','122.800',.0841,Y+.0033,.6356,.0035,face)
for x,r in [(.0649,.0060),(.0797,.0060),(.1001,.0074)]:
 lathe('V4 | round radio encoder',(x,Y+.002,.6145),[(0,r*.84),(.005,r),(.009,r),(.010,r*.87),(.010,0)],black,40)
 for i in range(20):a=math.tau*i/20;xx=x+r*math.cos(a);zz=.6145+r*math.sin(a);line('V4 | radio encoder flute',[(xx,Y+.006,zz),(xx,Y+.011,zz)],.00025,rubber)
for x in [.0570,.1114]:
 key=extrude('V4 | radio side push key',rounded(.0078,.0128,.002),Y+.002,Y+.005,black,x,.6339);bevel(key,.00035)
swap=extrude('V4 | radio swap key',rounded(.0225,.0078,.0018),Y+.002,Y+.005,black,.0844,.6581);bevel(swap,.0003)
text('V4 | radio swap symbol','<>',.0844,Y+.0053,.6581,.0032)
text('V4 | radio small legend','COM',.0841,Y+.002,.6030,.0028)
# Far-left round multifunction instrument, independently drawn face content.
base('Left multifunction',.1625,.6330,.0333)
extrude('V4 | multifunction upper LCD',rounded(.039,.020,.004),Y+.0014,Y+.0024,lcd,.1625,.6345)
text('V4 | multifunction heading','240',.1625,Y+.0028,.637,.0068,face)
text('V4 | multifunction timer','00:16',.1625,Y+.0028,.6295,.0035,face)
for x,z,r in [(.144,.654,.0028),(.1625,.657,.0038),(.181,.654,.0028)]:lathe('V4 | multifunction upper control',(x,Y+.002,z),[(0,r),(.003,r),(.004,0)],black,24)
extrude('V4 | multifunction lower bar',rounded(.034,.006,.002),Y+.001,Y+.0024,black,.1625,.610)
# Portrait map case: correctly sized aperture, four encoders and eight small keys.
nav=extrude('V4 | portrait navigator sculpted frame',rounded(.0898,.1286,.005),Y-.035,Y+.004,black,.0001,.6236)
cut(nav,extrude('TEMP | LCD aperture',rounded(.0746,.1063,.0025),Y-.01,Y+.015,None,.0001,.6236));bevel(nav,.00045)
extrude('V4 | portrait screen back',rounded(.0745,.1062,.0025),Y+.0005,Y+.001,screen,.0001,.6236)
# Reuse only our own v3 terrain/route vector artwork under a new viewport transform.
sx=.0746/.070;sz=.1063/.104;transform=Matrix(((sx,0,0,0),(0,1,0,Y+.0014-(1.096+.0024)),(0,0,sz,.6236-sz*.633),(0,0,0,1)))
for old in map_sources:
 new=old.copy();new.data=old.data.copy();new.name=old.name.replace('V3 |','V4 |');coll.objects.link(new);new.parent=assembly;new.matrix_world=transform@old.matrix_world;new['source']='Reused author-created v3 vector artwork; not reference data.'
text('V4 | map own top data','WP12  18 km',0,Y+.0030,.6685,.0034)
text('V4 | map own lower data','1240 m   82 km/h',0,Y+.0030,.5780,.0030)
for z in [.6824,.5648]:
 for x in [.0213,.0073,-.0066,-.0206]:
  key=extrude('V4 | map bezel push key',rounded(.0094,.0038,.0011),Y+.0035,Y+.0050,black,x,z);bevel(key,.00025)
for z in [.6824,.5648]:
 for x in [.0335,-.0334]:
  lathe('V4 | map corner encoder',(x,Y+.002,z),[(0,.0031),(.007,.00365),(.009,.0034),(.009,0)],black,32)
# Small side card slot is modelled into the casing rather than painted on.
slot=extrude('V4 | navigator card slot',rounded(.0014,.023,.0005),Y+.004,Y+.0046,face,-.042,.6236)
# Rectangular/rounded transponder immediately below the navigator.
trans=extrude('V4 | shaped transponder face',rounded(.067,.054,.011),Y-.012,Y+.005,black,0,.526);bevel(trans,.0005)
extrude('V4 | transponder LCD surround',rounded(.047,.024,.003),Y+.005,Y+.006,metal,0,.5328)
extrude('V4 | transponder display',rounded(.0419,.0183,.002),Y+.006,Y+.0065,lcd,0,.5328)
text('V4 | transponder code','7000',0,Y+.007,.5328,.0065,face)
for x,z,r in [(.021,.514,.0032),(0,.511,.004),(-.021,.512,.0058)]:lathe('V4 | transponder control',(x,Y+.005,z),[(0,r*.85),(.004,r),(.007,r*.9),(.007,0)],black,32)
text('V4 | transponder small legend','XPDR',.014,Y+.006,.5025,.0027)
# Narrow vertical temperature instrument to the right of the altimeter.
strip=extrude('V4 | temperature strip frame',rounded(.0214,.0642,.0028),Y-.003,Y+.003,black,-.1518,.6348);bevel(strip,.0004)
extrude('V4 | temperature scale backing',rounded(.0111,.056,.001),Y+.003,Y+.0034,lcd,-.1518,.6348)
line('V4 | temperature capillary',[(-.1518,Y+.0036,.612),(-.1518,Y+.0036,.647)],.00050,red)
for i in range(9):
 z=.610+.006*i;line('V4 | temperature graduation',[(-.150,Y+.0037,z),(-.1475,Y+.0037,z)],.00014,face)
text('V4 | temperature units','C',-.1518,Y+.0038,.660,.0027,face)
# Four lower breakers and their engraved legends, plus an auxiliary upper breaker.
for x,label in [(.0279,'COM'),(.0093,'NAV'),(-.0093,'VSI'),(-.0279,'AUX')]:
 lathe('V4 | breaker collar',(x,Y+.001,.4852),[(-.002,.0062),(0,.0075),(.001,.0075),(.002,.005),(.001,.0045)],black,40)
 lathe('V4 | breaker push head',(x,Y+.002,.4852),[(0,.0040),(.004,.0040),(.005,.0037),(.005,0)],metal,32)
 text('V4 | breaker legend',label,x,Y+.002,.4743,.0028)
lathe('V4 | upper auxiliary breaker',(-.111,Y+.002,.759),[(0,.004),(.003,.004),(.004,0)],black,32)
# Reference-positioned toggles and a dimmer, with new turned hardware.
for x,z in [(.153,.679),(.128,.679),(-.145,.679)]:
 lathe('V4 | switch boot',(x,Y+.002,z),[(0,.0040),(.002,.0040),(.004,.0023),(.005,0)],rubber,32)
 line('V4 | switch lever',[(x,Y+.004,z),(x,Y+.011,z-.0045)],.0012,metal)
lathe('V4 | panel dimmer',(-.057,Y+.002,.760),[(0,.008),(.004,.009),(.008,.0085),(.008,0)],black,40)
for x,z in [(.054,.742),(-.054,.742),(.054,.669),(-.054,.669),(.127,.660),(-.128,.660),(.198,.641),(-.191,.641)]:screw('V4 | panel attachment screw',x,z,.0014)
text('V4 | aircraft identifier','D2C-01',.064,Y+.002,.760,.0055)
text('V4 | aircraft type','Discus-2c',-.107,Y+.002,.7457,.0030)
print('V4_COMPACT_INSTRUMENT_LAYOUT_CREATED')
# Narrow lower support and red guarded master switch, below the breaker row.
outline=rounded(.079,.079,.010,12);v=[];f=[];N=len(outline)
for y,k in [(Y-.145,.70),(Y-.135,.88),(Y-.011,1),(Y-.005,1)]:
 for p in outline:v.append((p[0]*k,y,.445+p[2]*k))
for j in range(3):
 for i in range(N):a=j*N+i;b=j*N+(i+1)%N;f.append((a,b,b+N,a+N))
f.extend([tuple(reversed(range(N))),tuple(3*N+i for i in range(N))]);support=mesh('V4 | lower folded equipment support',v,f,black);normals(support);bevel(support,.001)
lathe('V4 | master switch collar',(-.023,Y+.004,.4234),[(0,.006),(.002,.006),(.003,.0045),(.003,0)],metal,32)
line('V4 | master switch lever',[(-.023,Y+.006,.4234),(-.023,Y+.018,.429)],.0021,black)
guard=extrude('V4 | formed red master-switch guard',rounded(.0194,.044,.0035),Y+.006,Y+.010,red,-.023,.4375)
cut(guard,extrude('TEMP | guard opening',rounded(.011,.029,.002),Y+.003,Y+.014,None,-.023,.435));bevel(guard,.0007)
line('V4 | master-guard hinge',[(-.034,Y+.008,.460),(-.012,Y+.008,.460)],.0024,metal)
text('V4 | master-switch label','MASTER',-.023,Y+.011,.4518,.0023)
# Traffic repeater centred above the panel, on a formed sheet-metal bracket.
traffic_y=1.3314;traffic_z=.8141
traffic=extrude('V4 | dashboard traffic repeater',rounded(.0613,.0339,.004),traffic_y-.0207,traffic_y,black,0,.8141);bevel(traffic,.0007)
extrude('V4 | traffic repeater display',rounded(.052,.025,.0025),traffic_y+.0003,traffic_y+.0007,screen,0,.8141)
for i in range(12):
 a=math.tau*i/12;lathe('V4 | traffic indicator',(math.sin(a)*.0105,traffic_y+.001,.8141+math.cos(a)*.0105),[(0,.0010),(.0002,.0010),(.0003,0)],cyan,12)
text('V4 | traffic status','OK',0,traffic_y+.0011,.8141,.0033)
for x in [-.021,.021]:lathe('V4 | traffic mount screw',(x,traffic_y+.001,.804),[(0,.0013),(.0005,.0013),(.0007,0)],metal,20)
points=[(0,Y+.004,.777),(0,Y+.030,.778),(0,traffic_y-.045,.789),(0,traffic_y-.020,.799)];v=[];f=[]
for p in points:v.extend([Vector(p)+Vector((-.012,0,0)),Vector(p)+Vector((.012,0,0))])
for i in range(len(points)-1):a=i*2;f.append((a,a+1,a+3,a+2))
bracket=mesh('V4 | traffic repeater folded bracket',v,f,metal);wall=bracket.modifiers.new('Folded bracket thickness','SOLIDIFY');wall.thickness=.0018;bevel(bracket,.0004)
# Separate compass binnacle mounted to our own canopy, ahead of the dashboard.
compass_parts=[];cy=.9005;cz=.7890;outline=rounded(.0736,.0927,.012,12);v=[];f=[];N=len(outline)
for y,k in [(.834,.72),(.838,.9),(.847,1),(.895,1),(.9005,.97)]:
 for p in outline:v.append((p[0]*k,y,cz+p[2]*k))
for j in range(4):
 for i in range(N):a=j*N+i;b=j*N+(i+1)%N;f.append((a,b,b+N,a+N))
f.extend([tuple(reversed(range(N))),tuple(4*N+i for i in range(N))]);compass=mesh('V4 | windshield-mounted compass binnacle',v,f,black);normals(compass)
cut(compass,extrude('TEMP | compass sight window',rounded(.043,.031,.012),.830,.910,None,0,.7995));bevel(compass,.001);compass_parts.append(compass)
card=extrude('V4 | compass card',rounded(.044,.032,.012),.896,.897,face,0,.7995);compass_parts.append(card)
compass_parts.append(text('V4 | compass heading','240',0,.898,.798,.009))
compass_parts.append(text('V4 | compass cardinal','SW',0,.898,.809,.0033))
lens=extrude('V4 | compass glazing',rounded(.043,.031,.012),.9006,.9012,glass,0,.7995);compass_parts.append(lens)
# Small mount pad conforms to the roof of the authored canopy.
from mathutils.bvhtree import BVHTree
canopy=bpy.data.objects['Canopy | original acrylic loft'];tree=BVHTree.FromObject(canopy,bpy.context.evaluated_depsgraph_get());inverse=canopy.matrix_world.inverted();up=(inverse.to_3x3()@Vector((0,0,1))).normalized();v=[];f=[];outline=rounded(.048,.043,.007,10);tops=[]
for p in outline:
 x=p[0];y=.870+p[2];point,normal,index,distance=tree.ray_cast(inverse@Vector((x,y,.84)),up)
 roof=(canopy.matrix_world@point).z if point is not None else .895;tops.append((x,y,roof-.002))
for d in [0,.004]:
 for x,y,z in tops:v.append((x,y,z-d))
N=len(tops);f.extend([tuple(reversed(range(N))),tuple(range(N,2*N))]);f.extend((i,(i+1)%N,N+(i+1)%N,N+i) for i in range(N));pad=mesh('V4 | canopy-conforming compass mount',v,f,black);normals(pad);compass_parts.append(pad)
height=sum(p[2] for p in tops)/N
post=line('V4 | compass mount stem',[(0,.870,height-.005),(0,.870,.835)],.004,metal);compass_parts.append(post)
# Own canopy motion also carries its independent compass fixture.
canopy_hinge=bpy.data.objects['Canopy hinge'];bpy.context.view_layer.update()
for o in compass_parts:
 world=o.matrix_world.copy();o.parent=canopy_hinge;o.matrix_world=world
# UVs are generated only from these authored meshes, using the existing original weave maps.
weave_materials={carbon,bpy.data.materials['D2C cockpit | fine mottled interior'],bpy.data.materials['V3 | original carbon aramid weave']}
for o in coll.objects:
 if o.type!='MESH' or not any(m in weave_materials for m in o.data.materials):continue
 uv=o.data.uv_layers.new(name='AuthoredWeaveUV');uv.active_render=True;o.data.uv_layers.active=uv
 for face_poly in o.data.polygons:
  if o.data.materials[face_poly.material_index] not in weave_materials:continue
  n=o.matrix_world.to_3x3()@face_poly.normal;axis=0 if abs(n.x)>max(abs(n.y),abs(n.z)) else (1 if abs(n.y)>abs(n.z) else 2)
  for index in face_poly.loop_indices:
   point=o.matrix_world@o.data.vertices[o.data.loops[index].vertex_index].co
   if axis==0:uv.data[index].uv=(point.y*65,point.z*65)
   elif axis==1:uv.data[index].uv=(point.x*65,point.z*65)
   else:uv.data[index].uv=(point.x*65,point.y*65)
# Renderable hardware uses clean planar cap normals and continuous shaped walls.
for o in coll.objects:
 o['modelling_revision']='reference-guided-dashboard-v4'
 if o.type=='MESH' and any(k in o.name for k in ['continuous dashboard','shaped transponder','portrait navigator','lower folded','windshield-mounted']):
  for p in o.data.polygons:
   if abs(p.normal.y)>.97:p.use_smooth=False
assert not any(o.name.startswith('REF_GF |') for o in bpy.data.objects)
root['status']='Reference-guided dashboard v4. All mesh construction and graphics authored anew; not an imported/reference asset redistribution.'
crew['reference_update']='Instrument centres, sizes and overall arrangements guide v4; no reference vertices, topology, UVs, textures, animation or code reused.'
assembly['component_frame']='Authored placement frame Y=reference+2.15 m, Z=reference+0.62 m; sizes fitted to the authored cockpit.'
bpy.context.view_layer.update();canopy.hide_render=False
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('V4_REFERENCE_GUIDED_DASHBOARD_SAVED',len(coll.objects),'objects')
