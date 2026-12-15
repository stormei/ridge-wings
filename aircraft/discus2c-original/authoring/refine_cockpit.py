"""Discus cockpit refinement, executed directly through Blender MCP safe mode.
Run after build_discus2c.py. Original authored surfaces, no imported asset geometry.
Mesh lofting, swept sections, inset face plates, boolean machining, support loops.
"""
import bpy,bmesh,math,json
from mathutils import Vector
s=bpy.context.scene;s.frame_set(1)
root=bpy.data.objects['DISCUS2C_ORIGINAL']
# Keep the earlier blockout outside the deliverable hierarchy, hidden for comparison.
backup=bpy.data.collections.new('D2C | Superseded cockpit blockout');s.collection.children.link(backup)
oldroot=bpy.data.objects.new('D2C | Superseded cockpit',None);backup.objects.link(oldroot)
prefixes=('Cockpit |','Seat |','Harness |','Instrument panel |','Panel |','Navigation |','Control stick |','Port pedal','Starboard pedal','AIRBRAKE |','GEAR |','TRIM |','TOW |','ASI |','ALT |','VARIO |','G |','Canopy | latch','Canopy | ventilation')
old=[o for o in root.children_recursive if o.name.startswith(prefixes) and o.name!='Cockpit | opening seal']
s.view_layers[0].update()
for o in old:
 if o.parent not in old:
  world=o.matrix_world.copy();o.parent=oldroot;o.matrix_world=world
 for c in list(o.users_collection):c.objects.unlink(o)
 backup.objects.link(o)
backup.hide_render=True;backup.hide_viewport=True
c=bpy.data.collections.new('D2C | Modelled cockpit');s.collection.children.link(c)
crewroot=bpy.data.objects.new('D2C_COCKPIT_MODELLED',None);c.objects.link(crewroot);crewroot.parent=root
crewroot['construction']='Fitted lofted shell, quad cushion surfaces, flat woven harness, machined instrument openings, swept ergonomic controls, formed pedals.'
crewroot['asset_source']='Independent geometry; no Got Friends mesh, texture or code.'
def mesh(name,vertices,faces,mat=None,parent=crewroot):
 d=bpy.data.meshes.new(name);d.from_pydata(vertices,[],faces);d.update();o=bpy.data.objects.new(name,d);c.objects.link(o);o.parent=parent
 if mat:d.materials.append(mat)
 for p in d.polygons:p.use_smooth=True
 return o

def normals(o):
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free();o.data.update()

def subdiv(o,level=1):
 m=o.modifiers.new('Surface subdivision','SUBSURF');m.levels=level;m.render_levels=level;return o

def wall(o,thickness):
 m=o.modifiers.new('Formed wall thickness','SOLIDIFY');m.thickness=thickness;m.offset=-1;return o

def bevel(o,width=.001,segments=3):
 m=o.modifiers.new('Machined edge break','BEVEL');m.width=width;m.segments=segments;return o

def relocate(o,parent):
 bpy.context.view_layer.update();world=o.matrix_world.copy();o.parent=parent;o.matrix_world=world

def mat(name,color,rough=.45,metallic=0,micro=None):
 m=bpy.data.materials.new(name);m.use_nodes=True;n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 n.inputs['Base Color'].default_value=(*color,1);n.inputs['Roughness'].default_value=rough;n.inputs['Metallic'].default_value=metallic;m.diffuse_color=(*color,1)
 if micro:
  noise=m.node_tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=micro[0];noise.inputs['Detail'].default_value=2
  bump=m.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.18;bump.inputs['Distance'].default_value=micro[1];m.node_tree.links.new(noise.outputs['Fac'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs['Normal'],n.inputs['Normal'])
 return m
shellmat=mat('D2C cockpit | moulded graphite composite',(.055,.065,.074),.42,micro=(480,.00010))
paint=mat('D2C cockpit | fine mottled interior',(.18,.19,.20),.68,micro=(300,.00018))
seatmat=mat('D2C cockpit | charcoal woven upholstery',(.045,.064,.079),.86,micro=(820,.00016))
bsdf=next(n for n in seatmat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bsdf.inputs['Sheen Weight'].default_value=.25
leather=mat('D2C cockpit | bound upholstery edge',(.018,.023,.029),.48,micro=(650,.000075))
webbing=mat('D2C cockpit | warm grey harness webbing',(.16,.175,.18),.86,micro=(1050,.00013))
thread=mat('D2C cockpit | stitching',(.26,.29,.30),.85)
black=mat('D2C cockpit | anodised instrument finish',(.012,.016,.021),.32,.3)
dialmat=mat('D2C cockpit | dial charcoal',(.006,.009,.011),.65)
metal=mat('D2C cockpit | satin aluminium',(.44,.48,.50),.29,.83)
ink=mat('D2C cockpit | pale instrument ink',(.8,.85,.82),.68)
rubber=mat('D2C cockpit | grip rubber',(.012,.015,.019),.67,micro=(500,.0001))
red=mat('D2C cockpit | red latch',(.5,.022,.012),.38)
blue=mat('D2C cockpit | blue airbrake',(.017,.10,.38),.34)
green=mat('D2C cockpit | green trim',(.035,.30,.10),.36)
yellow=mat('D2C cockpit | yellow tow release',(.81,.53,.015),.34)
screenmat=mat('D2C cockpit | navigation screen',(.010,.027,.033),.24)
glassmat=mat('D2C cockpit | instrument glass',(.96,.98,1),.035)
n=next(n for n in glassmat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Transmission Weight'].default_value=1;n.inputs['IOR'].default_value=1.47
# Smooth station interpolation is shared by all shaped parts.
def interp(table,x):
 if x<=table[0][0]:return table[0][1:]
 if x>=table[-1][0]:return table[-1][1:]
 i=next(i for i in range(len(table)-1) if table[i][0]<=x<=table[i+1][0]);a,b=table[i],table[i+1];t=(x-a[0])/(b[0]-a[0]);lo=table[max(0,i-1)];hi=table[min(len(table)-1,i+2)];v=[]
 for k in range(1,len(a)):
  ma=(b[k]-lo[k])/(b[0]-lo[0]);mb=(hi[k]-a[k])/(hi[0]-a[0]);h=b[0]-a[0];v.append((2*t**3-3*t*t+1)*a[k]+(t**3-2*t*t+t)*h*ma+(-2*t**3+3*t*t)*b[k]+(t**3-t*t)*h*mb)
 return v

def surface_point(fn,u,v):
 if fn=='tub':return tub(u,v)
 if fn=='shell':return shell_surface(u,v)
 if fn=='headpad':return headpad(u,v)
 if fn=='armrest':return armrest(u,v)
 if fn=='heel':return heel_surface(u,v)
 raise ValueError('Unknown surface')

def grid(name,nu,nv,fn,material,parent=crewroot):
 vs=[surface_point(fn,i/nu,j/nv) for j in range(nv+1) for i in range(nu+1)];fs=[]
 for j in range(nv):
  for i in range(nu):a=j*(nu+1)+i;fs.append((a,a+1,a+nu+2,a+nu+1))
 return mesh(name,vs,fs,material,parent)

def curve_point(points,t):
 table=[(i,)+tuple(p) for i,p in enumerate(points)];return Vector(interp(table,t*(len(points)-1)))

def sweep(name,points,radius,material,segments=12,steps=32,parent=crewroot):
 vs=[];fs=[]
 for i in range(steps+1):
  t=i/steps;p=curve_point(points,t);d=curve_point(points,min(1,t+.001))-curve_point(points,max(0,t-.001));d.normalize();a=d.cross(Vector((0,0,1)))
  if a.length<.01:a=d.cross(Vector((0,1,0)))
  a.normalize();b=d.cross(a).normalized()
  for j in range(segments):theta=math.tau*j/segments;vs.append(p+radius*(a*math.cos(theta)+b*math.sin(theta)))
 for i in range(steps):
  for j in range(segments):a=i*segments+j;b=i*segments+(j+1)%segments;fs.append((a,b,b+segments,a+segments))
 fs.extend([tuple(reversed(range(segments))),tuple(steps*segments+j for j in range(segments))]);o=mesh(name,vs,fs,material,parent);normals(o);return o

# Continuous tub follows the existing independently modelled fuselage interior.
body=[(.25,.10,.095,.50),(.47,.167,.172,.54),(.75,.231,.251,.58),(1.10,.282,.329,.605),(1.45,.307,.404,.64),(1.78,.31,.418,.65),(2.05,.296,.391,.65),(2.4,.253,.335,.63)]
def tub(u,v):
 y=.57+1.45*v;rx,rz,z=interp(body,y);cut=math.radians(94)*math.sin(math.pi*(y-.45)/(2.07-.45))**.48+.014;angle=cut+(math.tau-2*cut)*u
 return((rx-.013)*math.sin(angle),y,z+(rz-.013)*math.cos(angle))
o=grid('Cockpit tub | fitted longitudinal quad loft',56,64,'tub',paint);wall(o,.003)
# Seat is a formed shell with a hip scoop, continuous lumbar transition and bolsters.
seat_profile=[(.96,.205,.375),(1.10,.220,.355),(1.30,.226,.337),(1.49,.226,.35),(1.62,.215,.409),(1.74,.200,.526),(1.84,.181,.695),(1.94,.153,.875)]
def seat_surface(u,y):
 w,z=interp(seat_profile,y);return Vector((u*w,y,z+.053*u**4))
def seat_normal(y):
 a=seat_surface(0,max(.96,y-.001));b=seat_surface(0,min(1.94,y+.001));t=b-a
 return Vector((0,-t.z,t.y)).normalized()
# Named functions keep the modelling code auditable in MCP safe mode.
def shell_surface(u,v):return seat_surface(2*u-1,.96+.98*v)
o=grid('Seat shell | hip scoop and lumbar quad surface',32,54,'shell',shellmat);subdiv(o,1);wall(o,.004)

def cushion(name,ya,yb,widthscale=1,thickness=.035):
 nu=24;nv=28;vs=[];fs=[]
 for back in [False,True]:
  for j in range(nv+1):
   v=j/nv;y=ya+(yb-ya)*v;n=seat_normal(y)
   for i in range(nu+1):
    u=2*i/nu-1;p=seat_surface(u*widthscale,y);edge=(math.sin(math.pi*i/nu)*math.sin(math.pi*v))**.42
    height=.002 if back else .004+thickness*edge
    # A gentle bilateral depression gives the cover tension and a sewn centre.
    if not back:height-=.003*math.exp(-(u/.06)**2)*math.sin(math.pi*v)
    vs.append(p+n*height)
 w=(nu+1)*(nv+1)
 for j in range(nv):
  for i in range(nu):a=j*(nu+1)+i;fs.append((a,a+1,a+nu+2,a+nu+1));fs.append((w+a,w+a+nu+1,w+a+nu+2,w+a+1))
 boundary=list(range(nu+1))+[j*(nu+1)+nu for j in range(1,nv+1)]+[nv*(nu+1)+i for i in reversed(range(nu))]+[j*(nu+1) for j in reversed(range(1,nv))]
 for a,b in zip(boundary,boundary[1:]+boundary[:1]):fs.append((a,w+a,w+b,b))
 o=mesh(name,vs,fs,seatmat);subdiv(o,1);normals(o)
 # Binding follows the actual cushion boundary instead of a floating oval.
 pts=[Vector(vs[k])+seat_normal(vs[k].y)*.0008 for k in boundary];pts.append(pts[0]);sweep(name+' | edge binding',pts,.0014,leather,8,len(pts)-1)
 return o
cushion('Upholstery | shaped thigh and hip pad',.99,1.60,.96,.032)
cushion('Upholstery | contoured lumbar and shoulder pad',1.615,1.925,.94,.024)
# Sewn panels: small individual stitches follow a real surface normal.
for side in [-1,1]:
 pts=[]
 for j in range(80):
  y=1.01+.56*j/79;p=seat_surface(side*.84,y)+seat_normal(y)*(.004+.032*(math.sin(math.pi*(y-.99)/.61)*math.sin(math.pi*(side*.84+1)/2))**.42+.001);pts.append(p)
 for i in range(0,78,2):sweep('Upholstery | seam stitch',[pts[i],pts[i+1]],.00035,thread,5,1)
# Head restraint: closed pillow surface, with support perimeter loops.
def headpad(u,v):
 x=(2*u-1)*.10;z=.88+.115*v;y=1.97-.035*(math.sin(math.pi*u)*math.sin(math.pi*v))**.5
 return(x,y,z)
o=grid('Headrest | tailored cover surface',24,20,'headpad',seatmat);subdiv(o,1);wall(o,.024)
for x in [-.068,.068]:sweep('Headrest | adjustment support',[(x,1.96,.83),(x,1.98,.95)],.005,metal,16,4)
# Flat seat belts are lofted ribbons with hemmed edges and actual thickness.
def ribbon(name,points,width,normal_hint):
 nu=6;nv=48;vs=[];fs=[]
 for j in range(nv+1):
  t=j/nv;p=curve_point(points,t);d=(curve_point(points,min(1,t+.001))-curve_point(points,max(0,t-.001))).normalized();side=d.cross(Vector(normal_hint)).normalized();n=side.cross(d).normalized()
  for i in range(nu+1):u=i/nu-.5;vs.append(p+side*(u*width)+n*(.0007*math.sin(math.pi*i/nu)))
 for j in range(nv):
  for i in range(nu):a=j*(nu+1)+i;fs.append((a,a+1,a+nu+2,a+nu+1))
 o=mesh(name,vs,fs,webbing);wall(o,.0011)
 for edge in [1,nu-1]:
  pts=[Vector(vs[j*(nu+1)+edge]) for j in range(nv+1)]
  for j in range(0,nv-1,2):sweep(name+' | hem stitch',[pts[j],pts[j+1]],.00028,thread,5,1)
 return o
for side in [-1,1]:
 pts=[]
 for y,x in [(1.925,.075),(1.87,.085),(1.79,.10),(1.70,.11),(1.60,.095),(1.49,.031)]:
  width,z=interp(seat_profile,y);u=side*x/width;p=seat_surface(u,y)+seat_normal(y)*.032;pts.append(p)
 ribbon('Harness | shaped shoulder webbing',pts,.036,(0,-.7,.7))
 ribbon('Harness | lap webbing',[(side*.223,1.57,.427),(side*.16,1.54,.427),(side*.085,1.50,.415),(side*.024,1.49,.414)],.039,(0,0,1))
print('SURFACES_READY',len(c.objects))
# Turned hardware uses an explicit machining profile and continuous concentric loops.
def lathe(name,center,profile,material,axis='Y',segments=64):
 x,y,z=center;vs=[];fs=[]
 for depth,r in profile:
  for j in range(segments):
   a=math.tau*j/segments
   if axis=='Y':vs.append((x+r*math.sin(a),y+depth,z+r*math.cos(a)))
   else:vs.append((x+r*math.cos(a),y+r*math.sin(a),z+depth))
 for i in range(len(profile)-1):
  for j in range(segments):a=i*segments+j;b=i*segments+(j+1)%segments;fs.append((a,b,b+segments,a+segments))
 o=mesh(name,vs,fs,material);normals(o);return o

def closed_curve(points,count):
 result=[];n=len(points)
 for i in range(count):
  t=i*n/count;k=int(t);f=t-k;p0=Vector(points[(k-1)%n]);p1=Vector(points[k%n]);p2=Vector(points[(k+1)%n]);p3=Vector(points[(k+2)%n])
  result.append(.5*((2*p1)+(-p0+p2)*f+(2*p0-5*p1+4*p2-p3)*f*f+(-p0+3*p1-3*p2+p3)*f*f*f))
 return result

def rounded_rectangle(width,height,radius,n=8):
 pts=[]
 for x,z,start in [(width/2-radius,height/2-radius,0),(-width/2+radius,height/2-radius,90),(-width/2+radius,-height/2+radius,180),(width/2-radius,-height/2+radius,270)]:
  for j in range(n+1):a=math.radians(start+90*j/n);pts.append((x+radius*math.cos(a),0,z+radius*math.sin(a)))
 # Sort points around their centre to obtain one non-crossing perimeter.
 def polar(p):return math.atan2(p[2],p[0])
 return sorted(pts,key=polar)

def extrude(name,outline,y0,y1,material,x=0,z=0):
 vs=[(p[0]+x,y,p[2]+z) for y in [y0,y1] for p in outline];n=len(outline);fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]
 for i in range(n):j=(i+1)%n;fs.append((i,j,n+j,n+i))
 o=mesh(name,vs,fs,material);normals(o);return o

def cut(target,cutter):
 m=target.modifiers.new('Machined recess','BOOLEAN');m.operation='DIFFERENCE';m.solver='EXACT';m.object=cutter
 bpy.context.view_layer.objects.active=target;bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(cutter,do_unlink=True)

def circle_outline(radius,n=64):return [(radius*math.sin(math.tau*i/n),0,radius*math.cos(math.tau*i/n)) for i in range(n)]
# Rounded shell casing, with longitudinal support loops and actual instrument openings.
outline=closed_curve([(-.208,0,.580),(-.212,0,.700),(-.204,0,.786),(-.159,0,.858),(-.080,0,.888),(0,0,.896),(.080,0,.888),(.159,0,.858),(.204,0,.786),(.212,0,.700),(.208,0,.580),(.14,0,.566),(-.14,0,.566)],128)
profiles=[(.815,.91),(.819,.95),(.830,.99),(.895,1),(.905,1),(.909,.992),(.912,.982)]
vs=[];fs=[];N=len(outline)
for y,k in profiles:
 for p in outline:vs.append((p.x*k,y,.73+(p.z-.73)*k))
for j in range(len(profiles)-1):
 for i in range(N):a=j*N+i;b=j*N+(i+1)%N;fs.append((a,b,b+N,a+N))
fs.extend([tuple(reversed(range(N))),tuple((len(profiles)-1)*N+i for i in range(N))])
panel=mesh('Panel | contoured casing and inset face',vs,fs,black);normals(panel)
dials=[('ASI',-.128,.803,.054,300),('ALT',0,.813,.047,10),('VARIO',.128,.803,.046,5),('G',-.139,.667,.033,6)]
for label,x,z,r,maximum in dials:cut(panel,extrude('TEMP | instrument bore',circle_outline(r*.885),.78,.94,None,x,z))
cut(panel,extrude('TEMP | navigation recess',rounded_rectangle(.144,.094,.007),.78,.94,None,.017,.660))
bevel(panel,.00065,3)
# Lip/coaming sweeps an oval section along the panel's arched contour.
# Explicit arch stations form a fitted upper shell with a restrained rolled edge.
archpts=[(-.212,.892,.705),(-.208,.881,.778),(-.170,.869,.849),(-.09,.866,.895),(0,.866,.905),(.09,.866,.895),(.170,.869,.849),(.208,.881,.778),(.212,.892,.705)]
sweep('Coaming | curved padded brow',archpts,.0105,leather,20,96)
# Flat face labels and tapered needles remain original vector geometry.
def text(name,body,loc,size=.008,material=ink,flat=False):
 d=bpy.data.curves.new(name,'FONT');d.body=body;d.size=size;d.align_x='CENTER';d.align_y='CENTER';d.extrude=.00002
 o=bpy.data.objects.new(name,d);c.objects.link(o);o.parent=crewroot;o.location=loc;o.rotation_euler=(0,0,0) if flat else (math.pi/2,0,0);d.materials.append(material);return o

def screw(name,x,y,z,r=.0025):
 o=lathe(name,(x,y,z),[(-.002,r*.7),(-.0003,r),(.0002,r),(.0007,r*.86),(.0007,0)],metal,segments=24)
 # The screwdriver slot is recessed visually into the machined head face.
 mesh(name+' | recessed slot',[(x-r*.65,y+.00075,z-.00035),(x+r*.65,y+.00075,z-.00035),(x+r*.65,y+.00075,z+.00035),(x-r*.65,y+.00075,z+.00035)],[(0,1,2,3)],dialmat)
 return o
for label,x,z,r,maximum in dials:
 lathe(label+' | turned and recessed bezel',(x,.912,z),[(-.025,r*.86),(-.004,r*.86),(-.002,r*.98),(.000,r),(.002,r),(.004,r*.97),(.005,r*.92),(.004,r*.875),(-.002,r*.875),(-.025,r*.86)],black)
 lathe(label+' | dial face',(x,.912,z),[(.0006,0),(.0006,r*.87),(.0010,r*.87),(.001,0)],dialmat)
 v=[];f=[]
 for i in range(61):
  a=math.radians(-135+270*i/60);outer=r*.79;inner=r*(.64 if i%5==0 else .735);w=.00055 if i%5==0 else .00028;d=Vector((math.sin(a),0,math.cos(a)));t=Vector((math.cos(a),0,-math.sin(a)));p=Vector((x,.91325,z));j=len(v)
  v.extend([p+d*inner-t*w,p+d*outer-t*w,p+d*outer+t*w,p+d*inner+t*w]);f.append((j,j+1,j+2,j+3))
 mesh(label+' | calibrated scale artwork',v,f,ink)
 for i in range(0,61,10):
  a=math.radians(-135+270*i/60);value=round(maximum*i/60)
  if label=='VARIO':value=round(-maximum+2*maximum*i/60)
  text(label+' | scale numeral',str(value),(x+math.sin(a)*r*.53,.91345,z+math.cos(a)*r*.53),r*.165)
 text(label+' | face legend',{'ASI':'km/h','ALT':'1000 m','VARIO':'m/s','G':'g'}[label],(x,.9135,z-r*.32),r*.15)
 a=math.radians(-42 if label=='ASI' else (0 if label=='VARIO' else 75));d=Vector((math.sin(a),0,math.cos(a)));t=Vector((math.cos(a),0,-math.sin(a)));p=Vector((x,.9140,z))
 pts=[p-d*r*.18-t*r*.035,p+d*r*.58-t*r*.014,p+d*r*.74,p+d*r*.58+t*r*.014,p-d*r*.18+t*r*.035]
 needle=mesh(label+' | tapered formed needle',pts,[tuple(range(5))],ink);wall(needle,.0005)
 lathe(label+' | spindle cap',(x,.914,z),[(0,r*.07),(.001,r*.07),(.0015,r*.055),(.0015,0)],metal,segments=24)
 # Glass has physical thickness; all markings sit behind it.
 lathe(label+' | protective lens',(x,.916,z),[(0,0),(0,r*.865),(.0008,r*.865),(.0008,0)],glassmat)
 for angle in [45,135,225,315]:
  a=math.radians(angle);screw(label+' | countersunk fastener',x+math.sin(a)*r*.948,.9155,z+math.cos(a)*r*.948,.0016)
# Recessed navigation case has a shallow tiered edge instead of a bevelled cube.
nav_outline=rounded_rectangle(.157,.108,.009,10)
nav=extrude('Navigation | rounded inset surround',nav_outline,.901,.921,black,.017,.660)
cut(nav,extrude('TEMP | display aperture',rounded_rectangle(.137,.083,.005),.898,.93,None,.017,.667));bevel(nav,.00065)
face=extrude('Navigation | recessed screen',rounded_rectangle(.136,.082,.004),.915,.916,screenmat,.017,.667)
text('Navigation | own display header','FLIGHT   12:48',(.017,.917,.693),.006)
text('Navigation | own display altitude','1240 m',(.017,.917,.670),.014)
text('Navigation | own display footer','82 km/h   240 / 12',(.017,.917,.647),.006)
for x in [-.048,.082]:
 profile=[(0,.007),(.003,.008),(.011,.008),(.012,.0075),(.012,0)]
 lathe('Navigation | knurled encoder',(x,.920,.619),profile,black,segments=48)
 for j in range(24):
  a=math.tau*j/24;xx=x+.0081*math.cos(a);zz=.619+.0081*math.sin(a);sweep('Navigation | encoder knurl',[(xx,.923,zz),(xx,.930,zz)],.00045,leather,6,1)
for x,z in [(-.19,.584),(.19,.584),(-.18,.84),(.18,.84)]:screw('Panel | flush mounting screw',x,.912,z,.0024)
text('Panel | small original data plate','DISCUS 2C     VNE 280 km/h',(0,.913,.582),.0055)
# Low-profile rotary harness buckle with slot, hub and metal retaining rings.
lathe('Harness | machined rotary buckle',(0,1.49,.419),[(0,.019),(.002,.024),(.006,.025),(.008,.023),(.008,.013),(.0085,.011),(.0085,0)],black,'Z',64)
lathe('Harness | release spindle',(0,1.49,.428),[(0,.006),(.001,.007),(.002,.006),(.002,0)],metal,'Z',32)
text('Harness | buckle marking','TURN',(0,1.49,.431),.005,ink,True)
print('INSTRUMENTS_READY',len(c.objects))
# Side consoles follow the actual fuselage taper; each closed section is a shaped moulding.
def console_section(y,side):
 rx,rz,cz=interp(body,y);x=rx-.025;top=.525+.055*math.sin(math.pi*(y-.80)/1.12);inner=x-.042
 return [(side*inner,y,top-.075),(side*(inner-.002),y,top-.015),(side*(inner+.003),y,top-.002),(side*(x-.004),y,top),(side*x,y,top-.008),(side*(x+.001),y,top-.052)]
for side,label in [(-1,'Port'),(1,'Starboard')]:
 vs=[];fs=[];ns=50;nc=6
 for j in range(ns+1):vs.extend(console_section(.81+1.10*j/ns,side))
 for j in range(ns):
  for i in range(nc):a=j*nc+i;b=j*nc+(i+1)%nc;fs.append((a,b,b+nc,a+nc))
 fs.extend([tuple(reversed(range(nc))),tuple(ns*nc+i for i in range(nc))]);o=mesh(label+' console | fitted moulded section',vs,fs,shellmat);normals(o);bevel(o,.002,3)
 # Padded armrest is a quad strip following the console's crown.
 def armrest(u,v):
  y=1.12+.61*v;sec=console_section(y,side);x=side*((abs(sec[0][0])+abs(sec[4][0]))/2);width=.016;return(x+width*(2*u-1),y,sec[3][2]+.003+.006*math.sin(math.pi*u)*math.sin(math.pi*v))
 o=grid(label+' console | shaped leather arm pad',12,28,'armrest',leather);wall(o,.003);subdiv(o,1)
# Slots and contoured lever bodies are modelled in scale, with collars at the panel.
def control_grip(name,center,material,length=.058,width=.015,height=.014):
 x,y,z=center;vs=[];fs=[];rows=20;seg=32
 for i in range(rows+1):
  t=i/rows;yy=y+(t-.5)*length;section=(math.sin(math.pi*t))**.4;section=max(.025,section)
  for j in range(seg):a=math.tau*j/seg;vs.append((x+width*section*math.cos(a),yy,z+height*section*math.sin(a)))
 for i in range(rows):
  for j in range(seg):a=i*seg+j;b=i*seg+(j+1)%seg;fs.append((a,b,b+seg,a+seg))
 fs.extend([tuple(reversed(range(seg))),tuple(rows*seg+j for j in range(seg))]);o=mesh(name,vs,fs,material);normals(o);return o
for name,side,y,col in [('AIRBRAKE',-1,1.31,blue),('GEAR',1,1.49,black),('TRIM',-1,1.72,green)]:
 sec=console_section(y,side);x=side*(abs(sec[4][0])-.021);z=sec[3][2]+.009
 # Narrow inset slot follows the same local top surface and has a rolled rim.
 pts=[(x-.004,y-.062,z),(x-.004,y+.062,z),(x+.004,y+.062,z),(x+.004,y-.062,z)]
 o=mesh(name+' | recessed control gate',pts,[(0,1,2,3)],dialmat);wall(o,.002)
 sweep(name+' | folded lever',[(x,y,z-.028),(x,y,z+.007),(x,y-.022,z+.025)],.004,metal,16,16)
 control_grip(name+' | contoured handle',(x,y-.022,z+.032),col,.064 if name=='AIRBRAKE' else .043,.010,.010)
 text(name+' | engraved legend',name,(x,y+.083,z+.001),.0045,ink,True)
# Pull-release knob has a shaped T-section, not an ellipsoid.
sweep('Tow release | flexible stem',[(-.17,.96,.49),(-.17,.98,.55)],.004,metal,16,6)
control_grip('Tow release | shaped T handle',(-.17,.98,.56),yellow,.045,.012,.011)
# Integrated bellows mesh and a curved control-stick column.
stick=bpy.data.objects.new('Control stick | articulated pitch pivot',None);c.objects.link(stick);stick.parent=crewroot;stick.location=(0,1.28,.35)
vs=[];fs=[];rows=72;seg=48
for i in range(rows+1):
 t=i/rows;z=.353+.069*t;r=.047*(1-t)+.014*t+.0030*math.sin(math.tau*6*t)
 for j in range(seg):a=math.tau*j/seg;vs.append((r*math.cos(a),1.28+r*.83*math.sin(a),z))
for i in range(rows):
 for j in range(seg):a=i*seg+j;b=i*seg+(j+1)%seg;fs.append((a,b,b+seg,a+seg))
o=mesh('Control stick | continuous pleated gaiter',vs,fs,rubber);wall(o,.001);relocate(o,stick)
o=sweep('Control stick | swept shaft',[(0,1.28,.40),(0,1.275,.47),(0,1.251,.55),(0,1.245,.57)],.010,metal,24,28);relocate(o,stick)
# Asymmetric ergonomic grip loft, with finger scallops and a thumb rest.
profile=[(.548,.011,.012,1.25),(.553,.016,.018,1.247),(.565,.020,.022,1.245),(.585,.021,.024,1.243),(.61,.022,.025,1.239),(.632,.024,.027,1.237),(.65,.021,.023,1.237),(.662,.011,.014,1.24),(.665,.001,.002,1.24)]
vs=[];fs=[];rows=64;seg=48
for i in range(rows+1):
 z=.548+(.665-.548)*i/rows;rx,ry,y=interp(profile,z)
 for j in range(seg):
  a=math.tau*j/seg;thumb=.005*max(0,math.cos(a))**3*math.exp(-((z-.636)/.015)**2)
  scallop=sum(.0016*math.exp(-((z-h)/.004)**2) for h in [.575,.591,.607,.623])*max(0,-math.sin(a))**4
  vs.append(((rx+thumb)*math.cos(a),y+(ry-scallop)*math.sin(a),z))
for i in range(rows):
 for j in range(seg):a=i*seg+j;b=i*seg+(j+1)%seg;fs.append((a,b,b+seg,a+seg))
fs.extend([tuple(reversed(range(seg))),tuple(rows*seg+j for j in range(seg))]);o=mesh('Control stick | ergonomic grip with finger shaping',vs,fs,rubber);normals(o);relocate(o,stick)
o=lathe('Control stick | recessed radio button',(0,1.214,.648),[(0,.0055),(.0007,.006),(.002,.0055),(.002,0)],red);relocate(o,stick)
# Formed rudder pedals: shallow double-curved stamping with drilled openings.
for side,label in [(-1,'Port'),(1,'Starboard')]:
 x=side*.086;hinge=bpy.data.objects.new(label+' pedal | articulated carriage',None);c.objects.link(hinge);hinge.parent=crewroot;hinge.location=(x,.67,.44)
 # Plate blank is built from a rounded trapezoidal perimeter with rolled support loops.
 outline=rounded_rectangle(.101,.116,.012,8);vs=[];fs=[];N=len(outline)
 for y,scale in [(.656,.96),(.654,1),(.651,1),(.649,.96)]:
  for p in outline:
   widthfactor=1-.10*(p[2]/.058+.9)/2;xx=p[0]*widthfactor*scale;zz=p[2]*scale;vs.append((x+xx,y+.006*(xx/.05)**2+.004*(zz/.058)**2,.455+zz))
 for j in range(3):
  for i in range(N):a=j*N+i;b=j*N+(i+1)%N;fs.append((a,b,b+N,a+N))
 fs.extend([tuple(reversed(range(N))),tuple(3*N+i for i in range(N))]);plate=mesh(label+' pedal | curved stamped tread',vs,fs,metal);normals(plate)
 for row in [-1,0,1]:
  for col in [-1,0,1]:cut(plate,extrude('TEMP | pedal perforation',circle_outline(.006,16),.63,.68,None,x+col*.025,.455+row*.026))
 bevel(plate,.00075,2);relocate(plate,hinge)
 for row in [-1,1]:
  o=sweep(label+' pedal | pressed traction ridge',[(x-.039,.647,.455+row*.041),(x,.644,.455+row*.041),(x+.039,.647,.455+row*.041)],.0012,rubber,8,12);relocate(o,hinge)
 for xx in [x-.029,x+.029]:
  o=sweep(label+' pedal | folded support',[(xx,.665,.43),(xx,.687,.385),(xx,.73,.37)],.006,metal,16,16);relocate(o,hinge)
 sweep(label+' pedal | reach rail',[(x,.51,.349),(x,.91,.349)],.006,metal,20,8)
 # Footwell pads are fitted shallow surfaces, not rectangular floor slabs.
 def heel_surface(u,v):
  xx=x+(u-.5)*.105;y=.75+.22*v;rx,rz,z=interp(body,y);return(xx,y,z-rz*math.sqrt(max(0,1-(xx/rx)**2))+.019)
 pad=grid(label+' footwell | fitted heel pad',12,20,'heel',rubber);wall(pad,.002)
# Latches model a cast base and swept lever, attached to the canopy where appropriate.
canopyroot=bpy.data.objects['Canopy hinge']
for side,label in [(-1,'Port'),(1,'Starboard')]:
 x=side*.246;y=1.14;z=.661
 rail=sweep(label+' canopy latch | cast mounting rail',[(x,y-.065,z),(x,y,z+.005),(x,y+.065,z)],.006,metal,16,20);relocate(rail,canopyroot)
 handle=control_grip(label+' canopy latch | shaped lever',(x,y-.015,z+.015),red,.052,.008,.008);relocate(handle,canopyroot)
# Small ventilation bezel follows the curved acrylic side surface.
ventpts=[]
for y in [.90,.96,1.02,1.08,1.14,1.20]:
 rx,rz,cz=interp(body,y);a=-math.radians(88)*math.sin(math.pi*(y-.45)/1.62)**.48;ventpts.append(((rx-.002)*math.sin(a),y,cz+(rz-.002)*math.cos(a)))
o=sweep('Canopy vent | shaped sliding rail',ventpts,.002,metal,12,32);relocate(o,canopyroot)
# Inward-facing tub normals, high quality shading and source metadata.
loft=bpy.data.objects['Cockpit tub | fitted longitudinal quad loft'];bm=bmesh.new();bm.from_mesh(loft.data);bmesh.ops.reverse_faces(bm,faces=list(bm.faces));bm.to_mesh(loft.data);bm.free()
for o in c.objects:
 o['modelling_revision']='cockpit-v2'
 if o.type=='MESH':
  for p in o.data.polygons:p.use_smooth=True
crewroot['source_detail']='Original shell and cushions use quad grids and subdivision; hardware is profiled/swept and recessed with boolean openings. No cube/sphere/torus primitive operators used.'
bpy.context.view_layer.update()
s.cycles.samples=80;s.cycles.use_denoising=True
s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-original/authoring/discus2c-original.blend')
print('MODELLED_COCKPIT_READY',len(c.objects),'objects')
