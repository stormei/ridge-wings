"""Fresh Discus reconstruction. Uses manually authored sections and reference measurements.
No third-party mesh, UV, material or image data is read by this script.
Native frame: X span; +Y aft; Z up. Reference measurements influence proportions.
"""
import bpy,bmesh,math
from mathutils import Vector
s=bpy.data.scenes.new('Discus | Rebuilt from reference');bpy.context.window.scene=s
for old in list(bpy.data.scenes):
 if old!=s:bpy.data.scenes.remove(old)
for o in list(bpy.data.objects):bpy.data.objects.remove(o,do_unlink=True)
s.unit_settings.system='METRIC';s.unit_settings.scale_length=1
coll=bpy.data.collections.new('REBUILD | Authored aircraft');s.collection.children.link(coll)
root=bpy.data.objects.new('DISCUS_REBUILT',None);coll.objects.link(root)
root['authorship']='Fresh parametric surfaces; imported reference observed and measured; no source mesh or artwork reused.'
root['coordinate_frame']='Metres, X span, positive Y aft, Z up; nose Y=-1.98'
def mat(name,col,rough=.4,metal=0,trans=0):
 m=bpy.data.materials.new('RB | '+name);m.use_nodes=True;n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(*col,1);n.inputs['Roughness'].default_value=rough;n.inputs['Metallic'].default_value=metal
 if trans:n.inputs['Transmission Weight'].default_value=trans;n.inputs['IOR'].default_value=1.47
 m.diffuse_color=(*col,1);return m
white=mat('White gelcoat',(.82,.84,.85),.22);black=mat('Satin black',(.017,.022,.026),.48);carbon=mat('Moulded composite',(.045,.052,.055),.48);fabric=mat('Charcoal fabric',(.055,.064,.075),.93);piping=mat('Upholstery edge',(.016,.021,.025),.8);rubber=mat('Rubber',(.009,.012,.014),.8);alloy=mat('Machined alloy',(.40,.45,.49),.27,.8);blue=mat('Blue control',(.018,.16,.55),.35);red=mat('Red control',(.65,.026,.018),.36);green=mat('Green control',(.045,.32,.07),.4);yellow=mat('Yellow control',(.9,.58,.018),.4);glass=mat('Acrylic',(.92,.97,1),.025,0,1);ink=mat('Pale engraving',(.79,.84,.81),.55)
# Fine physically scaled surface grain, all procedural and newly authored.
for m,scale,strength in [(carbon,850,.15),(fabric,1400,.24),(rubber,1100,.15)]:
 n=m.node_tree.nodes;l=m.node_tree.links;p=next(n for n in n if n.type=='BSDF_PRINCIPLED');tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=scale;tex.inputs['Detail'].default_value=2;bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=strength;bump.inputs['Distance'].default_value=.00028;l.new(tex.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],p.inputs['Normal'])
def mesh(name,v,f,m=white,parent=root):
 d=bpy.data.meshes.new(name);d.from_pydata(v,[],f);d.update();bm=bmesh.new();bm.from_mesh(d);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-7);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(d);bm.free();o=bpy.data.objects.new('RB | '+name,d);coll.objects.link(o);o.parent=parent
 if m:d.materials.append(m)
 for p in d.polygons:p.use_smooth=True
 return o
def bevel(o,r=.001,seg=3):
 mod=o.modifiers.new('Edge fillet','BEVEL');mod.width=r;mod.segments=seg;return o
def solid(o,t=.003):
 a=o.modifiers.new('Laminate wall','SOLIDIFY');a.thickness=t;return o
def sub(o,n=1):
 a=o.modifiers.new('Surface refinement','SUBSURF');a.levels=n;a.render_levels=n;return o
def interp(tab,x):
 if x<=tab[0][0]:return tab[0][1:]
 if x>=tab[-1][0]:return tab[-1][1:]
 i=next(i for i in range(len(tab)-1) if tab[i][0]<=x<=tab[i+1][0]);a,b=tab[i],tab[i+1];u=(x-a[0])/(b[0]-a[0]);out=[]
 for k in range(1,len(a)):
  lo=tab[max(0,i-1)];hi=tab[min(len(tab)-1,i+2)];ma=(b[k]-lo[k])/(b[0]-lo[0]);mb=(hi[k]-a[k])/(hi[0]-a[0]);h=b[0]-a[0];out.append((2*u**3-3*u*u+1)*a[k]+(u**3-2*u*u+u)*h*ma+(-2*u**3+3*u*u)*b[k]+(u**3-u*u)*h*mb)
 return out
def line(name,pts,r,material=black,closed=False,parent=root):
 d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=3;p=d.splines.new('POLY');p.points.add(len(pts)-1)
 for q,v in zip(p.points,pts):q.co=(*v,1)
 p.use_cyclic_u=closed;o=bpy.data.objects.new('RB | '+name,d);coll.objects.link(o);o.parent=parent;d.materials.append(material);return o
def round_outline(w,h,r,n=12):
 pts=[]
 for cx,cz,a in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
  for j in range(n+1):t=math.radians(a+j*90/n);pts.append((cx+r*math.cos(t),cz+r*math.sin(t)))
 return pts
def plate(name,outline,ya,yb,m=black,x=0,z=0):
 n=len(outline);v=[(x+xx,y,z+zz) for y in [ya,yb] for xx,zz in outline];f=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)];o=mesh(name,v,f,m)
 for p in o.data.polygons:
  if abs(p.normal.y)>.9:p.use_smooth=False
 return o
def lathe(name,loc,profile,m=black,n=48,axis='Y'):
 x,y,z=loc;v=[];f=[]
 for d,r in profile:
  for j in range(n):a=math.tau*j/n;v.append((x+r*math.sin(a),y+d,z+r*math.cos(a)) if axis=='Y' else ((x+d,y+r*math.sin(a),z+r*math.cos(a)) if axis=='X' else (x+r*math.sin(a),y+r*math.cos(a),z+d)))
 for i in range(len(profile)-1):
  for j in range(n):a=i*n+j;b=i*n+(j+1)%n;f.append((a,b,b+n,a+n))
 o=mesh(name,v,f,m)
 for p in o.data.polygons:
  if (abs(p.normal.y) if axis=='Y' else abs(p.normal.x) if axis=='X' else abs(p.normal.z))>.98:p.use_smooth=False
 return o
def bolt(name,pos,r=.0025,axis='Z'):
 return lathe(name,pos,[(0,0),(0,r),(.001,r),(.0015,r*.85),(.0015,0)],alloy,24,axis)
def label(body,loc,size=.005,m=ink,rotation=(math.pi/2,0,math.pi)):
 d=bpy.data.curves.new('Engraving '+body,'FONT');d.body=body;d.align_x='CENTER';d.align_y='CENTER';d.size=size;d.extrude=.00002;o=bpy.data.objects.new('RB | '+body,d);coll.objects.link(o);o.parent=root;o.location=loc;o.rotation_euler=rotation;d.materials.append(m);return o
# Fresh fuselage sections, with a true cockpit cut-out shared with the glazing.
# y, half-width, lower/upper ellipse radii about centreline, centre Z.
body=[(-1.98,.002,.005,.005,-.16),(-1.93,.05,.045,.045,-.16),(-1.8,.126,.10,.10,-.15),(-1.6,.223,.16,.20,-.125),(-1.35,.292,.23,.28,-.09),(-1.05,.337,.29,.34,-.04),(-.7,.354,.33,.405,-.015),(-.35,.355,.35,.425,-.012),(-.05,.335,.345,.405,-.012),(.25,.305,.31,.345,-.01),(.6,.255,.25,.27,.01),(1.05,.202,.19,.21,.025),(1.6,.151,.137,.145,.025),(2.3,.102,.09,.097,.02),(3.0,.073,.068,.069,.014),(3.6,.062,.06,.058,.01),(4.15,.054,.055,.052,.008),(4.6,.04,.041,.04,.01),(4.80,.002,.005,.005,.01)]
A=-1.57;B=.07
# Opening angle grows rapidly at the nose and closes at rear. It remains below the canopy arch.
cut_tab=[(A,0),(-1.5,.65),(-1.35,1.12),(-1.1,1.40),(-.8,1.51),(-.5,1.54),(-.2,1.46),(-.04,.99),(B,0)]
def cut_angle(y):return interp(cut_tab,y)[0] if A<y<B else 0

def hp(y,a,offset=0):
 w,low,up,cz=interp(body,y);c=math.cos(a);return ((w-offset)*math.sin(a),y,cz+((up-offset) if c>=0 else (low-offset))*c)
ys=sorted(set([-1.98+6.78*i/220 for i in range(221)]+[A,B]));N=72;v=[];f=[]
for y in ys:
 c=cut_angle(y)
 for j in range(N+1):v.append(hp(y,c+(math.tau-2*c)*j/N))
for i in range(len(ys)-1):
 for j in range(N):a=i*(N+1)+j;f.append((a,a+1,a+N+2,a+N+1))
fuselage=solid(mesh('Fuselage continuous station surface',v,f),.007)
cy=[A+(B-A)*i/100 for i in range(101)];v=[];f=[];N=40
for y in cy:
 c=cut_angle(y)
 for j in range(N+1):v.append(hp(y,c*(2*j/N-1),-.001))
for i in range(100):
 for j in range(N):a=i*(N+1)+j;f.append((a,a+N+1,a+N+2,a+1))
canopy=solid(mesh('Canopy acrylic surface',v,f,glass),.002)
rim=[hp(y,cut_angle(y)) for y in cy]+[hp(y,-cut_angle(y)) for y in reversed(cy)]
line('Canopy bonded frame',rim,.008,black,True);line('Cockpit sill seal',[(x,y,z-.005) for x,y,z in rim],.005,rubber,True)
# Inner tub: longitudinal quad skin with contoured footwell, side walls and seat floor.
tub=[(-1.85,.095,-.20,-.14),(-1.65,.195,-.255,-.065),(-1.4,.272,-.300,-.035),(-1.1,.313,-.319,-.007),(-.8,.328,-.325,.005),(-.5,.325,-.325,.013),(-.2,.306,-.29,.033),(.05,.245,-.18,.11),(.19,.13,.005,.17)]
v=[];f=[];L=90;N=44
for i in range(L+1):
 y=tub[0][0]+(tub[-1][0]-tub[0][0])*i/L;w,base,edge=interp(tub,y)
 for j in range(N+1):t=2*j/N-1;x=w*t;z=base+(edge-base)*abs(t)**3.8;v.append((x,y,z))
for i in range(L):
 for j in range(N):a=i*(N+1)+j;f.append((a,a+N+1,a+N+2,a+1))
solid(mesh('Fitted cockpit tub and footwell',v,f,carbon),.004)
# Shaped upholstery follows a reclining central meridian, rather than floating pads.
# y,z,half-width,thickness. Back rises forward-facing to 0.376m as in reference.
seatpath=[(-1.15,-.248,.142,.014),(-1.12,-.232,.178,.025),(-1.03,-.225,.185,.029),(-.85,-.225,.188,.029),(-.63,-.231,.185,.028),(-.51,-.232,.182,.026),(-.445,-.210,.186,.029),(-.37,-.138,.192,.032),(-.28,-.015,.199,.034),(-.18,.135,.194,.032),(-.08,.285,.174,.028),(-.045,.345,.137,.020),(-.038,.371,.103,.012)]
def seat_surface(name,stations,material):
 v=[];f=[];rows=100;columns=30
 # stations are indexed by an independent longitudinal parameter for the rising back.
 tab=[(i,p[0],p[1],p[2],p[3]) for i,p in enumerate(stations)]
 for i in range(rows+1):
  y,z,w,th=interp(tab,(len(stations)-1)*i/rows)
  for j in range(columns+1):
   u=2*j/columns-1;crown=th*(1-u*u)**.6;v.append((u*w,y,z+crown))
 for i in range(rows):
  for j in range(columns):a=i*(columns+1)+j;f.append((a,a+columns+1,a+columns+2,a+1))
 o=solid(mesh(name,v,f,material),.012);sub(o,1);return o
seat_surface('Continuous reclining cushion',seatpath,fabric)
seat_surface('Shaped seat composite backing',[(y+.012,z-.014,w+.009,th*.2) for y,z,w,th in seatpath],carbon)
for side in [-1,1]:
 pts=[(side*(w-.004),y,z+.008) for y,z,w,th in seatpath];line('Seat bound seam',pts,.0018,piping)
# Transverse stitched channels lie on the seat, not across free space.
for idx in [2,3,4,7,8,9,10]:
 y,z,w,th=seatpath[idx];pts=[]
 for j in range(33):u=-.94+1.88*j/32;pts.append((w*u,y-.0007,z+th*(1-u*u)**.6+.0005))
 line('Upholstery double stitch',pts,.00035,piping)
# Side bolsters: asymmetric section loft, rounded lip, deep fitted lower edge.
padtab=[(-1.35,.255,-.055,.040,.08),(-1.22,.282,-.060,.058,.12),(-1.0,.296,-.070,.063,.14),(-.7,.302,-.077,.065,.15),(-.4,.298,-.077,.061,.145),(-.18,.280,-.055,.038,.10),(-.15,.274,-.045,.014,.04)]
for side in [-1,1]:
 v=[];f=[];M=84;N=28
 for i in range(M+1):
  y=-1.35+1.20*i/M;cx,cz,rx,rz=interp(padtab,y)
  for j in range(N):a=math.tau*j/N;v.append((side*(cx+rx*math.cos(a)),y,cz+rz*.5*math.sin(a)))
 for i in range(M):
  for j in range(N):a=i*N+j;b=i*N+(j+1)%N;f.append((a,b,b+N,a+N))
 f.extend([tuple(reversed(range(N))),tuple(M*N+j for j in range(N))]);mesh(('Left' if side>0 else 'Right')+' fitted side bolster',v,f,fabric)
 pts=[]
 for i in range(80):y=-1.32+1.14*i/79;cx,cz,rx,rz=interp(padtab,y);pts.append((side*(cx-rx*.78),y,cz+rz*.32))
 line('Side bolster tailored seam',pts,.0016,piping)
# Flat woven harness ribbons with fitted paths over the reclining back.
harness=mat('Harness blue webbing',(.018,.09,.20),.94)
def ribbon(name,path,width,material):
 v=[];f=[]
 for i,p in enumerate(path):
  q=Vector(p);t=Vector(path[min(i+1,len(path)-1)])-Vector(path[max(0,i-1)]);across=Vector((1,0,0));v.extend([q-across*width/2,q+across*width/2])
 for i in range(len(path)-1):a=2*i;f.append((a,a+1,a+3,a+2))
 o=solid(mesh(name,v,f,material),.0011);bevel(o,.0004,2);return o
for side in [-1,1]:
 path=[(side*.08,-.055,.326),(side*.10,-.18,.177),(side*.12,-.30,-.004),(side*.13,-.41,-.14),(side*.105,-.52,-.195),(side*.036,-.68,-.192)]
 ribbon('Shoulder harness webbing',path,.043,harness)
 ribbon('Lap harness webbing',[(side*.225,-.61,-.18),(side*.145,-.655,-.19),(side*.035,-.68,-.191)],.046,harness)
 bezel=plate('Harness adjustment buckle',round_outline(.052,.042,.006),-.299,-.287,alloy,side*.12,.0)
 plate('Buckle inset',round_outline(.036,.026,.003),-.285,-.284,harness,side*.12,0)
# Buckle at rest, horizontal above the seat.
lathe('Harness central lock',(0,-.68,-.185),[(0,0),(0,.029),(.008,.029),(.010,.026),(.010,0)],alloy,48,'Z')
lathe('Harness release centre',(0,-.68,-.174),[(0,.018),(.002,.018),(.002,0)],black,40,'Z')
# Heel trays and formed aluminium pedal hoops; supporting linkage visible in the footwell.
for side in [-1,1]:
 x=side*.084
 plate('Pedal heel stop',round_outline(.125,.027,.006),-1.445,-1.424,carbon,x,-.280)
 # Formed sheet tread, angled forward; not a cube with horizontal bars.
 outline=[(-.068,-.064),(-.078,.020),(-.061,.071),(.048,.079),(.078,.052),(.074,-.046),(.050,-.071)]
 pedal=bevel(plate('Formed rudder pedal',outline,-1.384,-1.379,alloy,x,-.192),.003)
 for k in [-2,-1,0,1,2]:
  line('Pedal embossed traction',[(x-.055,-1.375,-.228+k*.019),(x+.053,-1.375,-.228+k*.019)],.0017,rubber)
 line('Pedal curved rim',[(x+xx,-1.373,-.192+zz) for xx,zz in outline]+[(x+outline[0][0],-1.373,-.192+outline[0][1])],.0035,black)
 line('Pedal reach rail',[(x,-1.72,-.302),(x,-1.1,-.302)],.006,alloy)
 line('Pedal bellcrank',[(x,-1.40,-.295),(x,-1.40,-.24),(x,-1.383,-.20)],.007,alloy)
 line('Rudder cable',[(side*.145,-1.37,-.27),(side*.25,-1.10,-.28),(side*.265,-.88,-.278)],.0014,alloy)
 bolt('Pedal hinge pin',(x,-1.375,-.248),.008,'Y')
# Stick: machined column, multi-fold conical bellows, sculpted ergonomic grip.
lathe('Stick bellows',(0,-.87,-.302),[(0,.052),(.004,.055),(.009,.052),(.016,.041),(.020,.048),(.026,.045),(.032,.035),(.037,.040),(.044,.035),(.050,.027),(.056,.031),(.062,.024),(.064,.016)],rubber,64,'Z')
line('Stick swept column',[(0,-.87,-.25),(.014,-.87,-.19),(.031,-.875,-.12),(.035,-.865,-.085)],.011,alloy)
# Grip section table z,cx,cy,width,depth includes a palm swell and forward thumb crown.
grip=[(-.123,.032,-.864,.012,.018),(-.116,.032,-.864,.019,.023),(-.096,.031,-.861,.024,.027),(-.066,.033,-.861,.027,.030),(-.031,.040,-.859,.031,.034),(-.008,.046,-.856,.037,.037),(.009,.047,-.850,.036,.031),(.017,.047,-.850,.026,.023)]
v=[];f=[];R=42;N=36
for i in range(R+1):
 z=-.123+.140*i/R;cx,cy,rx,ry=interp(grip,z)
 for j in range(N):a=math.tau*j/N;scallop=.0018*math.cos(4*math.pi*(z+.1)/.085)*max(0,-math.cos(a));v.append((cx+(rx-scallop)*math.sin(a),cy+ry*math.cos(a),z))
for i in range(R):
 for j in range(N):a=i*N+j;b=i*N+(j+1)%N;f.append((a,b,b+N,a+N))
f.extend([tuple(reversed(range(N))),tuple(R*N+j for j in range(N))]);mesh('Sculpted six-button control grip',v,f,black)
for x,y,z in [(.031,-.843,.015),(.047,-.833,.015),(.062,-.844,.015),(.036,-.866,.009),(.052,-.864,.009),(.065,-.859,.009)]:
 lathe('Stick top key',(x,y,z),[(0,.004),(.003,.004),(.004,.0035),(.004,0)],rubber,24,'Z')
line('Stick brake trigger',[(.030,-.899,-.026),(.029,-.905,-.055),(.027,-.901,-.102)],.0045,alloy)
# Side mechanisms: fitted housings, narrow swept grips, tracks and operating labels.
for side,title,y,z,color in [(1,'AIRBRAKE',-.92,-.08,blue),(-1,'GEAR',-.65,-.10,black),(1,'TRIM',-.52,-.15,green),(1,'BALLAST',-1.20,-.08,black)]:
 x=side*.269
 line(title+' mechanism track',[(x,y-.15,z-.017),(x,y+.15,z-.017)],.009,black)
 line(title+' formed lever',[(x,y,z-.015),(x-side*.025,y,z+.030)],.0055,alloy)
 # Swept flattened grip with varying elliptical sections.
 v=[];f=[];N=24
 for j in range(17):
  t=j/16;zz=z+.018+.077*t;rad=.008+.004*math.sin(math.pi*t)
  for k in range(N):a=math.tau*k/N;v.append((x-side*.025+rad*math.sin(a),y+rad*.65*math.cos(a),zz))
 for j in range(16):
  for k in range(N):a=j*N+k;b=j*N+(k+1)%N;f.append((a,b,b+N,a+N))
 f.extend([tuple(reversed(range(N))),tuple(16*N+k for k in range(N))]);mesh(title+' shaped grip',v,f,color)
label('AIRBRAKE',(.237,-.85,-.11),.004)
# Canopy latches and ventilation rails in the sill region.
for side in [-1,1]:
 x=side*.334
 line('Canopy latch shaft',[(x,-.78,.018),(x,-.64,.018)],.004,alloy)
 line('Canopy release handle',[(x,-.72,.019),(x-side*.024,-.72,.027),(x-side*.024,-.665,.027)],.006,red)
for y in [-1.15,-.91,-.65,-.36]:
 for side in [-1,1]:bolt('Sill countersunk fastener',(side*.323,y,.015),.002)
# New airfoil lofts: double-taper planform, separated controls and upturned winglets.
wingtab=[(.0,-.028,.93,.110),(.35,-.028,.93,.118),(1.25,-.025,.895,.160),(3.45,-.012,.78,.275),(5.8,.13,.59,.435),(7.7,.32,.39,.600),(8.55,.48,.26,.700),(8.8,.535,.215,.76),(8.9,.56,.17,.93),(8.96,.60,.12,1.16),(9.0,.66,.065,1.38)]
def foil(u,t=.135):return 5*t*(.2969*math.sqrt(max(u,0))-.126*u-.3516*u*u+.2843*u**3-.1036*u**4)
def wp(x,u,upper=True):
 le,ch,z=interp(wingtab,abs(x));cam=.013*math.sin(math.pi*u);th=foil(u,.135-.045*abs(x)/9);return (x,le+ch*u,z+ch*(cam+(th if upper else -th)))
def wingpatch(name,side,span0,span1,u0,u1):
 ns=max(2,math.ceil((span1-span0)*12));nc=28;us=[u0+(u1-u0)*(1-math.cos(math.pi*j/nc))/2 for j in range(nc+1)];ring=[(u,True) for u in us]+[(u,False) for u in reversed(us)];N=len(ring);v=[];f=[]
 for i in range(ns+1):
  x=side*(span0+(span1-span0)*i/ns)
  for u,t in ring:v.append(wp(x,u,t))
 for i in range(ns):
  for j in range(N):a=i*N+j;b=i*N+(j+1)%N;f.append((a,b,b+N,a+N))
 f.extend([tuple(reversed(range(N))),tuple(ns*N+j for j in range(N))]);return mesh(name,v,f)
for side in [-1,1]:
 title='Left' if side>0 else 'Right'
 wingpatch(title+' wing inner loft',side,.23,3.4,0,1)
 wingpatch(title+' wing outer main loft',side,3.4,8.79,0,.75)
 wingpatch(title+' independent aileron',side,3.403,8.785,.757,1)
 wingpatch(title+' blended winglet',side,8.79,9,0,1)
 # Flush brake cap; red blade parked within well, separately modelled for future motion.
 x=side*2.65;le,ch,z=interp(wingtab,2.65);yy=le+.57*ch;zz=wp(x,.57)[2]
 # Long, curved end plate aligned with wing skin.
 o=plate(title+' airbrake cap',round_outline(1.28,.008,.003),yy-.023,yy+.023,white,x,zz+.001)
 line(title+' airbrake fine perimeter',[(x-.64,yy-.023,zz),(x+.64,yy-.023,zz),(x+.64,yy+.023,zz),(x-.64,yy+.023,zz),(x-.64,yy-.023,zz)],.0007,black)
 plate(title+' recessed brake blade',round_outline(1.22,.07,.005),yy-.003,yy+.003,red,x,zz-.05)
# Fresh fin and separate rudder, T-tail surfaces.
fintab=[(-.04,3.38,1.39,.083),(.12,3.73,1.06,.076),(.42,3.95,.86,.066),(.80,4.06,.73,.052),(1.19,4.12,.64,.037),(1.26,4.13,.62,.031)]
def finpatch(name,u0,u1):
 v=[];f=[];N=44;L=60
 for i in range(L+1):
  z=-.04+1.30*i/L;le,ch,w=interp(fintab,z)
  for side,seq in [(1,range(N+1)),(-1,reversed(range(N+1)))]:
   for j in seq:u=u0+(u1-u0)*j/N;v.append((side*ch*foil(u,.13),le+u*ch,z))
 W=2*(N+1)
 for i in range(L):
  for j in range(W):a=i*W+j;b=i*W+(j+1)%W;f.append((a,b,b+W,a+W))
 f.extend([tuple(reversed(range(W))),tuple(L*W+j for j in range(W))]);return mesh(name,v,f)
finpatch('Swept vertical stabilizer',0,.70);finpatch('Rudder separated at hinge',.708,1)
for side in [-1,1]:
 for u0,u1,title in [(0,.67,'Stabilizer'),(.68,1,'Elevator')]:
  v=[];f=[];N=24;W=2*(N+1);L=28
  for i in range(L+1):
   x=side*1.255*i/L;le=4.105+.055*abs(x)/1.255;ch=.43-.16*abs(x)/1.255
   for sign,seq in [(1,range(N+1)),(-1,reversed(range(N+1)))]:
    for j in seq:u=u0+(u1-u0)*j/N;v.append((x,le+u*ch,1.255+sign*ch*foil(u,.09)))
  for i in range(L):
   for j in range(W):a=i*W+j;b=i*W+(j+1)%W;f.append((a,b,b+W,a+W))
  f.extend([tuple(reversed(range(W))),tuple(L*W+j for j in range(W))]);mesh(title+' tail surface',v,f)
line('Tail energy probe',[(0,4.15,.99),(0,3.63,.99),(0,3.55,.93)],.003,alloy)
# Tyre and turned hubs, generated by revolve profiles, with a rounded shoulder.
lathe('Main tyre',(0,.10,-.407),[(-.052,.092),(-.055,.12),(-.05,.155),(-.035,.180),(0,.187),(.035,.180),(.05,.155),(.055,.12),(.052,.092),(-.052,.092)],rubber,80,'X')
for side in [-1,1]:
 lathe('Main hub',(side*.053,.10,-.407),[(0,0),(0,.092),(side*.005,.092),(side*.009,.078),(side*.011,0)],alloy,48,'X')
 line('Gear fork',[(side*.064,.10,-.407),(side*.064,.115,-.24),(side*.046,.13,-.16)],.012,alloy)
lathe('Tail tyre',(0,4.35,-.08),[(-.016,.028),(-.021,.045),(-.017,.059),(0,.064),(.017,.059),(.021,.045),(.016,.028),(-.016,.028)],rubber,48,'X')
line('Nose tow hook',[(-.015,-1.93,-.19),(-.015,-1.96,-.20),(.015,-1.96,-.20),(.015,-1.93,-.19)],.003,alloy)
# Render studio, separate from aircraft hierarchy.
studio=bpy.data.collections.new('REBUILD | Inspection studio');s.collection.children.link(studio)
w=bpy.data.worlds.new('RB neutral world');w.use_nodes=True;n=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND');n.inputs[0].default_value=(.40,.46,.55,1);n.inputs[1].default_value=.35;s.world=w
for name,loc,power,size in [('Key',(-3,-4,7),1300,5),('Fill',(4,0,4),1000,5),('Rim',(0,7,5),1800,5),('Cockpit',(1,-.2,2),70,1.2)]:
 d=bpy.data.lights.new('RB '+name,'AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new(d.name,d);studio.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,-.4,0))-o.location).to_track_quat('-Z','Y').to_euler()
d=bpy.data.cameras.new('RB review camera');cam=bpy.data.objects.new(d.name,d);studio.objects.link(cam);s.camera=cam;d.type='ORTHO';cam.location=(10,-12,9);cam.rotation_euler=(Vector((0,1,.4))-cam.location).to_track_quat('-Z','Y').to_euler();d.ortho_scale=20
try:s.render.engine='CYCLES'
except TypeError:pass
s.cycles.samples=48;s.cycles.use_denoising=True;s.render.resolution_x=1600;s.render.resolution_y=1100;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG'
for a in bpy.context.screen.areas:
 if a.type=='VIEW_3D':a.spaces.active.clip_end=500;a.spaces.active.overlay.show_overlays=False
bpy.context.view_layer.update()
print('FRESH_AIRFRAME_AND_INTERIOR',len(coll.objects))
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/discus2c-rebuild/authoring/discus2c-rebuilt.blend')
