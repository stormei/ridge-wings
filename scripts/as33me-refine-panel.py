"""Independent AS33 Me panel/vario refinement, authored in Blender.
Run against authoring/panel-refinement/AS33-Me-panel-refinement.blend.
Exports a reversible geometry/material patch; the aircraft animation asset is untouched.
"""
import bpy,math,json,bmesh
from pathlib import Path
from mathutils import Vector,Matrix
root=Path('/Users/eivindstormyr/Documents/ChatGPT/flightsim/aircraft/as33-me')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'AS33-Me-electric.glb'))
s=bpy.context.scene;s.frame_set(0);bpy.context.view_layer.update()
work=root/'authoring/panel-refinement';work.mkdir(exist_ok=True)
parts=[]
def material(name,color,rough=.5,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;return m
bodymat=material('AS33 refined vario | satin anodised casing',(.018,.022,.026),.34,.38)
seatmat=material('AS33 refined vario | recessed optical seat',(.007,.009,.011),.62)
old=bpy.data.objects['Electronic vario dial'];box=[Vector(p) for p in old.bound_box];centre=(Vector(tuple(min(v[i] for v in box) for i in range(3)))+Vector(tuple(max(v[i] for v in box) for i in range(3))))*.5
axis=Vector((0,.9919,.1265)).normalized();up=Vector((0,-axis.z,axis.y));right=Vector((1,0,0))
def mesh_object(name,vertices,faces,mat):
 obj=bpy.data.objects.get(name);data=bpy.data.meshes.new(name+' | quad surface');data.from_pydata(vertices,[],faces);data.update()
 if obj:obj.data=data
 else:obj=bpy.data.objects.new(name,data);s.collection.objects.link(obj)
 obj.data.materials.clear();obj.data.materials.append(mat)
 bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
 for p in data.polygons:p.use_smooth=True
 parts.append(obj);return obj

def lathe(name,profile,mat):
 verts=[];faces=[];steps=160
 # Sample rounded cross-section corners; the radial surface consists of quads.
 sampled=[]
 for i,p in enumerate(profile):
  prev=Vector(profile[(i-1)%len(profile)]);cur=Vector(p);nxt=Vector(profile[(i+1)%len(profile)])
  before=cur.lerp(prev,.18);after=cur.lerp(nxt,.18)
  for j in range(5):
   t=j/4;sampled.append((1-t)**2*before+2*(1-t)*t*cur+t*t*after)
 for radius,depth in sampled:
  for j in range(steps):
   a=2*math.pi*j/steps;verts.append(centre+right*(radius*math.cos(a))+up*(radius*math.sin(a))+axis*depth)
 for i in range(len(sampled)):
  for j in range(steps):faces.append((i*steps+j,i*steps+(j+1)%steps,((i+1)%len(sampled))*steps+(j+1)%steps,((i+1)%len(sampled))*steps+j))
 return mesh_object(name,verts,faces,mat)
lathe('Electronic vario mounting lip',[(.0233,-.002),(.0238,-.0014),(.0238,-.0001),(.0235,.0005),(.0230,.0007),(.0228,.0017),(.0226,.0045),(.0223,.0052),(.0215,.0053),(.0211,.0048),(.0208,.0031),(.0206,.0024),(.0206,-.001),(.0218,-.002)],bodymat)
lathe('Electronic vario curved cover glass | bevelled lens seat',[(.0217,.0041),(.0217,.0048),(.0207,.0048),(.0203,.004),(.0203,.0022),(.0217,.0022)],seatmat)
# Closed, shallow optical cap. Separate front/back normals keep the reflection
# physically on its viewed face instead of superimposing two transparent planes.
verts=[];faces=[];steps=160;rings=16;radius=.02055
for back in [False,True]:
 for k in range(rings+1):
  r=radius*k/rings
  for j in range(steps):
   a=2*math.pi*j/steps;d=.0047+.00115*(1-(r/radius)**2)-(.0011 if back else 0)
   verts.append(centre+right*(r*math.cos(a))+up*(r*math.sin(a))+axis*d)
for side in range(2):
 off=side*(rings+1)*steps
 for k in range(rings):
  for j in range(steps):
   f=(off+k*steps+j,off+k*steps+(j+1)%steps,off+(k+1)*steps+(j+1)%steps,off+(k+1)*steps+j)
   faces.append(f if side==0 else tuple(reversed(f)))
for j in range(steps):faces.append((rings*steps+j,rings*steps+(j+1)%steps,(rings+1)*steps+rings*steps+(j+1)%steps,(rings+1)*steps+rings*steps+j))
glassmat=bpy.data.objects['Electronic vario curved cover glass'].data.materials[0]
lens=mesh_object('Electronic vario curved cover glass',verts,faces,glassmat)
# The outward face must point towards the pilot (+panel normal).
import bmesh
bm=bmesh.new();bm.from_mesh(lens.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0000001);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(lens.data);bm.free()
# A thin, radiused fascia edge rather than a zero-thickness textured cut-out.
fascia=bpy.data.objects['Instrument faces • photo layout']
# Keep the planar fascia normal independent of the rounded perimeter.
for polygon in fascia.data.polygons:polygon.use_smooth=False
solid=fascia.modifiers.new('Laminated fascia | 1.1 mm edge','SOLIDIFY');solid.thickness=.0011;solid.offset=-1
bevel=fascia.modifiers.new('Fascia edge | rounded 0.25 mm','BEVEL');bevel.width=.00025;bevel.segments=3;bevel.harden_normals=True
parts.append(fascia)
coaming=bpy.data.objects['Instrument panel and coaming'];bevel=coaming.modifiers.new('Moulded panel transitions | 0.8 mm','BEVEL');bevel.width=.0008;bevel.segments=4;bevel.limit_method='ANGLE';bevel.angle_limit=.65;bevel.harden_normals=True;parts.append(coaming)
# Retain the original fascia material, texture maps and UV scale.
# Save editable surfaces and originals' hierarchy before making export copies.
s['panel_refinement']='1.1 mm fascia; 0.8 mm panel radii; profiled 47.6 mm vario; 1.1 mm shallow optical lens; original authored carbon finish'
bpy.ops.wm.save_as_mainfile(filepath=str(work/'AS33-Me-panel-refinement.blend'))
# Export evaluated parts as neutral-coordinate patch meshes. Runtime keeps the
# original object identity and hierarchy, so canopy/flight controls stay bound.
bpy.ops.object.select_all(action='DESELECT');exports=[]
for obj in parts:
 deps=bpy.context.evaluated_depsgraph_get();ev=obj.evaluated_get(deps);data=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=deps)
 data.transform(obj.matrix_world)
 if obj==fascia:
  # Preserve true flat-face normals after Solidify/Bevel evaluation. Averaging
  # these with perimeter normals creates long highlight bands over the panel.
  for polygon in data.polygons:
   if abs(polygon.normal.dot(axis))>.9999:polygon.use_smooth=False
  data.update()
  normals=[tuple(n.vector) for n in data.corner_normals]
  for polygon in data.polygons:
   if abs(polygon.normal.dot(axis))>.9999:
    for loop in polygon.loop_indices:normals[loop]=tuple(polygon.normal)
  data.normals_split_custom_set(normals)
 copy=bpy.data.objects.new('refined '+obj.name,data);s.collection.objects.link(copy);copy['as33ReplaceName']=obj.name;copy.select_set(True);exports.append(copy)
exportpath=root/'AS33-Me-panel-refinement.glb'
bpy.ops.export_scene.gltf(filepath=str(exportpath),export_format='GLB',use_selection=True,export_apply=True,export_animations=False,export_extras=True)
report={'parts':[o['as33ReplaceName'] for o in exports],'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in exports),'varioDiameterM':.0476,'lensThicknessM':.0011,'panelFinish':'Original authored carbon material and UV mapping','file':str(exportpath)}
report['closedSurfaceChecks']={}
for obj in parts[:3]:
 bm=bmesh.new();bm.from_mesh(obj.data);report['closedSurfaceChecks'][obj.name]={'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges),'zeroAreaFaces':sum(f.calc_area()<1e-14 for f in bm.faces),'volumeM3':bm.calc_volume(signed=True)};bm.free()
(work/'refinement-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report),flush=True)
