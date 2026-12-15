"""Rebuild instrument hardware. Reuses our own authored instrument-generation routines.
No imported geometry or artwork is used. All reference influence is dimensional/visual.
"""
import bpy,bmesh,math
from mathutils import Vector
scene=bpy.context.scene;root=bpy.data.objects['DISCUS_REBUILT'];coll=bpy.data.collections['REBUILD | Authored aircraft']
assembly=bpy.data.objects.new('RB | Dashboard assembly',None);coll.objects.link(assembly);assembly.parent=root;assembly.location=(0,-2.15,-.62)
black=bpy.data.materials['RB | Satin black'];carbon=bpy.data.materials['RB | Moulded composite'];metal=bpy.data.materials['RB | Machined alloy'];ink=bpy.data.materials['RB | Pale engraving'];rubber=bpy.data.materials['RB | Rubber'];red=bpy.data.materials['RB | Red control'];yellow=bpy.data.materials['RB | Yellow control']
def color(name,c,rough=.5,trans=0):
 m=bpy.data.materials.new('RB | '+name);m.use_nodes=True;n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(*c,1);n.inputs['Roughness'].default_value=rough
 if trans:n.inputs['Transmission Weight'].default_value=trans;n.inputs['IOR'].default_value=1.46
 m.diffuse_color=(*c,1);return m
face=color('Dial face',(.006,.009,.011));cyan=color('Display cyan',(.13,.61,.67));screen=color('Display backing',(.02,.045,.045));green=color('Operating green',(.08,.37,.10));glass=color('Instrument glazing',(.95,.98,1),.035,1)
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
f.extend([tuple(reversed(range(N))),tuple((len(rings)-1)*N+i for i in range(N))]);panel=mesh('RB | continuous dashboard and centre drop',v,f,black);normals(panel)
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
def screw(name,x,z,r=.0014,y=Y+.004):
 lathe(name,(x,y,z),[(-.001,r*.7),(0,r),(.0005,r),(.0008,r*.82),(.0008,0)],metal,24)
 line(name+' slot',[(x-r*.6,y+.0009,z),(x+r*.6,y+.0009,z)],.00018,face)

def base(name,x,z,r):
 lathe('RB | '+name+' machined bezel',(x,Y,z),[(-.024,r*.86),(-.002,r*.86),(0,r),(.0015,r),(.0028,r*.96),(.0035,r*.88),(.001,r*.86),(-.024,r*.86)],black)
 lathe('RB | '+name+' closed housing',(x,Y,z),[(-.105,0),(-.104,r*.72),(-.10,r*.84),(-.002,r*.84),(-.002,0)],black)
 lathe('RB | '+name+' dial',(x,Y,z),[(.001,0),(.001,r*.865),(.0013,r*.865),(.0013,0)],face)
 for a in [45,135,225,315]:
  angle=math.radians(a);screw('RB | '+name+' fixing',x+r*.947*math.sin(angle),z+r*.947*math.cos(angle),r*.037)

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
 mesh('RB | '+name+' authored scale',v,f,ink)
 for i in range(0,61,10):
  a=math.radians(-135+270*i/60);val=lo+(hi-lo)*i/60;label=str(round(val))
  text('RB | '+name+' numeral',label,x-math.sin(a)*r*.52,Y+.002,z+math.cos(a)*r*.52,r*.155)
 needle('RB | '+name+' pointer',x,z,r,-135+270*(value-lo)/(hi-lo),r*.022)
 lathe('RB | '+name+' spindle',(x,Y+.0028,z),[(0,r*.055),(.001,r*.055),(.0012,0)],metal,24)
 text('RB | '+name+' units',unit,x,Y+.0022,z-r*.31,r*.14)
 lathe('RB | '+name+' lens',(x,Y+.004,z),[(0,0),(0,r*.87),(.00055,r*.87),(.00055,0)],glass)
# Centre airspeed with operating colour bands, left analogue variometer, right altimeter.
dial('Airspeed',.0009,.7288,.0340,0,300,82,'km/h')
arc('RB | airspeed normal arc',.0009,.7288,.034*.79,-63,45,green,.00060)
arc('RB | airspeed caution arc',.0009,.7288,.034*.79,45,117,yellow,.00060)
arc('RB | airspeed limit',.0009,.7288,.034*.79,117,120,red,.00072)
dial('Analogue vario',.0821,.7144,.0335,-5,5,1.8,'m/s')
dial('Altimeter',-.0806,.6341,.0337,0,10,1.24,'1000 m')
needle('RB | altimeter secondary hand',-.0806,.6341,.023,-135+270*.24,.00040)
# Barometric subscale recessed into the independently drawn altimeter face.
extrude('RB | altimeter pressure window',rounded(.018,.005,.001),Y+.002,Y+.0025,black,-.0806,.6215)
text('RB | altimeter pressure','1013',-.0806,Y+.0028,.6215,.0032)
print('V4_PANEL_AND_ANALOGUE_UNITS_READY')
# Round digital variometer, LCD clipped into a round body and side-mounted controls.
base('Digital vario',-.0803,.7140,.0291)
lcd=bpy.data.materials.new('RB | pale LCD');lcd.use_nodes=True;n=next(n for n in lcd.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(.13,.19,.18,1);n.inputs['Roughness'].default_value=.55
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
mesh('RB | clipped digital variometer LCD',poly,[tuple(range(len(poly)))],lcd)
text('RB | variometer rate','+1.8',-.0743,Y+.0022,.7180,.009)
text('RB | variometer units','m/s',-.0743,Y+.0022,.7060,.0035)
text('RB | variometer MC','MC 1.5',-.0743,Y+.0022,.6960,.003)
for z in [.7399,.6885]:lathe('RB | variometer side encoder',(-.1058,Y+.003,z),[(0,.0035),(.008,.0045),(.010,.0041),(.010,0)],black,32)
for z in [.7017,.7139,.7264]:
 button=extrude('RB | variometer side key',rounded(.0044,.0078,.001),Y+.001,Y+.0025,black,-.1006,z);bevel(button,.0003)
# Knob fluting is separately modelled along the two turned encoder walls.
for z in [.7399,.6885]:
 for i in range(18):a=math.tau*i/18;x=-.1058+.00455*math.cos(a);zz=z+.00455*math.sin(a);line('RB | encoder grip flute',[(x,Y+.004,zz),(x,Y+.010,zz)],.00020,rubber)
# Round radio, with the split frequency display, upper swap key and three bottom controls.
base('Round radio',.0841,.6327,.0341)
radio=extrude('RB | radio LCD surround',rounded(.046,.024,.003),Y+.0015,Y+.0026,metal,.0841,.6394);bevel(radio,.0003)
extrude('RB | radio LCD',rounded(.0391,.0199,.0016),Y+.0026,Y+.0030,lcd,.0841,.6394)
text('RB | radio active frequency','118.500',.0841,Y+.0033,.6423,.0052,face)
text('RB | radio standby frequency','122.800',.0841,Y+.0033,.6356,.0035,face)
for x,r in [(.0649,.0060),(.0797,.0060),(.1001,.0074)]:
 lathe('RB | round radio encoder',(x,Y+.002,.6145),[(0,r*.84),(.005,r),(.009,r),(.010,r*.87),(.010,0)],black,40)
 for i in range(20):a=math.tau*i/20;xx=x+r*math.cos(a);zz=.6145+r*math.sin(a);line('RB | radio encoder flute',[(xx,Y+.006,zz),(xx,Y+.011,zz)],.00025,rubber)
for x in [.0570,.1114]:
 key=extrude('RB | radio side push key',rounded(.0078,.0128,.002),Y+.002,Y+.005,black,x,.6339);bevel(key,.00035)
swap=extrude('RB | radio swap key',rounded(.0225,.0078,.0018),Y+.002,Y+.005,black,.0844,.6581);bevel(swap,.0003)
text('RB | radio swap symbol','<>',.0844,Y+.0053,.6581,.0032)
text('RB | radio small legend','COM',.0841,Y+.002,.6030,.0028)
# Far-left round multifunction instrument, independently drawn face content.
base('Left multifunction',.1625,.6330,.0333)
extrude('RB | multifunction upper LCD',rounded(.039,.020,.004),Y+.0014,Y+.0024,lcd,.1625,.6345)
text('RB | multifunction heading','240',.1625,Y+.0028,.637,.0068,face)
text('RB | multifunction timer','00:16',.1625,Y+.0028,.6295,.0035,face)
for x,z,r in [(.144,.654,.0028),(.1625,.657,.0038),(.181,.654,.0028)]:lathe('RB | multifunction upper control',(x,Y+.002,z),[(0,r),(.003,r),(.004,0)],black,24)
extrude('RB | multifunction lower bar',rounded(.034,.006,.002),Y+.001,Y+.0024,black,.1625,.610)
# Portrait map case: correctly sized aperture, four encoders and eight small keys.
nav=extrude('RB | portrait navigator sculpted frame',rounded(.0898,.1286,.005),Y-.035,Y+.004,black,.0001,.6236)
cut(nav,extrude('TEMP | LCD aperture',rounded(.0746,.1063,.0025),Y-.01,Y+.015,None,.0001,.6236));bevel(nav,.00045)
extrude('RB | portrait screen back',rounded(.0745,.1062,.0025),Y+.0005,Y+.001,screen,.0001,.6236)
# Independently drawn generic map, freshly generated as vector geometry.
terrain=[(.09,.20,.13),(.17,.26,.14),(.22,.30,.17),(.28,.33,.20),(.13,.25,.20)]
for iz in range(10):
 for ix in range(7):
  x0=-.0365+ix*.01045;z0=.571+iz*.0105
  color=terrain[(ix*3+iz*2)%len(terrain)];m=bpy.data.materials.new('RB | Map terrain');m.diffuse_color=(*color,1);m.use_nodes=True;bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=.8
  mesh('RB | authored terrain tile',[(x0,Y+.0015,z0),(x0+.0105,Y+.0015,z0),(x0+.0105,Y+.0015,z0+.0106),(x0,Y+.0015,z0+.0106)],[(0,1,2,3)],m)
for iz in range(5):
 pts=[]
 for j in range(33):x=-.036+.072*j/32;pts.append((x,Y+.0018,.580+iz*.018+.003*math.sin(j*.22+iz)))
 line('RB | authored contour',pts,.00015,ink)
route=[(-.027,Y+.0022,.580),(-.008,Y+.0022,.607),(.009,Y+.0022,.630),(-.016,Y+.0022,.650),(.025,Y+.0022,.670)]
line('RB | own task route',route,.00065,cyan)
mesh('RB | aircraft map symbol',[(-.004,Y+.0026,.616),(0,Y+.0026,.630),(.004,Y+.0026,.616),(0,Y+.0026,.620)],[(0,1,2,3)],yellow)
text('RB | map own top data','WP12  18 km',0,Y+.0030,.6685,.0034)
text('RB | map own lower data','1240 m   82 km/h',0,Y+.0030,.5780,.0030)
for z in [.6824,.5648]:
 for x in [.0213,.0073,-.0066,-.0206]:
  key=extrude('RB | map bezel push key',rounded(.0094,.0038,.0011),Y+.0035,Y+.0050,black,x,z);bevel(key,.00025)
for z in [.6824,.5648]:
 for x in [.0335,-.0334]:
  lathe('RB | map corner encoder',(x,Y+.002,z),[(0,.0031),(.007,.00365),(.009,.0034),(.009,0)],black,32)
# Small side card slot is modelled into the casing rather than painted on.
slot=extrude('RB | navigator card slot',rounded(.0014,.023,.0005),Y+.004,Y+.0046,face,-.042,.6236)
# Rectangular/rounded transponder immediately below the navigator.
trans=extrude('RB | shaped transponder face',rounded(.067,.054,.011),Y-.012,Y+.005,black,0,.526);bevel(trans,.0005)
extrude('RB | transponder LCD surround',rounded(.047,.024,.003),Y+.005,Y+.006,metal,0,.5328)
extrude('RB | transponder display',rounded(.0419,.0183,.002),Y+.006,Y+.0065,lcd,0,.5328)
text('RB | transponder code','7000',0,Y+.007,.5328,.0065,face)
for x,z,r in [(.021,.514,.0032),(0,.511,.004),(-.021,.512,.0058)]:lathe('RB | transponder control',(x,Y+.005,z),[(0,r*.85),(.004,r),(.007,r*.9),(.007,0)],black,32)
text('RB | transponder small legend','XPDR',.014,Y+.006,.5025,.0027)
# Narrow vertical temperature instrument to the right of the altimeter.
strip=extrude('RB | temperature strip frame',rounded(.0214,.0642,.0028),Y-.003,Y+.003,black,-.1518,.6348);bevel(strip,.0004)
extrude('RB | temperature scale backing',rounded(.0111,.056,.001),Y+.003,Y+.0034,lcd,-.1518,.6348)
line('RB | temperature capillary',[(-.1518,Y+.0036,.612),(-.1518,Y+.0036,.647)],.00050,red)
for i in range(9):
 z=.610+.006*i;line('RB | temperature graduation',[(-.150,Y+.0037,z),(-.1475,Y+.0037,z)],.00014,face)
text('RB | temperature units','C',-.1518,Y+.0038,.660,.0027,face)
# Four lower breakers and their engraved legends, plus an auxiliary upper breaker.
for x,label in [(.0279,'COM'),(.0093,'NAV'),(-.0093,'VSI'),(-.0279,'AUX')]:
 lathe('RB | breaker collar',(x,Y+.001,.4852),[(-.002,.0062),(0,.0075),(.001,.0075),(.002,.005),(.001,.0045)],black,40)
 lathe('RB | breaker push head',(x,Y+.002,.4852),[(0,.0040),(.004,.0040),(.005,.0037),(.005,0)],metal,32)
 text('RB | breaker legend',label,x,Y+.002,.4743,.0028)
lathe('RB | upper auxiliary breaker',(-.111,Y+.002,.759),[(0,.004),(.003,.004),(.004,0)],black,32)
# Reference-positioned toggles and a dimmer, with new turned hardware.
for x,z in [(.153,.679),(.128,.679),(-.145,.679)]:
 lathe('RB | switch boot',(x,Y+.002,z),[(0,.0040),(.002,.0040),(.004,.0023),(.005,0)],rubber,32)
 line('RB | switch lever',[(x,Y+.004,z),(x,Y+.011,z-.0045)],.0012,metal)
lathe('RB | panel dimmer',(-.057,Y+.002,.760),[(0,.008),(.004,.009),(.008,.0085),(.008,0)],black,40)
for x,z in [(.054,.742),(-.054,.742),(.054,.669),(-.054,.669),(.127,.660),(-.128,.660),(.198,.641),(-.191,.641)]:screw('RB | panel attachment screw',x,z,.0014)
text('RB | aircraft identifier','D2C-01',.064,Y+.002,.760,.0055)
text('RB | aircraft type','Discus-2c',-.107,Y+.002,.7457,.0030)
print('V4_COMPACT_INSTRUMENT_LAYOUT_CREATED')
# Narrow lower support and red guarded master switch, below the breaker row.
outline=rounded(.079,.079,.010,12);v=[];f=[];N=len(outline)
for y,k in [(Y-.145,.70),(Y-.135,.88),(Y-.011,1),(Y-.005,1)]:
 for p in outline:v.append((p[0]*k,y,.445+p[2]*k))
for j in range(3):
 for i in range(N):a=j*N+i;b=j*N+(i+1)%N;f.append((a,b,b+N,a+N))
f.extend([tuple(reversed(range(N))),tuple(3*N+i for i in range(N))]);support=mesh('RB | lower folded equipment support',v,f,black);normals(support);bevel(support,.001)
lathe('RB | master switch collar',(-.023,Y+.004,.4234),[(0,.006),(.002,.006),(.003,.0045),(.003,0)],metal,32)
line('RB | master switch lever',[(-.023,Y+.006,.4234),(-.023,Y+.018,.429)],.0021,black)
guard=extrude('RB | formed red master-switch guard',rounded(.0194,.044,.0035),Y+.006,Y+.010,red,-.023,.4375)
cut(guard,extrude('TEMP | guard opening',rounded(.011,.029,.002),Y+.003,Y+.014,None,-.023,.435));bevel(guard,.0007)
line('RB | master-guard hinge',[(-.034,Y+.008,.460),(-.012,Y+.008,.460)],.0024,metal)
text('RB | master-switch label','MASTER',-.023,Y+.011,.4518,.0023)
# Traffic repeater centred above the panel, on a formed sheet-metal bracket.
traffic_y=1.3314;traffic_z=.8141
traffic=extrude('RB | dashboard traffic repeater',rounded(.0613,.0339,.004),traffic_y-.0207,traffic_y,black,0,.8141);bevel(traffic,.0007)
extrude('RB | traffic repeater display',rounded(.052,.025,.0025),traffic_y+.0003,traffic_y+.0007,screen,0,.8141)
for i in range(12):
 a=math.tau*i/12;lathe('RB | traffic indicator',(math.sin(a)*.0105,traffic_y+.001,.8141+math.cos(a)*.0105),[(0,.0010),(.0002,.0010),(.0003,0)],cyan,12)
text('RB | traffic status','OK',0,traffic_y+.0011,.8141,.0033)
for x in [-.021,.021]:lathe('RB | traffic mount screw',(x,traffic_y+.001,.804),[(0,.0013),(.0005,.0013),(.0007,0)],metal,20)
points=[(0,Y+.004,.777),(0,Y+.030,.778),(0,traffic_y-.045,.789),(0,traffic_y-.020,.799)];v=[];f=[]
for p in points:v.extend([Vector(p)+Vector((-.012,0,0)),Vector(p)+Vector((.012,0,0))])
for i in range(len(points)-1):a=i*2;f.append((a,a+1,a+3,a+2))
bracket=mesh('RB | traffic repeater folded bracket',v,f,metal);wall=bracket.modifiers.new('Folded bracket thickness','SOLIDIFY');wall.thickness=.0018;bevel(bracket,.0004)

# Remove obsolete smooth shading on instrument glazing caps.
for o in coll.objects:
 if o.type=='MESH' and 'lens' in o.name:
  for p in o.data.polygons:
   if abs(p.normal.y)>.95:p.use_smooth=False
assembly['source']='Newly generated hardware using previously authored routines; reference component centres/sizes influence placement.'
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
print('REBUILT_INSTRUMENTS',len(assembly.children_recursive))
