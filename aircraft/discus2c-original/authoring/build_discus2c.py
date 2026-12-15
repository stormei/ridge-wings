"""Original parametric Discus-2c study. Execute in live Blender through MCP.
No Got Friends asset is read by this script. Units: metres, X span, +Y aft, Z up.
Published dimensions / visual proportions: Schempp-Hirth Discus-2c brochure.
Airfoil, cockpit equipment and hidden structure are independently authored approximations.
"""
import bpy, math, json
from mathutils import Vector
scene=bpy.data.scenes.new('Discus-2c | Independent build')
bpy.context.window.scene=scene
scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
collection=bpy.data.collections.new('D2C | Original aircraft');scene.collection.children.link(collection)
root=bpy.data.objects.new('DISCUS2C_ORIGINAL',None);collection.objects.link(root)
root['provenance']='Fresh parametric geometry. Schempp-Hirth published dimensions and three-view. No Got Friends assets imported, sampled, traced or converted.'
root['status']='Independent visual study; approximate sections and cockpit; not an identical Got Friends model.'
root['span_m']=18.0;root['length_m']=6.78
materials={}
def material(name,color,metal=0,rough=.35,transmission=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(*color,1);n.inputs['Metallic'].default_value=metal;n.inputs['Roughness'].default_value=rough
 if transmission:n.inputs['Transmission Weight'].default_value=transmission;n.inputs['IOR'].default_value=1.49
 m.diffuse_color=(*color,1);materials[name]=m;return m
white=material('D2C | warm white gelcoat',(.83,.85,.86),rough=.23)
black=material('D2C | satin graphite',(.017,.023,.031),rough=.5)
rubber=material('D2C | rubber',(.009,.012,.015),rough=.88)
metal=material('D2C | brushed metal',(.42,.46,.49),.8,.27)
cloth=material('D2C | slate upholstery',(.095,.13,.16),rough=.9)
red=material('D2C | release red',(.55,.025,.018),rough=.28)
blue=material('D2C | airbrake blue',(.025,.15,.52),rough=.3)
yellow=material('D2C | tow release yellow',(.95,.67,.025),rough=.35)
green=material('D2C | trim green',(.06,.4,.12),rough=.4)
glass=material('D2C | clear acrylic',(.92,.97,1.0),rough=.035,transmission=1)
display=material('D2C | display',(.018,.05,.065),rough=.24)
ink=material('D2C | instrument ivory',(.8,.88,.87),rough=.6)
def link(obj,parent=root):
 for c in list(obj.users_collection):c.objects.unlink(obj)
 collection.objects.link(obj)
 if parent:obj.parent=parent
 return obj

def mesh(name,vertices,faces,mat=white,parent=root):
 data=bpy.data.meshes.new(name);data.from_pydata(vertices,[],faces);data.update()
 o=bpy.data.objects.new(name,data);collection.objects.link(o);o.parent=parent;o.data.materials.append(mat)
 for f in data.polygons:f.use_smooth=True
 return o

def bevel(o,width=.005,segments=3):
 mod=o.modifiers.new('Manufactured edge radius','BEVEL');mod.width=width;mod.segments=segments
 return o

def box(name,loc,size,mat=black,rounding=.004,parent=root):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=link(bpy.context.object,parent);o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat)
 if rounding:bevel(o,rounding)
 return o

def ellipsoid(name,loc,size,mat=white,parent=root):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,location=loc);o=link(bpy.context.object,parent);o.name=name;o.scale=size;o.data.materials.append(mat)
 for p in o.data.polygons:p.use_smooth=True
 return o

def cylinder(name,a,b,r,mat=metal,vertices=24,parent=root):
 a,b=Vector(a),Vector(b);d=b-a
 bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=d.length,location=(a+b)/2);o=link(bpy.context.object,parent);o.name=name;o.rotation_mode='QUATERNION';o.rotation_quaternion=d.to_track_quat('Z','Y');o.data.materials.append(mat)
 for p in o.data.polygons:p.use_smooth=True
 bevel(o,min(.0015,r*.12),2);return o

def tube(name,points,r=.003,mat=black,closed=False,parent=root):
 data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.resolution_u=12;data.bevel_depth=r;data.bevel_resolution=3
 s=data.splines.new('POLY');s.points.add(len(points)-1)
 for p,v in zip(s.points,points):p.co=(*v,1)
 s.use_cyclic_u=closed;o=bpy.data.objects.new(name,data);collection.objects.link(o);o.parent=parent;o.data.materials.append(mat);return o

def pivot(name,position):
 o=bpy.data.objects.new(name,None);collection.objects.link(o);o.parent=root;o.location=position;return o

def parent_preserve(o,p):
 world=o.matrix_world.copy();o.parent=p;o.matrix_world=world

# Cubic interpolation avoids faceted circular loft stations without tracing asset geometry.
body=[(0,.0,.0,.49),(.07,.045,.035,.49),(.25,.10,.095,.50),(.47,.167,.172,.54),(.75,.231,.251,.58),(1.10,.282,.329,.605),(1.45,.307,.404,.64),(1.78,.31,.418,.65),(2.05,.296,.391,.65),(2.4,.253,.335,.63),(2.8,.207,.27,.60),(3.3,.153,.204,.57),(3.9,.105,.143,.55),(4.5,.077,.106,.55),(5.1,.063,.081,.55),(5.65,.057,.071,.55),(6.15,.053,.066,.558),(6.55,.047,.058,.57),(6.78,.002,.008,.586)]
def interpolate(table,x):
 if x<=table[0][0]:return table[0][1:]
 if x>=table[-1][0]:return table[-1][1:]
 i=next(i for i in range(len(table)-1) if table[i][0]<=x<=table[i+1][0]);a,b=table[i],table[i+1];t=(x-a[0])/(b[0]-a[0]);values=[]
 for k in range(1,len(a)):
  lo=table[max(0,i-1)];hi=table[min(len(table)-1,i+2)]
  ma=(b[k]-lo[k])/(b[0]-lo[0]);mb=(hi[k]-a[k])/(hi[0]-a[0]);h=b[0]-a[0]
  values.append((2*t**3-3*t*t+1)*a[k]+(t**3-2*t*t+t)*h*ma+(-2*t**3+3*t*t)*b[k]+(t**3-t*t)*h*mb)
 return values
START=.45;END=2.07

def opening(y):return math.radians(94)*math.sin(math.pi*(y-START)/(END-START))**.48 if START<y<END else 0

def hull_point(y,theta,inset=0):
 rx,rz,cz=interpolate(body,y);return ((rx-inset)*math.sin(theta),y,cz+(rz-inset)*math.cos(theta))
ys=sorted(set([round(i*6.78/160,6) for i in range(161)]+[START,END]))
verts=[];faces=[];N=64
for y in ys:
 cut=opening(y)
 for j in range(N+1):verts.append(hull_point(y,cut+(math.tau-2*cut)*j/N))
for i in range(len(ys)-1):
 for j in range(N):a=i*(N+1)+j;faces.append((a,a+1,a+N+2,a+N+1))
hull=mesh('Fuselage | original station loft',verts,faces)
solid=hull.modifiers.new('Cockpit shell wall','SOLIDIFY');solid.thickness=.009
# Independently segmented canopy matches the opening in the fresh fuselage loft.
canopy_root=pivot('Canopy hinge',(.29,1.92,.74))
cy=[START+(END-START)*i/64 for i in range(65)];v=[];f=[];C=40
for y in cy:
 for j in range(C+1):v.append(hull_point(y,opening(y)*(2*j/C-1)))
for i in range(len(cy)-1):
 for j in range(C):a=i*(C+1)+j;f.append((a,a+C+1,a+C+2,a+1))
canopy=mesh('Canopy | original acrylic loft',v,f,glass);wall=canopy.modifiers.new('Acrylic wall 2 mm','SOLIDIFY');wall.thickness=.002;wall.offset=0;bpy.context.view_layer.update();parent_preserve(canopy,canopy_root)
rim=[hull_point(y,opening(y)) for y in cy]+[hull_point(y,-opening(y)) for y in reversed(cy)]
frame=tube('Canopy | bonded perimeter',rim,.0095,black,True);bpy.context.view_layer.update();parent_preserve(frame,canopy_root)
tube('Cockpit | opening seal',rim,.012,rubber,True)
# Original cross sections approximate a laminar glider section; not a claimed OEM airfoil.
wing=[(0,1.967,.847,.79),(.32,1.967,.847,.80),(1,1.967,.82,.83),(3.4,1.967,.735,.94),(6,2.13,.53,1.12),(7.7,2.32,.365,1.34),(8.84,2.51,.22,1.61),(9,2.72,.07,1.98)]
def profile(u,ratio=.135):
 return 5*ratio*(.2969*math.sqrt(max(u,0))-.1260*u-.3516*u*u+.2843*u**3-.1036*u**4)
def wing_point(span,u,top=True):
 le,chord,z=interpolate(wing,abs(span));camber=.017*math.sin(math.pi*u);thickness=profile(u,.135-.035*abs(span)/9)
 return(span,le+u*chord,z+chord*(camber+(thickness if top else -thickness)))
def wing_patch(name,side,start,end,u0,u1,mat=white,parent=root):
 spans=[start+(end-start)*i/max(2,math.ceil((end-start)*12)) for i in range(max(2,math.ceil((end-start)*12))+1)];n=24
 # Closed section including manufactured cut faces at the control hinge.
 us=[u0+(u1-u0)*(1-math.cos(math.pi*j/n))/2 for j in range(n+1)]
 ring=[(u,True) for u in us]+[(u,False) for u in reversed(us)]
 vs=[wing_point(side*s,u,t) for s in spans for u,t in ring];fs=[];w=len(ring)
 for i in range(len(spans)-1):
  for j in range(w):a=i*w+j;b=i*w+(j+1)%w;fs.append((a,b,b+w,a+w) if side==1 else (a,a+w,b+w,b))
 fs.extend([tuple(reversed(range(w))),tuple((len(spans)-1)*w+j for j in range(w))]);o=mesh(name,vs,fs,mat)
 if parent!=root:bpy.context.view_layer.update();parent_preserve(o,parent)
 return o
for side,label in [(-1,'Port'),(1,'Starboard')]:
 wing_patch(label+' wing | inner',side,.20,3.4,0,1)
 wing_patch(label+' wing | outer leading shell',side,3.4,8.84,0,.755)
 hinge_point=wing_point(side*3.4,.76);hinge=pivot(label+' aileron hinge',hinge_point)
 wing_patch(label+' aileron | independent mesh',side,3.405,8.835,.766,1,parent=hinge)
 wing_patch(label+' winglet | original loft',side,8.84,9,0,1)
 # Airbrake well and independently moving double blade assembly.
 x=side*2.6;le,ch,z=interpolate(wing,2.6);y=le+.55*ch;skin=wing_point(x,.55)[2]
 box(label+' airbrake | recessed well',(x,y,skin), (1.32,.052,.008),black,.004)
 brake=pivot(label+' airbrake deployment',(x,y,skin))
 for i in range(2):
  blade=box(label+f' airbrake | blade {i+1}',(x,y,skin-.052-i*.068),(1.28,.012,.065),red,.002)
  bpy.context.view_layer.update();parent_preserve(blade,brake)
 for dx in [-.44,.44]:
  o=cylinder(label+' airbrake | lift link',(x+dx,y,skin-.13),(x+dx,y,skin-.018),.007,metal);bpy.context.view_layer.update();parent_preserve(o,brake)
 cap=box(label+' airbrake | white cap',(x,y,skin+.006),(1.315,.047,.006),white,.002);bpy.context.view_layer.update();parent_preserve(cap,brake)
# Lofted fin and separate rudder. Surface contours are hand-authored from the real-aircraft view.
fin=[(.55,5.65,1.1),(.72,5.77,1.0),(.95,5.89,.86),(1.35,6.00,.72),(1.78,6.08,.59),(1.89,6.13,.51)]
def fin_piece(name,u0,u1,parent=root):
 vs=[];fs=[];n=24;levels=40;w=2*(n+1)
 for i in range(levels+1):
  z=.55+(1.89-.55)*i/levels;le,ch=interpolate(fin,z)
  for side,seq in [(1,range(n+1)),(-1,reversed(range(n+1)))]:
   for j in seq:u=u0+(u1-u0)*j/n;vs.append((side*ch*profile(u,.105),le+u*ch,z))
 for i in range(levels):
  for j in range(w):a=i*w+j;b=i*w+(j+1)%w;fs.append((a,b,b+w,a+w))
 fs.extend([tuple(reversed(range(w))),tuple(levels*w+j for j in range(w))]);o=mesh(name,vs,fs)
 if parent!=root:bpy.context.view_layer.update();parent_preserve(o,parent)
 return o
fin_piece('Fin | original loft',0,.745);rudder=pivot('Rudder hinge',(0,6.58,.60));fin_piece('Rudder | original loft',.755,1,rudder)
# T-tail and separate elevator, double trapezoid silhouette.
def tail_piece(name,side,u0,u1,parent=root):
 vs=[];fs=[];n=24;w=2*(n+1);levels=24
 for i in range(levels+1):
  s=1.245*i/levels;le=5.9+.08*s/1.245;ch=.49-.21*s/1.245;z=1.88
  for top,seq in [(1,range(n+1)),(-1,reversed(range(n+1)))]:
   for j in seq:u=u0+(u1-u0)*j/n;vs.append((side*s,le+ch*u,z+top*ch*profile(u,.09)))
 for i in range(levels):
  for j in range(w):a=i*w+j;b=i*w+(j+1)%w;fs.append((a,b,b+w,a+w))
 fs.extend([tuple(reversed(range(w))),tuple(levels*w+j for j in range(w))]);o=mesh(name,vs,fs)
 if parent!=root:bpy.context.view_layer.update();parent_preserve(o,parent)
 return o
el=pivot('Elevator hinge',(0,6.24,1.88))
for side,label in [(-1,'Port'),(1,'Starboard')]:tail_piece(label+' tailplane',side,0,.675);tail_piece(label+' elevator',side,.685,1,el)
# Retractable wheel and independently authored details.
gear=pivot('Landing gear hinge',(0,2.12,.41))
bpy.ops.mesh.primitive_torus_add(major_radius=.13,minor_radius=.045,major_segments=48,minor_segments=16,location=(0,2.12,.175),rotation=(0,math.pi/2,0));wheel=link(bpy.context.object);wheel.name='Main wheel | tire';wheel.data.materials.append(rubber);bpy.context.view_layer.update();parent_preserve(wheel,gear)
for x in [-.053,.053]:
 o=cylinder('Main wheel | hub',(x-.008,2.12,.175),(x+.008,2.12,.175),.083,metal);bpy.context.view_layer.update();parent_preserve(o,gear)
for x in [-.065,.065]:
 o=cylinder('Landing gear | fork',(x,2.12,.175),(x,2.12,.41),.017,metal);bpy.context.view_layer.update();parent_preserve(o,gear)
for side in [-1,1]:box('Landing gear | fairing door',(side*.105,2.12,.29),(.06,.42,.018),white,.012)
bpy.ops.mesh.primitive_torus_add(major_radius=.044,minor_radius=.014,major_segments=24,minor_segments=12,location=(0,6.26,.47),rotation=(0,math.pi/2,0));o=link(bpy.context.object);o.name='Tail wheel | tire';o.data.materials.append(rubber)
cylinder('Tail wheel | axle',(-.026,6.26,.47),(.026,6.26,.47),.024,metal)
tube('Tow hook | nose release',[(-.018,.08,.46),(-.018,.055,.44),(.018,.055,.44),(.018,.08,.46)],.004,metal)
tube('TE probe | fin',[(0,6.16,1.72),(0,6.85,1.72),(0,6.96,1.78)],.004,metal)
print('STAGE_ONE',len(collection.objects),'objects')
# Cockpit is a fresh, generic Discus-sized layout, not the Got Friends panel arrangement.
def text(name,body,location,size=.009,mat=ink,parent=root):
 data=bpy.data.curves.new(name,'FONT');data.body=body;data.size=size;data.align_x='CENTER';data.align_y='CENTER';data.extrude=.00010
 o=bpy.data.objects.new(name,data);collection.objects.link(o);o.parent=parent;o.location=location;o.rotation_euler=(math.pi/2,0,0);o.data.materials.append(mat);return o
# Two shell side rails and internal floor create an open, usable volume.
for side in [-1,1]:
 tube('Cockpit | longeron',[(side*.20,.75,.52),(side*.26,1.1,.48),(side*.275,1.65,.48),(side*.23,1.98,.67)],.014,black)
 for y in [.9,1.2,1.5,1.8]:
  cylinder('Cockpit | rail screw',(side*.268,y,.52),(side*.268,y,.525),.004,metal,12)
box('Cockpit | floor',(0,1.27,.34),(.41,1.02,.018),black,.035)
seat=ellipsoid('Seat | upholstered pan',(0,1.49,.395),(.218,.40,.055),cloth)
back=ellipsoid('Seat | upholstered back',(0,1.83,.64),(.205,.055,.32),cloth);back.rotation_euler.x=math.radians(-27)
head=ellipsoid('Seat | head restraint',(0,1.985,.936),(.102,.045,.067),cloth)
for x in [-.085,.085]:cylinder('Seat | head restraint post',(x,1.965,.81),(x,1.985,.91),.006,metal)
for x in [-.177,.177]:tube('Seat | piping',[(x,1.15,.42),(x,1.45,.445),(x,1.72,.45),(x,1.86,.65),(x,1.96,.86)],.002,black)
# Harness webbing at rest in the unoccupied seat.
for side in [-1,1]:
 tube('Harness | shoulder webbing',[(side*.075,1.965,.87),(side*.10,1.88,.69),(side*.13,1.72,.48),(side*.03,1.48,.445)],.016,rubber)
 tube('Harness | lap webbing',[(side*.22,1.57,.42),(side*.14,1.49,.44),(0,1.48,.447)],.017,rubber)
box('Harness | buckle',(0,1.48,.458),(.046,.041,.013),metal,.009)
# Original instrument shield: extrusion of a rounded, hand-authored silhouette.
outline=[(-.219,.56),(-.219,.74),(-.195,.83),(-.13,.883),(0,.899),(.13,.883),(.195,.83),(.219,.74),(.219,.56)]
vs=[(x,y,z) for y in [.89,.925] for x,z in outline];w=len(outline);fs=[tuple(reversed(range(w))),tuple(range(w,2*w))]+[(i,(i+1)%w,(i+1)%w+w,i+w) for i in range(w)]
bevel(mesh('Instrument panel | original layout',vs,fs,black),.009)
tube('Instrument panel | sun shield',[(x,.888,z+.009) for x,z in outline[1:-1]],.012,black)
def dial(label,x,z,r,maximum=300):
 y=.929;cylinder(label+' | bezel',(x,y-.002,z),(x,y+.008,z),r,metal,48)
 cylinder(label+' | face',(x,y+.009,z),(x,y+.010,z),r*.91,black,48)
 vertices=[];faces=[]
 for i in range(51):
  angle=math.radians(-135+270*i/50);outer=r*.82;inner=r*(.66 if i%5==0 else .75);width=.0009 if i%5==0 else .00045
  a=Vector((math.sin(angle),0,math.cos(angle)));b=Vector((math.cos(angle),0,-math.sin(angle)));center=Vector((x,y+.011,z));n=len(vertices)
  vertices.extend([center+a*inner-b*width,center+a*outer-b*width,center+a*outer+b*width,center+a*inner+b*width]);faces.append(tuple(range(n,n+4)))
 mesh(label+' | independently drawn graduation',vertices,faces,ink)
 for i in range(0,51,10):
  angle=math.radians(-135+270*i/50);text(label+' | graduation',str(round(maximum*i/50)),(x+math.sin(angle)*r*.52,y+.012,z+math.cos(angle)*r*.52),r*.19)
 angle=math.radians(-45);tip=(x+math.sin(angle)*r*.67,y+.015,z+math.cos(angle)*r*.67)
 cylinder(label+' | needle',(x,y+.015,z),tip,.0008,ink,8)
 cylinder(label+' | hub',(x,y+.013,z),(x,y+.017,z),r*.07,metal,16)
 text(label+' | label',label,(x,y+.014,z-r*.30),r*.16)
for label,x,z,r,maximum in [('ASI',-.122,.797,.056,300),('ALT',.009,.811,.049,3000),('VARIO',.132,.797,.047,5),('G',-.136,.663,.034,6)]:dial(label,x,z,r,maximum)
box('Navigation | original bezel',(.015,.940,.654),(.158,.022,.109),black,.008)
box('Navigation | screen',(.015,.953,.658),(.139,.002,.081),display,.002)
text('Navigation | own display','ALT 1240 m\n  82 km/h\nWIND 240 / 12',(.015,.955,.658),.011)
for x in [-.054,.084]:cylinder('Navigation | encoder',(x,.953,.607),(x,.969,.607),.009,black,24)
text('Cockpit | original placard','DISCUS 2C  /  VISUAL STUDY',(0,.93,.578),.0065)
for x,z in [(-.205,.575),(.205,.575),(-.19,.825),(.19,.825)]:cylinder('Panel | fixing screw',(x,.925,z),(x,.932,z),.003,metal,12)
# Stick and bellows, with pivot retained for later simulator bindings.
stick=pivot('Control stick | pitch pivot',(0,1.27,.36))
for i in range(7):
 r=.036-i*.0024;z=.36+i*.008
 bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=.0035,major_segments=24,minor_segments=8,location=(0,1.27,z));o=link(bpy.context.object);o.name='Control stick | bellows fold';o.data.materials.append(rubber)
 bpy.context.view_layer.update();parent_preserve(o,stick)
o=cylinder('Control stick | column',(0,1.27,.39),(0,1.25,.57),.012,metal);bpy.context.view_layer.update();parent_preserve(o,stick)
o=ellipsoid('Control stick | grip',(0,1.245,.602),(.023,.024,.058),black);bpy.context.view_layer.update();parent_preserve(o,stick)
o=ellipsoid('Control stick | transmit button',(0,1.231,.655),(.007,.007,.003),red);bpy.context.view_layer.update();parent_preserve(o,stick)
# Rudder pedals on separate carriages; no pilot.
for side,label in [(-1,'Port'),(1,'Starboard')]:
 x=side*.087;carriage=pivot(label+' pedal carriage',(x,.68,.40))
 cylinder(label+' pedal | reach rail',(x,.51,.35),(x,.97,.35),.007,metal)
 o=cylinder(label+' pedal | arm',(x,.68,.36),(x,.68,.47),.009,metal);bpy.context.view_layer.update();parent_preserve(o,carriage)
 o=box(label+' pedal | tread',(x,.68,.47),(.095,.014,.115),black,.008);o.rotation_euler.x=math.radians(-14);bpy.context.view_layer.update();parent_preserve(o,carriage)
 for k in range(5):
  o=cylinder(label+' pedal | traction rib',(x-.038,.667,.434+k*.016),(x+.038,.667,.434+k*.016),.002,metal,8);bpy.context.view_layer.update();parent_preserve(o,carriage)
# Colour-coded controls use original geometry and labels.
for label,x,y,z,color in [('AIRBRAKE',-.242,1.30,.52,blue),('GEAR',.242,1.48,.48,black),('TRIM',-.238,1.66,.48,green),('TOW',-.175,.98,.53,yellow)]:
 cylinder(label+' | lever',(x,y,z-.05),(x,y,z+.02),.006,metal)
 ellipsoid(label+' | grip',(x,y,z+.03),(.017,.035,.016),color)
 text(label+' | placard',label,(x,y-.004,z-.025),.005)
for side in [-1,1]:
 o=cylinder('Canopy | latch shaft',(side*.235,1.10,.65),(side*.235,1.23,.65),.005,metal)
 o=box('Canopy | latch handle',(side*.235,1.12,.66),(.015,.06,.012),red,.005)
# Sliding ventilation window represented with fresh frame and acrylic plate.
window_pts=[hull_point(y,-opening(y)*.92) for y in [.88,.98,1.08,1.18,1.28]]
o=tube('Canopy | ventilation rail',window_pts,.003,metal);bpy.context.view_layer.update();parent_preserve(o,canopy_root)
# Original trim and tiny structural details, no logos / registrations / third-party textures.
for side in [-1,1]:
 points=[wing_point(side*x,.98,True) for x in [.35,.8,1.5,2.4,3.35]];tube('Wing | root trailing seam',points,.001,black)
 ellipsoid('Wing | root fairing',(side*.27,2.38,.80),(.080,.28,.045),white)
# Normalise normals on closed fresh meshes; remove coincident seam vertices.
import bmesh
for o in collection.objects:
 if o.type!='MESH':continue
 bm=bmesh.new();bm.from_mesh(o.data)
 bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000005)
 if o not in [hull,canopy]:bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
 if o==canopy:bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
 bm.to_mesh(o.data);bm.free();o.data.update()
# Separate demonstration actions, each neutral at frame 1. No flight model claims.
def action(o,name,channel,values):
 for frame,value in values:
  o.location=value if channel=='location' else o.location
  o.rotation_euler=value if channel=='rotation_euler' else o.rotation_euler
  o.keyframe_insert(data_path=channel,frame=frame)
 o.animation_data.action.name=name
for side,label in [(-1,'Port'),(1,'Starboard')]:
 hinge=bpy.data.objects[label+' aileron hinge'];action(hinge,label+' aileron','rotation_euler',[(1,(0,0,0)),(25,(math.radians(side*14),0,0)),(50,(math.radians(-side*14),0,0)),(75,(0,0,0))])
 brake=bpy.data.objects[label+' airbrake deployment'];base=brake.location.copy();action(brake,label+' airbrake','location',[(1,base),(30,base+Vector((0,0,.19))),(60,base)])
action(rudder,'Rudder','rotation_euler',[(1,(0,0,0)),(25,(0,0,.28)),(50,(0,0,-.28)),(75,(0,0,0))])
action(el,'Elevator','rotation_euler',[(1,(0,0,0)),(25,(.18,0,0)),(50,(-.18,0,0)),(75,(0,0,0))])
action(gear,'Landing gear','rotation_euler',[(1,(0,0,0)),(40,(-math.pi/2,0,0)),(75,(0,0,0))])
action(canopy_root,'Canopy','rotation_euler',[(1,(0,0,0)),(40,(0,math.radians(65),0)),(75,(0,0,0))])
scene.frame_set(1)
# Dedicated studio collection outside export root.
studio=bpy.data.collections.new('D2C | Review studio');scene.collection.children.link(studio)
def studio_link(o):
 for c in list(o.users_collection):c.objects.unlink(o)
 studio.objects.link(o);return o
world=bpy.data.worlds.new('D2C | Neutral studio');world.use_nodes=True;scene.world=world
bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.32,.38,.46,1);bg.inputs[1].default_value=.45
for name,loc,power,size in [('Key',(-4,-2,9),1800,7),('Fill',(5,1,5),1400,6),('Rim',(-2,9,7),2400,6)]:
 data=bpy.data.lights.new('D2C studio '+name,'AREA');data.energy=power;data.shape='DISK';data.size=size;o=bpy.data.objects.new(data.name,data);studio.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,2.8,.8))-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.21));floor=studio_link(bpy.context.object);floor.name='D2C studio floor';floor.data.materials.append(material('D2C studio backdrop',(.10,.14,.19),rough=.85))
data=bpy.data.cameras.new('D2C Review camera');camera=bpy.data.objects.new(data.name,data);studio.objects.link(camera);scene.camera=camera
camera.location=(13,-12,10);camera.rotation_euler=(Vector((0,2.8,.75))-camera.location).to_track_quat('-Z','Y').to_euler();data.type='ORTHO';data.ortho_scale=21.6;data.lens=52
scene.render.engine='CYCLES';scene.cycles.samples=40
scene.render.resolution_x=1600;scene.render.resolution_y=1000;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'
# Set a useful initial viewport, with existing scene retained in the .blend.
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  area.spaces.active.region_3d.view_location=(0,2.8,.8);area.spaces.active.region_3d.view_distance=17
  area.spaces.active.clip_end=500
bpy.context.view_layer.update()
mesh_count=sum(o.type=='MESH' for o in collection.objects)
metadata={'aircraft':'Discus-2c, 18 m visual study','span_m':18,'length_m':6.78,'authorship':'Original parametric script executed through Blender MCP','third_party_package':'Only package manifest read to confirm title/creator/version; no art/code assets read or imported','references':[{'url':'https://www.schempp-hirth.com/flugzeuge/discus-2/discus-2c/','use':'Published dimensions'},{'url':'https://www.schempp-hirth.com/fileadmin/schempp-hirth/Resources/Documents/Prospekte/Discus-2c.pdf','use':'Real-aircraft three-view proportions; reference only, not embedded in exports'}],'limitations':['Approximate sections; OEM airfoil coordinates unavailable','Cockpit is independently designed, not a replica of Got Friends equipment layout','Not an infringement clearance or guarantee against allegations','Not integrated into simulator or certified for aerodynamic use'],'meshes':mesh_count}
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('ORIGINAL_DISCUS_READY',json.dumps(metadata))
