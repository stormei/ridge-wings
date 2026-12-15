"""Assembled, two-scale exterior AO. Runtime GLBs and authoring master stay read-only.
Blender --background --factory-startup --python scripts/bake_arcus_exterior_ao.py
Outputs one linear-data atlas and neutral-triangle / UV binding data for all LODs.
No sun, ground, glazing, pilot, cockpit, landing gear or moving-control silhouettes.
"""
from pathlib import Path
import bpy, bmesh, numpy as np, json, hashlib, time
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/textures/aircraft/arcus-s';OUT.mkdir(parents=True,exist_ok=True)
start=time.time();records=[];report={'version':1,'stride':15,'atlas':[1024,1024],'radiiM':[.18,2.5],'samplesPerScale':128,'bakeSamples':8,'lods':[],'sourceModified':False}
# Bottom-up image coordinates; separate padded regions keep LODs independent.
regions=[(0,256,1024,768),(0,0,512,256),(512,0,512,256)]
atlas=np.ones((1024,1024,4),dtype=np.float32)
def identity(o):return o.get('simulator_node_name',o.name)
def receiver(o):
    n=identity(o)
    return n.startswith('FUSELAGE | Arcus') or n in ('WING_L','WING_R','WING_ROOT_FAIRING_L','WING_ROOT_FAIRING_R','VERTICAL_STABILIZER','HORIZONTAL_STABILIZER_L','HORIZONTAL_STABILIZER_R','WINGLET_L','WINGLET_R')
for lod,(ox,oy,w,h) in enumerate(regions):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    src=ROOT/f'public/models/arcus-s/arcus-s-lod{lod}.glb'
    bpy.ops.import_scene.gltf(filepath=str(src));scene=bpy.context.scene
    targets=[o for o in scene.objects if o.type=='MESH' and receiver(o)]
    assert len(targets)>=8,[(identity(o),o.type) for o in scene.objects]
    cg=bpy.data.objects['PHYSICS_CG'].matrix_world.translation.copy()
    for o in scene.objects:
        o.select_set(o in targets)
        if o.type=='MESH':o.hide_render=o not in targets
    image=bpy.data.images.new('Arcus exterior AO bake',width=w,height=h,alpha=True,float_buffer=True)
    image.colorspace_settings.name='Non-Color'
    mat=bpy.data.materials.new('AO bake only');mat.use_nodes=True;n=mat.node_tree.nodes;n.clear();links=mat.node_tree.links
    out=n.new('ShaderNodeOutputMaterial');em=n.new('ShaderNodeEmission');combine=n.new('ShaderNodeCombineXYZ')
    for channel,distance in [('X',.18),('Y',2.5)]:
        ao=n.new('ShaderNodeAmbientOcclusion');ao.samples=128;ao.inputs['Distance'].default_value=distance
        links.new(ao.outputs['AO'],combine.inputs[channel])
    combine.inputs['Z'].default_value=1;links.new(combine.outputs[0],em.inputs['Color']);links.new(em.outputs[0],out.inputs['Surface'])
    tex=n.new('ShaderNodeTexImage');tex.image=image;n.active=tex
    originals={}
    for o in targets:
        o.data.calc_loop_triangles();originals[o.name]=[[o.data.vertices[i].co.copy() for i in tri.vertices] for tri in o.data.loop_triangles]
        # Runtime export seams split otherwise continuous skin vertices. Weld
        # only this temporary bake copy so AO charts follow the actual shell.
        bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.000001);bm.to_mesh(o.data);bm.free();o.data.update()
        o.data.materials.clear();o.data.materials.append(mat)
        for p in o.data.polygons:p.material_index=0
        o.data.uv_layers.new(name='RW_EXTERIOR_AO');o.data.uv_layers.active_index=len(o.data.uv_layers)-1
        o.data.uv_layers.active.active_render=True
    bpy.context.view_layer.objects.active=targets[0]
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.012,correct_aspect=True,scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=8
    scene.render.bake.margin=4;scene.render.bake.use_clear=True
    print(f'BAKE LOD {lod}: {len(targets)} receivers, {w}x{h}',flush=True)
    bpy.ops.object.bake(type='EMIT')
    pixels=np.array(image.pixels[:],dtype=np.float32).reshape(h,w,4)
    # B=1 on baked texels and their padding; unbaked background must be open
    # sky (white AO), never the bake operator's transparent black clear.
    pixels[pixels[:,:,2]<.5]=1
    atlas[oy:oy+h,ox:ox+w]=pixels
    offset=len(records);max_transfer=0.0
    def world(o,p):
        p=o.matrix_world@p-cg
        return (p.x,p.z,-p.y)
    for o in targets:
        o.data.calc_loop_triangles();triangles=list(o.data.loop_triangles);uv=o.data.uv_layers.active.data
        tree=BVHTree.FromPolygons([v.co for v in o.data.vertices],[tri.vertices for tri in triangles],all_triangles=True)
        # Transfer chart coordinates back to the original exported triangles.
        # Welding is only for good bake charts, never a runtime mesh edit.
        for points in originals[o.name]:
            center=sum(points,Vector())/3;_,_,face,distance=tree.find_nearest(center)
            assert face is not None and distance<.003,(o.name,distance)
            max_transfer=max(max_transfer,distance)
            tri=triangles[face];vs=[o.data.vertices[i].co for i in tri.vertices];uvs=[Vector((*uv[i].uv,0)) for i in tri.loops]
            row=[]
            for p in points:row.extend(world(o,p))
            for p in points:
                u,v,_=barycentric_transform(p,*vs,*uvs);row.extend(((ox+u*w)/1024,1-(oy+v*h)/1024))
            records.append(row)
    valid=(pixels[:,:,0]<.999)|(pixels[:,:,1]<.999)
    report['lods'].append({'lod':lod,'offset':offset,'triangles':len(records)-offset,'receivers':[identity(o) for o in targets],
      'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'minContact':float(pixels[:,:,0].min()),'minBroad':float(pixels[:,:,1].min()),'occludedTexels':int(valid.sum()),'maxBakeCopyTransferM':max_transfer})
    print('RESULT',report['lods'][-1],flush=True)
# Store raw linear data, not display-colour corrected. Alpha is coverage only.
# Offline, chart-padded diffusion: retain tighter contact edges and give the
# broader shelter channel a softer transition. No runtime blur pass is added.
for channel,passes in [(0,1),(1,2)]:
    for _ in range(passes):
        p=np.pad(atlas[:,:,channel],1,mode='edge')
        atlas[:,:,channel]=(p[1:-1,1:-1]*4+p[:-2,1:-1]+p[2:,1:-1]+p[1:-1,:-2]+p[1:-1,2:])/8
report['filter']='one contact / two broad 5-tap offline diffusion passes'
atlas=np.clip(atlas,0,1);atlas[:,:,3]=1
image=bpy.data.images.new('Arcus assembled exterior AO',width=1024,height=1024,alpha=True,float_buffer=False)
image.colorspace_settings.name='Non-Color';image.pixels.foreach_set(atlas.ravel());image.filepath_raw=str(OUT/'exterior-ao-v1.png');image.file_format='PNG';image.save()
np.asarray(records,dtype='<f4').tofile(OUT/'exterior-ao-bindings-v1.bin')
report['bakeSeconds']=time.time()-start
(OUT/'exterior-ao-v1.json').write_text(json.dumps(report,indent=2))
(ROOT/'reports/arcus-exterior-ao-bake.json').write_text(json.dumps(report,indent=2))
print('COMPLETE',report['bakeSeconds'],flush=True)
