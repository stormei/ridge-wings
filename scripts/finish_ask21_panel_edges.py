"""Finish the existing ASK21 panel coaming after conversion, before AO baking.

Retains native geometry/layout, both texture UVs and gauge animation extras.
No runtime subdivision or extra draws are required.
"""
from pathlib import Path
import math
import bpy
import bmesh
import sys
sys.path.insert(0,str(Path(__file__).parent))
from ask21_mesh_quality import refine_curved_mesh
from mathutils.kdtree import KDTree
ROOT=Path(__file__).resolve().parents[1]
path=ROOT/'public/models/sailplane/ask21-panel.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(path))
for obj in bpy.context.scene.objects:
    if obj.type!='MESH':continue
    source=obj.get('sourceObject','')
    if source in {'ring','bezel','mc-cready','screws'} and not obj.get('ask21GaugeRefined'):
        refine_curved_mesh(obj,2 if source!='screws' else 1,preserve_boundary=False)
        obj['ask21GaugeRefined']=True
    if source!='panelF1' or obj.get('ask21PaddingVersion',0)>=3:continue
    bpy.context.view_layer.objects.active=obj
    if obj.get('ask21PaddingVersion',0)<2:
        bm=bmesh.new();bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000001)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(obj.data);bm.free();obj.data.update()
        bevel=obj.modifiers.new('Rounded padded coaming edges','BEVEL')
        bevel.width=.010;bevel.segments=6;bevel.limit_method='ANGLE'
        bevel.angle_limit=math.radians(20);bevel.use_clamp_overlap=True
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    # Convex vinyl padding across the front band, not another flat bevel.
    # Border remains fixed; displacement fades over the original cross-section.
    # Blender -Y corresponds to glTF +Z, toward the seated pilot.
    front=set();other=set()
    for face in obj.data.polygons:
        (front if face.normal.y<-.85 else other).update(face.vertices)
    border=front & other
    if border:
        tree=KDTree(len(border))
        for index,i in enumerate(border):tree.insert(obj.data.vertices[i].co,index)
        tree.balance()
        for i in front-border:
            v=obj.data.vertices[i];distance=tree.find(v.co)[2]
            v.co.y-=.004*math.sin(min(1,distance/.022)*math.pi/2)
        obj.data.update()
    for face in obj.data.polygons:face.use_smooth=True
    weighted=obj.modifiers.new('Broad face and rounded edge normals','WEIGHTED_NORMAL')
    weighted.keep_sharp=True;weighted.weight=40
    bpy.ops.object.modifier_apply(modifier=weighted.name)
    obj['ask21PaddingRefined']=True
    obj['ask21PaddingVersion']=3
    obj['ask21ConvexPadding']=True
    obj['flightline_refined_triangles']=sum(len(p.vertices)-2 for p in obj.data.polygons)
    print(obj.name,obj['flightline_refined_triangles'],'triangles',flush=True)
# Bevels on imported triangulated faces can explode the triangle count. Keep
# this close-range padded surface within a fixed offline geometry budget.
for obj in bpy.context.scene.objects:
    if obj.type!='MESH' or obj.get('sourceObject')!='panelF1':continue
    triangles=sum(len(p.vertices)-2 for p in obj.data.polygons)
    if triangles>45000:
        bpy.context.view_layer.objects.active=obj
        # glTF splits vertex positions at UV/normal seams. Weld geometric
        # duplicates while retaining per-loop UVs before simplifying.
        bm=bmesh.new();bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000001)
        bm.to_mesh(obj.data);bm.free();obj.data.update()
        reduce=obj.modifiers.new('Coaming geometry budget','DECIMATE')
        reduce.ratio=38000/triangles;reduce.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=reduce.name)
        for face in obj.data.polygons:face.use_smooth=True
        obj['flightline_refined_triangles']=sum(len(p.vertices)-2 for p in obj.data.polygons)
        print('Budgeted coaming:',obj['flightline_refined_triangles'],flush=True)
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
