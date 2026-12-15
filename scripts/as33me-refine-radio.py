"""Author a profiled ACD-57-style radio assembly in the active Blender scene.
The existing aircraft and panel textures remain intact; export replaces only
named radio parts and its four captive mounting screws.
"""
import bpy,bmesh,math,json
from mathutils import Vector
s=bpy.context.scene;bpy.context.view_layer.update()
for o in list(s.objects):
 if o.name.startswith('refined VHF') or o.name.startswith('refined D-KSSA'):bpy.data.objects.remove(o,do_unlink=True)
C=Vector((-.090808824,.985613674,.669459522));N=Vector((0,.9919,.1265)).normalized();U=Vector((0,-N.z,N.y));X=Vector((1,0,0))
parts=[]
def enum(obj,key,value):
 allowed=[i.identifier for i in obj.bl_rna.properties[key].enum_items]
 if value not in allowed:raise ValueError((key,value,allowed))
 
 if key=='operation':obj.operation=value
 elif key=='solver':obj.solver=value
def mat(name,color,rough,metal=0):
 m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.use_nodes=True;p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;return m
case_mat=mat('ACD radio | satin black anodised case',(.013,.017,.020),.39,.45)
knob_mat=mat('ACD radio | fine machined encoder',(.018,.022,.026),.35,.62)
key_mat=mat('ACD radio | moulded elastomer keys',(.012,.014,.016),.68)
steel=mat('ACD radio | recessed stainless fasteners',(.19,.21,.22),.3,.85)
def point(x,y,d):return C+X*x+U*y+N*d
def objmesh(name,verts,faces,material,flat=False):
 o=s.objects.get(name)
 if o and o.type!='MESH':bpy.data.objects.remove(o,do_unlink=True);o=None
 m=bpy.data.meshes.new(name+' | refined surface');m.from_pydata(verts,[],faces);m.update()
 if not o:o=bpy.data.objects.new(name,m);s.collection.objects.link(o)
 else:o.data=m
 m.materials.append(material);bm=bmesh.new();bm.from_mesh(m);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-8);bmesh.ops.delete(bm,geom=[e for e in bm.edges if e.is_wire],context='EDGES');bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(m);bm.free()
 for p in m.polygons:p.use_smooth=not(flat or abs(p.normal.dot(N))>.9999)
 parts.append(o);return o

def rr(w,h,r,cy=0,steps=12):
 out=[]
 for cx,yy,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
  for j in range(steps):
   a=math.radians(start+j*90/steps);out.append((cx+r*math.cos(a),cy+yy+r*math.sin(a)))
 return out

def loft(name,sections,material,caps=False):
 verts=[];faces=[];count=len(sections[0][0])
 for shape,depth in sections:verts.extend(point(x,y,depth) for x,y in shape)
 for i in range(len(sections)-1):
  for j in range(count):faces.append((i*count+j,i*count+(j+1)%count,(i+1)*count+(j+1)%count,(i+1)*count+j))
 if caps:faces.extend([tuple(reversed(range(count))),tuple((len(sections)-1)*count+j for j in range(count))])
 else:
  for j in range(count):faces.append(((len(sections)-1)*count+j,(len(sections)-1)*count+(j+1)%count,(j+1)%count,j))
 return objmesh(name,verts,faces,material)
case=loft('VHF radio chamfered case and aperture',[
 (rr(.0605,.0605,.003),-.0245),(rr(.0615,.0615,.0035),-.0238),(rr(.0615,.0615,.0035),.0009),(rr(.0605,.0605,.003),.0018),
 (rr(.0455,.0295,.0014,.0055),.0018),(rr(.0445,.0285,.001,.0055),.0007),(rr(.0445,.0285,.001,.0055),-.002),(rr(.0455,.0295,.0014,.0055),-.0245)
],case_mat)

def turned(name,centre,profile,material,flutes=0,amplitude=0,steps=128):
 verts=[];faces=[]
 for r,d in profile:
  for j in range(steps):
   a=2*math.pi*j/steps;rad=r+(amplitude*(.5+.5*math.cos(flutes*a)) if flutes and r>0 else 0)
   verts.append(centre+X*(rad*math.cos(a))+U*(rad*math.sin(a))+N*d)
 for i in range(len(profile)):
  for j in range(steps):faces.append((i*steps+j,i*steps+(j+1)%steps,((i+1)%len(profile))*steps+(j+1)%steps,((i+1)%len(profile))*steps+j))
 return objmesh(name,verts,faces,material)
# Real through-holes and counterbores; the heads sit inside the mounting plate.
fasteners=['D-KSSA recessed fastener.012','D-KSSA recessed fastener.013','D-KSSA recessed fastener.014','D-KSSA recessed fastener.015']
for index,(x,y) in enumerate([(.0253,.0253),(.0253,-.0253),(-.0253,.0253),(-.0253,-.0253)]):
 centre=point(x,y,0)
 cutter=turned('radio cutter',centre,[(0,-.028),(.0013,-.028),(.0013,.0006),(.0020,.0006),(.0020,.004),(0,.004)],steel,steps=32);parts.remove(cutter)
 mod=case.modifiers.new('Recessed mounting bore','BOOLEAN');enum(mod,'operation','DIFFERENCE');enum(mod,'solver','EXACT');mod.object=cutter
 bpy.context.view_layer.objects.active=case;bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cutter,do_unlink=True)
 screw=turned(fasteners[index],centre,[(0,-.001),(.00125,-.001),(.0018,.00065),(.0018,.0012),(.00155,.00155),(0,.00155)],steel,steps=64)
 # Modelled slot, including its dark floor, rather than a cross decal.
 verts=[centre+X*xx+U*yy+N*dd for dd in [.00095,.0021] for xx,yy in [(-.00145,-.00022),(.00145,-.00022),(.00145,.00022),(-.00145,.00022)]]
 cut=objmesh('slot cutter',verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],steel,True);parts.remove(cut)
 mod=screw.modifiers.new('Machined drive slot','BOOLEAN');enum(mod,'operation','DIFFERENCE');enum(mod,'solver','EXACT');mod.object=cut;bpy.context.view_layer.objects.active=screw;bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cut,do_unlink=True)
# Dual concentric encoder, with distinct shoulders, rounded grip edges and
# fine geometric flutes. Shaft is aligned with the tilted panel normal.
knob_c=point(-.014,-.020,0)
turned('VHF encoder stepped shoulder',knob_c,[(0,.0019),(.0077,.0019),(.0080,.0025),(.0080,.006),(.0075,.0065),(.0047,.0065),(.0047,.0019)],knob_mat,48,.00010,192)
turned('VHF encoder fluted grip',knob_c,[(0,.0066),(.0047,.0066),(.0051,.0071),(.0051,.0124),(.00475,.013),(0,.013)],knob_mat,40,.00012,160)
# Four rounded, shouldered key caps in their original semantic object slots.
for i in range(4):
 x=.015-i*.010
 def shape(w,h,r):return [(xx+x,yy+.025) for xx,yy in rr(w,h,r,steps=8)]
 name='VHF function key'+('' if i==0 else '.'+str(i).zfill(3))
 loft(name,[(shape(.007,.0047,.0008),.001),(shape(.0067,.0044,.00075),.0017),(shape(.0062,.0039,.00065),.003),(shape(.0058,.0035,.0006),.00335)],key_mat,True)
# Keep the authored display UV island so the live screen remains bound.
readout=s.objects['VHF radio readout'];old=readout.data
if 'radio_source_positions' not in readout:readout['radio_source_positions']=[v for p in old.vertices for v in p.co]
positions=readout['radio_source_positions'];src=[Vector(positions[i:i+3]) for i in range(0,len(positions),3)];mid=sum(src,Vector())/len(src)
oldw=max(v.x for v in src)-min(v.x for v in src);oldh=max(v.dot(U) for v in src)-min(v.dot(U) for v in src)
for v,p in zip(old.vertices,src):v.co=point((p-mid).dot(X)*.043/oldw,.0055+(p-mid).dot(U)*.027/oldh,-.0016)
old.update();readout['radioRefinement']=True;parts.append(readout)
glass_mat=s.objects['VHF radio cover glass'].data.materials[0]
loft('VHF radio cover glass',[(rr(.0438,.0278,.0007,.0055),.0001),(rr(.044,.028,.0008,.0055),.0004),(rr(.044,.028,.0008,.0055),.0012),(rr(.0438,.0278,.0007,.0055),.0014)],glass_mat,True)
case.data.materials.clear();case.data.materials.append(case_mat)
for polygon in case.data.polygons:polygon.material_index=0
for o in s.objects:
 if o.name.startswith('Radio key legend'):o.hide_render=True;o.hide_set(True)
# Preserve the original carbon finish and all other assemblies in this revision.
s['as33_radio_revision']=1
bpy.context.view_layer.update()
for o in bpy.data.objects:o.select_set(False)
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=case
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/as33-me/authoring/radio-refinement/AS33-Me-radio-refinement.blend')
# Bake each object's neutral world transform into an isolated patch mesh.
exports=[];deps=bpy.context.evaluated_depsgraph_get()
for o in parts:
 ev=o.evaluated_get(deps);data=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=deps);data.transform(o.matrix_world)
 copy=bpy.data.objects.new('refined '+o.name,data);s.collection.objects.link(copy);copy['as33ReplaceName']=o.name;exports.append(copy)
for o in bpy.data.objects:o.select_set(False)
for o in exports:o.select_set(True)
bpy.ops.export_scene.gltf(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/as33-me/AS33-Me-radio-refinement.glb',export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_animations=False,export_extras=True)
checks={}
for o in exports:
 if o['as33ReplaceName']=='VHF radio readout':continue
 bm=bmesh.new();bm.from_mesh(o.data);checks[o['as33ReplaceName']]={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces),'volumeM3':bm.calc_volume(signed=True)};bm.free()
report={'revision':1,'parts':[o['as33ReplaceName'] for o in exports],'caseWidthM':.0615,'caseHeightM':.0615,'caseDepthM':.0263,'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in exports),'surfaceChecks':checks,'reference':'https://www.air-avionics.com/comm-and-transponders/'}
print('RADIO_REPORT:'+json.dumps(report))

for o in exports:bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.wm.save_as_mainfile(filepath='/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/as33-me/authoring/radio-refinement/AS33-Me-radio-refinement.blend')
