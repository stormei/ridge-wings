"""Bake a compact contact/finish atlas from runtime geometry; no GLB writes.
Run: Blender --background --python scripts/bake_arcus_surface.py
Projection charts are bilateral fuselage sides and upper/lower inboard wings.
No sunlight, pilots, decals, moving controls or ground silhouettes are baked.
"""
from pathlib import Path
import bpy, math, json, time
import sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from arcus_livery_accents import livery_mask
OUT=ROOT/'public/textures/aircraft/arcus-s';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/models/arcus-s/arcus-s-lod0.glb'))
bpy.context.view_layer.update()
cg=bpy.data.objects['PHYSICS_CG'].matrix_world.translation
def runtime(p):
    p=p-cg
    return Vector((p.x,p.z,-p.y))
def tree(objects):
    vertices=[];faces=[]
    for o in objects:
        base=len(vertices);vertices.extend(runtime(o.matrix_world@v.co) for v in o.data.vertices)
        faces.extend(tuple(base+i for i in p.vertices) for p in o.data.polygons)
    return BVHTree.FromPolygons(vertices,faces)
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
def identity(o):return o.get('simulator_node_name',o.name)
fuse=[o for o in meshes if identity(o).startswith('FUSELAGE | Arcus')]
roots=[o for o in meshes if identity(o) in ('WING_R','WING_ROOT_FAIRING_R')]
solid=[o for o in meshes if o in fuse or identity(o) in ('WING_L','WING_R','WING_ROOT_FAIRING_L','WING_ROOT_FAIRING_R','TAILPLANE')]
print('Bake targets',[(o.name,identity(o)) for o in fuse+roots],flush=True)
assert fuse and roots
fuse_tree=tree(fuse);root_tree=tree(roots);occluders=tree(solid)
samples=[]
for i in range(20):
    r=math.sqrt((i+.5)/20);a=i*2.399963229728653
    samples.append(Vector((r*math.cos(a),r*math.sin(a),math.sqrt(1-r*r))))
def contact(hit,projection):
    point,normal,_,_=hit
    if point is None:return None
    if normal.dot(projection)>0:normal=-normal
    tangent=normal.cross(Vector((0,1,0)))
    if tangent.length<.01:tangent=normal.cross(Vector((1,0,0)))
    tangent.normalize();bitangent=normal.cross(tangent);origin=point+normal*.0025;blocked=0.
    for ray in samples:
        direction=tangent*ray.x+bitangent*ray.y+normal*ray.z
        _,_,_,distance=occluders.ray_cast(origin,direction,.13)
        if distance is not None:blocked+=(1-distance/.13)**2
    return 1-blocked/len(samples)
W,H=1024,512
ao=np.ones((H,W),dtype=np.float32);covered=0;start=time.time()
for y in range(H):
    if y<H//2:
        py=-.55+(y+.5)/(H/2)*1.10
        for x in range(W):
            pz=-4.95+(x+.5)/W*8.50;values=[]
            for side in (-1,1):
                direction=Vector((-side,0,0));value=contact(fuse_tree.ray_cast(Vector((side*2,py,pz)),direction,4),direction)
                if value is not None:values.append(value)
            if values:ao[y,x]=sum(values)/len(values);covered+=1
    else:
        pz=-.45+(y-H/2+.5)/(H/2)*1.55
        for x in range(W):
            lower=x>=W//2;px=.18+(x%(W//2)+.5)/(W/2)*1.42
            direction=Vector((0,1 if lower else -1,0));value=contact(root_tree.ray_cast(Vector((px,-3 if lower else 3,pz)),direction,6),direction)
            if value is not None:ao[y,x]=value;covered+=1
    if y%32==0:print(f'Contact bake {y}/{H}, {time.time()-start:.1f}s',flush=True)
# Mild diffusion removes sampling speckle; it is contact shading, not dirt.
for _ in range(2):
    padded=np.pad(ao,1,mode='edge');ao=(padded[1:-1,1:-1]*4+padded[:-2,1:-1]+padded[2:,1:-1]+padded[1:-1,:-2]+padded[1:-1,2:])/8
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# Chart-scale finish variation, independent of output resolution. These are
# restrained visual estimates for polished composite, not measured Arcus data.
# Low-frequency non-periodic polish variation. Trigonometric striping reads
# as machining bands under a sharp clearcoat highlight, unlike clean gelcoat.
rng_macro=np.random.default_rng(2526)
raw=rng_macro.normal(size=(H,W))
fx=np.fft.fftfreq(W)[None,:];fy=np.fft.fftfreq(H)[:,None]
macro=np.fft.ifft2(np.fft.fft2(raw)*np.exp(-(fx*fx+fy*fy)*22000)).real
macro=np.clip(macro/max(macro.std(),1e-8),-2,2)
polish=.25+.006*macro
coat=.095+.003*macro+.012*(1-ao)
# Alpha stays opaque: coarse height derivatives produced visible reflection
# bands at grazing angles. Use the seamless micro-normal tile for coat detail.
height=np.ones_like(ao)
def save(name,pixels):
    h,w,_=pixels.shape;image=bpy.data.images.new(name,width=w,height=h,alpha=True,float_buffer=False)
    image.colorspace_settings.name='Non-Color';image.pixels.foreach_set(pixels.astype(np.float32).ravel());image.filepath_raw=str(OUT/name);image.file_format='PNG';image.save();bpy.data.images.remove(image)
save('surface-contact-finish.png',np.stack((ao,polish,coat,livery_mask(W,H)),axis=-1))
# Seamless 128px, 12cm physical-scale micro-polish tile. No random shader noise.
rng=np.random.default_rng(417);noise=rng.normal(size=(128,128));freq=np.fft.fftfreq(128)
kernel=np.exp(-(freq[:,None]**2+freq[None,:]**2)*95)
h=np.fft.ifft2(np.fft.fft2(noise)*kernel).real;h/=h.std();h*=.000002
dx=(np.roll(h,-1,axis=1)-np.roll(h,1,axis=1))/(.12/128*2)
dy=(np.roll(h,-1,axis=0)-np.roll(h,1,axis=0))/(.12/128*2)
grain=np.clip(.5+h/.000002*.035,0,1)
save('surface-microfinish.png',np.stack((.5-dx*.5,.5-dy*.5,grain,np.ones_like(h)),axis=-1))
report={'atlas':[W,H],'microTile':[128,128],'atlasChannels':{'R':'20-ray short-range contact AO, bilateral sides','G':'authored broad polish roughness','B':'clearcoat roughness','A':'custom vermilion cosmetic pinstripe mask; no broad bump applied'},'aoRadiusM':.13,'coveredTexels':covered,'minAO':float(ao.min()),'microHeightM':.000002,'textureRepeatM':.12,'sourceChanged':False,'bakeSeconds':time.time()-start}
(ROOT/'reports/arcus-surface-bake.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report),flush=True)
